import fs from 'node:fs';
const D = process.argv[2], RAW='/home/user/chart-vault/knowledge/raw';
const words=(t)=>t.toLowerCase().match(/[a-z0-9']+/g)||[];
const grams=(t,n=7)=>{const w=words(t),o=[];for(let i=0;i+n<=w.length;i++)o.push(w.slice(i,i+n).join(' '));return o;};
const corpus=new Map(); // gram -> file
for(const f of fs.readdirSync(RAW)){ if(!f.endsWith('.md'))continue; for(const g of grams(fs.readFileSync(`${RAW}/${f}`,'utf8'))) if(!corpus.has(g)) corpus.set(g,f); }
let reports=[];
for(const i of [1,2,3,4]){const t=fs.readFileSync(`${D}/m${i}.txt`,'utf8').split('\n');let cur=null;for(const l of t){if(/^\s*TABLE OF CONTENTS\s*$/.test(l)){cur=[];reports.push(cur);}if(cur)cur.push(l);}}
const isHead=(l)=>{const s=l.trim();return s.length>=10&&s.length<90&&s===s.toUpperCase()&&/[A-Z]{4}/.test(s)&&!/^\d+\/\d/.test(s)&&!/^(NUMBER|ARCHETYPE|DIAMOND|POINTS)\b/.test(s);};
const norm=(s)=>s.trim().replace(/\s+/g,' ').replace(/\b\d{1,3}(\/\d)?\b/g,'N').replace(/\(S\)/g,'');
const sec=new Map();
for(const r of reports){let chart='intro',h=null,buf=[];
 const flush=()=>{if(!h)return;const key=chart+' | '+norm(h);const body=buf.filter(l=>!/^\s*\d+\s*$/.test(l)&&!/^\s*(\d+\/\d\s+)+\d+\/\d\s*$/.test(l)).join('\n');const m=h.match(/\b(\d{1,3})(?:\/\d)?\s*$/)||body.slice(0,400).match(/NUMBER:\s*(\d{1,3})/);const n=m?Number(m[1]):0;if(!sec.has(key))sec.set(key,new Map());const s=sec.get(key);if(!s.has(n)||s.get(n).length<body.length)s.set(n,body);};
 for(const l of r){const s=l.trim();if(/^THE (PSYCHE|VOCATION|PERSONALITY|NAME) CHART$/.test(s)){flush();h=null;buf=[];chart=s.split(' ')[1].toLowerCase();continue;}if(/^YOUR FUNDAMENTAL PERSONALITY ARCHETYPE$/.test(s))chart='higher';if(isHead(l)){flush();h=s;buf=[];}else if(h)buf.push(l);}flush();}
const out=[];
for(const [key,m] of sec){ if(/^intro/.test(key)) continue; let tot=0,hit=0;const files=new Map(),chars=[...m.values()].reduce((a,b)=>a+b.replace(/\s+/g,' ').length,0); if(chars/m.size<300) continue;
 for(const body of m.values()) for(const g of grams(body)){tot++;const f=corpus.get(g);if(f){hit++;files.set(f,(files.get(f)||0)+1);}}
 const top=[...files].sort((a,b)=>b[1]-a[1]).slice(0,3).map(([f,c])=>`${f.replace('.md','')} ${Math.round(100*c/tot)}%`).join(', ');
 out.push({key,nums:[...m.keys()].sort((a,b)=>a-b),inStore:Math.round(100*hit/tot),top,avg:Math.round(chars/m.size)}); }
fs.writeFileSync(`${D}/overlap.json`,JSON.stringify(out,null,1));
for(const o of out) console.log(`${String(o.inStore).padStart(3)}% in app | ${o.key} | ${o.nums.length} nums, ${o.avg} ch | ${o.top}`);
