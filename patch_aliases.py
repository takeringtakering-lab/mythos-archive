import json,re,unicodedata
base='/mnt/data/work226/'
works=json.load(open(base+'works.json',encoding='utf-8'))
books=json.load(open(base+'books.json',encoding='utf-8'))
# Title variants as they occur in collected Japanese contents / prior catalogue naming.
alias_to_title={
 'インスマウスの影':'インスマスの影','壁のなかの鼠':'壁の中の鼠','死体安置所にて':'地下納骨所にて',
 '闇に蠢くもの':'闇をさまようもの','無名都市':'名状しがたき都','ナイアルラトホテップ':'ナイアーラトテップ',
 '魔犬':'猟犬','魔宴':'祝祭','ダニッチの怪':'ダンウィッチの怪','蕃神':'他の神々',
 '名状しがたいもの':'名状しがたきもの','サルナスの滅亡':'サーナスの滅亡','北極星':'極星',
 '月の湿原':'月の沼','夜の海':'すべての海が'
}
def norm(s):
    s=unicodedata.normalize('NFKC',str(s or '')).casefold()
    return re.sub(r'[\s\u3000・･＝=‐‑‒–—ー−ｰ’‘\'"「」『』【】\[\]（）()：:，,。．.!！?？]', '', s)
by_title={norm(w['title']):w for w in works}
by_original={norm(w['originalTitle']):w for w in works}
# Attach all book-print variants to canonical works; preserve any prior aliases.
for book in books:
    for printed in book.get('contents',[]):
        canonical=alias_to_title.get(printed,printed)
        w=by_title.get(norm(canonical)) or by_original.get(norm(printed))
        if not w:
            raise SystemExit('Unresolved book title: '+book['volume']+' '+printed)
        aliases=w.setdefault('titleAliases',[])
        if printed not in [w['title'],w['originalTitle']] and printed not in aliases:
            aliases.append(printed)
# A few common alternate Japanese spellings / title forms already present in the archive's prior alias map.
for alias,canonical in alias_to_title.items():
    w=by_title.get(norm(canonical))
    if w and alias not in [w['title'],w['originalTitle']] and alias not in w.setdefault('titleAliases',[]):
        w['titleAliases'].append(alias)
# normalize alias arrays deterministically
for w in works:
    w['titleAliases']=list(dict.fromkeys(w.get('titleAliases',[])))
with open(base+'works.json','w',encoding='utf-8') as f: json.dump(works,f,ensure_ascii=False,indent=2)

p=base+'app.js'
s=open(p,encoding='utf-8').read()
# Add title aliases to global title search and direct results.
s=s.replace('[w.title,w.originalTitle,w.composition,w.firstPublication,w.venue,w.summary,...(w.keywords||[])]', '[w.title,w.originalTitle,...(w.titleAliases||[]),w.composition,w.firstPublication,w.venue,w.summary,...(w.keywords||[])]')
# Resolve any known spelling/notation via normalized canonical title, original title or aliases.
start=s.index('function resolveBookWork(title){')
end=s.index('\nfunction openWorkFromBook',start)
s=s[:start]+'''function workTitleNames(w){return [w.title,w.originalTitle,...(w.titleAliases||[])].filter(Boolean);}
function resolveBookWork(title){
 const needle=normalizeName(title);
 return works.find(w=>workTitleNames(w).some(name=>normalizeName(name)===needle)) ||
        works.find(w=>workTitleNames(w).some(name=>normalizeName(name).includes(needle)||needle.includes(normalizeName(name)))) || null;
}'''+s[end:]
# Book contents search now accepts canonical and alternate spellings, including user query variant.
s=s.replace('...b.contents,...(b.appendices||[])', '...b.contents,...b.contents.map(t=>{const w=resolveBookWork(t);return w?workTitleNames(w):[]}).flat(),...(b.appendices||[])')
# work detail displays title variants as searchable/recognized title forms without cluttering if none.
old='</div>${w.inUniverseDate?`<div class="in-universe-date">'
new='</div>${(w.titleAliases||[]).length?`<div class="title-aliases"><b>別題・異表記：</b>${(w.titleAliases||[]).map(a=>`<span>${esc(a)}</span>`).join("、")}</div>`:""}${w.inUniverseDate?`<div class="in-universe-date">'
s=s.replace(old,new)
# Resolve linked entity work references by all title spellings rather than title/original only.
s=s.replace('works.find(w=>w.originalTitle===t||w.title===t)', 'resolveBookWork(t)')
# Match the book's collected title in work detail badges by normalized alias-aware resolution.
s=s.replace('const matches=books.filter(b=>b.contents.some(t=>t===w.title));', 'const matches=books.filter(b=>b.contents.some(t=>resolveBookWork(t)?.id===w.id));')
open(p,'w',encoding='utf-8').write(s)
