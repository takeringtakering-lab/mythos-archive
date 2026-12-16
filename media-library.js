(() => {
  "use strict";
  const CONFIG = {
    supabaseUrl: "https://hnrfqpvkyqebgkjikxym.supabase.co",
    publishableKey: "sb_publishable_VS7LFrcTQBIee_5KsbrDxQ_ArEmQ7je",
    bucket: "archive-media",
    functionName: "archive-media"
  };
  const $ = (s, p=document) => p.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  }[c]));
  let supabaseClient = null;
  let items = [];
  let editorToken = localStorage.getItem("mythos-archive-editor-session") || sessionStorage.getItem("mythos-archive-editor-session") || "";
  let active = false;
  let editMode = false;
  let editingId = null;
  let taxonomyCategories = [];

  function loadSdk() {
    if (window.supabase?.createClient) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";
      s.onload = resolve;
      s.onerror = () => reject(new Error("Supabaseライブラリを読み込めませんでした。"));
      document.head.appendChild(s);
    });
  }
  async function init() {
    const sidebar = $(".sidebar"), main = $("main");
    if (!sidebar || !main) return;
    const nav = document.createElement("button");
    nav.type = "button"; nav.className = "nav"; nav.dataset.view = "mediaLibrary";
    nav.innerHTML = "▧ <span>資料の追加</span>";
    const note = $(".side-note", sidebar);
    sidebar.insertBefore(nav, note || null);

    const view = document.createElement("section");
    view.id = "mediaLibraryView"; view.className = "view media-library-view"; view.hidden = true;
    view.innerHTML = `
      <div class="section-head"><div><div class="eyebrow">ARCHIVE MEDIA LIBRARY</div>
      <h2>資料の追加</h2><p class="intro">固有名詞辞典に関連する画像・文書資料を登録・管理します。</p></div></div>
      <div class="media-toolbar">
        <input id="mediaSearch" type="search" placeholder="資料名・説明・分類タグで検索…" aria-label="資料を検索">
        <button type="button" class="media-outline" id="mediaAddToggle">資料を追加</button>
      </div>
      <div id="mediaEditorPanel" class="media-editor-panel" hidden>
        <div class="media-editor-head"><b>編集者認証</b><button type="button" id="mediaLogout" class="media-text-button" hidden>ログアウト</button></div>
        <div id="mediaLoginFields" class="media-login-row"><input id="mediaPin" type="password" inputmode="numeric" maxlength="32" placeholder="編集用パスワード" autocomplete="current-password"><button type="button" id="mediaLogin">認証</button></div>
        <p id="mediaAuthStatus" class="media-status" aria-live="polite">「資料を追加」または「編集モード」から認証してください。</p>
        <form id="mediaUploadForm" hidden>
          <h3 id="mediaFormHeading">資料を追加</h3>
          <label>画像・PDFを選択<input id="mediaFile" type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif,application/pdf"></label>
          <label>資料名<input id="mediaTitle" type="text" maxlength="160" placeholder="資料の名前" required></label>
          <fieldset class="media-taxonomy"><legend>固有名詞辞典の分類（複数選択可）</legend><div id="mediaTaxonomyTags" class="media-taxonomy-tags"></div></fieldset>
          <label>説明文<textarea id="mediaDescription" rows="4" maxlength="3000" placeholder="資料の内容・出典・補足説明"></textarea></label>
          <div class="media-form-grid"><label>体格・外見<input id="mediaPhysicalDescription" type="text" maxlength="500" placeholder="空欄の場合は不明瞭。"></label><label>年齢<input id="mediaAge" type="text" maxlength="120" placeholder="空欄の場合は不明瞭。"></label><label>性別<input id="mediaGender" type="text" maxlength="120" placeholder="空欄の場合は不明瞭。"></label></div>
          <button type="submit" id="mediaUploadButton">資料をアップロード</button>
          <button type="button" id="mediaCancelEdit" class="media-text-button" hidden>編集をキャンセル</button>
          <p id="mediaUploadStatus" class="media-status" aria-live="polite"></p>
        </form>
      </div>
      <div id="mediaCount" class="media-count">資料を読み込んでいます…</div>
      <div id="mediaGrid" class="media-grid"></div>`;
    main.appendChild(view);

    await loadSdk();
    supabaseClient = window.supabase.createClient(CONFIG.supabaseUrl, CONFIG.publishableKey);
    await loadRelatedOptions();
    buildTaxonomyTags();
    bindEvents();
    await refresh();
    updateEditorUI();
  }

  function bindEvents() {
    $(".nav[data-view='mediaLibrary']")?.addEventListener("click", () => {
      document.querySelectorAll(".view").forEach(v => v.hidden = true);
      $("#mediaLibraryView").hidden = false;
      document.querySelectorAll(".nav").forEach(n => n.classList.toggle("active", n.dataset.view === "mediaLibrary"));
      document.body.classList.remove("home-active");
      window.scrollTo(0,0);
    });
    $("#mediaAddToggle").addEventListener("click", () => {
      if(active){startNewItem();return;}
      $("#mediaAddToggle").dataset.pending="1";
      $("#mediaEditorPanel").hidden=false;
      $("#mediaAuthStatus").textContent="資料を追加するには編集用パスワードを入力してください。";
      $("#mediaPin").focus();
    });
    $("#mediaCancelEdit").addEventListener("click",()=>{editingId=null;$("#mediaUploadForm").reset();$("#mediaUploadForm").hidden=true;$("#mediaCancelEdit").hidden=true;$("#mediaFormHeading").textContent="資料を追加";});

    $("#mediaLogin").addEventListener("click", login);
    $("#mediaLogout").addEventListener("click", logout);
    $("#mediaUploadForm").addEventListener("submit", upload);
    $("#mediaSearch").addEventListener("input", render);

  }
  async function loadRelatedOptions() {
    try {
      const [w,e]=await Promise.all([
        fetch("./works.json").then(r=>r.json()), fetch("./entities.json").then(r=>r.json())
      ]);
      window.__MYTHOS_MEDIA_WORKS=w.map(x=>({id:x.id,label:x.title||x.originalTitle}));
      window.__MYTHOS_MEDIA_ENTITIES=e.map(x=>({id:x.id,label:x.canonicalName||x.name,category:x.category||x.type||""}));
    } catch (_) {}
  }
  async function invoke(action, body={}) {
    const response=await fetch(`${CONFIG.supabaseUrl}/functions/v1/${CONFIG.functionName}`,{
      method:"POST",
      headers:{"Content-Type":"application/json","apikey":CONFIG.publishableKey,"Authorization":`Bearer ${CONFIG.publishableKey}`},
      body:JSON.stringify({action, token:editorToken, ...body})
    });
    const data=await response.json().catch(()=>({error:"サーバー応答を読み取れません。"}));
    if(response.status===401 && action!=="login"){
      editorToken="";
      localStorage.removeItem("mythos-archive-editor-session");
      sessionStorage.removeItem("mythos-archive-editor-session");
      updateEditorUI();
      throw new Error("編集認証の有効期限が切れたか、認証情報が一致しません。もう一度パスワードを入力してください。");
    }
    if(!response.ok) throw new Error(data.error||"処理に失敗しました。");
    return data;
  }
  async function login() {
    const pin=$("#mediaPin").value;
    if(!pin) return;
    $("#mediaAuthStatus").textContent="認証しています…";
    try {
      const result=await invoke("login",{pin});
      editorToken=result.token;
      localStorage.setItem("mythos-archive-editor-session",editorToken);
      sessionStorage.setItem("mythos-archive-editor-session",editorToken);
      $("#mediaPin").value="";
      $("#mediaAuthStatus").textContent="認証されました。";
      $("#mediaEditorPanel").hidden=false;
      updateEditorUI();
      if($("#mediaAddToggle").dataset.pending==="1"){delete $("#mediaAddToggle").dataset.pending;startNewItem();}
      else {editMode=true;render();}
    } catch(e) { $("#mediaAuthStatus").textContent=e.message; }
  }
  function logout() {
    editorToken="";
    localStorage.removeItem("mythos-archive-editor-session");
    sessionStorage.removeItem("mythos-archive-editor-session");
    editMode=false;editingId=null;
    $("#mediaUploadForm").hidden=true;
    $("#mediaEditorPanel").hidden=true;
    updateEditorUI(); $("#mediaAuthStatus").textContent="ログアウトしました。";
  }
  function updateEditorUI() {
    active=!!editorToken;
    editMode=active;
    $("#mediaLoginFields").hidden=active;
    $("#mediaLogout").hidden=!active;
    $("#mediaAddToggle").textContent=active?"資料を追加":"資料を追加";
    if(active) $("#mediaAuthStatus").textContent="編集権限が有効です。";
    render();
  }
  function buildTaxonomyTags(selected=[]) {
    const wrap=$("#mediaTaxonomyTags");
    if(!wrap)return;
    const known=(window.__MYTHOS_MEDIA_ENTITIES||[]).map(x=>x.category).filter(Boolean);
    taxonomyCategories=[...new Set([...known,"オリジナル"])].sort((a,b)=>a==="オリジナル"?-1:b==="オリジナル"?1:a.localeCompare(b,"ja"));
    wrap.innerHTML=taxonomyCategories.map(cat=>`<label class="media-taxonomy-chip"><input type="checkbox" value="${esc(cat)}" ${selected.includes(cat)?"checked":""}><span>${esc(cat)}</span></label>`).join("");
  }
  function selectedTags(){const tags=[...$("#mediaTaxonomyTags").querySelectorAll("input:checked")].map(x=>x.value);return [...tags.filter(x=>x==="オリジナル"),...tags.filter(x=>x!=="オリジナル")];}
  function classificationBadges(tags){return [...new Set(tags)].sort((a,b)=>a==="オリジナル"?-1:b==="オリジナル"?1:a.localeCompare(b,"ja")).map(tag=>`<span class="tag archive-category ${tag==="オリジナル"?"category-original":"category-neutral"}">${esc(tag)}</span>`).join("");}
  function visualStatusMarkup(item){return `<dl class="entity-visual-status media-visual-status"><div><dt>体格・外見</dt><dd>${esc(item.physical_description||"不明瞭。")}</dd></div><div><dt>年齢</dt><dd>${esc(item.age||"不明瞭。")}</dd></div><div><dt>性別</dt><dd>${esc(item.gender||"不明瞭。")}</dd></div></dl>`;}
  function startNewItem(){
    editingId=null;$("#mediaUploadForm").reset();buildTaxonomyTags();
    $("#mediaFormHeading").textContent="資料を追加";
    $("#mediaFile").required=true;$("#mediaUploadButton").textContent="資料をアップロード";
    $("#mediaCancelEdit").hidden=true;$("#mediaUploadForm").hidden=false;
    $("#mediaEditorPanel").hidden=false;$("#mediaTitle").focus();
  }
  function startEditItem(id){
    const item=items.find(x=>String(x.id)===String(id));if(!item)return;
    editingId=id;$("#mediaUploadForm").reset();
    $("#mediaTitle").value=item.title||"";
    $("#mediaDescription").value=item.description||"";
    $("#mediaPhysicalDescription").value=item.physical_description||"不明瞭。";$("#mediaAge").value=item.age||"不明瞭。";$("#mediaGender").value=item.gender||"不明瞭。";
    buildTaxonomyTags(item.tags||[]);
    $("#mediaFile").required=false;
    $("#mediaFormHeading").textContent="資料を編集";
    $("#mediaUploadButton").textContent="変更を保存";
    $("#mediaCancelEdit").hidden=false;
    $("#mediaUploadForm").hidden=false;$("#mediaEditorPanel").hidden=false;
    $("#mediaUploadStatus").textContent="ファイルを選択しなければ、現在のファイルを維持します。";
    $("#mediaTitle").focus();
  }
  async function refresh() {
    $("#mediaCount").textContent="資料を読み込んでいます…";
    try {
      const {data,error}=await supabaseClient.from("archive_media").select("*").order("created_at",{ascending:false});
      if(error) throw error;
      items=data||[]; render(); window.dispatchEvent(new CustomEvent("mythos-media-index-updated",{detail:items.map(({id,title,description,physical_description,age,gender,file_name,file_path,mime_type,category,tags,related_type,related_id,is_primary,created_at})=>({id,title,description,physical_description,age,gender,file_name,file_path,mime_type,category,tags,related_type,related_id,is_primary,created_at}))}));
    } catch(e) { $("#mediaCount").textContent="資料を読み込めませんでした。"; }
  }
  function publicUrl(path) {
    return `${CONFIG.supabaseUrl}/storage/v1/object/public/${CONFIG.bucket}/${path.split("/").map(encodeURIComponent).join("/")}`;
  }
  function render() {
    const q=($("#mediaSearch")?.value||"").toLocaleLowerCase();
    const cat=$("#mediaCategory")?.value||"";
    const filtered=items.filter(x=>!x.is_primary&&(!cat||x.category===cat)&&(!q||`${x.title} ${x.description} ${x.file_name} ${(x.tags||[]).join(" ")}`.toLocaleLowerCase().includes(q)));
    $("#mediaCount").textContent=`${filtered.length} 件の資料`;
    $("#mediaGrid").innerHTML=filtered.map(x=>{
      const url=publicUrl(x.file_path), image=x.mime_type.startsWith("image/");
      const preview=image?`<img src="${esc(url)}" alt="${esc(x.title)}" loading="lazy">`:`<div class="media-pdf">PDF</div>`;
      const rel=x.related_type?`<span class="media-related">${x.related_type==="work"?"作品":"固有名詞"}と関連付け</span>`:"";
      return `<article class="media-card">${preview}<div class="media-card-body"><span class="media-added-label">追加資料</span><div class="media-classifications">${classificationBadges(x.tags||[])||"分類未設定"}</div><h3>${esc(x.title)}</h3><p>${esc(x.description)}</p>${visualStatusMarkup(x)}${rel}<div class="media-card-actions"><a href="${esc(url)}" target="_blank" rel="noopener">資料を開く ↗</a>${active?`<button type="button" data-media-edit="${esc(x.id)}">編集</button><button type="button" data-media-delete="${esc(x.id)}">削除</button>`:""}</div></div></article>`;
    }).join("")||`<p class="media-empty">まだ資料が登録されていません。</p>`;
    $("#mediaGrid").querySelectorAll("[data-media-edit]").forEach(b=>b.addEventListener("click",()=>startEditItem(b.dataset.mediaEdit)));
    $("#mediaGrid").querySelectorAll("[data-media-delete]").forEach(b=>b.addEventListener("click",()=>removeItem(b.dataset.mediaDelete)));
  }
  async function upload(e) {
    e.preventDefault();
    const file=$("#mediaFile").files[0];
    if(!editingId&&!file) return;
    if(file&&file.size>25*1024*1024){$("#mediaUploadStatus").textContent="ファイルは25MB以下にしてください。";return;}
    const allowed=["image/jpeg","image/png","image/webp","image/gif","image/avif","application/pdf"];
    if(file&&!allowed.includes(file.type)){$("#mediaUploadStatus").textContent="対応していないファイル形式です。";return;}
    const button=$("#mediaUploadButton"); button.disabled=true; button.textContent="保存中…";
    try {
      let filePayload=null;
      if(file){
        const base64=await new Promise((resolve,reject)=>{
          const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(",")[1]);reader.onerror=reject;reader.readAsDataURL(file);
        });
        filePayload={name:file.name,type:file.type,size:file.size,base64};
      }
      const metadata={title:$("#mediaTitle").value.trim(),description:$("#mediaDescription").value.trim(),physical_description:$("#mediaPhysicalDescription").value.trim()||"不明瞭。",age:$("#mediaAge").value.trim()||"不明瞭。",gender:$("#mediaGender").value.trim()||"不明瞭。",tags:selectedTags()};
      if(editingId) await invoke("update",{id:editingId,file:filePayload,metadata});
      else await invoke("upload",{file:filePayload,metadata});
      $("#mediaUploadStatus").textContent=editingId?"変更を保存しました。":"アップロードしました。";
      editingId=null;$("#mediaUploadForm").reset();buildTaxonomyTags();
      $("#mediaFile").required=true;$("#mediaFormHeading").textContent="資料を追加";
      $("#mediaUploadButton").textContent="資料をアップロード";$("#mediaCancelEdit").hidden=true;
      await refresh();
    } catch(e) { $("#mediaUploadStatus").textContent=e.message; }
    finally {button.disabled=false;button.textContent=editingId?"変更を保存":"資料をアップロード";}
  }
  async function removeItem(id) {
    if(!confirm("この資料を削除しますか？")) return;
    try { await invoke("delete",{id}); await refresh(); }
    catch(e) { alert(e.message); }
  }
  init().catch(e=>{
    console.error("Media library init:",e);
    const main=document.querySelector("main");
    if(main){
      const notice=document.createElement("p");
      notice.className="media-status media-init-error";
      notice.textContent="資料機能を初期化できませんでした。ページを再読み込みしてください。";
      main.appendChild(notice);
    }
  });
})();
