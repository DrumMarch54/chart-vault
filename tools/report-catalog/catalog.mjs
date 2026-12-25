import fs from 'node:fs';
const D = process.argv[2];
let reports = [];
for (const i of [1,2,3,4]) { const t = fs.readFileSync(`${D}/m${i}.txt`,'utf8').split('\n'); let cur=null; for (const l of t) { if (/^\s*TABLE OF CONTENTS\s*$/.test(l)) { cur=[]; reports.push(cur); } if (cur) cur.push(l); } }
console.log('reports', reports.length);
// headings: uppercase lines without chart number rows
const isHead = (l) => { const s=l.trim(); return s.length>=10 && s.length<90 && s===s.toUpperCase() && /[A-Z]{4}/.test(s) && !/^\d+\/\d/.test(s) && !/^(NUMBER|ARCHETYPE|DIAMOND|POINTS)\b/.test(s); };
const norm = (s) => s.trim().replace(/\s+/g,' ').replace(/\b\d{1,3}(\/\d)?\b/g,'N').replace(/\(S\)/g,'');
const sec = new Map(); // normHeading -> {reports:Set, nums:Map(num->chars), sample}
reports.forEach((r, ri) => {
  let chart='intro'; let h=null, buf=[];
  const flush=()=>{ if(!h) return; const key=chart+' | '+norm(h); const body=buf.join('\n'); const m=h.match(/\b(\d{1,3})(?:\/\d)?\s*$/)||body.slice(0,400).match(/NUMBER:\s*(\d{1,3})/)||body.slice(0,300).match(/number (\d{1,3})(?:\/\d)? (?:as|in)/i); const n=m?Number(m[1]):null; if(!sec.has(key)) sec.set(key,{reports:new Set(),nums:new Map(),none:0,sample:''}); const s=sec.get(key); s.reports.add(ri); const len=body.replace(/\s+/g,' ').length; if(n!=null){ if((s.nums.get(n)||0)<len) s.nums.set(n,len);} else s.none++; if(!s.sample&&len>200) s.sample=body.replace(/\s+/g,' ').slice(0,260); };
  for (const l of r) { const s=l.trim();
    if (/^THE (PSYCHE|VOCATION|PERSONALITY|NAME) CHART$/.test(s)) { flush(); h=null; buf=[]; chart=s.split(' ')[1].toLowerCase(); continue; }
    if (/^YOUR FUNDAMENTAL PERSONALITY ARCHETYPE$/.test(s)) chart='higher';
    if (isHead(l)) { flush(); h=s; buf=[]; } else if (h) buf.push(l); }
  flush();
});
const rows=[...sec].filter(([k,s])=>s.reports.size>=3).map(([k,s])=>({k, reports:s.reports.size, nums:[...s.nums.keys()].sort((a,b)=>a-b), avg:Math.round([...s.nums.values()].reduce((a,b)=>a+b,0)/(s.nums.size||1)), none:s.none, sample:s.sample}));
fs.writeFileSync(`${D}/catalog.json`, JSON.stringify(rows,null,1));
for (const r of rows) console.log(`${r.k}  [${r.reports} reports] nums(${r.nums.length}): ${r.nums.join(',')}  avg ${r.avg} chars`);
