import { createRequire } from 'module'; const { chromium } = createRequire('/x/')('playwright');
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 840, height: 1000 }, deviceScaleFactor: Number(process.argv[2] || 2) });
await p.goto('file://' + process.cwd() + '/sheet.html'); await p.waitForTimeout(700);
await p.screenshot({ path: process.argv[3] || 'sheet.png', fullPage: true }); 
console.log(await p.evaluate(() => document.body.scrollHeight)); await b.close();
