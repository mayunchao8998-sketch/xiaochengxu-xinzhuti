// -*- coding: utf-8 -*-
// 问771 d6124：提货计划规格行「件数／吨数」数格收在卡片内边距里、同列左右缘对齐、大数不压规格名。
// 对象：pages/detail 提货计划卡的 .vg 数格行（真 wxml／wxss 展开）。同类页（planexport／pickup-tool 为定宽列输入表、list／ext-mine 为 flex:1 等分格、import／outimport 为 .n2g／.nq.tri）已逐页核过，无同病。
// 口径：320／375 真实宽（rpx＝宽／750 px），字号倍数 1／1.3／1.6（系统大字体），*{box-sizing:content-box} 还原真机。
// 断言：数格整体右沿 ≤ 卡片内容区右沿；每格文字落在格内；各行同列左右缘一致（列对齐）；件数文字左缘 ≥ 规格文字右缘；三行（含 123.456 吨、999 件）都过。
// 撤修反证：把 .vg .nmc 还原成旧规则（内容定宽＋24rpx 外距）必须变红。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const fs = require('fs'), path = require('path');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const { pageHtml } = require('./e5b_expand'); const { launch } = require('./cdp_lib');
const NEW = '.vg .nmc{flex:1 1 0;min-width:0;align-items:flex-end;padding:0 0 0 16rpx;}\n';
const OLD = '.vg .nmc{flex:none;align-items:flex-end;padding:0 0 0 24rpx;margin-left:24rpx;}\n.vg .nmc:first-child{margin-left:0;}\n';
const rows = [
  { spec: 'Φ14×12米', pieces: '999', w: '123.456', coil: false, act: '', actW: '' },
  { spec: 'Φ16×12米', pieces: '3', w: '7.395', coil: false, act: '', actW: '' },
  { spec: 'Φ25×12米', pieces: '5', w: '12.340', coil: false, act: '', actW: '' },
  { spec: 'Φ6.5盘螺', w: '6.000', coil: true, act: '', actW: '' },
];
const data = { ready: true, noMoney: false, plan: { customer: '某某', review: null }, planTrucks: [{ truck: '晋A12345', driver: '张', w: '149.191', rows }] };
const MEASURE = `(() => { const T = e => { const g = document.createRange(); g.selectNodeContents(e); const r = g.getBoundingClientRect(); return [r.left, r.right]; };
  const R = e => { const r = e.getBoundingClientRect(); return [r.left, r.right]; };
  const card = document.querySelector('.card'); const cs = getComputedStyle(card);
  return { sw: document.documentElement.scrollWidth, vw: innerWidth, card: R(card), padR: parseFloat(cs.paddingRight),
    rows: [...document.querySelectorAll('.vg')].map(v => ({ v: R(v), spec: T(v.previousElementSibling), cells: [...v.querySelectorAll('.nmc')].map(R), txt: [...v.querySelectorAll('.nmv')].map(T) })) }; })()`;
async function run(undo) {
  let html0 = pageHtml('pages/detail/index', data, true);
  if (undo) { const a = NEW.replace(/rpx/g, 'px'), o = OLD.replace(/rpx/g, 'px'); if (html0.split(a).length !== 2) throw new Error('撤修锚点没对上'); html0 = html0.replace(a, o); }
  const bad = []; const b = await launch(); const dir = fs.mkdtempSync('/Volumes/尿袋/草稿/d6124-');
  try {
    for (const [W, K] of [[375, 1], [375, 1.3], [320, 1], [320, 1.3], [320, 1.6]]) {
      const f = W / 750, E = 0.6;
      const html = html0.replace(/(-?[\d.]+)px/g, (m, n) => (+n * f) + 'px').replace(/(--fs-[a-z0-9]+:)([\d.]+)px/g, (m, a, n) => a + (+n * K) + 'px');
      const file = path.join(dir, 'p' + W + '.html'); fs.writeFileSync(file, '<style>*{box-sizing:content-box}</style>' + html);
      const p = await b.page(W, 900); await p.load(file, 900); const m = await p.eval(MEASURE); await p.close();
      const tag = W + '宽×字号' + K + ' ';
      const ok = (c, msg) => { if (!c) bad.push(tag + msg); };
      ok(m.sw <= W, '页面横向溢出 ' + m.sw);
      const inner = m.card[1] - m.padR;
      const two = m.rows.filter(r => r.cells.length === 2);
      ok(two.length === 3, '件数＋吨数两格的行数不对 ' + two.length);
      two.forEach((r, i) => {
        const t = '行' + (i + 1) + ' ';
        ok(r.cells[1][1] <= inner + E, t + '吨数格右沿 ' + r.cells[1][1].toFixed(1) + ' 越过卡片内容区右沿 ' + inner.toFixed(1));
        ok(r.cells[0][1] <= r.cells[1][0] + E, t + '两格互相压住');
        r.txt.forEach((x, k) => ok(x[0] >= r.cells[k][0] - E && x[1] <= r.cells[k][1] + E, t + '第' + (k + 1) + '格文字溢出格（' + x[0].toFixed(1) + '～' + x[1].toFixed(1) + '／' + r.cells[k][0].toFixed(1) + '～' + r.cells[k][1].toFixed(1) + '）'));
        ok(r.txt[0][0] >= r.spec[1] - E, t + '件数文字压到规格名（' + r.txt[0][0].toFixed(1) + '＜' + r.spec[1].toFixed(1) + '）');
        ok(Math.abs(r.cells[0][0] - two[0].cells[0][0]) < 1 && Math.abs(r.cells[1][0] - two[0].cells[1][0]) < 1 && Math.abs(r.cells[1][1] - two[0].cells[1][1]) < 1, t + '同列左右缘与首行不一致（列没对齐）');
      });
      m.rows.filter(r => r.cells.length === 1).forEach(r => ok(r.cells[0][1] <= inner + E, '盘螺行吨数格越过卡片内容区右沿'));
    }
  } finally { await b.close(); fs.rmSync(dir, { recursive: true, force: true }); }
  return bad;
}
(async () => {
  const out = []; let fail = 0;
  const bad = await run(false);
  if (bad.length) { fail++; bad.slice(0, 30).forEach(x => out.push('  ✗ ' + x)); } else out.push('  ✓ 375／320 × 字号 1～1.6 倍：吨数格右沿 ≤ 卡片内容区右沿、文字不出格、列对齐、不压规格名（含 123.456 吨／999 件）');
  const red = await run(true);
  if (red.length) out.push('  ✓ 撤修反证：还原旧规则后变红 ' + red.length + ' 条（例：' + red[0] + '）'); else { fail++; out.push('  ✗ 撤修反证：还原旧规则后仍全绿（断言太松）'); }
  console.log(out.join('\n'));
  console.log(fail ? 'd6124 ✗ ' + fail + ' 处不过' : 'd6124 ✓ 问771 提货计划件数／吨数数格几何全过（含撤修反证）');
  process.exit(fail ? 1 : 0);
})();
