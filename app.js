let works=[];let view="home",lastView="works",query="",formFilter="all";
const $=s=>document.querySelector(s);
async function init(){try{const res=await fetch("./works.json");if(!res.ok)throw new Error("data");works=await res.json();}catch(e){$("#catalogue").innerHTML="<p>作品データを読み込めませんでした。通信状態を確認してください。</p>";return;}$("#total").textContent=works.length;render();}
function show(v){view=v;document.querySelectorAll(".view").forEach(x=>x.hidden=true);$("#"+v+"View").hidden=false;document.querySelectorAll(".nav").forEach(x=>x.classList.toggle("active",x.dataset.view===v));window.scrollTo({top:0,behavior:"smooth"});}
function esc(s=""){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function card(w){return `<button class="record-card" data-id="${w.id}"><span class="tag">${esc(w.form)}</span><h3>${esc(w.title)}</h3><div class="original">${esc(w.originalTitle)}</div><p>${esc(w.summary)}</p><span class="meta">執筆 ${esc(w.composition)}　/　初出 ${esc(w.firstPublication)}</span></button>`;}
function row(w){
 const cardMode=localStorage.getItem("ma-layout")==="cards";
 const size=localStorage.getItem("ma-card-size")||"medium";
 if(cardMode){
  const details=size==="small"?"":size==="medium"?`<p>${esc(w.summary)}</p>`:`<p>${esc(w.summary)}</p><div class="mini-keywords">${(w.keywords||[]).slice(0,4).map(k=>`<span>${esc(k)}</span>`).join("")}</div>`;
  return `<button class="record-card catalog-card size-${size}" data-id="${w.id}"><span class="tag">${esc(w.form)}</span><h3>${esc(w.title)}</h3><div class="original">${esc(w.originalTitle)}</div>${details}<span class="meta">執筆 ${esc(w.composition)} / 初出 ${esc(w.firstPublication)}</span></button>`;
 }
 return `<button class="record-row" data-id="${w.id}"><div class="date-col"><span>初出</span><b>${esc(w.firstPublication)}</b><small>執筆 ${esc(w.composition)}</small></div><div><span class="tag">${esc(w.form)}</span><h3>${esc(w.title)}</h3><div class="original">${esc(w.originalTitle)}</div><p>${esc(w.venue)}</p></div></button>`;
}
function sortData(a){let mode=$("#sort").value;return [...a].sort((x,y)=>mode==="title"?x.originalTitle.localeCompare(y.originalTitle):mode==="composition"?x.composition.localeCompare(y.composition):x.firstPublication.localeCompare(y.firstPublication));}
function render(){let featured=works.filter(w=>["The Call of Cthulhu","The Dunwich Horror","At the Mountains of Madness","The Shadow over Innsmouth"].includes(w.originalTitle));$("#featured").innerHTML=featured.map(card).join("");filter();}
function filter(){let q=query.toLocaleLowerCase();let list=works.filter(w=>(formFilter==="all"||w.form===formFilter)&&[w.title,w.originalTitle,w.composition,w.firstPublication,w.venue,w.summary].join(" ").toLocaleLowerCase().includes(q));$("#count").textContent=`${list.length} / ${works.length} 件`;$("#catalogue").classList.toggle("card-layout",localStorage.getItem("ma-layout")==="cards");$("#catalogue").innerHTML=sortData(list).map(row).join("")||"<p class='muted'>該当する作品はありません。</p>";}
function detail(id){let w=works.find(x=>x.id===id);if(!w)return;lastView=view;$("#detail").innerHTML=`<span class="tag">${esc(w.form)}</span><h2>${esc(w.title)}</h2><div class="original large">${esc(w.originalTitle)}</div><section class="synopsis"><h3>あらすじ・作品概要</h3><p>${esc(w.summary)}</p><small>※現在は簡易紹介です。詳細な内容・解釈は資料照合のうえ順次拡充します。</small></section><section class="keyword-section"><h3>キーワード</h3><div class="keyword-list">${(w.keywords||[]).map(k=>`<span class="keyword">${esc(k)}</span>`).join("")}</div></section><div class="detail-meta"><div><span>執筆時期</span><b>${esc(w.composition)}</b></div><div><span>初出</span><b>${esc(w.firstPublication)}</b></div><div><span>掲載誌・刊行物</span><b>${esc(w.venue)}</b></div><div><span>形式</span><b>${esc(w.form)}</b></div></div><h3>書誌メモ</h3><p>${esc(w.verification)}</p><h3>出典</h3><p>${esc(w.source)}</p><a href="${esc(w.sourceUrl)}" target="_blank" rel="noopener">出典ページを開く ↗</a>`;show("detail");}
document.addEventListener("click",e=>{let n=e.target.closest("[data-view]");if(n)show(n.dataset.view);let g=e.target.closest("[data-go]");if(g)show(g.dataset.go);let r=e.target.closest("[data-id]");if(r)detail(r.dataset.id);});
$("#back").onclick=()=>show(lastView);$("#sort").onchange=filter;$("#form").onchange=e=>{formFilter=e.target.value;filter();};$("#search").oninput=e=>{query=e.target.value;filter();if(query&&view!=="works")show("works");};document.addEventListener("keydown",e=>{if(e.key==="/"&&document.activeElement.tagName!=="INPUT"){e.preventDefault();$("#search").focus();}});
// 表示設定：端末内に保存
const settingIds=["textSize","iconSize","density","layoutMode","cardSize"];
function applySettings(){
 const vals={textSize:localStorage.getItem("ma-text")||"100",iconSize:localStorage.getItem("ma-icon")||"100",density:localStorage.getItem("ma-density")||"1",layoutMode:localStorage.getItem("ma-layout")||"list",cardSize:localStorage.getItem("ma-card-size")||"medium"};
 settingIds.forEach(id=>{const el=$("#"+id);if(el)el.value=vals[id];});
 document.documentElement.style.setProperty("--user-scale",Number(vals.textSize)/100);
 document.documentElement.style.setProperty("--icon-scale",Number(vals.iconSize)/100);
 document.body.dataset.density=vals.density;document.body.dataset.cardSize=vals.cardSize;
 $("#textSizeValue").textContent=vals.textSize==="100"?"標準":vals.textSize+"%";
 $("#iconSizeValue").textContent=vals.iconSize==="100"?"標準":vals.iconSize+"%";
 $("#densityValue").textContent=["ゆったり","標準","コンパクト"][Number(vals.density)];
 $("#layoutValue").textContent=vals.layoutMode==="cards"?"カード":"リスト";
 $("#cardSizeValue").textContent={small:"小",medium:"中",large:"大"}[vals.cardSize];
 filter();
}
$("#settingsToggle").onclick=()=>{$("#settingsPanel").hidden=!$("#settingsPanel").hidden;};
$("#settingsClose").onclick=()=>$("#settingsPanel").hidden=true;
$("#textSize").oninput=e=>{localStorage.setItem("ma-text",e.target.value);applySettings();};
$("#iconSize").oninput=e=>{localStorage.setItem("ma-icon",e.target.value);applySettings();};
$("#density").oninput=e=>{localStorage.setItem("ma-density",e.target.value);applySettings();};
$("#layoutMode").onchange=e=>{localStorage.setItem("ma-layout",e.target.value);applySettings();};
$("#cardSize").onchange=e=>{localStorage.setItem("ma-card-size",e.target.value);applySettings();};
$("#settingsReset").onclick=()=>{["ma-text","ma-icon","ma-density","ma-layout","ma-card-size"].forEach(k=>localStorage.removeItem(k));applySettings();};
applySettings();
if("serviceWorker"in navigator&&location.protocol.startsWith("http"))window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));init();
