// 用实际页面WXSS与WXML在隔离浏览器量尺寸，不用源码字符串代替布局结果。
const fs = require('fs'), path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const root = path.join(__dirname, '../../miniprogram');
function css(s) { return s.replace(/(-?[\d.]+)rpx/g, '$1px').replace(/(^|\})\s*page\s*\{/g, '$1body{'); }
let w = fs.readFileSync(path.join(root, 'pages/sfc/index.wxml'), 'utf8')
  .replace(/<!--[\s\S]*?-->/g, '').replace(/<view class="noperm"[\s\S]*?<\/view>/, '')
  .replace(/<view class="note g3"[\s\S]*?<\/view>\s*<text[\s\S]*?<\/text><\/view>/, '')
  .replace(/\{\{start\}\}/g, '2026-10-01').replace(/\{\{end\}\}/g, '2026-10-09')
  .replace(/\{\{busy \? '生成中…' : '生成收发存报表'\}\}/g, '生成收发存报表')
  .replace(/\{\{[\s\S]*?\}\}/g, '').replace(/\b(view|block|picker)\b(?=[\s>])/g, 'div')
  .replace(/<\/(view|block|picker)>/g, '</div>').replace(/<text\b/g, '<span').replace(/<\/text>/g, '</span>');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
  try {
    const pg = await b.newPage({ viewport: { width: 750, height: 1334 } });
    await pg.setContent('<style>div{display:block}body{margin:0}' + css(fs.readFileSync(path.join(root, 'app.wxss'), 'utf8')) + css(fs.readFileSync(path.join(root, 'pages/sfc/index.wxss'), 'utf8')) + '</style>' + w);
    const r = await pg.evaluate(() => {
      const btn = document.querySelector('[bindtap="exportIt"]'), sub = document.querySelector('[bindtap="goBinder"]');
      const a = btn.getBoundingClientRect(), z = sub.getBoundingClientRect();
      return { cardAncestor: !!btn.closest('.card'), bottom: a.bottom, height: a.height, width: a.width, subRadius: parseFloat(getComputedStyle(sub).borderRadius), subHeight: z.height, sw: document.documentElement.scrollWidth, clips: document.querySelectorAll('.clip').length };
    });
    assert.strictEqual(r.cardAncestor, false, '主生成胶囊在页底，不塞在统计期间卡内');
    assert(r.bottom <= 1334 && r.bottom >= 1250, '主胶囊固定在安全区上方');
    assert.strictEqual(r.height, 96); assert(r.width >= 680 && r.sw === 750, '主胶囊通栏但不横向溢出');
    assert(r.subRadius >= 40 && r.subHeight >= 80, '装订入口按定稿为次胶囊');
    assert.strictEqual(r.clips, 0, '已撤的回形针不渲染');
    await pg.screenshot({ path: '/tmp/closeout-sfc-layout-20261009.png', fullPage: true });
    console.log('d1022：收发存主胶囊页底、次胶囊、无回形针，750宽浏览器布局通过；不是微信真机');
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
