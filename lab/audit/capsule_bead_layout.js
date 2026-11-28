const fs = require('fs'), path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const root = path.join(__dirname, '../../miniprogram');
const css = f => fs.readFileSync(path.join(root, f), 'utf8').replace(/(-?[\d.]+)rpx/g, '$1px').replace(/(^|\})\s*page\s*\{/g, '$1body{');
(async () => {
  const b = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
  try {
    const p = await b.newPage({ viewport: { width: 750, height: 1334 } });
    await p.setContent('<style>body{margin:0}' + css('app.wxss') + css('components/pg-approve/index.wxss') + '</style><div class="v21 page v2"><div class="pbtn c1pass">批准</div><i class="dot dr"></i><i class="dot da"></i><i class="dot dg"></i></div>');
    const normal = await p.locator('.c1pass').evaluate(e => { const s = getComputedStyle(e); return [s.backgroundImage, s.borderRadius]; });
    assert(normal[0].includes('0.88') && normal[0].includes('0.8'), '主胶囊批准的半透底色：' + normal[0]); assert(parseFloat(normal[1]) > 20, '胶囊圆角');
    for (const [q, duration] of [['.dr', '2.4s'], ['.da', '3.2s']]) assert.strictEqual(await p.locator(q).evaluate(e => getComputedStyle(e, '::after').animationDuration), duration);
    assert.strictEqual(await p.locator('.dg').evaluate(e => getComputedStyle(e).animationName), 'none', '完成点静止');
    await p.emulateMedia({ reducedMotion: 'reduce' });
    assert.strictEqual(await p.locator('.dr').evaluate(e => getComputedStyle(e, '::after').animationName), 'none');
    await p.evaluate(() => document.querySelector('.page').classList.add('lite'));
    assert(!/gradient/.test(await p.locator('.c1pass').evaluate(e => getComputedStyle(e).backgroundImage)), 'lite 胶囊去高光层');
    assert.deepStrictEqual(await p.locator('.dr').evaluate(e => [getComputedStyle(e).boxShadow, getComputedStyle(e, '::before').display, getComputedStyle(e, '::after').display]), ['none', 'none', 'none']);
    console.log('胶囊与圆点：半透底/圆角/红2.4秒琥珀3.2秒/完成静止/减少动态和lite通过；辅助HTML');
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
