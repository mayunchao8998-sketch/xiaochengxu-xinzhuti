// -*- coding: utf-8 -*-
// d2911 · 2026-10-19 问029-2/3/5/6/7 落地：
//   ① 量＋价＋成本三格逐分相等于毛利差；② 半屏「其余 N 个规格」闭合（已列＋其余＝格值）；③ 极端值（−999,999.99 元、−9,999.999 吨）格式不丢位；
//   ④ 青瓷头带不透明度 ≤.45、158deg；半屏内不套卡；⑤ 胶囊 .wgo/.wask 并入 V2-17 且 ::after 层不缺；⑥ 冻结文件零差异
//   反证：逐条撤修再跑自己，必须全红（退出码非 0 且不是 3）。
// 用法：node lab/d2911_q029_fx_close_glass.js
const fs = require('fs'), path = require('path'), vm = require('vm'), cp = require('child_process');
const MUT = process.env.D2911_MUT ? JSON.parse(process.env.D2911_MUT) : null;
const ROOT = path.join(__dirname, '..');
const rd = f => {
  let t = fs.readFileSync(path.join(ROOT, f), 'utf8');
  if (MUT && MUT.file === f) { if (t.indexOf(MUT.from) < 0) { console.log('反证锚点没找到：' + f); process.exit(3); } t = t.split(MUT.from).join(MUT.to); }
  return t;
};
let n = 0, bad = 0;
const ok = (c, m) => { n++; if (!c) { bad++; console.log('不通过：' + m); } };
const P = 'miniprogram/pages/report/index.';
const js = rd(P + 'js'), wxml = rd(P + 'wxml'), wxss = rd(P + 'wxss'), app = rd('miniprogram/app.wxss'), shJson = rd('miniprogram/components/sheet/index.json'), shCss = rd('miniprogram/components/sheet/index.wxss');
const c = { require: m => /weeklysay/.test(m) ? require('../miniprogram/pages/report/weeklysay.js') : (/reportjump/.test(m) ? { canJump: () => false } : { specShort: s => s }), Page() {} };
vm.runInNewContext(js + '\nthis.render = view; this.fxSheet = fxSheet;', c, { filename: 'report.js' });
const X = (n, d) => ({ numerator: String(n), denominator: String(d) });
// 手算：总差 −10,000.00 元（−1000000 分）。四规格精确值（分），量 / 价 / 成本三项之和＝总差；半分一律远离零
//   量：−4000000/6、−3000005/10(−300000.5→−300001)、−1500000/3、+200000/1  价：…  成本取余数
const rows = [
  { specKey: 'A', exact: { volume: X(-4000000, 6), price: X(-3000005, 10), cost: X(-100, 1) }, displayYuan: {} },
  { specKey: 'B', exact: { volume: X(-3000005, 10), price: X(-1500000, 3), cost: X(0, 1) }, displayYuan: {} },
  { specKey: 'C', exact: { volume: X(-1500000, 3), price: X(200000, 1), cost: X(50, 1) }, displayYuan: {} },
  { specKey: 'D', exact: { volume: X(200000, 1), price: X(10, 3), cost: X(-7, 2) }, displayYuan: {} }];
const sum = k => rows.reduce((t, x) => t + Number(x.exact[k].numerator) / Number(x.exact[k].denominator), 0);
const tv = sum('volume'), tp = sum('price');
const total = -1000000;
const R = Object.assign({ ok: true, ready: true, complete: true, calculationVersion: 'weekly-fifo-v1', period: { kind: 'week', current: ['2026-10-12', '2026-10-18'] },
  summary: { quantityMilli: 1000, saleFen: 100, cogsFen: 50, grossFen: total }, comparison: { quantityMilli: 900, saleFen: 90, cogsFen: 45, grossFen: 0 },
  comparisonSpecs: [{ specKey: 'A', quantityMilli: 1000, saleFen: 10, cogsFen: 5 }], specs: [{ specKey: 'A', quantityMilli: 1000, saleFen: 10, cogsFen: 5, details: [] }],
  factors: { displayYuan: { volume: Math.round(tv / 100), price: Math.round(tp / 100), cost: 0 },
    exact: { total: X(total, 1), volume: X(Math.round(tv * 1000), 1000), price: X(Math.round(tp * 1000), 1000), cost: X(0, 1) }, rows } }, {});
const v = c.render(R, { fundOk: false });
const cells = v.factors && v.factors.cells;
ok(cells && cells.length === 3, '1 三格出数');
ok(cells && cells.reduce((t, x) => t + x.fen, 0) === total, '1b 量＋价＋成本逐分＝毛利差：' + (cells && cells.map(x => x.fen).join('+')));
for (const id of ['vol', 'price', 'cost']) {
  const cell = cells.filter(x => x.id === id)[0], fx = c.fxSheet(R, id, cell.fen, ['上周', '本周']);
  const parse = s => { const m = /^([+−-]?)([\d,]+)\.(\d\d)$/.exec(s); return (m[1] === '−' || m[1] === '-' ? -1 : 1) * (Number(m[2].replace(/,/g, '')) * 100 + Number(m[3])); };
  const listed = fx.items.reduce((t, x) => t + parse(x.v), 0), restV = fx.rest ? parse(fx.rest.v) : 0;
  ok(listed + restV === cell.fen && parse(fx.total) === cell.fen, '2 ' + id + ' 已列＋其余＝格值（逐分）：' + listed + '+' + restV + '=' + cell.fen);
  ok(!fx.rest || fx.rest.name === '其余 ' + (rows.filter(x => (c.fxSheet, true)).length - 2) + ' 个规格' || /^其余 \d+ 个规格$/.test(fx.rest.name), '2b ' + id + ' 其余名称');
}
{ const fx = c.fxSheet(R, 'vol', cells[0].fen, ['上周', '本周']); ok(fx.rest && fx.rest.name === '其余 2 个规格', '2c 四个非零规格列两个，其余 2 个规格：' + (fx.rest && fx.rest.name)); }
// 3 极端值
{ const E = Object.assign({}, R, { summary: Object.assign({}, R.summary, { grossFen: -99999999 }), factors: { displayYuan: { volume: -999999, price: 0, cost: 0 }, exact: { total: X(-99999999, 1), volume: X(-99999999, 1), price: X(0, 1), cost: X(0, 1) }, rows: [] } });
  const ve = c.render(E, { fundOk: false });
  ok(ve.factors && ve.factors.cells[0].v === '−999,999.99' && ve.factors.sum === '合计 −999,999.99 元', '3 极端 −999,999.99 元不丢位：' + (ve.factors && ve.factors.cells[0].v)); }
ok(/\.pwv\{[^}]*white-space:nowrap/.test(wxss) && /\.pwb\{[^}]*min-width:0/.test(wxss), '3b 压库半屏数值不折行、批号可收缩');
// 4 青瓷头带
{ const shc = shCss.replace(/\/\*[\s\S]*?\*\//g, '');   // 问110-03：半屏无需加背景色，青瓷头带／淡出整段撤掉（改成更严：壳里不许再有青瓷底）
  ok(!/tone-cerf?\b/.test(shc) && !/rgba\(\s*(?:92|66),\s*(?:170|146),\s*(?:172|150)/.test(shc), '4 半屏头带、淡出都不再铺青瓷底（壳里无 tone-cer／cerf 规则、无青瓷色）');
  const stt = (shc.match(/\.sheet-t\{[^}]*\}/g) || []).join(' ');
  ok(stt && !/color:\s*#fff\b|color:\s*white/i.test(stt) && /color:\s*#2A2F34/.test(stt), '4b 标题不用白字（深色字）');
  ok(!/\.sheet-band\{[^}]*background/.test(shc), '4c 头带无底色');
  const pwh = (wxss.match(/\.pwh\{[^}]*\}/) || [''])[0];
  ok(pwh && !/background|border-radius|box-shadow/.test(pwh), '4e 关注行不另加色带（.pwh 无底色、圆角、阴影）'); }
ok(!/styleIsolation/.test(shJson) && !/tone="cer"/.test(wxml) && /tone="\{\{sd\.press \? 'cerf'/.test(wxml) && !/class="cer"|sd\.press \? 'cer'/.test(wxml), '4d 头带经 sheet 的 tone 属性接入，不靠 styleIsolation／宿主类');
// 5 不套卡
{ const a = wxml.indexOf('<sheet class="{{sd.press'), b = wxml.indexOf('<view class="pw v26"'), e = wxml.indexOf('<view class="pwf"');
  ok(b > 0 && e > b && wxml.slice(b, e).indexOf('class="card') < 0, '5 压库半屏内不套卡');
  const f1 = wxml.indexOf('show="{{dtShow}}"'), f2 = wxml.indexOf('</sheet>', f1);
  ok(f1 > 0 && !/class="[^"]*\bcard\b/.test(wxml.slice(f1, f2)), '5b 统一半屏（价/成本/量）内不套卡'); }
ok(/\.dts\{\s*padding:0 32rpx/.test(wxss) && /\.pw\{\s*margin:0 -32rpx;/.test(wxss), '5c 不套卡后内容贴回 24rpx 页边（抵掉 sheet-sc 的 32rpx），三数格一行放得下');
// 6 胶囊 V2-17 四层
{ const cnt = (re) => (app.match(re) || []).length;
  ok(cnt(/\.v26\.v26 \.wgo/g) >= 8 && cnt(/\.v26\.v26 \.wask/g) >= 5, '6 .wgo/.wask 并入 V2-17 成组选择器：' + cnt(/\.v26\.v26 \.wgo/g) + '/' + cnt(/\.v26\.v26 \.wask/g));
  ok(/\.v26\.v26 \.wgo::after/.test(app) && /\.v26\.v26 \.wask::after/.test(app) && /\.v26\.v26 \.wgo::before/.test(app), '6b ::before／::after 层都在');
  ok(/<view class="pw v26" wx:elif="\{\{sd\.press\}\}">/.test(wxml), '6d 半屏在页根 .v26 之外，胶囊要靠 .pw 上的 v26 才吃到 V2-17');
  ok(/min-height:88rpx/.test((wxss.match(/\.wask,\.wgo\{[^}]*\}/) || [''])[0]), '6c 热区 ≥88rpx'); }
// 7 冻结零差异（相对起点 9361c6ecf）
// 2026-11-21 问1169-4（审核裁，只前移钉点、判据不放宽）：起点由 6e6fb09e 前移到 9361c6ecf。其间 wxtask 只有问1017 已批例外两提交（b1a54d8ea 加「出货单位」一行、9361c6ecf 圆点间距改显式，d869 已认），millstock、role.js 零差异
{ const ff = ['miniprogram/pages/wxtask', 'miniprogram/pages/millstock', 'miniprogram/utils/role.js'];   // sheet 组件本次加 tone，由 d2912 锁其不泄漏
  const q = cp.spawnSync('git', ['diff', '--stat', '9361c6ecf', '--'].concat(ff.filter(x => !/role\.js$/.test(x))), { cwd: ROOT, encoding: 'utf8' });
  // 问1184-02 删 T.custstock 一行：role.js 只放这一行（lab/_role1184b.js 精确白名单），其余仍零差异
  ok(q.status === 0 && q.stdout.trim() === '' && require('./_role1184b.js').zeroOrCuststock('9361c6ecf'), '7 冻结文件与起点零差异（role.js 仅放被删的寄存货一行）：' + q.stdout.trim());
  // 反证：真改 wxtask 或 role.js 一个字节，零差异必须变红（try/finally 还原）
  ['miniprogram/pages/wxtask/index.js', 'miniprogram/utils/role.js'].forEach(rel => {
    const f = path.join(ROOT, rel), orig = fs.readFileSync(f); let red = false;
    try { fs.writeFileSync(f, Buffer.concat([orig, Buffer.from(' ')])); const r = cp.spawnSync('git', ['diff', '--stat', '9361c6ecf', '--'].concat(ff), { cwd: ROOT, encoding: 'utf8' }); red = /role\.js$/.test(rel) ? !require('./_role1184b.js').zeroOrCuststock('9361c6ecf') : r.stdout.trim() !== ''; } finally { fs.writeFileSync(f, orig); }
    ok(red, '7 反证：改 ' + rel + ' 一个字节，零差异钉变红'); }); }

const MUTS = [
  ['1 成本不取余数（价量舍入后不闭合）', P + 'js', 'if (num(vf) && num(pf)) cf = total - vf - pf;', 'if (num(vf) && num(pf)) cf = ratFen(ex.cost);'],
  ['2 其余规格少算', P + 'js', 'v: signed2(cellFen - shown)', 'v: signed2(cellFen - shown + 1)'],
  ['3 头带青瓷加回', 'miniprogram/components/sheet/index.wxss', '.sheet-band{ flex:0 0 auto;', '.sheet-band{ background:rgba(92,170,172,.34); flex:0 0 auto;'],
  ['13 压库淡出青瓷加回', 'miniprogram/components/sheet/index.wxss', '半屏一律中性玻璃 ==== */', '半屏一律中性玻璃 ==== */\n.sheet.tone-cerf{ background:linear-gradient(180deg,rgba(92,170,172,.34),rgba(255,255,255,0) 288rpx); }'],
  ['14 关注行又加色带', P + 'wxss', '.pwh{display:flex;align-items:flex-start;min-height:88rpx;margin-bottom:16rpx;padding:0 32rpx;}', '.pwh{display:flex;align-items:flex-start;min-height:88rpx;margin-bottom:16rpx;padding:0 32rpx;background:rgba(92,170,172,.2);}'],
  ['4 加回 apply-shared', 'miniprogram/components/sheet/index.json', '"component": true,', '"component": true, "styleIsolation": "apply-shared",'],
  ['5 压库半屏又套卡', P + 'wxml', '<view class="nlist">\n        <view class="br" wx:for="{{sd.press.rows}}"', '<view class="card list">\n        <view class="br" wx:for="{{sd.press.rows}}"'],
  ['6 统一半屏又套卡', P + 'wxml', '<view class="dts" wx:if="{{dt}}">', '<view class="dts card" wx:if="{{dt}}">'],
  ['7 .wgo 退出 V2-17', 'miniprogram/app.wxss', '.v26.v26 .wgo::after', '.v26.v26 .wgx::after'],
  ['11 压库块不带 v26', P + 'wxml', '<view class="pw v26" wx:elif', '<view class="pw" wx:elif'],
  ['12 撤统一半屏页边', P + 'wxss', '.dts{padding:0 32rpx 48rpx;}', '.dts{padding:0 0 48rpx;}'],
  ['15 压库半屏撤抵页边负边距', P + 'wxss', '.pw{margin:0 -32rpx;', '.pw{margin:0 -16rpx;'],
  ['8 热区缩小', P + 'wxss', '.wask,.wgo{flex:1 1 0;min-height:88rpx;', '.wask,.wgo{flex:1 1 0;min-height:56rpx;'],
  ['9 标题用白字', 'miniprogram/components/sheet/index.wxss', '.sheet-t{ color:#2A2F34 !important;', '.sheet-t{ color:#fff !important;'],
  ['10 数值允许折行', P + 'wxss', 'font-variant-numeric:tabular-nums;white-space:nowrap;}\n.pwb', 'font-variant-numeric:tabular-nums;}\n.pwb'],
];
if (!MUT) {
  console.log('d2911：通过 ' + (n - bad) + '、失败 ' + bad);
  if (bad) process.exit(1);
  let red = 0;
  for (const [nm, file, from, to] of MUTS) {
    const q = cp.spawnSync('node', [__filename], { env: Object.assign({}, process.env, { D2911_MUT: JSON.stringify({ file, from, to }) }), encoding: 'utf8' });
    const hit = q.status !== 0 && q.status !== 3; if (hit) red++; else console.log('  反证没红：' + nm + '（退出码 ' + q.status + '）');
  }
  console.log('d2911 反证 ' + red + '/' + MUTS.length);
  if (red !== MUTS.length) process.exit(1);
} else { if (bad) process.exit(1); }
