// -*- coding: utf-8 -*-
// 问772 d6125：单据流转链（pages/detail/docchain，七节点进度条）圆点与标签对齐几何断言。
// 用户原话：「红色标注的，文字没和对应的点点对齐。」
// 做法：真 docchain 的 js 观察器算节点（桩 Component）、真 wxss（rpx 按 宽／750 缩成 px），搭与 wxml 同构的 DOM，headless Chrome 量。
// 断言（320／375 两宽 × 内容宽 686rpx／610rpx × 七节点带日期／七节点无日期／五节点）：
//   1) 每个圆点中心与对应标签每一行文字的中线差 ≤2px（多字折行也居中）；
//   2) 首尾标签文字整块落在屏内（0～宽）且落在链路面板内；
//   3) 相邻标签文字互不重叠；
//   4) wxss 里标签字号 ≥24rpx（375 宽下 12px）。
// 撤修反证：把本批改动还原（pad 归零、线左右各缩 14rpx），必须变红，脚本自己跑，不红就整体不过。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const fs = require('fs'), path = require('path');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const { launch } = require('./cdp_lib');
const DIR = path.join(__dirname, '..', 'miniprogram', 'pages', 'detail', 'docchain');
const rd = f => fs.readFileSync(path.join(DIR, f), 'utf8');
const N7 = ['提交', '业务经理确认', '领导审批', '提货单', '库房出库单', '库管确认', '销售结算'];
const CASES = [
  { nm: '七节点带日期', ks: N7, t: true },
  { nm: '七节点无日期', ks: N7, t: false },
  { nm: '五节点', ks: ['计划', '批准', '提货单', '出库', '结算'], t: true },
  // 问773 渲染核：计划页七节点手动两行标签＋时间栈（跨年时年份并入栈）
  { nm: '七节点两行标签', ks: N7, t: true, kl: ['提交', '业务经理\n确认', '领导\n审批', '提货单', '库房\n出库单', '库管\n确认', '销售\n结算'], tl: ['2026\n12-31\n23:50', '01-01\n09:12', '01-02\n10:03', '01-02\n10:15', '', '', ''] },
];
function nodesOf(ks, withT, cs) {   // 跑真 js 的 observer，拿 nodes／pad
  let def; global.Component = d => { def = d; };
  delete require.cache[require.resolve(path.join(DIR, 'index.js'))]; require(path.join(DIR, 'index.js'));
  const st = { nodes: [], doneW: 0 }; const self = { setData: o => Object.assign(st, o) };
  def.observers.steps.call(self, ks.map((k, i) => ({ k, kl: cs.kl && cs.kl[i], t: withT ? '09/0' + (i + 1) : '', tl: cs.tl && cs.tl[i], s: i < 2 ? 'done' : i === 2 ? 'now' : '' })));
  return st;
}
function html(W, inset, cs, undo) {
  const f = W / 750; const px = h => h.replace(/(-?[\d.]+)rpx/g, (m, n) => (+n * f) + 'px');
  let css = rd('index.wxss');
  if (undo) {
    for (const [a, b] of [['.dcline{ position:absolute; left:0; right:0;', '.dcline{ position:absolute; left:14rpx; right:14rpx;'], ['.dcdone{ position:absolute; left:0;', '.dcdone{ position:absolute; left:14rpx;']]) {
      if (css.split(a).length > 2) throw new Error('撤修锚点重复 ' + a); css = css.replace(a, b);   // 已是旧写法（真撤修）时锚点不在，原样跳过
    }
  }
  const st = nodesOf(cs.ks, cs.t, cs); if (undo) st.pad = 0;
  const body = '<div class="dc"><div class="dctrack" style="margin:0 ' + st.pad + '%"><div class="dcline"></div><div class="dcdone" style="width:' + st.doneW + '%"></div>' +
    st.nodes.map(n => '<div class="dcnode ' + n.s + '" style="left:' + n.x + '%"></div>').join('') + '</div><div class="dckeys">' +
    st.nodes.map(n => '<div class="dck ' + n.s + '"><div class="dckn">' + n.kl + '</div>' + (n.t ? '<div class="dckt">' + n.tl + '</div>' : '') + '</div>').join('') + '</div></div>';
  return '<!doctype html><meta charset="utf-8"><style>:root{--in:#436E4D;--gray:#766F65;--warnfg:#96601F;--card:#FFFDFA;--red:#C0392B;--faint:#BDB6AB;--ondark:#fff}*{box-sizing:border-box}html,body{margin:0;padding:0;width:' + W + 'px}' +
    'body{font:' + 28 * f + 'px/1.6 -apple-system,"PingFang SC","Noto Sans CJK SC",sans-serif;padding:0 ' + 32 * f + 'px}\n' + px(css) + '\n#w{margin:0 ' + inset * f + 'px}.dcrunt,.dcnode,.dcdone{animation:none!important}</style><div id="w">' + body + '</div>';
}
const MEASURE = `(() => { const R = e => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, w: r.width }; };
  const dots = Array.from(document.querySelectorAll('.dcnode')).map(R);
  const keys = Array.from(document.querySelectorAll('.dck')).map(k => { const lines = [];
    k.querySelectorAll('.dckn,.dckt').forEach(e => { const g = document.createRange(); g.selectNodeContents(e); Array.from(g.getClientRects()).filter(x => x.width > 0).forEach(x => lines.push({ l: x.left, r: x.right })); });
    return { lines }; });
  return { vw: innerWidth, dc: R(document.querySelector('.dc')), dots, keys }; })()`;
function check(tag, W, m, bad) {
  const E = 2;
  m.dots.forEach((d, i) => { const c = (d.l + d.r) / 2;
    m.keys[i].lines.forEach(x => { const lc = (x.l + x.r) / 2; if (Math.abs(lc - c) > E) bad.push(tag + '第 ' + (i + 1) + ' 个圆点中心 ' + c.toFixed(1) + ' 与标签文字中线 ' + lc.toFixed(1) + ' 差 ' + Math.abs(lc - c).toFixed(1) + 'px > 2'); }); });
  [0, m.keys.length - 1].forEach(i => m.keys[i].lines.forEach(x => {
    if (x.l < -0.01 || x.r > W + 0.01) bad.push(tag + (i ? '末' : '首') + '标签越出屏幕（' + x.l.toFixed(1) + '～' + x.r.toFixed(1) + '／屏宽 ' + W + '）');
    if (x.l < m.dc.l - 0.01 || x.r > m.dc.r + 0.01) bad.push(tag + (i ? '末' : '首') + '标签越出链路面板（' + x.l.toFixed(1) + '～' + x.r.toFixed(1) + '／面板 ' + m.dc.l.toFixed(1) + '～' + m.dc.r.toFixed(1) + '）'); }));
  for (let i = 1; i < m.keys.length; i++) {
    const a = Math.max.apply(null, m.keys[i - 1].lines.map(x => x.r)), b = Math.min.apply(null, m.keys[i].lines.map(x => x.l));
    if (a > b + 0.01) bad.push(tag + '第 ' + i + '、' + (i + 1) + ' 个标签文字互相压住'); }
}
async function runAll(undo) {
  const bad = []; const dir = fs.mkdtempSync('/Volumes/尿袋/草稿/d6125-'); const b = await launch();
  try {
    for (const W of [375, 320]) for (const inset of [0, 38]) for (const cs of CASES) {
      const file = path.join(dir, 'c.html'); fs.writeFileSync(file, html(W, inset, cs, undo));
      const p = await b.page(W, 900); await p.load(file, 900); const m = await p.eval(MEASURE);
      check(cs.nm + '@' + W + '/内缩' + inset + 'rpx ', W, m, bad); await p.close();
    }
  } finally { await b.close(); fs.rmSync(dir, { recursive: true, force: true }); }
  return bad;
}
(async () => {
  let fail = 0; const out = [];
  const css = rd('index.wxss');
  const fs24 = [/\.dckn\{[^}]*font-size:(\d+)rpx/.exec(css), /\.dckt\{[^}]*font-size:(\d+)rpx/.exec(css)];
  if (fs24.every(x => x && +x[1] >= 24)) out.push('  ✓ 标签字号 ≥24rpx（375 宽即 12px）'); else { fail++; out.push('  ✗ 标签字号低于 24rpx'); }
  const bad = await runAll(false);
  if (bad.length) { fail++; bad.slice(0, 30).forEach(x => out.push('  ✗ ' + x)); if (bad.length > 30) out.push('  … 共 ' + bad.length + ' 条'); }
  else out.push('  ✓ 375／320 × 两种内容宽 × 三种链：圆点中心与标签每行文字中线差 ≤2px、首尾不越屏不越面板、相邻标签不相压');
  const ub = await runAll(true);
  const align = ub.filter(x => /中线/.test(x)).length, edge = ub.filter(x => /越出/.test(x)).length;
  if (align > 0) out.push('  ✓ 撤修反证：还原后「圆点与文字中线」红 ' + align + ' 处' + (edge ? '、越界红 ' + edge + ' 处' : '')); else { fail++; out.push('  ✗ 撤修反证：还原后对齐断言没红（断言太松）'); }
  console.log(out.join('\n'));
  console.log(fail ? 'd6125 ✗ ' + fail + ' 处不过' : 'd6125 ✓ 问772 单据流转链圆点与标签对齐全过（含撤修反证）');
  process.exit(fail ? 1 : 0);
})();
