let works=[];let entities=[];let timelineEvents=[];let books=[];let globalMediaItems=[];let readings={};let originalTexts={};let maps=[];let activeReadingId=null;let activeReaderKind="translation";let view="home",lastView="works",query="",formFilter="all",openWorkId=null;let viewHistory=[];let restoringView=false;
const $=s=>document.querySelector(s);
async function init(){
 const status=document.createElement("p");status.className="load-state";status.textContent="アーカイブの資料を読み込んでいます…";document.querySelector("main").prepend(status);
 try{
  const files=["works.json","entities.json","timeline.json","books.json","readings.json","maps.json","original-texts.json"];
  const responses=await Promise.all(files.map(f=>fetch("./"+f,{cache:"no-store"}).then(r=>{if(!r.ok)throw new Error(f+" の読み込みに失敗");return r.json();})));
  [works,entities,timelineEvents,books,readings,maps,originalTexts]=responses;
  if(!Array.isArray(works)||!Array.isArray(entities)||!Array.isArray(timelineEvents)||!Array.isArray(books))throw new Error("データ形式が正しくありません");
  status.remove();
 }catch(e){status.className="load-error";status.textContent="資料を読み込めませんでした。通信状態を確認し、ページを再読み込みしてください。";console.error(e);return;}
 $("#total").textContent=works.length;$("#entityTotal").textContent=entities.length;$("#timelineTotal").textContent=timelineEvents.length;
 try{render();}catch(e){$("#catalogue").innerHTML="<p class='load-error'>作品一覧の表示に失敗しました。ページを再読み込みしてください。</p>";console.error(e);}
 try{renderEntities();}catch(e){$("#entityList").innerHTML="<p class='load-error'>固有名詞一覧の表示に失敗しました。</p>";console.error(e);}
 try{populateTimelinePeriods();renderTimeline();}catch(e){$("#timelineList").innerHTML="<p class='load-error'>年表の表示に失敗しました。</p>";console.error(e);}
 try{renderBooks();}catch(e){$("#bookList").innerHTML="<p class='load-error'>収録巻一覧の表示に失敗しました。</p>";console.error(e);}
 try{await refreshEntityMedia();}catch(e){console.warn("画像資料の読み込みに失敗しました",e);}
}
function captureView(){return {view,scrollY:window.scrollY,query,formFilter,openWorkId,entitySearch:$("#entitySearch")?.value||"",entityCategory:$("#entityCategory")?.value||"all",entityGroup,sort:$("#sort")?.value||"publication"};}
function updateGlobalBack(){
 const b=$("#globalBack");if(!b)return;
 const sub=["entityDetail","reader","detail"].includes(view);
 const hasSearch=Boolean(String(query||"").trim())&&view!=="home";
 const fromBookContents=view==="works" && viewHistory.length>0 && viewHistory[viewHistory.length-1].view==="books" && Boolean(openWorkId);
 b.hidden=!(hasSearch||(sub&&viewHistory.length)||fromBookContents);
 document.body.classList.toggle("has-global-back",!b.hidden);
 b.textContent=view==="reader"&&activeReaderKind==="original"?"← 作品詳細へ戻る":"← 一覧へ戻る";
 b.setAttribute("aria-label",b.textContent);
}
function show(v,opts={}){
 if(v!==view&&!opts.skipHistory&&!restoringView)viewHistory.push(captureView());
 view=v;document.body.classList.toggle("home-active",v==="home");
 document.querySelectorAll(".view").forEach(x=>x.hidden=true);
 const target=$("#"+v+"View");if(target)target.hidden=false;
 document.querySelectorAll(".nav").forEach(x=>x.classList.toggle("active",x.dataset.view===v));
 if(v==="works")filter();if(v==="timeline")renderTimeline();if(v==="books")renderBooks();if(v==="entities")renderEntities();
 updateDisplayButtons();updateGlobalBack();
}
function backToPrevious(){
 const state=viewHistory.pop();
 if(!state){show("works",{skipHistory:true});return;}
 restoringView=true;
 if($("#search"))$("#search").value=state.query||"";
 if($("#entitySearch"))$("#entitySearch").value=state.entitySearch||"";
 if($("#entityCategory"))$("#entityCategory").value=state.entityCategory||"all";
 if($("#sort"))$("#sort").value=state.sort||"publication";
 query=state.query||"";formFilter=state.formFilter||"all";openWorkId=state.openWorkId||null;entityGroup=state.entityGroup||"all";
 show(state.view,{skipHistory:true});
 requestAnimationFrame(()=>window.scrollTo(0,state.scrollY||0));
 restoringView=false;updateGlobalBack();
}
function returnToSearchBase(){
 // 検索から詳細へ進んでいる場合は、まず検索結果の一覧状態へ戻す。
 if(["entityDetail","reader","detail"].includes(view)&&viewHistory.length)backToPrevious();
 // その後、検索語を解除して元のタブの全一覧を表示する。
 query="";if($("#search"))$("#search").value="";
 openWorkId=null;
 if(view!=="works")show("works",{skipHistory:true});
 filter();
 requestAnimationFrame(()=>window.scrollTo({top:0,left:0,behavior:"smooth"}));
 updateGlobalBack();
}
function esc(s=""){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function card(w){return `<button class="record-card" data-id="${w.id}"><span class="tag archive-category category-literary">${esc(w.form)}</span><h3>${esc(w.title)}${(readings[w.id]||w.freeReading)?` <span class="fulltext-badge">全文読書可</span>`:""}</h3><div class="original">${esc(w.originalTitle)}</div><p>${linkifyText(w.summary)}</p><span class="meta">執筆 ${esc(w.composition)}　/　初出 ${esc(w.firstPublication)}</span></button>`;}
function row(w){
 const compact=isCompact("works"),opened=openWorkId===w.id;
 const head=compact?`<button class="record-row compact-row accordion-trigger" data-id="${esc(w.id)}" aria-expanded="${opened}"><h3>${esc(w.title)}${(readings[w.id]||w.freeReading)?` <span class="fulltext-badge">全文読書可</span>`:""}</h3><span class="accordion-mark">${opened?"−":"＋"}</span></button>`:`<button class="record-row accordion-trigger" data-id="${esc(w.id)}" aria-expanded="${opened}"><div class="date-col"><span>初出</span><b>${esc(w.firstPublication)}</b><small>執筆 ${esc(w.composition)}</small></div><div><span class="tag archive-category category-literary">${esc(w.form)}</span><h3>${esc(w.title)}${(readings[w.id]||w.freeReading)?` <span class="fulltext-badge">全文読書可</span>`:""}</h3><div class="original">${esc(w.originalTitle)}</div><p>${esc(w.venue)}</p></div><span class="accordion-mark">${opened?"−":"＋"}</span></button>`;
 return head+(opened?`<article class="inline-work-detail">${workDetailMarkup(w)}</article>`:"");
}
function sortData(a){let mode=$("#sort").value;return [...a].sort((x,y)=>mode==="title"?x.originalTitle.localeCompare(y.originalTitle):mode==="composition"?x.composition.localeCompare(y.composition):mode==="inUniverse"?((x.inUniverseSort||99999999)-(y.inUniverseSort||99999999))||x.originalTitle.localeCompare(y.originalTitle):x.firstPublication.localeCompare(y.firstPublication));}
function render(){let featured=works.filter(w=>["The Call of Cthulhu","The Dunwich Horror","At the Mountains of Madness","The Shadow over Innsmouth"].includes(w.originalTitle));$("#featured").innerHTML=featured.map(card).join("");filter();}
function globalTextMatch(obj,q){return normalizeName(JSON.stringify(obj)).includes(q);}
function renderHomeSearchResults(q){
 const root=$("#homeSearchResults"),detailRoot=$("#homeSearchDetail");if(!root)return;
 if(!q){root.hidden=true;root.innerHTML="";detailRoot.hidden=true;detailRoot.innerHTML="";return;}
 const entityHits=entities.filter(x=>entityMatchScore(x,q)>0).sort((a,b)=>entityMatchScore(b,q)-entityMatchScore(a,q));
 const workHits=works.filter(w=>workMatchScore(w,q)>0).sort((a,b)=>workMatchScore(b,q)-workMatchScore(a,q));
 const bookHits=books.filter(b=>globalTextMatch(b,q));
 const timelineHits=timelineEvents.filter(e=>globalTextMatch(e,q));
 const mapHits=maps.filter(m=>globalTextMatch(m,q));
 const mediaHits=globalMediaItems.filter(m=>globalTextMatch({title:m.title,description:m.description,file_name:m.file_name,category:m.category,related_type:m.related_type,related_id:m.related_id,tags:m.tags},q));
 const section=(title,items,render)=>items.length?`<section class="home-search-section"><div class="home-search-heading">${title}<span>${items.length}件</span></div><div class="home-search-list">${items.map(render).join("")}</div></section>`:"";
 root.innerHTML=[
 section("固有名詞",entityHits,x=>`<button class="home-search-item" type="button" data-home-entity="${esc(x.id)}"><span class="tag archive-category ${categoryClass(x.category)}">${esc(x.category||"固有名詞")}</span><b>${esc(x.canonicalName||x.name)}</b><small>${esc(x.original||x.desc||"")}</small></button>`),
 section("作品",workHits,w=>`<button class="home-search-item" type="button" data-home-work="${esc(w.id)}"><span class="tag archive-category category-literary">${esc(w.form)}</span><b>${esc(w.title)}</b><small>${esc(w.originalTitle||"")}</small></button>`),
 section("追加資料",mediaHits,m=>`<button class="home-search-item home-media-search-item" type="button" data-home-media="${esc(m.id)}"><span class="media-added-label">追加資料</span><b>${esc(m.title||m.file_name||"資料")}</b><small>${esc([...(m.tags||[]),m.description].filter(Boolean).join(" ／ "))}</small></button>`),
 section("収録巻・出版情報",bookHits,b=>`<button class="home-search-item" type="button" data-home-books><b>${esc(b.volume||"収録巻")}</b><small>${esc([b.translator,b.isbn,...(b.contents||[])].filter(Boolean).join(" ／ "))}</small></button>`),
 section("年表",timelineHits,e=>`<button class="home-search-item" type="button" data-home-timeline><b>${esc(e.year||e.date||"年代不詳")}　${esc(e.title||e.event||e.name||"年表項目")}</b><small>${esc(e.description||e.note||e.detail||"")}</small></button>`),
 section("地図資料",mapHits,m=>`<button class="home-search-item" type="button" data-home-map="${esc(m.id)}"><b>${esc(m.title||"地図資料")}</b><small>${esc([m.kind,m.year,m.note].filter(Boolean).join(" ／ "))}</small></button>`)
 ].join("");
 root.hidden=!root.innerHTML;
 root.querySelectorAll("[data-home-entity]").forEach(b=>b.addEventListener("click",()=>{const x=entities.find(v=>String(v.id)===b.dataset.homeEntity);if(!x)return;detailRoot.innerHTML=homeEntityDetailMarkup(x);detailRoot.hidden=false;detailRoot.scrollIntoView({block:"nearest",behavior:"smooth"});}));
 root.querySelectorAll("[data-home-work]").forEach(b=>b.addEventListener("click",()=>{const w=works.find(v=>String(v.id)===b.dataset.homeWork);if(!w)return;detailRoot.innerHTML=`<article class="detail-card">${workDetailMarkup(w)}</article>`;detailRoot.hidden=false;detailRoot.scrollIntoView({block:"nearest",behavior:"smooth"});}));
 root.querySelectorAll("[data-home-media]").forEach(b=>b.addEventListener("click",()=>{const m=globalMediaItems.find(v=>String(v.id)===b.dataset.homeMedia);if(!m)return;const url=mediaPublicUrl(m.file_path),isImage=String(m.mime_type||"").startsWith("image/");detailRoot.innerHTML=`<article class="detail-card home-media-detail"><span class="media-added-label">追加資料</span><h2>${esc(m.title||m.file_name||"資料")}</h2><div class="entity-media-tags">${(m.tags||[]).map(t=>`<span class="tag archive-category ${categoryClass(t)}">${esc(t)}</span>`).join("")}</div>${isImage?`<a href="${esc(url)}" target="_blank" rel="noopener"><img class="home-media-full-image" src="${esc(url)}" alt="${esc(m.title||"追加資料")}"></a>`:`<a class="read-button" href="${esc(url)}" target="_blank" rel="noopener">資料を開く ↗</a>`}${m.description?`<p>${esc(m.description)}</p>`:""}</article>`;detailRoot.hidden=false;detailRoot.scrollIntoView({block:"nearest",behavior:"smooth"});}));
 root.querySelectorAll("[data-home-books]").forEach(b=>b.addEventListener("click",()=>{show("books");if($("#bookSearch")){$("#bookSearch").value=query;renderBooks();}}));
 root.querySelectorAll("[data-home-timeline]").forEach(b=>b.addEventListener("click",()=>show("timeline")));
 root.querySelectorAll("[data-home-map]").forEach(b=>b.addEventListener("click",()=>{const m=maps.find(v=>String(v.id)===b.dataset.homeMap);if(m?.entityId){const x=entities.find(v=>v.id===m.entityId);if(x){detailRoot.innerHTML=homeEntityDetailMarkup(x);detailRoot.hidden=false;}openMapGallery(m.entityId);openMap(m.id);}}));
}
function entityProfileMarkup(x){
 const fields=[['年齢',x.age||x.profile?.age],['性別',x.gender||x.profile?.gender],['身長',x.height||x.profile?.height],['誕生日',x.birthday||x.birthDate||x.profile?.birthday],['体格',x.build||x.physicalDescription||x.profile?.build],['服装',x.clothing||x.attire||x.profile?.clothing],['外見',x.appearance||x.profile?.appearance],['職業',x.occupation||x.profile?.occupation],['所属',x.affiliation||x.profile?.affiliation]] .filter(([,v])=>v!==undefined&&v!==null&&String(v).trim());
 return fields.length?`<dl class="entity-facts">${fields.map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>`:"";
}
function entityAliasesMarkup(x){const aliases=(x.aliasDetails||[]).map(a=>typeof a==='string'?a:a.value).filter(Boolean);const all=[...(x.aliases||[]),...aliases].filter(Boolean);const unique=[...new Set(all.map(v=>String(v).trim()).filter(v=>v&&v!==x.name&&v!==x.canonicalName))];return unique.length?`<section class="alias-section"><h3>別表記・読み方</h3><div class="alias-compact">${unique.map(v=>`<span>${esc(v)}</span>`).join("")}</div></section>`:"";}
function entityImages(x){const linked=globalMediaItems.filter(m=>m.related_type==="entity"&&String(m.related_id)===String(x.id)&&String(m.mime_type||"").startsWith("image/"));const primary=linked.find(m=>m.is_primary);const src=primary?mediaPublicUrl(primary.file_path):(x.image||"");return src?`<figure class="entity-visual"><img src="${esc(src)}" alt="${esc(primary?.title||x.name)}" loading="lazy"></figure>`:"";}
function entityImageControls(x){return `<div class="entity-image-tools"><button type="button" class="entity-image-action" data-entity-image="${esc(x.id)}">${(x.image||globalMediaItems.some(m=>m.related_type==="entity"&&String(m.related_id)===String(x.id)&&String(m.mime_type||"").startsWith("image/")))?"メイン画像を差し替え":"メイン画像を設定"}</button></div>`;}
function entityLoreMarkup(x){
 const lore=x.lore||{};
 const personal=/人物|種族|生物|神格|存在/.test(x.type||"");
 const physical=lore.physical||"不明瞭。",role=lore.role||"不明瞭。",depiction=lore.depiction||"不明瞭。";
 const source=lore.source?'<div class="entity-lore-source"><a href="'+esc(lore.source)+'" target="_blank" rel="noopener">原作本文 ↗</a></div>':'';
 return '<details class="entity-lore"><summary>原作の描写</summary><dl class="entity-lore-list"><div><dt>'+(personal?'身体の特徴':'特徴')+'</dt><dd>'+esc(physical)+'</dd></div><div><dt>立ち位置</dt><dd>'+esc(role)+'</dd></div><div><dt>登場のしかた</dt><dd>'+esc(depiction)+'</dd></div></dl>'+source+'</details>';
}
function homeEntityDetailMarkup(x){
 return `<article class="detail-card entity-detail-card"><span class="tag archive-category ${categoryClass(x.category)}">${esc(x.category||"固有名詞")}</span><h2>${esc(x.canonicalName||x.name)}</h2>${entityAliasesMarkup(x)}${x.desc?`<section class="synopsis"><p>${linkifyText(x.desc)}</p></section>`:""}${entityLoreMarkup(x)}${entityProfileMarkup(x)}<section class="entity-image-section">${entityImages(x)}${entityImageControls(x)}</section><h3>登場する作品</h3><div class="entity-work-list">${(x.works||[]).map(t=>{const w=resolveBookWork(t);return w?`<button class="entity-work-link" type="button" data-home-work="${esc(w.id)}"><span class="entity-work-title">${esc(w.title)}</span><span class="entity-work-original">${esc(w.originalTitle)}</span></button>`:`<span class="keyword">${esc(t)}</span>`}).join("")}</div></article>`;
}

function mediaPublicUrl(path){if(!path)return "";return `https://hnrfqpvkyqebgkjikxym.supabase.co/storage/v1/object/public/archive-media/${String(path).split("/").map(encodeURIComponent).join("/")}`;}
function renderEntityMedia(){
 const root=$("#entityMediaList");if(!root)return;
 const q=normalizeName($("#entitySearch")?.value||"");const cat=$("#entityCategory")?.value||"all";
 const list=globalMediaItems.filter(m=>!m.is_primary&&(cat==="all"||!(m.tags||[]).length||(m.tags||[]).includes(cat))&&(!q||globalTextMatch({title:m.title,description:m.description,file_name:m.file_name,tags:m.tags},q)));
 root.innerHTML=list.length?`<h3 class="entity-media-heading">追加資料 <span>${list.length}件</span></h3><div class="entity-media-grid">${list.map(m=>{const url=mediaPublicUrl(m.file_path);const isImage=String(m.mime_type||"").startsWith("image/");const preview=isImage?`<a class="entity-media-image-link" href="${esc(url)}" target="_blank" rel="noopener" aria-label="${esc(m.title||"追加資料")}の画像全体を開く"><img src="${esc(url)}" alt="${esc(m.title||m.file_name||"追加資料")}" loading="lazy"></a>`:`<a class="entity-media-file" href="${esc(url)}" target="_blank" rel="noopener">${String(m.mime_type||"").includes("pdf")?"PDFを開く":"資料を開く"} ↗</a>`;return `<article class="entity-media-card"><span class="media-added-label">追加資料</span>${preview}<div class="entity-media-body"><h4>${esc(m.title||m.file_name||"資料")}</h4><div class="entity-media-tags">${(m.tags||[]).map(t=>`<span class="tag archive-category ${categoryClass(t)}">${esc(t)}</span>`).join("")}</div>${m.description?`<p>${esc(m.description)}</p>`:""}</div></article>`;}).join("")}</div>`:"";
}
window.addEventListener("mythos-media-index-updated",e=>{globalMediaItems=Array.isArray(e.detail)?e.detail:[];renderEntityMedia();if(query)renderHomeSearchResults(normalizeName(query));});
function filter(){
 const q=normalizeName(query);
 // 作品書誌は作品データだけを表示し、ホーム検索の結果を混在させない。
 const list=sortData(works.filter(w=>formFilter==="all"||w.form===formFilter));
 $("#count").textContent=`${list.length} / ${works.length} 件`;
 $("#catalogue").innerHTML=list.map(row).join("")||"<p class='empty-state'>作品がありません。</p>";
 renderHomeSearchResults(q);
}
function matchScore(names,q){
 if(!q)return 0;
 const vals=(names||[]).filter(Boolean).map(normalizeName);
 if(vals.some(v=>v===q))return 1000;
 if(vals.some(v=>v.startsWith(q)))return 700;
 if(vals.some(v=>v.includes(q)))return 500;
 return 0;
}
function entityMatchScore(x,q){
 const names=entityNames(x);
 const nameScore=matchScore(names,q);
 if(nameScore)return nameScore;
 const detail=normalizeName([x.type,x.desc,...(x.works||[])].join(" "));
 return detail.includes(q)?100:0;
}
function entityMatchLabel(x,q){const score=matchScore(entityNames(x),q);return score===1000?`検索語「${esc(query)}」と名称が完全一致しています`:score>=700?`検索語「${esc(query)}」で始まる名称です`:score>=500?`別名・表記の一部が一致しています`:`説明・関連作品に検索語が含まれています`;}
function workMatchScore(w,q){
 if(!q)return 0;
 const titleScore=matchScore([w.title],q);
 if(titleScore)return titleScore+100;
 const aliasScore=matchScore(w.titleAliases||[],q);
 if(aliasScore)return aliasScore+70;
 const originalScore=matchScore([w.originalTitle],q);
 if(originalScore)return originalScore+50;
 const other=normalizeName([w.composition,w.firstPublication,w.venue,w.summary,...(w.keywords||[])].join(" "));
 return other.includes(q)?80:0;
}
function normalizeName(s){return String(s||"").normalize("NFKC").toLocaleLowerCase().replace(/[\s・･＝=‐‑‒–—ー’'"「」『』]/g,"");}
function entityNames(x){return [x.name,x.canonicalName,x.original,...(x.aliases||[]),...(x.aliasDetails||[]).map(a=>a.value)].filter(Boolean);}
function findEntityForKeyword(k){const needle=normalizeName(k);return entities.find(x=>entityNames(x).some(a=>normalizeName(a)===needle));}
function keywordEntity(k){return findEntityForKeyword(k);}
function keywordCategoryClass(category){return categoryClass(category);}
function keywordMarkup(k){const x=keywordEntity(k);if(!x)return `<span class="keyword category-neutral">${esc(k)}</span>`;return `<button class="keyword keyword-link archive-category ${keywordCategoryClass(x.category)}" data-entity="${esc(x.id)}" title="${esc(x.name)}の詳細を開く">${esc(x.name)} ↗</button>`;}
function keywordGroupsMarkup(keywords){
 const groups=new Map();
 for(const k of keywords||[]){const x=keywordEntity(k);const label=x?.category||"その他";if(!groups.has(label))groups.set(label,[]);const key=x?`entity:${x.id}`:`text:${normalizeName(k)}`;if(!groups.get(label).some(v=>v.key===key))groups.get(label).push({key,html:keywordMarkup(k)});}
 const order=["人物","人物・一族","神格・存在","種族・生物","地名","異界・領域","建造物","書物・文献","遺物・象徴","組織・信仰","言語・概念","その他"];
 return [...groups.entries()].sort((a,b)=>{const ai=order.indexOf(a[0]),bi=order.indexOf(b[0]);return (ai<0?99:ai)-(bi<0?99:bi)||a[0].localeCompare(b[0],"ja")}).map(([category,items])=>`<div class="keyword-category-group"><h4 class="keyword-category-heading ${categoryClass(category)}">${esc(category)}</h4><div class="keyword-list">${items.map(v=>v.html).join("")}</div></div>`).join("");
}
function linkifyText(value){
 const raw=String(value??"");
 const names=[];
 for(const x of entities){for(const n of entityNames(x)){if(n&&String(n).length>=2)names.push({name:String(n),id:x.id,title:x.name});}}
 const unique=[...new Map(names.map(x=>[x.name.normalize("NFKC").toLowerCase(),x])).values()].sort((a,b)=>b.name.length-a.name.length);
 if(!unique.length)return esc(raw);
 const re=new RegExp(unique.map(x=>x.name.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")).join("|"),"giu");
 let out="",last=0,m;
 while((m=re.exec(raw))!==null){out+=esc(raw.slice(last,m.index));const hit=unique.find(x=>x.name.toLocaleLowerCase()===m[0].toLocaleLowerCase());out+=hit?`<button type="button" class="inline-keyword" data-entity="${esc(hit.id)}" title="${esc(hit.title)}の辞典項目を開く">${esc(m[0])}</button>`:esc(m[0]);last=m.index+m[0].length;}
 return out+esc(raw.slice(last));
}
function workDetailMarkup(w){return `<div class="detail-heading"><span class="tag archive-category category-literary">${esc(w.form)}</span><h2>${esc(w.title)}</h2><div class="original large">${esc(w.originalTitle)}</div></div>${(w.titleAliases||[]).length?`<div class="title-aliases"><b>別題・異表記：</b>${(w.titleAliases||[]).map(a=>`<span>${esc(a)}</span>`).join("、")}</div>`:""}${w.inUniverseDate?`<div class="in-universe-date"><b>作中時間：</b>${esc(w.inUniverseDate)}</div>`:""}<section class="synopsis"><h3>あらすじ・作品概要</h3><p>${linkifyText(w.summary)}</p>${readings[w.id]?`<button class="read-button archive-reading-button" data-read-id="${esc(w.id)}">全文を読む →</button>`:""}${w.freeReading?`<a class="read-button synopsis-reading" href="${esc(w.freeReading.url)}" target="_blank" rel="noopener">全文を読む →</a><span class="reading-meta">青空文庫 ／ 翻訳：${esc(w.freeReading.translator)}　<a href="${esc(w.freeReading.catalog)}" target="_blank" rel="noopener">書誌情報 ↗</a></span>`:""}${originalTexts[w.id]?`<div class="original-reading-block"><button class="read-button original-reading-button" data-original-read-id="${esc(w.id)}">原文を読む（English） →</button><span class="reading-meta">英語原文をアプリ内で表示します。オフラインでも読めます。</span></div>`:""}</section>${bookBadgesForWork(w)}${(w.keywords||[]).length?`<section class="keyword-section"><h3>関連する人物・固有名詞</h3>${keywordGroupsMarkup(w.keywords)}</section>`:""}<div class="detail-meta compact-detail-meta"><div><span>執筆時期</span><b>${esc(w.composition)}</b></div><div><span>初出</span><b>${esc(w.firstPublication)}</b></div><div><span>掲載誌・刊行物</span><b>${esc(w.venue)}</b></div><div><span>形式</span><b>${esc(w.form)}</b></div></div>`;}
function detail(id){if(view!=="works")show("works");if(openWorkId===id){openWorkId=null;}else{openWorkId=id;}filter();/* 展開時にスクロール位置を動かさず、＋／−ボタンを含む一覧位置を保つ */}
function openReading(id){const r=readings[id];if(!r)return;if(view!=="reader")viewHistory.push(captureView());activeReadingId=id;activeReaderKind="translation";lastView=view;document.querySelectorAll(".view").forEach(x=>x.hidden=true);$("#readerView").hidden=false;document.querySelectorAll(".nav").forEach(x=>x.classList.remove("active"));$("#readerContent").innerHTML=`<header class="reader-heading"><span class="tag">${esc(r.status)}</span><h1>${esc(r.title)}</h1><div class="original large">${esc(r.originalTitle)}</div><p class="reader-credit">翻訳：${esc(r.translator)}</p></header><div class="reader-body">${r.paragraphs.map(p=>`<p>${linkifyText(p)}</p>`).join("")}</div>${r.notes?.length?`<aside class="reader-notes"><h2>訳注</h2><ol>${r.notes.map(n=>`<li>${esc(n)}</li>`).join("")}</ol></aside>`:""}<footer class="reader-source">底本：<a href="${esc(r.sourceUrl)}" target="_blank" rel="noopener">${esc(r.source)} ↗</a><br>本訳は原文からの独自試訳です。既刊翻訳は使用していません。</footer>`;window.scrollTo(0,0);view="reader";updateGlobalBack();}
function openOriginalReading(id){const r=originalTexts[id];if(!r)return;if(view!=="reader")viewHistory.push(captureView());activeReadingId=id;activeReaderKind="original";lastView=view;document.querySelectorAll(".view").forEach(x=>x.hidden=true);$("#readerView").hidden=false;document.querySelectorAll(".nav").forEach(x=>x.classList.remove("active"));$("#readerContent").innerHTML=`<button type="button" class="reader-back-button" data-reader-back>← 作品詳細へ戻る</button><header class="reader-heading"><span class="tag">${esc(r.status)}</span><h1>${esc(r.title)}</h1><div class="original large">${esc(r.originalTitle)}</div><p class="reader-credit">Original text · English</p></header><div class="reader-body original-reader-body">${r.paragraphs.map(p=>`<p>${esc(p)}</p>`).join("")}</div><footer class="reader-source">出典：<a href="${esc(r.sourceUrl)}" target="_blank" rel="noopener">${esc(r.source)} ↗</a><br><a href="${esc(r.textUrl)}" target="_blank" rel="noopener">原文データの公開ページ ↗</a><br>本文は公開元の電子テキストをもとに収録しています。</footer><button type="button" class="reader-back-button reader-back-bottom" data-reader-back>↑ 作品詳細へ戻る</button>`;window.scrollTo(0,0);view="reader";updateGlobalBack();}
const bookTitleAliases={
 "インスマウスの影":"インスマスの影",
 "壁のなかの鼠":"壁の中の鼠",
 "死体安置所にて":"地下納骨所にて",
 "闇に蠢くもの":"闇をさまようもの",
 "無名都市":"名状しがたき都",
 "ナイアルラトホテップ":"ナイアーラトテップ",
 "魔犬":"猟犬",
 "魔宴":"祝祭",
 "ダニッチの怪":"ダンウィッチの怪",
 "蕃神":"他の神々",
 "名状しがたいもの":"名状しがたきもの",
 "サルナスの滅亡":"サーナスの滅亡",
 "北極星":"極星",
 "月の湿原":"月の沼",
 "夜の海":"すべての海が"
};
function workTitleNames(w){return [w.title,w.originalTitle,...(w.titleAliases||[])].filter(Boolean);}
function resolveBookWork(title){
 const needle=normalizeName(title);
 return works.find(w=>workTitleNames(w).some(name=>normalizeName(name)===needle)) ||
        works.find(w=>workTitleNames(w).some(name=>normalizeName(name).includes(needle)||needle.includes(normalizeName(name)))) || null;
}
function openWorkFromBook(id){
 const w=works.find(item=>item.id===id);if(!w)return;
 viewHistory.push(captureView());
 query="";if($("#search"))$("#search").value="";
 formFilter="all";if($("#form"))$("#form").value="all";
 openWorkId=w.id;
 show("works",{skipHistory:true});
 filter();updateGlobalBack();
 requestAnimationFrame(()=>requestAnimationFrame(()=>{
  const target=[...document.querySelectorAll("#catalogue [data-id]")].find(el=>el.dataset.id===w.id);
  if(target){target.scrollIntoView({behavior:"smooth",block:"start"});target.focus?.({preventScroll:true});}
 }));
}
function bookContentItem(title){
 const w=resolveBookWork(title);
 return `<li>${w?`<button type="button" class="book-work-link" data-book-work-id="${esc(w.id)}" aria-label="${esc(title)}の作品詳細を開く">${esc(title)} ↗</button>`:`<span class="book-work-unlinked" title="作品書誌に対応する詳細データがありません">${esc(title)}</span>`}</li>`;
}
function renderBooks(){
 const q=normalizeName($("#bookSearch")?.value||"");
 const list=books.filter(b=>normalizeName([b.volume,b.translator,b.isbn,...b.contents,...b.contents.map(t=>{const w=resolveBookWork(t);return w?workTitleNames(w):[]}).flat(),...(b.appendices||[])].join(" ")).includes(q));
 const compact=isCompact("books");
 $("#bookCount").textContent=`${list.length} / ${books.length}冊`;
 $("#bookList").innerHTML=list.map(b=>{
  const heading=`<span class="tag archive-category category-book">${esc(b.imprint)}</span><strong>${esc(b.series)} ${esc(b.volume)}</strong>`;
  const details=`<div class="book-expanded"><section class="book-primary-contents"><h4>収録作品（${(b.contents||[]).length}作品）</h4><ol class="book-contents">${(b.contents||[]).map(bookContentItem).join("")}</ol></section>${b.appendices?.length?`<div class="book-appendices"><b>資料・付録</b><ul>${b.appendices.map(t=>{const m=t.match(/^初期作品（(.+)）$/);if(m)return m[1].split(/[／/]/).map(x=>x.trim()).map(bookContentItem).join("");return `<li>${esc(t)}</li>`}).join("")}</ul></div>`:""}<section class="book-bibliography-section"><h4>書誌情報・補足情報</h4><dl class="book-bibliography"><div><dt>訳者</dt><dd>${esc(b.translator||"未登録")}</dd></div><div><dt>巻番号</dt><dd>${esc(b.label||b.volume||"")}</dd></div><div><dt>出版社</dt><dd>${esc(b.publisher||b.imprint||"")}</dd></div><div><dt>ISBN</dt><dd>${esc(b.isbn||"未登録")}</dd></div><div><dt>初版</dt><dd>${esc(b.firstPublication||"未登録")}</dd></div><div><dt>シリーズ</dt><dd>${esc(b.series||"")} ${esc(b.volume||"")}</dd></div></dl><div class="book-card-foot"><span>${esc(b.status||"")}</span><a href="${esc(b.url)}" target="_blank" rel="noopener">出版社の書籍情報 ↗</a></div>${b.source?`<p class="book-source-note">${esc(b.source)}</p>`:""}</section></div>`;
  if(compact)return `<details class="book-card book-accordion compact-book-card"><summary><span>${heading}</span><span class="book-volume-mark" aria-hidden="true"></span></summary>${details}</details>`;
  return `<article class="book-card"><div class="book-card-heading">${heading}</div>${details}</article>`;
 }).join("")||"<p class='muted'>該当する巻はありません。</p>";
}

$("#bookSearch")?.addEventListener("input",renderBooks);
function bookBadgesForWork(w){const matches=books.filter(b=>b.contents.some(t=>resolveBookWork(t)?.id===w.id));if(!matches.length)return "";return `<section class="work-volume-links"><h3>創元推理文庫での収録</h3>${matches.map(b=>`<button class="keyword keyword-link" data-go="books">${esc(b.series)} ${esc(b.volume)} ↗</button>`).join(" ")}</section>`;}
function populateTimelinePeriods(){
 const sel=$("#timelinePeriod");if(!sel)return;
 const decades=[...new Set(timelineEvents.map(e=>Math.floor((Number(e.year)||0)/10)*10).filter(Boolean))].sort((a,b)=>a-b);
 const current=sel.value||"all";
 sel.innerHTML='<option value="all">すべての年代</option>'+decades.map(d=>`<option value="${d}">${d}年代</option>`).join("");
 sel.value=decades.includes(Number(current))?current:"all";
}
function uniqueTimelineEvents(events){
 const seen=new Set();
 return events.filter(e=>{
  const norm=s=>String(s||"").normalize("NFKC").toLocaleLowerCase("ja").replace(/[\s　]+/g,"").trim();
  const key=[norm(e.track),norm(e.work),norm(e.date),norm(e.title)].join("|");
  if(seen.has(key))return false;
  seen.add(key);return true;
 });
}
function renderTimeline(){
 const track=$("#timelineTrack")?.value||"all";const period=$("#timelinePeriod")?.value||"all";
 const list=uniqueTimelineEvents(timelineEvents).filter(e=>(track==="all"||e.track===track)&&(period==="all"||String(Math.floor(Number(e.year)/10)*10)===period)).sort((a,b)=>(Number(a.sort)||99999999)-(Number(b.sort)||99999999)||String(a.date||"").localeCompare(String(b.date||""),"ja")||String(a.title||"").localeCompare(String(b.title||""),"ja"));
 $("#timelineCount").textContent=`${list.length}件`;
 const legend=document.getElementById("timelineLegend");if(legend)legend.innerHTML=[ ["fiction","作品内時間・人物の生涯"],["science","科学史・技術史"],["history","現実の歴史・社会"],["literary","作品書誌"] ].map(([k,n])=>`<span class="timeline-legend-item ${k}"><i></i>${n}</span>`).join("");
 const groups=[...new Set(list.map(e=>e.year))].sort((a,b)=>Number(a)-Number(b));
 $("#timelineList").innerHTML=groups.map(y=>`<section class="timeline-year"><div class="timeline-year-label">${esc(y)}</div><div class="timeline-events">${list.filter(e=>e.year===y).map(e=>{const w=e.work?works.find(w=>w.originalTitle===e.work):null;return isCompact("timeline")?`<article class="timeline-event compact-event ${e.track}"><time>${esc(e.date)}</time><h4>${esc(e.title)}</h4></article>`:`<article class="timeline-event ${e.track}"><div class="timeline-event-head"><span class="timeline-kind">${e.track==="fiction"?"作品内時間・人物の生涯":e.track==="science"?"科学史・技術史":e.track==="literary"?"作品書誌":"現実の歴史・社会"}</span><time>${esc(e.date)}</time></div><h4>${esc(e.title)}</h4>${e.description?`<p>${linkifyText(e.description)}</p>`:""}<div class="timeline-event-foot"><span>${esc(e.precision||"")}</span>${w?`<button class="keyword keyword-link" data-id="${esc(w.id)}">関連作品：${esc(w.title)} ↗</button>`:""}<a href="${esc(e.source)}" target="_blank" rel="noopener">出典 ↗</a></div></article>`}).join("")}</div></section>`).join("")||"<p class='muted'>該当する出来事はありません。</p>";
}
$("#timelineTrack").addEventListener("change",renderTimeline);$("#timelinePeriod").addEventListener("change",renderTimeline);
let entityGroup="all";
function inEntityGroup(x,g){
 const c=String(x.category||"");
 if(g==="all")return true;
 if(g==="people")return c==="人物";
 if(g==="beings")return c==="神格・存在"||c==="種族・生物";
 if(g==="places")return c==="地名"||c==="建造物";
 if(g==="books")return c==="書物・文献";
 if(g==="artifacts")return c==="遺物・象徴";
 if(g==="organizations")return c==="組織・信仰";
 return true;
}
function openEntityGroup(group){entityGroup=group||"all";$("#entitySearch").value="";$("#entityCategory").value="all";show("entities");renderEntities();}
function categoryClass(category){
 const map={"人物":"category-person","神格・存在":"category-being","種族・生物":"category-species","地名":"category-place","建造物":"category-building","書物・文献":"category-book","遺物・象徴":"category-artifact","組織・信仰":"category-organization","短編":"category-literary","掌編":"category-literary","中編":"category-literary","長編":"category-literary","散文詩":"category-literary","連作短編":"category-literary"};
 return map[String(category||"")]||"category-neutral";
}
function entityCardMarkup(x,compact){
 const name=x.canonicalName||x.name;
 const category=`<span class="tag archive-category ${categoryClass(x.category)}">${esc(x.category||"固有名詞")}</span>`;
 const original=`<div class="original">${esc(x.original||"")}</div>`;
 const description=String(x.desc||"");
 const excerpt=`<p>${esc(description.slice(0,92))}${description.length>92?"…":""}</p>`;
 const meta=`<span class="meta">関連作品 ${(x.works||[]).length}件</span>`;
 if(compact)return `<article class="entity-card-wrap"><details class="entity-accordion"><summary><h3>${esc(name)}</h3><span class="entity-accordion-mark" aria-hidden="true"></span></summary><div class="entity-accordion-body">${category}${original}${excerpt}${meta}<button type="button" class="entity-expand-detail" data-entity="${esc(x.id)}">詳細を見る ↗</button></div></details></article>`;
 return `<article class="entity-card-wrap"><button class="entity-card" data-entity="${esc(x.id)}">${category}<h3>${esc(name)}</h3>${original}${excerpt}${meta}</button></article>`;
}
function renderEntities(){
 const q=normalizeName($("#entitySearch")?.value||"");const cat=$("#entityCategory")?.value||"all";
 const list=entities.filter(x=>(cat==="all"||String(x.category||"")===cat)&&inEntityGroup(x,entityGroup)&&(!q||entityMatchScore(x,q)>0));
 if(q)list.sort((a,b)=>entityMatchScore(b,q)-entityMatchScore(a,q)||String(a.name).localeCompare(String(b.name),"ja"));
 $("#entityCount").textContent=`${list.length} 件${entityGroup!=="all"?"（カテゴリー絞り込み）":" / "+entities.length+" 件"}`;
 $("#entityList").innerHTML=list.map(x=>entityCardMarkup(x,isCompact("entities"))).join("")||"<p class='empty-state'>該当する項目はありません。検索語や分類を変えてください。</p>";
 renderEntityMedia();
}

function openWorkFromEntity(id){
 const w=works.find(item=>item.id===id);if(!w)return;
 // 作品詳細から戻る先は、辞典詳細ではなく作品書誌一覧にする。
 // 戻る操作で作品名の検索を解除し、作品一覧全体を表示する。
 viewHistory=[];
 query=w.title;formFilter="all";openWorkId=w.id;
 if($("#search"))$("#search").value=w.title;
 if($("#form"))$("#form").value="all";
 show("works",{skipHistory:true});
 filter();updateGlobalBack();
 requestAnimationFrame(()=>requestAnimationFrame(()=>{
  const target=[...document.querySelectorAll("#catalogue [data-id]")].find(el=>el.dataset.id===w.id);
  if(target){target.scrollIntoView({behavior:"smooth",block:"start"});target.focus({preventScroll:true});}
 }));
}

function entityDetail(id){
 const x=entities.find(e=>e.id===id);if(!x)return;
 const aliases=entityAliasesMarkup(x);
 $("#entityDetail").innerHTML=`<article class="detail-card entity-detail-card"><span class="tag archive-category ${categoryClass(x.category)}">${esc(x.category||"固有名詞")}</span><h2>${esc(x.canonicalName||x.name)}</h2>${aliases}${x.desc?`<section class="synopsis"><p>${linkifyText(x.desc)}</p></section>`:""}${entityLoreMarkup(x)}${entityProfileMarkup(x)}<section class="entity-image-section">${entityImages(x)}${entityImageControls(x)}</section>${maps.some(m=>m.entityId===x.id)?`<section class="map-entry"><h3>地図資料</h3><button type="button" class="map-open-button" data-open-maps="${esc(x.id)}">地図資料を見る（${maps.filter(m=>m.entityId===x.id).length}件）</button></section>`:""}<h3>登場する作品</h3><div class="entity-work-list">${(x.works||[]).map(t=>{const w=resolveBookWork(t);return w?`<button class="entity-work-link" type="button" data-work-id="${esc(w.id)}"><span class="entity-work-title">${esc(w.title)}</span><span class="entity-work-original">${esc(w.originalTitle)}</span></button>`:`<span class="keyword">${esc(t)}</span>`}).join("")}</div></article>`;
 show("entityDetail");
}

let activeMapEntity=null,activeMapId=null,mapScale=1,mapX=0,mapY=0,mapDrag=null,mapPointers=new Map(),mapPinchDistance=0,mapPinchScale=1;
function openMapGallery(entityId){
 const entity=entities.find(e=>e.id===entityId);const list=maps.filter(m=>m.entityId===entityId);if(!entity||!list.length)return;
 activeMapEntity=entityId;activeMapId=null;
 const modal=$("#mapModal");modal.hidden=false;document.body.classList.add("map-modal-open");
 $("#mapModalTitle").textContent=`${entity.name} — 地図資料`;
 $("#mapGallery").hidden=false;$("#mapViewer").hidden=true;
 $("#mapGallery").innerHTML=list.map(m=>`<button class="map-card" type="button" data-map-id="${esc(m.id)}"><span class="map-card-kind">${esc(m.kind)}</span><b>${esc(m.title)}</b><small>${esc(m.year||"")}</small><span>${esc(m.note||"")}</span><em>${m.mode==="link"?"資料を別画面で開く ↗":"地図を開く ↗"}</em></button>`).join("");
}
function closeMapGallery(){const modal=$("#mapModal");modal.hidden=true;document.body.classList.remove("map-modal-open");activeMapId=null;}
function openMap(mapId){const m=maps.find(x=>x.id===mapId);if(!m)return;activeMapId=mapId;mapScale=1;mapX=0;mapY=0;
 $("#mapGallery").hidden=true;$("#mapViewer").hidden=false;$("#mapViewerTitle").textContent=m.title;$("#mapViewerKind").textContent=m.kind;
 const stage=$("#mapStage");stage.innerHTML=m.mode==="frame"?`<iframe class="map-frame" src="${esc(m.frame)}" title="${esc(m.title)}" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>`:m.mode==="link"?`<div class="map-external-notice"><p>${esc(m.externalNote||"公式配布ページで資料を確認できます。")}</p><a class="read-button" href="${esc(m.url)}" target="_blank" rel="noopener">資料を別画面で開く ↗</a></div>`:`<img class="map-zoom-image" src="${esc(m.image)}" alt="${esc(m.title)}" draggable="false">`;
 $(".map-zoom-tools").hidden=m.mode==="link";
 $("#mapViewerNote").textContent=m.note||"";$("#mapViewerCredit").textContent=m.credit||"";$("#mapSourceLink").href=m.source;$("#mapSourceLink").hidden=!m.source;
 updateMapTransform();
}
function updateMapTransform(){const img=$("#mapStage .map-zoom-image");if(img)img.style.transform=`translate(${mapX}px,${mapY}px) scale(${mapScale})`;$("#mapZoomValue").textContent=`${Math.round(mapScale*100)}%`;}
function changeMapZoom(delta){mapScale=Math.max(.5,Math.min(5,mapScale+delta));updateMapTransform();}
$("#mapClose").addEventListener("click",closeMapGallery);
$("#mapGalleryBack").addEventListener("click",()=>{activeMapId=null;$("#mapViewer").hidden=true;$("#mapGallery").hidden=false;});
$("#mapZoomIn").addEventListener("click",()=>changeMapZoom(.25));$("#mapZoomOut").addEventListener("click",()=>changeMapZoom(-.25));
$("#mapZoomReset").addEventListener("click",()=>{mapScale=1;mapX=0;mapY=0;updateMapTransform();});
document.addEventListener("click",e=>{const b=e.target.closest("[data-open-maps]");if(b)openMapGallery(b.dataset.openMaps);const m=e.target.closest("[data-map-id]");if(m)openMap(m.dataset.mapId);});
const mapStage=$("#mapStage");mapStage.addEventListener("wheel",e=>{if(!$("#mapViewer").hidden&&$("#mapStage .map-zoom-image")){e.preventDefault();changeMapZoom(e.deltaY<0?.15:-.15);}},{passive:false});
mapStage.addEventListener("pointerdown",e=>{if(!e.target.matches(".map-zoom-image"))return;mapPointers.set(e.pointerId,{x:e.clientX,y:e.clientY});mapStage.setPointerCapture(e.pointerId);if(mapPointers.size===1)mapDrag={x:e.clientX-mapX,y:e.clientY-mapY};if(mapPointers.size===2){const pts=[...mapPointers.values()];mapPinchDistance=Math.hypot(pts[0].x-pts[1].x,pts[0].y-pts[1].y);mapPinchScale=mapScale;mapDrag=null;}});
mapStage.addEventListener("pointermove",e=>{if(!mapPointers.has(e.pointerId))return;mapPointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(mapPointers.size>=2){const pts=[...mapPointers.values()].slice(0,2);const dist=Math.hypot(pts[0].x-pts[1].x,pts[0].y-pts[1].y);if(mapPinchDistance>0){mapScale=Math.max(.5,Math.min(5,mapPinchScale*dist/mapPinchDistance));updateMapTransform();}}else if(mapDrag){mapX=e.clientX-mapDrag.x;mapY=e.clientY-mapDrag.y;updateMapTransform();}});
function endMapPointer(e){mapPointers.delete(e.pointerId);if(mapPointers.size<2)mapPinchDistance=0;if(mapPointers.size===1){const p=[...mapPointers.values()][0];mapDrag={x:p.x-mapX,y:p.y-mapY};}else mapDrag=null;}
mapStage.addEventListener("pointerup",endMapPointer);mapStage.addEventListener("pointercancel",endMapPointer);
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!$("#mapModal").hidden)closeMapGallery();});
$("#entitySearch").addEventListener("input",renderEntities);
$("#entityCategory").addEventListener("change",renderEntities);


const ENTITY_MEDIA_CONFIG={url:"https://hnrfqpvkyqebgkjikxym.supabase.co",key:"sb_publishable_VS7LFrcTQBIee_5KsbrDxQ_ArEmQ7je",fn:"archive-media"};
let pendingEntityImageId=null;
async function entityMediaInvoke(action,payload={}){const token=localStorage.getItem("mythos-archive-editor-session")||sessionStorage.getItem("mythos-archive-editor-session")||"";const r=await fetch(`${ENTITY_MEDIA_CONFIG.url}/functions/v1/${ENTITY_MEDIA_CONFIG.fn}`,{method:"POST",headers:{"Content-Type":"application/json","apikey":ENTITY_MEDIA_CONFIG.key,"Authorization":`Bearer ${ENTITY_MEDIA_CONFIG.key}`},body:JSON.stringify({action,token,...payload})});const d=await r.json().catch(()=>({error:"応答を読み取れません。"}));if(!r.ok)throw new Error(d.error||"処理に失敗しました。");return d;}
function openEntityImageEditor(id){
 pendingEntityImageId=id;
 let panel=document.getElementById("entityImageEditor");
 if(!panel){
  panel=document.createElement("section");panel.id="entityImageEditor";panel.className="entity-image-editor";
  panel.innerHTML=`<div class="entity-image-editor-head"><b>メイン画像の差し替え</b><button type="button" id="entityImageEditorClose">戻る</button></div><p id="entityImageAuthHint">4桁の編集用パスワードを入力してください。</p><div id="entityImageLoginRow"><label for="entityImagePin">4桁のパスワード</label><input id="entityImagePin" type="password" autocomplete="one-time-code" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" minlength="4" placeholder="0000"><button type="button" id="entityImageLogin">認証して編集する</button></div><form id="entityImageForm" hidden><label>画像ファイル<input id="entityImageFile" type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" required></label><button type="submit" id="entityImageSubmit">メイン画像を差し替える</button></form><p id="entityImageStatus" aria-live="polite"></p>`;
  document.body.appendChild(panel);
  document.getElementById("entityImageEditorClose").onclick=()=>{pendingEntityImageId=null;panel.remove();};
  const pinInput=document.getElementById("entityImagePin");pinInput.addEventListener("input",()=>{pinInput.value=pinInput.value.replace(/\D/g,"").slice(0,4);});
  document.getElementById("entityImageLogin").onclick=async()=>{const pin=pinInput.value;const button=document.getElementById("entityImageLogin");const status=document.getElementById("entityImageStatus");if(!/^[0-9]{4}$/.test(pin)){status.textContent="4桁の数字を入力してください。";pinInput.focus();return;}button.disabled=true;status.textContent="認証しています…";try{const d=await entityMediaInvoke("login",{pin});localStorage.setItem("mythos-archive-editor-session",d.token);sessionStorage.setItem("mythos-archive-editor-session",d.token);document.getElementById("entityImageLoginRow").hidden=true;document.getElementById("entityImageForm").hidden=false;document.getElementById("entityImageAuthHint").textContent="認証しました。画像を選択して差し替えてください。";status.textContent="";document.getElementById("entityImageFile").focus();}catch(e){status.textContent=e.message||"パスワードが正しくありません。";pinInput.select();}finally{button.disabled=false;}};
  document.getElementById("entityImageForm").onsubmit=async e=>{
   e.preventDefault();const file=document.getElementById("entityImageFile").files[0];const status=document.getElementById("entityImageStatus");const button=document.getElementById("entityImageSubmit");if(!file){status.textContent="画像ファイルを選択してください。";return;}
   if(file.size>25*1024*1024){status.textContent="画像は25MB以下にしてください。";return;}
   if(!["image/jpeg","image/png","image/webp","image/gif","image/avif"].includes(file.type)){status.textContent="JPEG・PNG・WebP・GIF・AVIF形式の画像を選択してください。";return;}
   button.disabled=true;button.textContent="差し替え中…";status.textContent="画像をアップロードしています…";
   try{
    const base64=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(",")[1]);reader.onerror=()=>reject(new Error("画像ファイルを読み込めませんでした。"));reader.readAsDataURL(file);});
    const entity=entities.find(x=>String(x.id)===String(pendingEntityImageId));
    const metadata={title:entity?.canonicalName||entity?.name||"固有名詞メイン画像",description:"",tags:[entity?.category||"固有名詞"],related_type:"entity",related_id:String(pendingEntityImageId),is_primary:true};
    await entityMediaInvoke("replace-entity-image",{file:{name:file.name,type:file.type,size:file.size,base64},metadata});
    await refreshEntityMedia();renderEntities();
    if(view==="entityDetail")entityDetail(pendingEntityImageId);
    if(view==="home"&&query)renderHomeSearchResults(normalizeName(query));
    status.textContent="メイン画像を差し替えました。";
   }catch(err){
    const message=err.message||"画像の差し替えに失敗しました。";
    if(message.includes("編集セッション")||message.includes("401")){
     localStorage.removeItem("mythos-archive-editor-session");sessionStorage.removeItem("mythos-archive-editor-session");
     document.getElementById("entityImageForm").hidden=true;document.getElementById("entityImageLoginRow").hidden=false;
     document.getElementById("entityImageAuthHint").textContent="セッションが切れました。4桁のパスワードを再入力してください。";
    }
    status.textContent=message;
   }
   finally{button.disabled=false;button.textContent="メイン画像を差し替える";}
  };
 }
 panel.hidden=false;
 const token=localStorage.getItem("mythos-archive-editor-session")||sessionStorage.getItem("mythos-archive-editor-session");
 if(token){document.getElementById("entityImageLoginRow").hidden=true;document.getElementById("entityImageForm").hidden=false;document.getElementById("entityImageAuthHint").textContent="認証済みです。画像を選択して差し替えてください。";}else{document.getElementById("entityImageLoginRow").hidden=false;document.getElementById("entityImageForm").hidden=true;}
}
async function refreshEntityMedia(){try{const r=await fetch(`${ENTITY_MEDIA_CONFIG.url}/rest/v1/archive_media?select=id,title,description,file_name,file_path,mime_type,category,tags,related_type,related_id,is_primary,created_at&order=created_at.desc`,{headers:{apikey:ENTITY_MEDIA_CONFIG.key,Authorization:`Bearer ${ENTITY_MEDIA_CONFIG.key}`}});if(r.ok){globalMediaItems=await r.json();renderEntityMedia();}}catch(e){console.warn(e);}}
document.addEventListener("click",e=>{const b=e.target.closest("[data-entity-image]");if(b){e.preventDefault();openEntityImageEditor(b.dataset.entityImage);}});

document.addEventListener("click",e=>{const n=e.target.closest("[data-entity]");if(n)entityDetail(n.dataset.entity);});
document.addEventListener("click",e=>{const n=e.target.closest("#homeSearchDetail [data-home-work]");if(n){const w=works.find(v=>String(v.id)===n.dataset.homeWork);if(w){const panel=$("#homeSearchDetail");panel.innerHTML=`<article class="detail-card">${workDetailMarkup(w)}</article>`;panel.hidden=false;panel.scrollIntoView({block:"nearest",behavior:"smooth"});}}});
document.addEventListener("click",e=>{const n=e.target.closest("[data-work-id]");if(n){e.preventDefault();openWorkFromEntity(n.dataset.workId);}});
document.addEventListener("click",e=>{const n=e.target.closest("[data-read-id]");if(n){e.preventDefault();e.stopPropagation();openReading(n.dataset.readId);}});
document.addEventListener("click",e=>{const n=e.target.closest("[data-original-read-id]");if(n){e.preventDefault();e.stopPropagation();openOriginalReading(n.dataset.originalReadId);}});
document.addEventListener("click",e=>{if(e.target.closest("[data-reader-back]")){e.preventDefault();backToPrevious();}});

let lastNavTap={view:null,time:0};
document.addEventListener("click",e=>{let n=e.target.closest(".nav[data-view]");if(n){const v=n.dataset.view,now=Date.now(),same=lastNavTap.view===v&&now-lastNavTap.time<850;lastNavTap={view:v,time:now};if(same){viewHistory=[];restoringView=true;show(v,{skipHistory:true});requestAnimationFrame(()=>window.scrollTo({top:0,left:0,behavior:"smooth"}));restoringView=false;updateGlobalBack();n.classList.add("nav-reset-pulse");setTimeout(()=>n.classList.remove("nav-reset-pulse"),450);}else{show(v);if(view!==v)window.scrollTo(0,0);}return;}let anyView=e.target.closest("[data-view]");if(anyView){show(anyView.dataset.view);return;}let eg=e.target.closest("[data-entity-group]");if(eg)openEntityGroup(eg.dataset.entityGroup);let g=e.target.closest("[data-go]");if(g)show(g.dataset.go);let r=e.target.closest("[data-id]");if(r)detail(r.dataset.id);});
$("#sort").onchange=filter;$("#form").onchange=e=>{formFilter=e.target.value;filter();};$("#archiveSearchForm").addEventListener("submit",e=>{e.preventDefault();query=$("#search").value.trim();$("#homeSearchDetail").hidden=true;$("#homeSearchDetail").innerHTML="";filter();show("home");window.scrollTo(0,0);});document.addEventListener("keydown",e=>{if(e.key==="/"&&document.activeElement.tagName!=="INPUT"){e.preventDefault();$("#search").focus();}});
// 表示設定：端末内に保存
function applySiteTextScale(){
 const choice=localStorage.getItem("ma-text-size")||"small";
 const scale=choice==="large"?1.14:0.90;
 document.body.dataset.textSize=choice;
 document.documentElement.style.setProperty("--site-text-scale",String(scale));
 // 文字サイズを明示指定している要素も含め、ページ内の文字を一括調整
 document.querySelectorAll("body *").forEach(el=>{
  if(!el.dataset.baseFontSize){
   const style=getComputedStyle(el);
   const size=parseFloat(style.fontSize);
   const parent=el.parentElement;
   const parentSize=parent?parseFloat(getComputedStyle(parent).fontSize):NaN;
   if(parent&&parent.dataset.baseFontSize&&Math.abs(size-parentSize)<0.1){
    el.dataset.baseFontSize=parent.dataset.baseFontSize;
   }else if(Number.isFinite(size)&&size>0){
    el.dataset.baseFontSize=String(size);
   }
  }
  if(el.dataset.baseFontSize)el.style.fontSize=(Number(el.dataset.baseFontSize)*scale)+"px";
 });
}
function applySettings(){
 const text=localStorage.getItem("ma-text-size")||"small";
 const theme=localStorage.getItem("ma-theme")||"dark";
 const mood=localStorage.getItem("ma-mood")||"neutral";
 document.documentElement.dataset.theme=theme;
 document.documentElement.dataset.mood=mood;
 document.querySelectorAll("#textChoices [data-text]").forEach(b=>b.classList.toggle("selected",b.dataset.text===text));
 document.querySelectorAll("#themeChoices [data-theme]").forEach(b=>b.classList.toggle("selected",b.dataset.theme===theme));
 document.querySelectorAll("#moodChoices [data-mood]").forEach(b=>b.classList.toggle("selected",b.dataset.mood===mood));
 applySiteTextScale();
 filter();
}
$("#globalBack").onclick=()=>{if(["entityDetail","reader","detail"].includes(view)&&viewHistory.length)backToPrevious();else if(String(query||"").trim())returnToSearchBase();else backToPrevious();};
$("#settingsToggle").onclick=()=>{const panel=$("#settingsPanel");panel.hidden=!panel.hidden;$("#settingsToggle").setAttribute("aria-expanded",String(!panel.hidden));};
$("#settingsClose").onclick=()=>{$("#settingsPanel").hidden=true;$("#settingsToggle").setAttribute("aria-expanded","false");};
function bindChoiceGroup(id,selector,key){
 const group=$(id);
 group.addEventListener("click",e=>{
  const button=e.target.closest(selector);
  if(!button||!group.contains(button))return;
  e.preventDefault();e.stopPropagation();
  localStorage.setItem(key,button.dataset.size??button.dataset.text??button.dataset.theme??button.dataset.mood);
  applySettings();
 });
}
bindChoiceGroup("#textChoices","[data-text]","ma-text-size");
bindChoiceGroup("#themeChoices","[data-theme]","ma-theme");
bindChoiceGroup("#moodChoices","[data-mood]","ma-mood");
$("#settingsReset").onclick=()=>{["ma-text-size","ma-theme","ma-mood","ma-display-works","ma-display-timeline","ma-display-books","ma-display-entities"].forEach(k=>localStorage.removeItem(k));applySettings();updateDisplayButtons();};
applySettings();
function isCompact(key){return localStorage.getItem("ma-display-"+key)==="compact";}
function updateDisplayButtons(){document.querySelectorAll("[data-display]").forEach(b=>{const compact=isCompact(b.dataset.display);const selected=b.dataset.displayMode?b.dataset.displayMode===(compact?"compact":"detail"):compact;b.classList.toggle("selected",selected);b.setAttribute("aria-pressed",String(selected));});}
document.addEventListener("click",e=>{const b=e.target.closest("[data-display]");if(!b)return;const key=b.dataset.display;localStorage.setItem("ma-display-"+key,b.dataset.displayMode||(isCompact(key)?"detail":"compact"));if(key==="works")filter();if(key==="timeline")renderTimeline();if(key==="books")renderBooks();if(key==="entities")renderEntities();updateDisplayButtons();});
document.addEventListener("click",e=>{const b=e.target.closest("[data-book-work-id]");if(!b)return;openWorkFromBook(b.dataset.bookWorkId);});
document.addEventListener("click",e=>{const b=e.target.closest("[data-book-volume]");if(!b)return;const volume=b.dataset.bookVolume;const item=books.find(x=>x.volume===volume);if(item){localStorage.setItem("ma-display-books","detail");renderBooks();}});
updateDisplayButtons();
document.body.classList.add("home-active");
// 後から描画される作品カード・詳細欄にも同じ文字倍率を適用
const textScaleObserver=new MutationObserver(()=>applySiteTextScale());
textScaleObserver.observe(document.body,{childList:true,subtree:true});

// ホーム画面：共有URLとPWAインストール
let deferredInstallPrompt=null;
const installButton=$("#installArchive");
const actionStatus=$("#homeActionStatus");
const shareUrl=$("#shareUrl");
function setHomeActionStatus(message){if(actionStatus)actionStatus.textContent=message;}
const isInstalledApp=()=>window.matchMedia("(display-mode: standalone)").matches||window.navigator.standalone===true;
if(isInstalledApp()){setHomeActionStatus("このアプリはホーム画面に登録済みです。");if(installButton){installButton.textContent="登録済み";installButton.disabled=true;}}
window.addEventListener("beforeinstallprompt",event=>{
 event.preventDefault();
 if(isInstalledApp())return;
 deferredInstallPrompt=event;
 if(installButton){installButton.disabled=false;installButton.textContent="アプリとして登録";}
});
window.addEventListener("appinstalled",()=>{deferredInstallPrompt=null;setHomeActionStatus("アプリとして登録しました。");if(installButton)installButton.textContent="登録済み";});
if($("#copyShareUrl"))$("#copyShareUrl").addEventListener("click",async()=>{
 const url=shareUrl?.value||location.href;
 try{await navigator.clipboard.writeText(url);setHomeActionStatus("共有用URLをコピーしました。");}
 catch(error){if(shareUrl){shareUrl.focus();shareUrl.select();setHomeActionStatus("URLを選択しました。コピーしてください。");}}
});
if($("#shareArchive"))$("#shareArchive").addEventListener("click",async()=>{
 const url=shareUrl?.value||location.href;
 if(navigator.share){try{await navigator.share({title:"THE MYTHOS ARCHIVE",text:"ラヴクラフト総合アーカイブ",url});setHomeActionStatus("共有メニューを開きました。");}catch(error){if(error.name!=="AbortError")setHomeActionStatus("共有できませんでした。URLコピーをご利用ください。");}}
 else{try{await navigator.clipboard.writeText(url);setHomeActionStatus("この端末では共有メニューに対応していないため、URLをコピーしました。");}catch(error){setHomeActionStatus("URLコピーをご利用ください。");}}
});
if(installButton)installButton.addEventListener("click",async()=>{
 if(deferredInstallPrompt){deferredInstallPrompt.prompt();const choice=await deferredInstallPrompt.userChoice;setHomeActionStatus(choice.outcome==="accepted"?"アプリのインストールを開始しました。":"インストールはキャンセルされました。");deferredInstallPrompt=null;return;}
 if(window.matchMedia("(display-mode: standalone)").matches||window.navigator.standalone){setHomeActionStatus("このアプリはすでにホーム画面に登録されています。");return;}
 const isIOS=/iphone|ipad|ipod/i.test(navigator.userAgent);
 setHomeActionStatus(isIOS?"Safariの共有ボタンを押し、「ホーム画面に追加」を選んでください。":"ブラウザのメニューから「アプリをインストール」または「ホーム画面に追加」を選んでください。対応ブラウザで公開ページを開いてください。");
});

if("serviceWorker"in navigator&&location.protocol.startsWith("http"))window.addEventListener("load",async()=>{
 try{
  const registration=await navigator.serviceWorker.register("./sw.js",{updateViaCache:"none"});
  registration.update().catch(()=>{});
 }catch(error){console.warn("Service worker update:",error);}
});init();
