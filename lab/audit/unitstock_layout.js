const fs = require('fs'), path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const root = path.join(__dirname, '../../miniprogram');
const css = f => fs.readFileSync(path.join(root, f), 'utf8').replace(/(-?[\d.]+)rpx/g, '$1px').replace(/(^|\})\s*page\s*\{/g, '$1body{');
(async () => {
  const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
  try {
    const p = await browser.newPage({ viewport: { width: 750, height: 1334 } });
    await p.setContent('<style>body{margin:0}*,*::before,*::after{animation:none!important;transition:none!important}' + css('app.wxss') + css('pages/unitstock/detail.wxss') + css('components/sheet/index.wxss') + '</style><div class="page v33 lite"><div class="cover">寄存出库单 12.000</div><div class="nq"><div class="nc">件数 48</div><div class="nc">吨数 12.000</div></div><div class="dock"><div class="dl">待审批</div><div class="db no">拒绝</div><div class="db yes">同意</div></div></div><div class="sheet neutral lite"><div class="sheet-band"><div class="sheet-hd"><span class="sheet-t">补核数量</span></div></div><div class="sheet-sc"><div class="sb lite"><div class="qr"><div class="qs">HRB400E Φ18</div><span class="nt">现场未核</span><div class="qi"><input value="5.960"><span>吨</span></div></div><textarea class="ta"></textarea><div class="phadd">停用凭证</div></div></div><div class="sheet-act"><div class="sf lite"><div class="sbtn">取消</div><div class="sbtn main">提交</div></div></div></div>');
    for (const q of ['.cover', '.nq', '.dock', '.db', '.sheet', '.sheet-band', '.qi', '.ta', '.phadd', '.sbtn']) {
      for (const e of await p.locator(q).all()) assert.deepStrictEqual(await e.evaluate(el => { const s = getComputedStyle(el); return [s.backdropFilter, s.boxShadow]; }), ['none', 'none'], q + ' 降级不得残留模糊投影');
    }
    const rects = await p.locator('.sf .sbtn').evaluateAll(es => es.map(e => ({ w: e.getBoundingClientRect().width, x: e.getBoundingClientRect().left, right: e.getBoundingClientRect().right })));
    assert(Math.abs(rects[0].w - rects[1].w) < 1 && rects[1].right <= 718, '底部双按钮等宽、不溢出');
    assert(await p.locator('.qi').evaluate(e => e.scrollWidth <= e.clientWidth + 1), '数量输入不顶出单位');
    assert(await p.locator('.sheet-t').evaluate(e => getComputedStyle(e).color) === 'rgb(42, 47, 52)', '半屏使用预览中性标题');
    console.log('单位寄存四操作半屏：数格、双按钮、安卓降级实际CSS通过；辅助HTML，非真机验收');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
