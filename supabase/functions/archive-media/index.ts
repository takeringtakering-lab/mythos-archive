import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (data: unknown, status=200) => new Response(JSON.stringify(data), {
  status, headers: {...cors, "Content-Type":"application/json"}
});
const enc = new TextEncoder();
const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/=/g,"").replace(/\+/g,"-").replace(/\//g,"_");
const fromB64 = (s: string) => {
  const normalized=s.replace(/-/g,"+").replace(/_/g,"/");
  const padded=normalized+"=".repeat((4-normalized.length%4)%4);
  return Uint8Array.from(atob(padded),c=>c.charCodeAt(0));
};
async function hmacKey() {
  const secret=Deno.env.get("ARCHIVE_SESSION_SECRET");
  if(!secret) throw new Error("サーバー側のセッション秘密鍵が未設定です。");
  return crypto.subtle.importKey("raw",enc.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign","verify"]);
}
async function issueToken() {
  const payload=b64url(enc.encode(JSON.stringify({role:"editor",exp:Math.floor(Date.now()/1000)+8*60*60,nonce:crypto.randomUUID()})));
  const sig=new Uint8Array(await crypto.subtle.sign("HMAC",await hmacKey(),enc.encode(payload)));
  return `${payload}.${b64url(sig)}`;
}
async function validToken(token: string) {
  try {
    const [payload,sig]=token.split(".");
    if(!payload||!sig) return false;
    const data=JSON.parse(new TextDecoder().decode(fromB64(payload)));
    if(data.role!=="editor"||data.exp<Math.floor(Date.now()/1000)) return false;
    return await crypto.subtle.verify("HMAC",await hmacKey(),fromB64(sig),enc.encode(payload));
  } catch { return false; }
}
const projectUrl=Deno.env.get("SUPABASE_URL")!;
const serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
async function storage(method:string,path:string,body?:Uint8Array,contentType?:string) {
  const res=await fetch(`${projectUrl}/storage/v1/object/archive-media/${path}`,{
    method,headers:{"Authorization":`Bearer ${serviceKey}`,"apikey":serviceKey,...(contentType?{"Content-Type":contentType}:{})},
    body:body as BodyInit
  });
  if(!res.ok) throw new Error(`Storage error ${res.status}: ${await res.text()}`);
  return res;
}
async function removeStorage(path:string) {
  const res=await fetch(`${projectUrl}/storage/v1/object/archive-media`,{
    method:"DELETE",
    headers:{"Authorization":`Bearer ${serviceKey}`,"apikey":serviceKey,"Content-Type":"application/json"},
    body:JSON.stringify({prefixes:[path]})
  });
  if(!res.ok) throw new Error(`Storage error ${res.status}: ${await res.text()}`);
  return res;
}
async function db(method:string,path:string,body?:unknown) {
  const res=await fetch(`${projectUrl}/rest/v1/${path}`,{
    method,headers:{"Authorization":`Bearer ${serviceKey}`,"apikey":serviceKey,"Content-Type":"application/json","Prefer":"return=representation"},
    body:body===undefined?undefined:JSON.stringify(body)
  });
  if(!res.ok) throw new Error(`Database error ${res.status}: ${await res.text()}`);
  return res.status===204?null:await res.json();
}
Deno.serve(async req=>{
  if(req.method==="OPTIONS") return new Response("ok",{headers:cors});
  if(req.method!=="POST") return json({error:"Method not allowed"},405);
  try {
    const body=await req.json();
    const action=String(body.action||"");
    if(action==="login") {
      const expected=Deno.env.get("ARCHIVE_EDITOR_PIN");
      if(!expected) return json({error:"編集用パスワードがサーバーに設定されていません。"},503);
      if(typeof body.pin!=="string"||body.pin!==expected) {
        await new Promise(r=>setTimeout(r,900));
        return json({error:"パスワードが正しくありません。"},401);
      }
      return json({token:await issueToken()});
    }
    if(!await validToken(String(body.token||""))) return json({error:"編集セッションが無効です。再認証してください。"},401);
    if(action==="replace-entity-image") {
      const f=body.file||{},m=body.metadata||{};
      const allowed=["image/jpeg","image/png","image/webp","image/gif","image/avif"];
      if(!allowed.includes(f.type)||!Number.isInteger(f.size)||f.size<=0||f.size>25*1024*1024) return json({error:"画像形式またはサイズが不正です。"},400);
      const relatedId=String(m.related_id||"");
      if(!relatedId||String(m.related_type||"")!=="entity") return json({error:"差し替える固有名詞を特定できません。"},400);
      const bytes=fromB64(String(f.base64||""));
      if(bytes.byteLength!==f.size) return json({error:"画像データが一致しません。"},400);
      const ext=({"image/jpeg":"jpg","image/png":"png","image/webp":"webp","image/gif":"gif","image/avif":"avif"} as Record<string,string>)[f.type];
      const path=`${new Date().toISOString().slice(0,10)}/entity-main-${crypto.randomUUID()}.${ext}`;
      const oldRows=await db("GET",`archive_media?related_type=eq.entity&related_id=eq.${encodeURIComponent(relatedId)}&is_primary=eq.true&select=id,file_path`);
      await storage("POST",path,bytes,f.type);
      try {
        if(oldRows?.length) await db("PATCH",`archive_media?related_type=eq.entity&related_id=eq.${encodeURIComponent(relatedId)}&is_primary=eq.true`,{is_primary:false});
        const rows=await db("POST","archive_media",{
          title:String(m.title||"固有名詞メイン画像").slice(0,160),
          description:"",
          category:"固有名詞辞典",
          tags:Array.isArray(m.tags)?m.tags.filter((x:unknown)=>typeof x==="string").slice(0,30):[],
          related_type:"entity",
          related_id:relatedId,
          file_path:path,
          file_name:String(f.name||"image").slice(0,255),
          mime_type:f.type,
          size_bytes:f.size,
          is_primary:true
        });
        for(const old of (oldRows||[])) await removeStorage(old.file_path).catch(()=>{});
        return json({ok:true,item:rows?.[0]||null});
      } catch(err) {
        if(oldRows?.length) await db("PATCH",`archive_media?related_type=eq.entity&related_id=eq.${encodeURIComponent(relatedId)}`,{is_primary:true}).catch(()=>{});
        await removeStorage(path).catch(()=>{});
        throw err;
      }
    }
    if(action==="upload") {
      const f=body.file||{},m=body.metadata||{};
      const allowed=["image/jpeg","image/png","image/webp","image/gif","image/avif","application/pdf"];
      if(!allowed.includes(f.type)||!Number.isInteger(f.size)||f.size<=0||f.size>25*1024*1024) return json({error:"ファイル形式またはサイズが不正です。"},400);
      if(typeof m.title!=="string"||!m.title.trim()||m.title.length>160) return json({error:"資料名を入力してください。"},400);
      const bytes=fromB64(String(f.base64||""));
      if(bytes.byteLength!==f.size) return json({error:"ファイルデータが一致しません。"},400);
      const ext=({ "image/jpeg":"jpg","image/png":"png","image/webp":"webp","image/gif":"gif","image/avif":"avif","application/pdf":"pdf"})[f.type];
      const path=`${new Date().toISOString().slice(0,10)}/${crypto.randomUUID()}.${ext}`;
      await storage("POST",path,bytes,f.type);
      const rows=await db("POST","archive_media",{title:m.title.trim(),description:String(m.description||"").slice(0,3000),category:"固有名詞辞典",tags:Array.isArray(m.tags)?m.tags.filter((x:unknown)=>typeof x==="string").slice(0,30):[],related_type:null,related_id:null,file_path:path,file_name:String(f.name||"file").slice(0,255),mime_type:f.type,size_bytes:f.size});
      return json({ok:true,item:rows?.[0]||null});
    }
    if(action==="update") {
      const id=String(body.id||""),m=body.metadata||{},f=body.file||null;
      if(!id) return json({error:"資料IDがありません。"},400);
      if(typeof m.title!=="string"||!m.title.trim()||m.title.length>160) return json({error:"資料名を入力してください。"},400);
      const tags=Array.isArray(m.tags)?m.tags.filter((x:unknown)=>typeof x==="string").slice(0,30):[];
      const existing=await db("GET",`archive_media?id=eq.${encodeURIComponent(id)}&select=id,file_path`);
      if(!existing?.length) return json({error:"資料が見つかりません。"},404);
      const patch:any={title:m.title.trim(),description:String(m.description||"").slice(0,3000),tags};
      let newPath:string|null=null;
      if(f){
        const allowed=["image/jpeg","image/png","image/webp","image/gif","image/avif","application/pdf"];
        if(!allowed.includes(f.type)||!Number.isInteger(f.size)||f.size<=0||f.size>25*1024*1024) return json({error:"ファイル形式またはサイズが不正です。"},400);
        const bytes=fromB64(String(f.base64||""));
        if(bytes.byteLength!==f.size) return json({error:"ファイルデータが一致しません。"},400);
        const ext=({"image/jpeg":"jpg","image/png":"png","image/webp":"webp","image/gif":"gif","image/avif":"avif","application/pdf":"pdf"} as Record<string,string>)[f.type];
        newPath=`${new Date().toISOString().slice(0,10)}/${crypto.randomUUID()}.${ext}`;
        await storage("POST",newPath,bytes,f.type);
        patch.file_path=newPath;patch.file_name=String(f.name||"file").slice(0,255);patch.mime_type=f.type;patch.size_bytes=f.size;
      }
      try {
        await db("PATCH",`archive_media?id=eq.${encodeURIComponent(id)}`,patch);
      } catch(err) {
        if(newPath) await removeStorage(newPath).catch(()=>{});
        throw err;
      }
      if(newPath) await removeStorage(existing[0].file_path).catch(()=>{});
      return json({ok:true});
    }
    if(action==="delete") {
      const rows=await db("GET",`archive_media?id=eq.${encodeURIComponent(String(body.id||""))}&select=id,file_path`);
      if(!rows?.length) return json({error:"資料が見つかりません。"},404);
      await removeStorage(rows[0].file_path);
      await db("DELETE",`archive_media?id=eq.${encodeURIComponent(String(body.id))}`);
      return json({ok:true});
    }
    return json({error:"Unknown action"},400);
  } catch(e) { return json({error:e instanceof Error?e.message:"処理に失敗しました。"},500); }
});