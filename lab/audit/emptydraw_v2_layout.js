const fs = require('fs'), path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const dir = path.join(__dirname, '../../miniprogram/components/emptydraw');
const css = fs.readFileSync(path.join(dir, 'index.wxss'), 'utf8').replace(/(-?[\d.]+)rpx/g, '$1px');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
  try {
    const pg = await b.newPage({ viewport: { width: 750, height: 1000 } });
    await pg.setContent('<style>body{background:#F3F0EA}div{display:block}' + css + '</style>' +
      '<div id="new" class="ed exb v2"><div class="ex-art"><div class="ex-g"></div></div><div class="edt ex-t">没有单据</div></div>' +
      '<div id="lite" class="ed exb v2 lite"><div class="ex-art"><div class="ex-g"></div></div></div>' +
      '<div id="old" class="ed exb"><div class="ex-art"><div class="ex-g"></div></div></div>');
    const r = await pg.evaluate(() => Object.fromEntries(['new', 'lite', 'old'].map(id => {
      const el = document.querySelector('#' + id + ' .ex-art'), g = document.querySelector('#' + id + ' .ex-g');
      const c = getComputedStyle(el);
      return [id, { width: el.getBoundingClientRect().width, radius: c.borderRadius, blur: c.backdropFilter, shadow: c.boxShadow, bg: c.backgroundImage, color: c.backgroundColor, icon: getComputedStyle(g).backgroundImage }];
    })));
    assert.strictEqual(r.new.width, 200); assert.strictEqual(r.new.radius, '60px');
    assert(r.new.blur.includes('blur(20px)'), '新版空态使用定稿20px玻璃');
    assert(r.new.icon.toLowerCase().includes('46594e'), '钢材垛为线描灰绿，不是旧白色实心');
    assert.strictEqual(r.lite.blur, 'none'); assert.strictEqual(r.lite.shadow, 'none');
    assert.strictEqual(r.lite.color, 'rgb(230, 234, 229)');
    assert(r.old.bg.includes('132, 108, 86'), '未传新版的冻结页仍为原棕色样式');
    await pg.waitForTimeout(600);
    await pg.screenshot({ path: '/tmp/closeout-emptydraw-v2-20261009.png', fullPage: true });
    console.log('新版空态常规玻璃/灰绿线描/lite实底/原样兼容浏览器布局通过；微信真机未验');
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
