const fs = require('fs'), path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const root = path.join(__dirname, '../../miniprogram');
let w = fs.readFileSync(path.join(root, 'pages/binder/index.wxml'), 'utf8').replace(/<!--[\s\S]*?-->/g, '')
  .replace(/<\/(view|block|picker)>/g, '</div>').replace(/<(view|block|picker)\b/g, '<div')
  .replace(/<text\b/g, '<span').replace(/<\/text>/g, '</span>');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
  try {
    const pg = await b.newPage(); await pg.setContent(w);
    const r = await pg.evaluate(() => {
      const e = [...document.querySelectorAll('emptydraw')].find(x => x.getAttribute('text').includes('还没有出库单'));
      const denied = [...document.querySelectorAll('emptydraw')].find(x => x.getAttribute('text') === '装订清单由库管导出');
      return { emptyFound: !!e, emptyCard: !!(e && e.closest('.card')), deniedFound: !!denied, deniedCard: !!(denied && denied.closest('.card')) };
    });
    assert(r.emptyFound); assert.strictEqual(r.emptyCard, false, '空月份品牌空态不套内容卡');
    assert(r.deniedFound, '无权沿用同一品牌空态组件和原话'); assert.strictEqual(r.deniedCard, false);
    console.log('装订空月份/无权DOM：品牌空态不套卡通过；微信真机未验');
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
