// d1962 · 2026-10-16 J10 周报每个数带来源单号、另起一条路核对，对不上的数不出（标待核）
//   1 公司领导问经营：data.src 有入库单号、出库单号（含吨、毛利），hold 为空，数照出
//   2 来源吨加总＝答案里的吨（入库、销售）；来源毛利加总＝答案毛利（差一分钱内）
//   3 来源里不带客户、价格（只有 code/id/t/g）
//   4 分公司领导、业务经理不带来源（单号层不给）
//   5 来源某张出库单的吨被改（模拟对不上）：销售、毛利、直发不出数，text 写待核，表格待核，不出「比上期」
//   6 对得上的单不受牵连：入库仍出数
// 撤修反证：核对函数不报错、hold 不生效，套件必须变红
const K = require('./d1900_common');
const { U, ok } = K;
const asstFn = async (rep, who) => {
  const a = K.mkAsst(rep), dat = K.load('cloudfunctions/ai/data.js'), me = Object.assign({}, who);
  const env = { asOf: () => '', orders: () => dat.orders(), ownOrders: () => dat.scopedOrders(me), prices: () => dat.prices(), plans: () => dat.scopedPlans(me) };
  K.as(who._openid);
  return a.answer(me, 'bizSummary', { period: 'custom', start: '2020-01-01', end: K.today }, K.today, env);
};
const BREAK = { from: 'core.verifyBiz(r, allB)', to: 'core.verifyBiz(Object.assign({}, r, { trace: { in: r.trace.in, out: r.trace.out.map((x, i) => i ? x : Object.assign({}, x, { milli: x.milli + 1000 })) } }), allB)' };
async function suite(tag, rep) {
  K.seed();
  const r1 = await asstFn(rep && rep.n, U.b), d = r1.data || {}, s = d.src || {};
  ok('1', s.in && s.in.length >= 1 && s.out && s.out.length >= 1 && Array.isArray(d.hold) && d.hold.length === 0 && /销售 \d/.test(r1.text), tag + '1 公司领导：来源有入库 ' + (s.in || []).length + ' 张、出库 ' + (s.out || []).length + ' 张，无待核，数照出');
  const wkr = await (async () => { const a = K.mkAsst(rep && rep.n), dat = K.load('cloudfunctions/ai/data.js'), me = Object.assign({}, U.b); K.as(me._openid); return a.answer(me, 'bizSummary', { period: 'week' }, K.today, { asOf: () => '', orders: () => dat.orders(), ownOrders: () => dat.scopedOrders(me), prices: () => dat.prices(), plans: () => dat.scopedPlans(me) }); })();
  const cust = await (async () => { const a = K.mkAsst(rep && rep.n), dat = K.load('cloudfunctions/ai/data.js'), me = Object.assign({}, U.b); K.as(me._openid); return a.answer(me, 'bizSummary', { period: 'custom', start: '2026-09-01', end: '2026-09-10' }, K.today, { asOf: () => '', orders: () => dat.orders(), ownOrders: () => dat.scopedOrders(me), prices: () => dat.prices(), plans: () => dat.scopedPlans(me) }); })();
  ok('1b', wkr.data && wkr.data.label === '本周' && /至/.test(cust.data && cust.data.label || '') , tag + '1b 问本周 label=「' + (wkr.data && wkr.data.label) + '」；问自定区间 label=「' + (cust.data && cust.data.label) + '」（前端据此写「本周周报」或日期区间）');
  const sum = (a, k) => Math.round((a || []).reduce((n, x) => n + x[k], 0) * 1000) / 1000;
  ok('2', Math.abs(sum(s.out, 't') - d.saleW) < 0.0011 && Math.abs(sum(s.out, 'g') - d.gross) <= 1 && /采购入库 21\.000 吨/.test(r1.text) && Math.abs(sum(s.in, 't') - 21) < 0.0011, tag + '2 来源吨加总＝销售 ' + d.saleW + '、入库 21，来源毛利加总 ' + sum(s.out, 'g') + '＝毛利 ' + d.gross);
  ok('3', JSON.stringify(s).indexOf('客户') < 0 && JSON.stringify(s).indexOf('Price') < 0 && Object.keys((s.out || [{}])[0]).sort().join() === 'code,g,id,t', tag + '3 来源只有单号、id、吨、毛利');
  K.seed();
  const r4 = await asstFn(rep && rep.n, U.u), r4s = await asstFn(rep && rep.n, U.s);
  ok('4', !(r4.data && r4.data.src) && !(r4s.data && r4s.data.src), tag + '4 分公司领导、业务经理不带来源单号');
  K.seed();
  const r5 = await asstFn([BREAK].concat((rep && rep.n) || []), U.b), d5 = r5.data || {}, t5 = r5.table || [];
  const rowOf = n => t5.filter(x => x.项目 === n)[0] || {};
  ok('5a', d5.hold && d5.hold.indexOf('out') >= 0 && d5.hold.indexOf('gross') >= 0 && d5.sale === null && d5.gross === null && d5.saleW === null, tag + '5a 出库对不上：hold=' + JSON.stringify(d5.hold) + '，销售、毛利不出数');
  ok('5b', /销售来源单号对不上，不报数/.test(r5.text) && r5.text.indexOf('待核') < 0 && !/销售 \d/.test(r5.text) && !/毛利 \d/.test(r5.text) && !/比上期/.test(r5.text), tag + '5b 文字写待核、不出销售数、不出毛利、不出比上期：「' + String(r5.text).slice(0, 70) + '」');
  ok('5c', rowOf('出库').吨 === '—' && rowOf('直发').吨 === '—' && rowOf('毛利').万元 === '—', tag + '5c 表格出库、直发、毛利为「—」（不出待核）');
  ok('6', /采购入库 21\.000 吨/.test(r5.text) && rowOf('入库').吨 !== '待核', tag + '6 对得上的入库仍出数');
}
(async () => {
  console.log('\n【d1962】J10 来源单号与核对');
  await suite('', { n: null });
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  const rev = async (name, rep) => {
    const b0 = K.badN(), log = console.log, lines = [];
    console.log = x => lines.push(x);
    try { await suite('', { n: rep }); } catch (e) { lines.push('  ❌ 抛错 ' + e.message); }
    console.log = log;
    const red = lines.filter(l => /❌/.test(l)); K.resetBad(b0);
    ok('r', red.length > 0, '反证 ' + name + '：撤回后红了 ' + red.length + ' 条（' + (red[0] || '').replace(/^\s*❌\s*/, '').slice(0, 60) + '…）');
  };
  await rev('待核不拦文字里的数', [{ from: "(hold.indexOf('out') >= 0 ? '销售待核（来源单号对不上）。' : bOk ? '销售 '", to: "(bOk ? '销售 '" }]);
  await rev('不带周期标签', [{ from: 'J10 ? { label: label, inW:', to: 'J10 ? { inW:' }]);
  await rev('核对函数不报错', [{ from: 'hold = vf ? vf.hold : []', to: 'hold = []' }].concat([]));
  await rev('分公司领导也带来源', [{ from: "&& !W && !(me.role === 'boss' && data.unitScope(me)) && r.trace", to: '&& r.trace' }]);
  K.done('d1962');
})();
