// -*- coding: utf-8 -*-
// d5164 · 问355-4／5：① 守则一字不动（agentSystem 输出对改前版逐岗位逐字相同；只按场景选段：slim 比 full 短、工具视图按场景只给相关几个）
//   ② 流式出字云函数侧（streamout.js）：分块无损、不切数字串、取块按序号只取新的、结束有 done 标记。前端未接线。
// 反证：D5164_MUT=1 让分块丢一个字、守则对比文被改一个字，对应条必须变红。末行「共 N 项，通过 M，失败 K」。
const path = require('path'), fs = require('fs'), cp = require('child_process');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const R = path.join(__dirname, '..'), AI = path.join(R, 'cloudfunctions/ai');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const MUT = process.env.D5164_MUT === '1';
const { load } = require('./load');
const cur = load('cloudfunctions/ai/assistant.js');
const BASE = '895794fb';   // 问355 开工前的提交
const tmp = path.join(AI, '__base_assistant.js');
fs.writeFileSync(tmp, cp.execFileSync('git', ['-C', R, 'show', BASE + ':cloudfunctions/ai/assistant.js'], { encoding: 'utf8', maxBuffer: 1 << 26 }));
let base; try { base = load('cloudfunctions/ai/__base_assistant.js'); } finally { fs.unlinkSync(tmp); }
const roles = ['sales', 'boss', 'guest', 'purchaser', 'admin', 'finance', 'keeper'];
let same = 0, tot = 0, slimShort = 0;
roles.forEach(role => {
  const me = { role, name: 'x', _openid: 'o-x' };
  [true, false].forEach(slim => {
    let a, b; try { a = cur.agentSystem(me, { slim }); b = base.agentSystem(me, { slim }); } catch (e) { return; }
    if (MUT) b = b.slice(0, 100) + '。' + b.slice(101);
    tot++; if (a === b) same++;
  });
  try { if (cur.agentSystem(me, { slim: true }).length <= cur.agentSystem(me, { slim: false }).length) slimShort++; } catch (e) { /* 无此岗位 */ }
});
ok(tot >= 8 && same === tot, '守则（agentSystem）对改前版逐字相同：' + same + '/' + tot + ' 份（含 slim／full 两种）');
ok(slimShort >= 4, '按场景选段：slim 不比 full 长（' + slimShort + ' 个岗位）');
const ST = require(path.join(AI, 'streamout.js'));
const chunk = (t, m) => { const c = ST.chunkText(t, m); return MUT ? c.map((x, i) => i === 0 ? x.slice(0, -1) : x) : c; };
const samples = ['本月出库 1,234.56 吨，涨幅 12.5%。钢厂报价不变；库存还有 98 吨（含在途）。需要的话再看明细。', '短句', '', '没有标点的一长串文字没有标点的一长串文字没有标点的一长串文字没有标点的一长串文字没有标点', '𠮷野家的牛肉饭一共卖了123456789.123元，表情😀也在。\n第二行：Φ18×9000 还有 98.000 吨。', '“已核对。”（见上）'];
ok(samples.every(t => [6, 12, 40].every(m => chunk(t, m).join('') === t)), '分块无损：块首尾相接＝原文，一字不增不减（6 段样本 × 3 种块长）');
const badCut = (a, b) => /\d$/.test(a) && (/^[\d%]/.test(b) || /^[.,]\d/.test(b));   // 数字串中间被切开
ok(samples.every(t => [6, 12, 40].every(m => { const c = chunk(t, m); return c.every((x, i) => i === 0 || !badCut(c[i - 1], x)); })), '不把数字串切开（相邻块交界不落在数字、小数点、千分位、百分号中间）');
ok(chunk(samples[0], 12).every(c => c.length <= 12 + 12), '块长受控（一般 ≤ 块长，数字串只许向后延伸）');
ok(!chunk(samples[4], 4).some(c => /^[\uDC00-\uDFFF]|[\uD800-\uDBFF]$/.test(c)), '不切在代理对中间');
(async () => {
  const rows = []; const writer = async r => { rows.push(r); };
  const reader = async (id, after) => rows.filter(r => r.id === id && r.seq > after);
  const n = await ST.push(writer, 'L1', samples[0], { max: 12 });
  ok(n === rows.length && rows[rows.length - 1].done === true && rows.slice(0, -1).every((r, i) => r.seq === i + 1 && r.done === false), '写块：序号从 1 连续、最后一条 done:true');
  const p1 = await ST.pull(reader, 'L1', 0);
  ok(p1.done === true && p1.chunks.map(c => c.text).join('') === samples[0], '取块：从头取全，拼起来＝原文，done 为真');
  const p2 = await ST.pull(reader, 'L1', 2);
  ok(p2.chunks.length === p1.chunks.length - 2 && p2.chunks[0].seq === 3, '取块：只取序号之后的新块（afterSeq=2 从第 3 块起）');
  const p3 = await ST.pull(reader, 'L1', p1.last);
  ok(p3.chunks.length === 0 && p3.done === false, '取块：已取完再取为空（不重复推）');
  const p4 = await ST.pull(reader, 'L2', 0);
  ok(p4.chunks.length === 0 && p4.done === false, '取块：别的留痕号取不到（按 id 隔开）');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})().catch(e => { console.log('失败 异常 ' + (e && e.stack || e)); process.exit(1); });
