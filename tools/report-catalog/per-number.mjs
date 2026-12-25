import fs from 'node:fs';
const D = process.argv[2], RAW='/home/user/chart-vault/knowledge/raw';
const words=(t)=>t.toLowerCase().match(/[a-z0-9']+/g)||[];
const grams=(t,n=6)=>{const w=words(t),o=[];for(let i=0;i+n<=w.length;i++)o.push(w.slice(i,i+n).join(' '));return o;};
const corpus=new Map();
for(const f of fs.readdirSync(RAW)){ if(!f.endsWith('.md'))continue; for(const g of grams(fs.readFileSync(`${RAW}/${f}`,'utf8'))) if(!corpus.has(g)) corpus.set(g,f.replace('.md','')); }
let reports=[];
for(const i of [1,2,3,4]){const t=fs.readFileSync(`${D}/m${i}.txt`,'utf8').split('\n');let cur=null;for(const l of t){if(/^\s*TABLE OF CONTENTS\s*$/.test(l)){cur=[];reports.push(cur);}if(cur)cur.push(l);}}
const isHead=(l)=>{const s=l.trim();return s.length>=10&&s.length<90&&s===s.toUpperCase()&&/[A-Z]{4}/.test(s)&&!/^\d+\/\d/.test(s)&&!/^(NUMBER|ARCHETYPE|DIAMOND|POINTS)\b/.test(s);};
const WANT=[['Month vibration',/^YOUR MONTH VIBRATION IS (\d+)/],['Year (digit sum)',/^YOUR YEAR DIGIT SUM IS (\d+)/],['Dharma number',/^I\. YOUR DHARMA NUMBER IS (\d+)/,/^FUSION OF THE CONSCIOUS/],['Day vibration, in depth',/^MORE IN DEPTH WITH THE (\d+) ASPECT/],['Brand aura',/^YOUR BRAND AURA$/],['Love aura',/^YOUR LOVE LIFE AURA$/],['Friends aura',/^YOUR FRIENDS AURA$/],['Associates aura',/^YOUR ASSOCIATES AURA$/],['Name pillar',/^YOUR PILLAR$/],['Spine',/^ABOUT THE SPINE NUMBER (\d+)/,/AS SPINE NUMBER$/],['Mind center',/^YOUR MIND CENTER MAIN VIBRATION$/],['Emotion center',/^EMOTION CENTER MAIN VIBRATION$/],['Psyche pillar',/^HOW THE PSYCHE RESTS$/]];
const paras=(b)=>{const out=[];let cur=[];for(const l of b.split('\n')){ if(!l.trim()||/^\s*\d+\s*$/.test(l)){ if(cur.length){out.push(cur.join(' '));cur=[];} } else cur.push(l.trim()); } if(cur.length) out.push(cur.join(' ')); return out;};
// collect all bodies; where = gram -> set of spot labels (to find own words)
const got=new Map(); // label -> num -> body
const all=[]; 
for(const r of reports){let h=null,buf=[],lab=null,num=null,cont=false;
 const flush=()=>{ if(lab&&num!=null){ const body=buf.join('\n'); if(!got.has(lab))got.set(lab,new Map()); const m=got.get(lab); const prev=cont&&m.has(num)?m.get(num)+'\n\n':''; if(cont) m.set(num,prev+body); else if(!m.has(num)||m.get(num).length<body.length) m.set(num,body); } };
 for(const l of r){ const s=l.trim(); if(isHead(l)){ flush(); buf=[]; const w=WANT.find(([_,re])=>re.test(s)); if(w){ lab=w[0]; cont=false; const m=s.match(w[1]); num=m&&m[1]?Number(m[1]):null; } else { const c=WANT.find((x)=>x[2]&&x[2].test(s)&&x[0]===lab); if(c){ cont=true; } else { lab=null; num=null; } } }
  else { if(lab&&num==null){ const m=s.match(/^NUMBER:\s*(\d+)/); if(m) num=Number(m[1]); } buf.push(l); } } flush(); }
// general text = any text under headings NOT wanted (approx): build from whole reports minus nothing; use cross-number test instead: gram is "general" if it is in corpus general guides
const out=[];
for(const [lab,m] of got){ const row={spot:lab,numbers:[]}; for(const [n,body] of [...m].sort((a,b)=>a[0]-b[0])){ let tot=0,hit=0; const files=new Map(); const ps=paras(body).filter(p=>words(p).length>=12&&!/^ARCHETYPE/.test(p)); const miss=[]; for(const p of ps){ const g=grams(p); const h=g.filter(x=>corpus.has(x)); tot+=g.length; hit+=h.length; for(const x of h){const f=corpus.get(x);files.set(f,(files.get(f)||0)+1);} if(h.length/g.length<0.3) miss.push(p); }
   row.numbers.push({n,chars:body.replace(/\s+/g,' ').length,inApp:Math.round(100*hit/(tot||1)),from:[...files].sort((a,b)=>b[1]-a[1]).slice(0,2).map(x=>x[0]),missing:miss}); } out.push(row); }
fs.writeFileSync(`${D}/pernum.json`,JSON.stringify(out,null,1));
for(const r of out){ console.log(`\n## ${r.spot}`); for(const x of r.numbers) console.log(`  ${String(x.n).padStart(3)}: ${String(x.inApp).padStart(3)}% in app (${x.from.join(', ')}) | ${x.chars} ch | ${x.missing.length} paragraphs not in app${x.missing[0]?': "'+x.missing[0].slice(0,110)+'"':''}`); }
