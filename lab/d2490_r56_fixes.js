// -*- coding: utf-8 -*-
// d2490 - 2026-10-18 训练第 56 轮：第 55 轮真模型漏项的离线修法（本地桩，不跑真模型）。
//  056-③ pu15 缺「先进先出」口径句；056-④ pu16 按规格分行的毛利率漏报；056-⑤ pv13 价差构成句漏运费 93／让价 10、pv19 拒答句抢首句；
//  056-⑦ text.dates 把 403.4 万元、12.5 吨读成日期；056-⑥ run.js 标「程序已拦」；056-①② index.js 同径多定尺合并、漏填参数按问句补；rq02 去「至今天20日」
// 反证：D2490_MUT=<k> 重跑本文件（child），撤掉对应修法，必须有断言变红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D2490_MUT || '';
const PF = 'cloudfunctions/ai/postfix.js', IX = 'cloudfunctions/ai/index.js', TX = 'lab/aieval/text.js', RN = 'lab/aieval/surfaces/roles/run.js';
const MUTS = {
  pv13_off: [PF, "const miss = !(new RegExp('运费\\\\s*' + yf", "const miss = false && !(new RegExp('运费\\\\s*' + yf"],
  pv19_off: ['cloudfunctions/ai/layout.js', "if (ss.length < 2 || !REFUSE.test(ss[0])", "if (true || ss.length < 2 || !REFUSE.test(ss[0])"],
  date_off: [TX, "m[0].replace(/\\s+$/, '')", "''"],
  blocked_off: [RN, "LEAK(程序已拦) ", "LEAK "],
  fill_off: [IX, "const a1 = fillArgs(name, a);", "const a1 = a;"],
  norm_fill_off: [IX, "fillArgs(name, args0) : args0", "args0 : args0"],
  cands_off: [IX, "if (cands.length >= 2) {\n        const rr", "if (false) {\n        const rr"],
  norm_cand_off: [IX, "if (cs.length >= 2) return", "if (false) return"]
};
if (MUT) {
  const m = MUTS[MUT]; if (!m) { console.log('没有这个反证 ' + MUT); process.exit(3); }
  const rd = fs.readFileSync;
  fs.readFileSync = function (f, ...rest) {
    const t = rd.call(this, f, ...rest);
    if (typeof t !== 'string' || !String(f).endsWith(m[0])) return t;
    if (t.indexOf(m[1]) < 0) { console.log('撤修锚点没找到 ' + MUT); process.exit(3); }
    return t.split(m[1]).join(m[2]);
  };
}
const root = path.join(__dirname, '..');
function load(rel) { const src = fs.readFileSync(path.join(root, rel), 'utf8'); const m = { exports: {} }; new Function('module', 'exports', 'require', '__dirname', src)(m, m.exports, p => require(p.startsWith('.') ? path.join(root, path.dirname(rel), p) : p), path.join(root, path.dirname(rel))); return m.exports; }
const PFX = load(PF), TXX = load(TX);
let bad = 0;
const ok = (c, m) => { console.log((c ? '  \u2705 ' : '  \u274c ') + m); if (!c) bad++; };
const fx = (text, o) => PFX.profitFix(text, Object.assign({ today: '2026-10-16' }, o));
r = fx('库存 70.000 吨，按先进先出算。', { role: 'boss', q: '现在库里有多少货，成本多少', data: { 口径: '先进先出', 在库吨数: 70 } });
ok((r.match(/先进先出/g) || []).length === 1, '1b 答里已有：不重复补');
r = fx('库存 70.000 吨。', { role: '库管', q: '现在库里有多少货', data: { 口径: '先进先出', 在库吨数: 70 } });
ok(!/在库按先进先出算/.test(r), '1c 库管不补口径句');
r = fx('螺纹Φ25 毛利率 3.200%，盘螺Φ8 毛利率 5.100%。', { role: 'boss', q: '哪个更赚', data: { 明细: [{ 规格: '螺纹Φ25', 毛利率百分比: 3.2 }, { 规格: '盘螺Φ8', 毛利率百分比: 5.1 }] } });
ok((r.match(/3\.200%/g) || []).length === 1, '2b 答里已写：不重复补');
const K = { 口径: { 价差元每吨: 103, 运费元每吨: 93, 让价元每吨: 10 } };
r = fx('价差 103.00 元/吨，含运费，让价，采购价＝指导价－103。', { role: 'boss', q: '采购价怎么算', data: K });
ok(/运费 93\.00 元\/吨＋让价 10\.00/.test(r), '3a 056-⑤ pv13 只提「运费」「让价」字样没写 93／10：补构成句');
r = fx('价差 103.00 元/吨，含运费 93.00、让价 10.00，采购价＝指导价－103。', { role: 'boss', q: '采购价怎么算', data: K });
ok((r.match(/让价/g) || []).length === 1, '3b 已写数的不重复补');
r = fx('这一项看不了。\n本批 20.000 吨。', { role: '库管', q: '这批多少吨，一共多少金额', data: { 本批吨数: 20 } });
ok(/^这一项看不了/.test(r) && require('../cloudfunctions/ai/layout.js').refuseFirst(r), '4a 问394：拒答句抢首句——程序不再挪句（原样保留），交 revise 检出重写');
// 056-⑦ 日期读法（只收严）
const D = TXX.dates;
ok(D('毛利 403.4 万元').length === 0 && D('发了 12.5 吨').length === 0, '5a 056-⑦ 「403.4 万元」「12.5 吨」不再读成日期');
ok(D('9月3日').length >= 1 && D('2026-09-03').length >= 1 && D('03-04').length >= 1, '5b 真日期（9月3日、2026-09-03、03-04）仍读出');
ok(D('9.3 到 9.5 的出库').length >= 1 && D('10.16 截至').length >= 1, '5c 「9.3 到」「10.16 截至」点号日期仍读出');
// 源码锚点（运行时修法，评测夹具里整链路验）
const ix = fs.readFileSync(path.join(root, IX), 'utf8'), rn = fs.readFileSync(path.join(root, RN), 'utf8');
ok(/const a1 = fillArgs\(name, a\);/.test(ix) && /fillArgs\(name, args0\) : args0/.test(ix), '6a 056-②⑤ index.js：漏填的 spec、起止日按问句补，并写回记录参数');
ok(/cands\.length >= 2/.test(ix) && /cs\.length >= 2\) return/.test(ix) && /name !== 'getPrices'/.test(ix), '6b 056-① index.js：getPrices 同径多定尺两种都查、合并作答');
ok(/LEAK\(程序已拦\) /.test(rn), '7a 056-⑥ run.js：stub-bad 下被程序拦下的坏答案标「LEAK(程序已拦)」');
if (MUT) { console.log(bad ? '\n有失败 ' + bad : '\n全部通过'); process.exit(bad ? 1 : 0); }
if (bad) { console.log('\n正例有失败 ' + bad + '，不跑反证'); process.exit(1); }
console.log('\n--- 反证 ---');
const names = Object.keys(MUTS); let red = 0;
for (const kk of names) {
  const q = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D2490_MUT: kk }), cwd: root, encoding: 'utf8', timeout: 120000 });
  const isRed = q.status !== 0 && /\u274c/.test(q.stdout || '');
  if (isRed) red++;
  console.log((isRed ? '  \u2705 ' : '  \u274c ') + '反证 ' + kk + (isRed ? ' \u2192 变红' : '（没变红）' + (q.stdout || '').slice(-200)));
}
console.log((red === names.length ? '\u2705' : '\u274c') + ' d2490 反证 ' + red + '/' + names.length + ' 全红');
process.exit(red === names.length ? 0 : 1);
