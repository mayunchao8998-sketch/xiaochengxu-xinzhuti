// -*- coding: utf-8 -*-
// 问1188-03：把三版（改前 / 守则版 / 工具版）的 run276 结果出成「描述变更记录」要的矩阵，并封存指纹。
// 用法：node q1188_matrix.js --old old.json --mid mid.json --new new.json --old-dir <改前 cloudfunctions/ai> --mid-dir <中间版> --model stub|hunyuan [--dry]
//   --dry：不碰已封存的三份文件，写到 lab/aieval/out/q1188-dry/ 的副本里，验流程能通（桩空跑用）。
//   真跑：写 矩阵前后差/*.json、追加 描述变更记录.json 两条、封存 描述指纹.json（中间版→最终版）；守则指纹由脚本外 guidewatch --seal 封。
//   稳定＝改前该题全对；对转错＝改前全对、改后没全对（调用失败也算没对，只更严）；对转错＞0 则拒封存并列题号，按问1091-04 回退。
// 只读本地文件，不读密钥。
'use strict';
const fs = require('fs'), path = require('path');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const DRY = process.argv.includes('--dry');
const AIEV = path.join(__dirname, '..');
const DW = require('./descwatch.js'), VD = require('./visdiff.js');
const load = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const old = load(arg('old')), mid = load(arg('mid')), cur = load(arg('new'));
const oldDir = path.resolve(arg('old-dir')), midDir = path.resolve(arg('mid-dir')), model = arg('model', 'stub');
const rowOf = r => { const m = {}; r.rows.forEach(x => { m[x.id] = x; }); return m; };
function diff(a, b) {
  const ma = rowOf(a), mb = rowOf(b); const stable = Object.keys(ma).filter(k => ma[k].pass && !ma[k].pipe);
  const toWrong = stable.filter(k => !(mb[k] && mb[k].pass && !mb[k].pipe)), toRight = Object.keys(mb).filter(k => !(ma[k] && ma[k].pass) && mb[k].pass && !mb[k].pipe);
  return { 题数: Object.keys(ma).length, 基线稳定: stable.length, 对转错: toWrong.length, 错转对: toRight.length, 转错清单: toWrong, 模型调用次数: { 改前: a.tot.模型调用次数, 改后: b.tot.模型调用次数 } };
}
const OUTD = DRY ? path.join(AIEV, 'out', 'q1188-dry') : path.join(AIEV, '矩阵前后差');
fs.mkdirSync(OUTD, { recursive: true });
const FPF = DRY ? path.join(OUTD, '描述指纹.json') : DW.FP, RECF = DRY ? path.join(OUTD, '描述变更记录.json') : DW.REC;
if (DRY) { fs.copyFileSync(DW.FP, FPF); fs.copyFileSync(DW.REC, RECF); }
const recs = JSON.parse(fs.readFileSync(RECF, 'utf8'));
const items = [
  { item: 'guide', a: old, b: mid, dir: midDir, name: '问1188-03-guide-G6集采账期应收如实说-前后差', note: '问1188-03：守则 G6 改为自营、本部不说赊销应收，集采账期应收按工具结果如实说（字数不变），改前 vs 守则版，同卷同模型同判分。', off: [oldDir, midDir] },
  { item: 'tool:getReceivables', a: mid, b: cur, dir: DW.AIDIR, name: '问1188-03-getReceivables-加book集采-前后差', note: '问1188-03：getReceivables 加 book 参数、说明写集采账另有账期和应收台账，守则版 vs 工具版，同卷同模型同判分。', off: [midDir, DW.AIDIR] }
];
let bad = 0, fpState = null;
items.forEach(it => {
  const d = diff(it.a, it.b);
  let off = null; try { const v0 = VD.vis(it.off[0]); Object.keys(require.cache).filter(k => k.indexOf(it.off[0]) === 0).forEach(k => delete require.cache[k]); const v1 = VD.vis(it.off[1]); const ks = Object.keys(v0).filter(k => v0[k]); off = { 题岗对数: Object.keys(v0).length, 基线展开: ks.length, 对转错: ks.filter(k => !v1[k]).length }; } catch (e) { off = { 失败: String(e.message).slice(0, 80) }; }
  const rel = path.join('lab/aieval', DRY ? 'out/q1188-dry' : '矩阵前后差', it.name + '.json');
  fs.writeFileSync(path.join(OUTD, it.name + '.json'), JSON.stringify(Object.assign({ 模型: model, 卷: 'paper276.json' }, d, { 离线展开差: off }), null, 1) + '\n');
  console.log(it.item + '：卷 ' + d.题数 + ' 题，基线稳定 ' + d.基线稳定 + '，对转错 ' + d.对转错 + '，错转对 ' + d.错转对 + '，调用 ' + JSON.stringify(d.模型调用次数) + '，矩阵 ' + rel);
  if (d.对转错 > 0) { bad++; console.log('  对转错题号：' + d.转错清单.join('、') + ' → 不记录、不封存，按问1091-04 回退'); return; }
  if (!(d.基线稳定 > 0)) { bad++; console.log('  基线稳定题数为 0，记录无效（须正整数）'); return; }
  const c = DW.current(it.dir), hash = DW.flat(c)[it.item] || '';   // 工具被移除时现指纹里没有该项，toHash 记空串，与 descwatch.judge 同口径
  recs.push({ item: it.item, toHash: hash, matrix: rel, stable: d.基线稳定, stableToWrong: 0, note: it.note + (model === 'stub' ? '（桩空跑，非真调）' : '（真调混元）') });
  fpState = fpState || {}; fpState[it.item] = c;
});
if (bad) { console.log('描述变更记录未写入、指纹未封（有 ' + bad + ' 项不过）'); process.exit(1); }
fs.writeFileSync(RECF, JSON.stringify(recs, null, 1) + '\n');
// 封存：中间版 → 最终版，每步过 descwatch.judge
const base0 = JSON.parse(fs.readFileSync(FPF, 'utf8'));
for (const it of items) {
  const c = fpState[it.item], b = it === items[0] ? base0 : fpState['guide'];
  const j = DW.judge(c, b, recs, null);
  if (j.length) { console.log('拒绝封存（' + it.item + '）：' + j.join('；')); process.exit(1); }
  fs.writeFileSync(FPF, JSON.stringify(c, null, 1) + '\n'); console.log('封存描述指纹（' + it.item + (DRY ? '，副本' : '') + '）：工具 ' + Object.keys(c.tools).length + ' 个，目录 ' + c.catalog);
}
console.log(DRY ? '空跑通过：流程可走通，已封存文件未动（副本在 ' + OUTD + '）' : '描述指纹已封到最终版；接着跑 guidewatch --seal');
