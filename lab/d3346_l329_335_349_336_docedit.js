// d3346 · 问088 L329 就地改稿／L335 版本栈与锁定／L349 多处批注／L336 旁问（纯逻辑＋页面结构）。
// 样本照预览：三级螺纹 25 20.000×4,050.00；三级螺纹 32 12.500×4,120.00；盘螺 8 6.000×4,300.00；合计 38.500／158,300.00。
// 反证：撤掉任一处（改动波及别段、数字不对来源、不留版本、回退不还原、涉钱数自动落、旁问改稿、客户不留痕），本演练变红。
const L = require('./lib_d313x');
L.mutate({
  lock: ['miniprogram/pages/docedit/doc.js', "const seg = doc.segs.find(s => s.id === segId);\n  if (!seg) return { ok: false, msg: '没有这一段' };", "const seg = doc.segs.find(s => s.id === segId);\n  doc.segs.forEach(x => { if (x.kind === 'row' && x !== seg) x.price = x.price + 1; });\n  if (!seg) return { ok: false, msg: '没有这一段' };"],
  numchk: ['miniprogram/pages/docedit/doc.js', "if (bad.length) { doc.segs = before;", "if (false) { doc.segs = before;"],
  stack: ['miniprogram/pages/docedit/doc.js', "  push(doc, label, at);\n  return { ok: true, doc, changed", "  return { ok: true, doc, changed"],
  restore: ['miniprogram/pages/docedit/doc.js', "doc.segs = clone(t.segs);", "doc.segs = doc.segs;"],
  money: ['miniprogram/pages/docedit/doc.js', "money: isMoney(seg, cmd) }", "money: false }"],
  aside: ['miniprogram/pages/docedit/aside.js', "const a = answerFn ? answerFn(q) : null;", "const a = answerFn ? answerFn(q) : null; doc.segs.push({ id: 'x', kind: 'text', text: String(a) });"],
  guest: ['miniprogram/pages/docedit/aside.js', "if (role === 'guest' && typeof log === 'function')", "if (false)"],
  amt: ['miniprogram/pages/docedit/doc.js', "function amountOf(seg) { return r2(seg.tons * seg.price); }", "function amountOf(seg) { return seg.amt || 0; }"],
  entry: ['miniprogram/pages/ledgerdraft/index.wxml', 'bindtap="editIt"', 'bindtap="copy"']
});
const D = require('../miniprogram/pages/docedit/doc.js');
const mk = () => D.make([
  { id: 'r1', kind: 'row', name: '三级螺纹 25', tons: 20, price: 4050 },
  { id: 'r2', kind: 'row', name: '三级螺纹 32', tons: 12.5, price: 4120 },
  { id: 'r3', kind: 'row', name: '盘螺 8', tons: 6, price: 4300 },
  { id: 'n1', kind: 'text', name: '说明', text: '三级螺纹 25 出得比上期多，盘螺 8 这期没有出库。' }
], '09:41');
const rowsStr = d => JSON.stringify(d.segs.filter(s => s.kind === 'row').map(s => [s.id, s.tons, s.price]));
(async () => {
  let d = mk();
  const t0 = D.totals(d);
  L.ok(t0.tons === 38.5 && t0.yuan === 158300 && D.money(t0.yuan) === '158,300.00', '1 合计 38.500 吨／158,300.00 元，程序算');
  L.ok(D.amountOf(d.segs[0]) === 81000 && D.money(D.amountOf(d.segs[2])) === '25,800.00', '2 金额＝吨数×单价');
  // L335 选中盘螺 8 改单价：其余各格逐字锁定
  const before = rowsStr(d);
  const r = D.edit(d, 'r3', '单价改 4,280.00', null, '09:52');
  L.ok(r.ok && d.segs[2].price === 4280 && D.money(D.amountOf(d.segs[2])) === '25,680.00' && D.money(D.totals(d).yuan) === '158,180.00', '3 盘螺 8 单价 4,280.00：金额 25,680.00、合计 158,180.00（预览 V3）');
  L.ok(JSON.parse(rowsStr(d)).filter(x => x[0] !== 'r3').map(x => x.join()).join() === JSON.parse(before).filter(x => x[0] !== 'r3').map(x => x.join()).join() && d.segs[3].text === mk().segs[3].text, '4 其余各段逐字不变');
  L.ok(d.cur === 2 && d.vers.length === 2 && d.vers[1].label === '盘螺 8 单价', '5 每次改留一版，标注改了什么');
  L.ok(D.diffSegs(d).join() === 'r3', '6 改动段高亮＝与上一版比只有 r3');
  // 文字段：数字对来源
  const bad = D.edit(d, 'n1', '', '三级螺纹 25 出得比上期多 99 吨。', '09:53');
  L.ok(!bad.ok && bad.bad && bad.bad[0] === 99 && d.vers.length === 2, '7 文字里的 99 对不上来源：拒，不留版');
  const good = D.edit(d, 'n1', '', '三级螺纹 25 出得比上期多，盘螺 8 本期无出库。', '09:54');
  L.ok(good.ok && d.segs[3].text.indexOf('本期无出库') > 0 && d.vers.length === 3, '8 说明段改写（数字 25／8 在来源内）：通过，留一版');
  // 回退
  const bk = D.back(d, '09:55');
  L.ok(bk.ok && d.segs[3].text.indexOf('这期没有出库') > 0 && d.segs[2].price === 4280 && d.vers.length === 4 && d.vers[3].label === '回到 V2', '9 上一版：还原说明段、盘螺 8 仍 4,280.00，历史不丢（回到 V2 再留一版）');
  const rs = D.restore(d, 1, '09:56');
  L.ok(rs.ok && d.segs[2].price === 4300 && D.money(D.totals(d).yuan) === '158,300.00', '10 回到首稿：4,300.00／158,300.00');
  L.ok(!D.restore(d, 99).ok && !D.back(D.make([{ id: 'a', kind: 'text', text: 'x' }])).ok, '11 没有的版／已是首版：不动');
  // L349 批注
  d = mk();
  let ns = [];
  ns = D.annotate(ns, d, 'r1', '单价改 4,060.00');
  ns = D.annotate(ns, d, 'r3', '吨数改 6.500');
  ns = D.annotate(ns, d, 'n1', '改成一句话');
  L.ok(ns.length === 3 && ns[0].n === 1 && ns[2].n === 3 && ns[0].money && ns[1].money && !ns[2].money, '12 三条批注：行首编号 1／2／3，前两条涉金额，说明仅文字');
  L.ok(rowsStr(d) === rowsStr(mk()), '13 只留批注、不发之前稿不动');
  const snd = D.sendAll(d, ns, (seg, cmd) => '三级螺纹 25 出得比上期多，盘螺 8 没有出库。', '10:00');
  L.ok(snd.applied.length === 1 && snd.pending.length === 2 && d.segs[3].text.indexOf('盘螺 8 没有出库') > 0, '14 发出后：已改 1，待确认 2（涉钱数不自动落）');
  L.ok(d.segs[0].price === 4050 && d.segs[2].tons === 6, '15 涉钱数的两处没动，等确认');
  L.ok(D.confirmMoney(d, snd.pending, '10:01') === 2 && d.segs[0].price === 4060 && d.segs[2].tons === 6.5, '16 确认钱数后两条才落');
  L.ok(!D.edit(d, 'r1', '改一下', null).ok && !D.edit(d, 'r1', '单价改 0', null).ok, '17 行段没说改哪项／数无效：拒');
  // L336 旁问
  d = mk();
  const snap = JSON.stringify(d), logs = [];
  const a = D.aside(d, '三级螺纹 25 还有多少可用', () => ({ onhand: 86.4, out: 28, free: 58.4 }), 'sales', x => logs.push(x));
  L.ok(a.draftUntouched && JSON.stringify(d) === snap && a.answer.free === 58.4 && logs.length === 0, '18 旁问：草稿不变，答案不进稿');
  const g = D.aside(d, '价格多少', () => '略', 'guest', x => logs.push(x));
  L.ok(g.draftUntouched && logs.length === 1 && logs[0].q === '价格多少', '19 客户岗位旁问一律留痕');
  // 页面结构
  const wx = L.src('miniprogram/pages/docedit/index.wxml'), js = L.src('miniprogram/pages/docedit/index.js'), app = L.src('miniprogram/app.json');
  L.ok(/"root": "pages\/docedit"/.test(app), '20 页面放分包');
  L.ok(/批注（条）/.test(wx) && /涉金额/.test(wx) && /仅文字/.test(wx) && /已改（处）/.test(wx) && /待确认（处）/.test(wx) && /确认钱数/.test(wx) && /一起发给 AI/.test(wx), '21 批注半屏／数格文案照预览');
  L.ok(/版本记录/.test(wx) && /回到此版/.test(wx) && /改这段/.test(wx) && /撤销/.test(wx), '22 版本半屏／改这段／撤销');
  L.ok(/\.lite \.sheet/.test(L.src('miniprogram/pages/docedit/index.wxss')), '23 .lite 降级帧');
  L.ok(/bindtap="editIt"/.test(L.src('miniprogram/pages/ledgerdraft/index.wxml')), '24 出账稿页有「改稿」入口');
  L.done(__filename, { lock: 1, numchk: 1, stack: 1, restore: 1, money: 1, aside: 1, guest: 1, amt: 1, entry: 1 });
})().catch(e => { console.error(e); process.exit(2); });
