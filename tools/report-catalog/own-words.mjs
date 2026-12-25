import fs from 'node:fs';
const D = process.argv[2];
const words=(t)=>t.toLowerCase().match(/[a-z0-9']+/g)||[];
const grams=(t,n=6)=>{const w=words(t),o=[];for(let i=0;i+n<=w.length;i++)o.push(w.slice(i,i+n).join(' '));return o;};
let reports=[];
for(const i of [1,2,3,4]){const t=fs.readFileSync(`${D}/m${i}.txt`,'utf8').split('\n');let cur=null;for(const l of t){if(/^\s*TABLE OF CONTENTS\s*$/.test(l)){cur=[];reports.push(cur);}if(cur)cur.push(l);}}
const isHead=(l)=>{const s=l.trim();return s.length>=10&&s.length<90&&s===s.toUpperCase()&&/[A-Z]{4}/.test(s)&&!/^\d+\/\d/.test(s)&&!/^(NUMBER|ARCHETYPE|DIAMOND|POINTS)\b/.test(s);};
const norm=(s)=>s.trim().replace(/\s+/g,' ').replace(/\b\d{1,3}(\/\d)?\b/g,'N').replace(/\(S\)/g,'');
// merge: a heading that continues a spot (sub-headings) belongs to the last "anchor" heading
const sec=new Map(); // key -> num -> [bodies]
reports.forEach((r,ri)=>{let chart='intro',h=null,buf=[];
 const flush=()=>{if(!h)return;const key=chart+' | '+norm(h);const body=buf.filter(l=>!/^\s*\d+\s*$/.test(l)&&!/^\s*(\d+\/\d\s+)+\d+\/\d\s*$/.test(l)).join('\n');const m=h.match(/\b(\d{1,3})(?:\/\d)?\s*$/)||body.slice(0,400).match(/NUMBER:\s*(\d{1,3})/);const n=m?Number(m[1]):0;if(!sec.has(key))sec.set(key,new Map());const s=sec.get(key);if(!s.has(n)||s.get(n).body.length<body.length)s.set(n,{body,ri});};
 for(const l of r){const s=l.trim();if(/^THE (PSYCHE|VOCATION|PERSONALITY|NAME) CHART$/.test(s)){flush();h=null;buf=[];chart=s.split(' ')[1].toLowerCase();continue;}if(/^YOUR FUNDAMENTAL PERSONALITY ARCHETYPE$/.test(s))chart='higher';if(isHead(l)){flush();h=s;buf=[];}else if(h)buf.push(l);}flush();});
// gram -> set of keys
const where=new Map();
for(const [key,m] of sec) for(const {body} of m.values()) for(const g of grams(body)){ if(!where.has(g)) where.set(g,new Set()); where.get(g).add(key); }
const paras=(b)=>{const out=[];let cur=[];for(const l of b.split('\n')){ if(!l.trim()){ if(cur.length){out.push(cur.join(' '));cur=[];} } else cur.push(l.trim()); } if(cur.length) out.push(cur.join(' ')); return out;};
const res=[];
for(const [key,m] of sec){ if(/^intro/.test(key)) continue; const nums=[...m.keys()].filter(n=>n>0); if(nums.length<3) continue;
 let tot=0,uq=0; const samples=[]; const per={};
 for(const [n,{body}] of m){ if(!n) continue; let pu=0,pt=0; for(const p of paras(body)){ const g=grams(p); if(g.length<8) continue; const u=g.filter(x=>where.get(x).size===1).length; tot+=g.length; uq+=u; pt+=p.length; if(u/g.length>0.7){ pu+=p.length; if(samples.length<3) samples.push(`[${n}] `+p.slice(0,230)); } } per[n]=pu; }
 res.push({key,nums:nums.sort((a,b)=>a-b),unique:Math.round(100*uq/(tot||1)),uniqueChars:per,samples}); }
fs.writeFileSync(`${D}/unique.json`,JSON.stringify(res,null,1));
for(const r of res.sort((a,b)=>b.unique-a.unique)){ console.log(`\n${String(r.unique).padStart(3)}% own words | ${r.key} | ${r.nums.length} numbers: ${r.nums.join(',')}`); for(const s of r.samples) console.log('     '+s); }
