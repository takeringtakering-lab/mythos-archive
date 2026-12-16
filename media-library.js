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
  let editorToken = sessionStorage.getItem("mythos-archive-editor-session") || "";
  let active = false;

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
    nav.innerHTML = "▧ <span>画像・資料庫</span>";
    const note = $(".side-note", sidebar);
    sidebar.insertBefore(nav, note || null);

    const view = document.createElement("section");
    view.id = "mediaLibraryView"; view.className = "view media-library-view"; view.hidden = true;
    view.innerHTML = `
      <div class="section-head"><div><div class="eyebrow">ARCHIVE MEDIA LIBRARY</div>
      <h2>画像・資料庫</h2><p class="intro">アーカイブに関連する画像・地図・写真・文書資料を保管します。</p></div></div>
      <div class="media-toolbar">
        <input id="mediaSearch" type="search" placeholder="資料名・説明で検索…" aria-label="資料を検索">
        <select id="mediaCategory" aria-label="分類"><option value="">すべての分類</option><option>写真</option><option>地図</option><option>建築</option><option>人物資料</option><option>図版</option><option>文書</option><option>その他</option></select>
        <button type="button" class="media-outline" id="mediaEditorToggle">編集モード</button>
      </div>
      <div id="mediaEditorPanel" class="media-editor-panel" hidden>
        <div class="media-editor-head"><b>編集者認証</b><button type="button" id="mediaLogout" class="media-text-button" hidden>ログアウト</button></div>
        <div id="mediaLoginFields" class="media-login-row"><input id="mediaPin" type="password" inputmode="numeric" maxlength="12" placeholder="編集用パスワード" autocomplete="current-password"><button type="button" id="mediaLogin">認証</button></div>
        <p id="mediaAuthStatus" class="media-status" aria-live="polite">編集者のみ資料を追加・削除できます。</p>
        <form id="mediaUploadForm" hidden>
          <label>画像・PDFを選択<input id="mediaFile" type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif,application/pdf" required></label>
          <label>資料名<input id="mediaTitle" type="text" maxlength="160" placeholder="例：インスマス港の古地図" required></label>
          <label>説明<textarea id="mediaDescription" rows="3" maxlength="3000" placeholder="資料の出典・内容・補足"></textarea></label>
          <div class="media-form-grid">
            <label>分類<select id="mediaNewCategory"><option>その他</option><option>写真</option><option>地図</option><option>建築</option><option>人物資料</option><option>図版</option><option>文書</option></select></label>
            <label>関連対象<select id="mediaRelatedType"><option value="">紐付けなし</option><option value="work">作品</option><option value="entity">固有名詞</option></select></label>
          </div>
          <label id="mediaRelatedLabel" hidden>関連する項目<select id="mediaRelatedId"></select></label>
          <button type="submit" id="mediaUploadButton">資料をアップロード</button>
          <p id="mediaUploadStatus" class="media-status" aria-live="polite"></p>
        </form>
      </div>
      <div id="mediaCount" class="media-count">資料を読み込んでいます…</div>
      <div id="mediaGrid" class="media-grid"></div>`;
    main.appendChild(view);

    await loadSdk();
    supabaseClient = window.supabase.createClient(CONFIG.supabaseUrl, CONFIG.publishableKey);
    bindEvents();
    await loadRelatedOptions();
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
    $("#mediaEditorToggle").addEventListener("click", () => {
      const p=$("#mediaEditorPanel"); p.hidden=!p.hidden;
    });
    $("#mediaLogin").addEventListener("click", login);
    $("#mediaLogout").addEventListener("click", logout);
    $("#mediaUploadForm").addEventListener("submit", upload);
    $("#mediaSearch").addEventListener("input", render);
    $("#mediaCategory").addEventListener("change", render);
    $("#mediaRelatedType").addEventListener("change", () => {
      const type=$("#mediaRelatedType").value;
      $("#mediaRelatedLabel").hidden=!type;
      $("#mediaRelatedId").innerHTML=(type==="work"?window.__MYTHOS_MEDIA_WORKS||[]:type==="entity"?window.__MYTHOS_MEDIA_ENTITIES||[]:[])
        .map(x=>`<option value="${esc(x.id)}">${esc(x.label)}</option>`).join("");
    });
  }
  async function loadRelatedOptions() {
    try {
      const [w,e]=await Promise.all([
        fetch("./works.json").then(r=>r.json()), fetch("./entities.json").then(r=>r.json())
      ]);
      window.__MYTHOS_MEDIA_WORKS=w.map(x=>({id:x.id,label:x.title||x.originalTitle}));
      window.__MYTHOS_MEDIA_ENTITIES=e.map(x=>({id:x.id,label:x.canonicalName||x.name}));
    } catch (_) {}
  }
  async function invoke(action, body={}) {
    const response=await fetch(`${CONFIG.supabaseUrl}/functions/v1/${CONFIG.functionName}`,{
      method:"POST",
      headers:{"Content-Type":"application/json","apikey":CONFIG.publishableKey,"Authorization":`Bearer ${CONFIG.publishableKey}`},
      body:JSON.stringify({action, token:editorToken, ...body})
    });
    const data=await response.json().catch(()=>({error:"サーバー応答を読み取れません。"}));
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
      sessionStorage.setItem("mythos-archive-editor-session",editorToken);
      $("#mediaPin").value="";
      $("#mediaAuthStatus").textContent="編集者として認証されました。";
      updateEditorUI();
    } catch(e) { $("#mediaAuthStatus").textContent=e.message; }
  }
  function logout() {
    editorToken=""; sessionStorage.removeItem("mythos-archive-editor-session");
    updateEditorUI(); $("#mediaAuthStatus").textContent="ログアウトしました。";
  }
 function updateEditorUI() {
  active=!!editorToken;
  $("#mediaLoginFields").hidden=active;
  $("#mediaLogout").hidden=!active;
  $("#mediaUploadForm").hidden=!active;
  $("#mediaEditorToggle").textContent=active?"編集モード：有効":"編集モード";
  if(active) {
    $("#mediaAuthStatus").textContent="編集権限が有効です。このタブを閉じると認証状態は解除されます。";
  }
  render();
}
  
  async function refresh() {
    $("#mediaCount").textContent="資料を読み込んでいます…";
    try {
      const {data,error}=await supabaseClient.from("archive_media").select("*").order("created_at",{ascending:false});
      if(error) throw error;
      items=data||[]; render(); window.dispatchEvent(new CustomEvent("mythos-media-index-updated",{detail:items.map(({id,title,description,file_name,category,related_type,related_id,created_at})=>({id,title,description,file_name,category,related_type,related_id,created_at}))}));
    } catch(e) { $("#mediaCount").textContent="資料を読み込めませんでした。"; }
  }
  function publicUrl(path) {
    return `${CONFIG.supabaseUrl}/storage/v1/object/public/${CONFIG.bucket}/${path.split("/").map(encodeURIComponent).join("/")}`;
  }
  function render() {
    const q=($("#mediaSearch")?.value||"").toLocaleLowerCase();
    const cat=$("#mediaCategory")?.value||"";
    const filtered=items.filter(x=>(!cat||x.category===cat)&&(!q||`${x.title} ${x.description} ${x.file_name}`.toLocaleLowerCase().includes(q)));
    $("#mediaCount").textContent=`${filtered.length} 件の資料`;
    $("#mediaGrid").innerHTML=filtered.map(x=>{
      const url=publicUrl(x.file_path), image=x.mime_type.startsWith("image/");
      const preview=image?`<img src="${esc(url)}" alt="${esc(x.title)}" loading="lazy">`:`<div class="media-pdf">PDF</div>`;
      const rel=x.related_type?`<span class="media-related">${x.related_type==="work"?"作品":"固有名詞"}と関連付け</span>`:"";
      return `<article class="media-card">${preview}<div class="media-card-body"><span class="media-category">${esc(x.category)}</span><h3>${esc(x.title)}</h3><p>${esc(x.description)}</p>${rel}<div class="media-card-actions"><a href="${esc(url)}" target="_blank" rel="noopener">資料を開く ↗</a>${active?`<button type="button" data-media-delete="${esc(x.id)}">削除</button>`:""}</div></div></article>`;
    }).join("")||`<p class="media-empty">まだ資料が登録されていません。</p>`;
    $("#mediaGrid").querySelectorAll("[data-media-delete]").forEach(b=>b.addEventListener("click",()=>removeItem(b.dataset.mediaDelete)));
  }
  async function upload(e) {
    e.preventDefault();
    const file=$("#mediaFile").files[0];
    if(!file) return;
    if(file.size>25*1024*1024){$("#mediaUploadStatus").textContent="ファイルは25MB以下にしてください。";return;}
    const allowed=["image/jpeg","image/png","image/webp","image/gif","image/avif","application/pdf"];
    if(!allowed.includes(file.type)){$("#mediaUploadStatus").textContent="対応していないファイル形式です。";return;}
    const button=$("#mediaUploadButton"); button.disabled=true; button.textContent="アップロード中…";
    try {
      const base64=await new Promise((resolve,reject)=>{
        const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(",")[1]);reader.onerror=reject;reader.readAsDataURL(file);
      });
      await invoke("upload",{file:{name:file.name,type:file.type,size:file.size,base64},metadata:{
        title:$("#mediaTitle").value.trim(),description:$("#mediaDescription").value.trim(),
        category:$("#mediaNewCategory").value,related_type:$("#mediaRelatedType").value||null,
        related_id:$("#mediaRelatedType").value?$("#mediaRelatedId").value:null
      }});
      $("#mediaUploadStatus").textContent="アップロードしました。";
      $("#mediaUploadForm").reset(); $("#mediaRelatedLabel").hidden=true;
      await refresh();
    } catch(e) { $("#mediaUploadStatus").textContent=e.message; }
    finally {button.disabled=false;button.textContent="資料をアップロード";}
  }
  async function removeItem(id) {
    if(!confirm("この資料を削除しますか？")) return;
    try { await invoke("delete",{id}); await refresh(); }
    catch(e) { alert(e.message); }
  }
  init().catch(e=>console.error("Media library init:",e));
})();
