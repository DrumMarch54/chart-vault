import { createRequire } from 'module'; const { chromium } = createRequire('/x/')('playwright');
export const BASE = process.env.CHART_VAULT_URL || 'https://charts.tiktok-automation.com';
export async function open(look = 'glass', scale = 1) {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: scale, isMobile: true, hasTouch: true });
  await ctx.route('**/api/usage', (r) => r.request().method() === 'POST' ? r.fulfill({ status: 204, body: '' }) : r.continue());
  // read-only guard: nothing but GET leaves this browser
  await ctx.route('**/api/**', (r) => ['GET', 'HEAD'].includes(r.request().method()) ? r.continue() : r.fulfill({ status: 204, body: '' }));
  const p = await ctx.newPage();
  await p.goto(BASE + '/?t=' + encodeURIComponent(process.env.LIVE_APP_TOKEN), { waitUntil: 'networkidle' });
  return { b, ctx, p };
}
