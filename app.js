const records = [
 {id:"call-of-cthulhu",type:"作品",title:"クトゥルフの呼び声",year:"1926–1928",published:"1928年2月",venue:"Weird Tales",desc:"断片的な証言や記録を通じて、太古の存在クトゥルフと人類の知られざる宇宙的恐怖を描く短編。",status:"書誌情報の照合対象",source:"H. P. Lovecraft, “The Call of Cthulhu,” Weird Tales, February 1928."},
 {id:"dunwich-horror",type:"作品",title:"ダンウィッチの怪",year:"1928",published:"1929年4月",venue:"Weird Tales",desc:"マサチューセッツ州の架空の村ダンウィッチを舞台に、異形の存在と禁断の知識を描く短編。",status:"書誌情報の照合対象",source:"H. P. Lovecraft, “The Dunwich Horror,” Weird Tales, April 1929."},
 {id:"mountains-madness",type:"作品",title:"狂気の山脈にて",year:"1931",published:"1936年2月・4月",venue:"Astounding Stories",desc:"南極探検隊が、地球の太古の歴史に関わる異様な痕跡を発見する長編小説。",status:"書誌情報の照合対象",source:"H. P. Lovecraft, At the Mountains of Madness, Astounding Stories, 1936."},
 {id:"cthulhu",type:"神格",title:"クトゥルフ",year:"1928",published:"『クトゥルフの呼び声』",venue:"神話的存在",desc:"太平洋の海底都市ルルイエに眠るとされる、巨大で異形の存在。原作の描写と後世の体系化を混同しないよう注意する。",status:"原作記述を整理",source:"H. P. Lovecraft, “The Call of Cthulhu.”"},
 {id:"rlyeh",type:"場所",title:"ルルイエ",year:"1928",published:"『クトゥルフの呼び声』",venue:"太平洋上の架空の都市",desc:"クトゥルフが眠るとされる、非ユークリッド幾何学を思わせる古代都市。",status:"原作記述を整理",source:"H. P. Lovecraft, “The Call of Cthulhu.”"},
 {id:"necronomicon",type:"書物",title:"ネクロノミコン",year:"1922",published:"『猟犬』など",venue:"架空の禁断の書",desc:"アブドゥル・アルハザードが著したとされる架空の書物。作中での言及・来歴を作品ごとに追跡する。",status:"作品別の記述確認が必要",source:"H. P. Lovecraft, “The Hound” and other stories."}
];
const chronology = [
 {year:"1922",kind:"fiction",title:"『猟犬』執筆",text:"ネクロノミコンへの言及が登場する作品のひとつ。執筆年と初出年は別々に管理。"},
 {year:"1926–1928",kind:"fiction",title:"『クトゥルフの呼び声』執筆",text:"作品成立の時期。初出は1928年。"},
 {year:"1928",kind:"fiction",title:"『クトゥルフの呼び声』初出",text:"Weird Tales誌の1928年2月号に掲載。"},
 {year:"1928",kind:"history",title:"ペニシリンの発見",text:"アレクサンダー・フレミングによる発見。歴史年表の初期サンプル。"},
 {year:"1928",kind:"history",title:"パリ不戦条約の調印",text:"戦争放棄を掲げた多国間条約。"}
];
let activeView="home", activeFilter="all", previousView="home";
const $=s=>document.querySelector(s);
function showView(view){activeView=view;document.querySelectorAll(".view").forEach(v=>v.hidden=true);$("#"+view+"View").hidden=false;document.querySelectorAll(".nav").forEach(n=>n.classList.toggle("active",n.dataset.view===view));window.scrollTo({top:0,behavior:"smooth"});}
function card(r){return `<button class="record-card" data-id="${r.id}"><span class="tag">${r.type}</span><h3>${r.title}</h3><p>${r.desc}</p><span class="meta">${r.year||""}　/　${r.published||r.venue||""}</span></button>`;}
function row(r){return `<button class="record-row" data-id="${r.id}"><div class="year">${r.year||"—"}</div><div><span class="tag">${r.type}</span><h3>${r.title}</h3><p>${r.desc}</p><span class="meta">${r.published||r.venue||""}</span></div></button>`;}
function render(){const works=records.filter(r=>r.type==="作品");$("#homeRecords").innerHTML=records.slice(0,4).map(card).join("");$("#worksList").innerHTML=sortWorks(works).map(row).join("");$("#workCount").textContent=`${works.length} 件`;renderEntities();$("#timelineList").innerHTML=chronology.map(c=>`<div class="time-item ${c.kind==="history"?"history-item":""}"><div class="time-year">${c.year}</div><div class="time-entry"><span class="tag">${c.kind==="history"?"現実の歴史":"文学・創作"}</span><b>${c.title}</b><p>${c.text}</p></div></div>`).join("");}
function sortWorks(a){return [...a].sort((x,y)=>$("#workSort").value==="title"?x.title.localeCompare(y.title,"ja"):x.year.localeCompare(y.year));}
function renderEntities(){let list=records.filter(r=>r.type!=="作品"&&(activeFilter==="all"||r.type===activeFilter));$("#entitiesList").innerHTML=list.map(card).join("")||'<p class="muted">該当する項目はありません。</p>';}
function detail(id){const r=records.find(x=>x.id===id);if(!r)return;previousView=activeView;$("#detailContent").innerHTML=`<span class="tag">${r.type}</span><h2>${r.title}</h2><div class="meta">${r.year||""}</div><p>${r.desc}</p><div class="detail-meta"><div><span>執筆・成立</span><b>${r.year||"未確認"}</b></div><div><span>初出・関連作品</span><b>${r.published||"未確認"}</b></div><div><span>掲載誌・分類</span><b>${r.venue||"—"}</b></div><div><span>記録状態</span><b>${r.status||"確認中"}</b></div></div><h3>出典・参照</h3><p>${r.source||"出典情報を追加予定。"}</p><p class="small-note">※原作本文の記述と、後世の解釈・整理は別項目として扱います。</p>`;showView("detail");}
document.addEventListener("click",e=>{const nav=e.target.closest("[data-view]");if(nav)showView(nav.dataset.view);const go=e.target.closest("[data-go]");if(go)showView(go.dataset.go);const rec=e.target.closest("[data-id]");if(rec)detail(rec.dataset.id);const chip=e.target.closest("[data-filter]");if(chip){activeFilter=chip.dataset.filter;document.querySelectorAll(".chip").forEach(c=>c.classList.toggle("selected",c===chip));renderEntities();}});
$("#backBtn").addEventListener("click",()=>showView(previousView));
$("#workSort").addEventListener("change",()=>{$("#worksList").innerHTML=sortWorks(records.filter(r=>r.type==="作品")).map(row).join("");});
$("#searchInput").addEventListener("input",e=>{const q=e.target.value.trim().toLowerCase();if(!q){if(activeView==="search")showView("home");return;}previousView=activeView;$("#detailContent").innerHTML=`<div class="eyebrow">SEARCH RESULTS</div><h2>検索結果</h2><div class="record-list">${records.filter(r=>(r.title+r.desc+r.type+r.source).toLowerCase().includes(q)).map(row).join("")||"<p class='muted'>該当する記録はありません。</p>"}</div>`;document.querySelectorAll(".view").forEach(v=>v.hidden=true);$("#detailView").hidden=false;activeView="search";});
document.addEventListener("keydown",e=>{if(e.key==="/"&&document.activeElement.tagName!=="INPUT"){e.preventDefault();$("#searchInput").focus();}});
render();showView("home");
let deferredPrompt;window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();deferredPrompt=e;$("#installBtn").hidden=false;});$("#installBtn").addEventListener("click",async()=>{if(!deferredPrompt)return;deferredPrompt.prompt();await deferredPrompt.userChoice;deferredPrompt=null;$("#installBtn").hidden=true;});
if("serviceWorker" in navigator && location.protocol.startsWith("http"))window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
