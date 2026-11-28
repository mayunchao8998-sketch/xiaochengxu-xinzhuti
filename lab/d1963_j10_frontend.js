// d1963 · 2026-10-16 J10 周报来源单号·页面（静态核对页面源码＋真执行 mkWk）
//   1 三格卡：入库／出库／毛利，每格有来源胶囊（点开 openSrc），待核格显示「待核」而不出数
//   2 mkWk 真执行：对得上＝三格都有数；出库对不上＝出库、毛利格 hold、条上写「2 项待核 … 对不上」
//   3 抽屉：列单号＋数、去原单走中央路由 route.open（bizType order，不自拼链接）
//   4 样式：.wkc、.wkh、.srr 及 .lite 降级帧；待核格不出数（wxml 用 wx:if="!c.hold"）
// 撤修反证：待核格仍出数、去掉去原单、去掉 .lite，套件必须变红
const fs = require('fs'), path = require('path');
const K = require('./d1900_common');
const { ok } = K;
const B = path.join(__dirname, '..', 'miniprogram', 'pages', 'aiask');
const rd = f => fs.readFileSync(path.join(B, f), 'utf8');
const mk = js => new Function(js.match(/const fix1 =[^\n]*\n/)[0] + js.match(/function mkWk\(w\) \{[\s\S]*?\n\}\n/)[0] + 'return mkWk;')();
const SRC = { in: [{ code: 'RK-1', id: 'i1', t: 21 }], out: [{ code: 'TH-1', id: 'o1', t: 6, g: 24000 }, { code: 'TH-2', id: 'o2', t: 1, g: 100 }] };
function suite(tag, js, wx, css) {
  const f = mk(js);
  const a = f({ from: 'a', to: 'b', inW: 21, saleW: 7, gross: 24100, src: SRC, hold: [], bad: [] });
  ok('1', a && a.cells.length === 3 && a.cells.map(c => c.key).join() === 'in,out,gross' && a.cells[0].chip === 'RK-1' && a.cells[1].chip === '2 单' && !a.strip && a.cells.every(c => !c.hold && c.v), tag + '1 对得上：三格有数、入库胶囊是单号、出库 2 单、无待核条');
  const h = f({ from: 'a', to: 'b', inW: 21, saleW: null, gross: null, src: SRC, hold: ['out', 'gross'], bad: [{ k: 'out', code: 'TH-2' }] });
  // 问1166 旧：/^2 项待核/.test(h.strip)；条首改「未过核」，全站不再出「待核」，条上不得含 待核/磅差/‰
  ok('2', h.cells[1].hold && h.cells[2].hold && !h.cells[0].hold && h.cells[1].v === '' && /^2 项未过核/.test(h.strip) && !/待核|磅差|‰/.test(h.strip) && /TH-2 对不上/.test(h.strip), tag + '2 出库对不上：出库、毛利未过核且无数，条：「' + h.strip + '」');
  ok('2b', f({ saleW: 1 }) === null, tag + '2b 没有来源的回答不出这张卡');
  const t1 = f({ label: '本周', from: '2026-10-12', to: '2026-10-16', inW: 1, saleW: 1, gross: 1, src: SRC, hold: [], bad: [] }), t2 = f({ label: '2026-10-05 至 2026-10-11', from: '2026-10-05', to: '2026-10-11', inW: 1, saleW: 1, gross: 1, src: SRC, hold: [], bad: [] });
  ok('2c', t1.title === '本周周报' && t2.title === '2026-10-05 至 2026-10-11', tag + '2c 问的是本周 → 标题「' + t1.title + '」；不是本周才写日期区间「' + t2.title + '」');
  // 问1166 旧：wx:else>待核</text>；未过核格改显「—」，仍不出数，且 wxml 里不得再有 待核/磅差/‰ 字样
  ok('3', /<text wx:if="\{\{!c\.hold\}\}">\{\{c\.v\}\}<\/text><text class="wkh" wx:else>—<\/text>/.test(wx) && /bindtap="openSrc"/.test(wx) && !/待核|磅差|‰/.test(wx.replace(/<!--[\s\S]*?-->/g, '')), tag + '3 wxml：未过核格显「—」不出数、有来源胶囊可点、无 待核/磅差/‰');
  ok('4', /goSrc\(\) \{[\s\S]*?require\('\.\.\/\.\.\/utils\/route\.js'\)\.open\(\{ bizType: r\.kind === 'plan' \? 'plan' : 'order', bizId: r\.id/.test(js) && /<view class="shb" bindtap="goSrc">去原单<\/view>/.test(wx), tag + '4 去原单走中央路由 route.open（订单；计划格走 plan）');
  ok('5', /\.wkc\{/.test(css) && /\.wkh\{/.test(css) && /\.srr\.on\{/.test(css) && /\.page\.v8\.lite \.wkc\{/.test(css), tag + '5 样式＋ .lite 降级帧');
}
(() => {
  console.log('\n【d1963】J10 来源单号·页面');
  const js = rd('index.js'), wx = rd('index.wxml'), css = rd('index.wxss');
  suite('', js, wx, css);
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  const rev = (name, f) => {
    const b0 = K.badN(), log = console.log, lines = [];
    console.log = x => lines.push(x);
    try { f(); } catch (e) { lines.push('  ❌ 抛错 ' + e.message); }
    console.log = log;
    const red = lines.filter(l => /❌/.test(l)); K.resetBad(b0);
    ok('r', red.length > 0, '反证 ' + name + '：撤回后红了 ' + red.length + ' 条｜末行红：' + String(red[red.length - 1] || '').replace(/^\s*❌\s*/, '').slice(0, 70));
  };
  rev('待核格仍出数', () => suite('', js, wx.replace('wx:if="{{!c.hold}}"', 'wx:if="{{true}}"'), css));
  rev('mkWk 不标待核', () => suite('', js.replace("hold: held('out')", 'hold: false'), wx, css));
  rev('本周也写日期', () => suite('', js.replace("w.label === '本周' ? '本周周报'", "false ? '本周周报'"), wx, css));
  rev('去掉去原单', () => suite('', js.replace("? 'plan' : 'order', bizId: r.id", "? 'plan' : 'x', bizId: r.id"), wx, css));
  rev('去掉 .lite', () => suite('', js, wx, css.replace('.page.v8.lite .wkc{', '.page.v8.lite .zz{')));
  K.done('d1963');
})();
