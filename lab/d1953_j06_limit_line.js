// d1953 · 2026-10-16 J06 回答局限；问217-3 起不再单独下发 lim 行，范围里真有被排除的东西（寄存货、未来单、作废单）时才在正文末尾补一句
//   1 库存类：「只算山晋国贸这本账，不含未来单」；按单据算的：「只算山晋国贸这本账，不含已作废单」
//   2 口径是真的：造一张寄存入库单、一张未来日期入库单、一张作废出库单、一张寄存出库单，数都不变（这句话才不算说谎）
//   3 价格、到货等口径不是这一句能说清的，不带；拒绝、候选、没调工具、客户岗、闻喜库都不带
//   4 快捷问题不经模型也带
// 撤修反证：不下发；库存换成单据那句；快捷路径不带
const K = require('./d1950_common');
const { U, ok, S } = K;
const STK = '只算山晋国贸这本账，不含未来单', ORD = '只算山晋国贸这本账，不含已作废单';
const F = { from: K.sh(-30), to: K.today };
async function suite(tag, rep) {
  const L = async (who, calls, q, add) => { const ai = K.mkFake(calls, rep.ai); const r = await (add ? (async () => { K.seed(); add(); K.as(U[who]._openid); const named = Array.from(new Set(ai.__calls || [])).filter(n => String(q || '问一下').indexOf(n) < 0); return ai.main({ action: 'assistant', question: (q || '问一下') + (named.length ? ' ' + named.join(' ') : '') }); })() : K.ask(ai, who, q)); return r.data || {}; };
  const tailOf = t => String(t || '').split('\n').pop();
  // 1 不再单独下发 lim 行（问217-3）
  K.seed();
  const a = await L('b', [['getStock', {}]], '库存');
  ok('1a', a.lim === undefined, tag + '1a 公司领导查库存不带 lim 行：「' + a.lim + '」');
  const b = await L('s', [['getOutbound', Object.assign({ party: 'FAKE_欠款客户' }, F)]], '出库');
  ok('1b', b.lim === undefined, tag + '1b 业务经理查出库不带 lim 行：「' + b.lim + '」');
  // 2 范围里真有被排除的东西，正文末句才有；没有就一句也不加
  ok('2a', !/只算山晋国贸这本账|不含未来单|不含已作废单/.test(a.text || '') && !/只算山晋国贸这本账|不含已作废单/.test(b.text || ''), tag + '2a 种子里没有寄存货／未来单／作废单：正文不带');
  const addIn = () => {
    S.orders.push({ _id: 'cs1', code: 'RK-CS1', mode: 'in', voided: false, date: K.sh(-2), party: '建龙供应商甲', stockOwner: 'FAKE_寄存方', createTime: new Date(), totalWeight: 100, totalPieces: 100, settleStatus: 'settled',
      items: [{ spec: K.SPEC, weight: 100, pieces: 100, settled: true, costPrice: 3000, costAmount: 300000 }] });
    S.orders.push({ _id: 'fu1', code: 'RK-FU1', mode: 'in', voided: false, date: K.sh(5), party: '建龙供应商甲', createTime: new Date(), totalWeight: 50, totalPieces: 50, settleStatus: 'settled',
      items: [{ spec: K.SPEC, weight: 50, pieces: 50, settled: true, costPrice: 3000, costAmount: 150000 }] });
  };
  const a2 = await L('b', [['getStock', {}]], '库存', addIn);
  ok('2b', a2.lim === undefined && tailOf(a2.text) === '只算山晋国贸这本账，不含未来单', tag + '2b 有寄存入库单、未来入库单：正文末句「' + tailOf(a2.text) + '」，lim「' + a2.lim + '」');
  const b2 = await L('s', [['getOutbound', Object.assign({ party: '客户甲' }, F)]], '出库', () =>   // 问354：作废单要属于本次问的客户才补句，夹具改成问的就是它所属的客户（断言不动）
     S.orders.push(Object.assign({}, S.orders.find(o => o._id === 'o1'), { _id: 'vo1', code: 'TH-VO1', voided: true })));
  ok('2c', b2.lim === undefined && /不含已作废单/.test(tailOf(b2.text)), tag + '2c 有作废单：正文末句「' + tailOf(b2.text) + '」');
  // 3 价格、到货、拒绝、候选、没调工具、客户岗都不带
  K.seed(); K.as(U.b._openid);
  const d = await L('b', [['getArrivals', {}]], '到货');
  const e = await L('b', [['getPriceHistory', {}]], '价格走势');
  ok('3a', !d.lim && !e.lim && !/不含/.test(tailOf(d.text) + tailOf(e.text)), tag + '3a 到货、价格走势不带');
  const g = await L('g', [['getStock', {}]], '现货');
  ok('3b', !g.lim && !/只算山晋国贸这本账/.test(g.text || ''), tag + '3b 客户岗不带');
  const r = await L('s', [['getCustomer', { party: 'ZZZ' }]], '客户档案');
  ok('3c', !r.lim && !/只算山晋国贸这本账/.test(r.text || ''), tag + '3c 拒绝不带');
  const nt = await L('b', [], '你好');
  ok('3e', !nt.lim && !/只算山晋国贸这本账/.test(nt.text || ''), tag + '3e 没调工具不带');
  // 4 快捷问题不经模型：有影响时正文含该句，没有 lim 行
  K.seed(); S.orders.push({ _id: 'cs1', code: 'RK-CS1', mode: 'in', voided: false, date: K.sh(-2), party: '建龙供应商甲', stockOwner: 'FAKE_寄存方', createTime: new Date(), totalWeight: 100, totalPieces: 100, settleStatus: 'settled',
    items: [{ spec: K.SPEC, weight: 100, pieces: 100, settled: true, costPrice: 3000, costAmount: 300000 }] });
  K.as(U.b._openid);
  const q = await K.mkAi(rep.ai).main({ action: 'assistant', quick: 'stock' });
  ok('4', q.ok && q.data.lim === undefined && /只算山晋国贸这本账/.test(tailOf(q.data.text)), tag + '4 快捷问题：lim「' + (q.data && q.data.lim) + '」，末句「' + tailOf(q.data && q.data.text) + '」');
}
// 2 口径为真：加了寄存货／未来单／作废单／寄存出库单以后，数不变
async function facts() {
  const asst = K.mkAsst(), ai = K.mkAi();
  const run = async (intent, args, who) => { const me = Object.assign({}, U[who]); K.as(me._openid); const x = await asst.answer(me, intent, args, K.today, ai._t.envLazy(me)); return JSON.stringify([x.text, x.table]); };
  K.seed(); const s0 = await run('stock', {}, 'b'), o0 = await run('outbound', Object.assign({}, F), 'b');
  S.orders.push({ _id: 'cs1', code: 'RK-CS1', mode: 'in', voided: false, date: K.sh(-2), party: '建龙供应商甲', stockOwner: 'FAKE_寄存方', createTime: new Date(), totalWeight: 100, totalPieces: 100, settleStatus: 'settled',
    items: [{ spec: K.SPEC, weight: 100, pieces: 100, settled: true, costPrice: 3000, costAmount: 300000 }] });
  S.orders.push({ _id: 'fu1', code: 'RK-FU1', mode: 'in', voided: false, date: K.sh(5), party: '建龙供应商甲', createTime: new Date(), totalWeight: 50, totalPieces: 50, settleStatus: 'settled',
    items: [{ spec: K.SPEC, weight: 50, pieces: 50, settled: true, costPrice: 3000, costAmount: 150000 }] });
  S.orders.push(Object.assign({}, S.orders.find(o => o._id === 'o1'), { _id: 'vo1', code: 'TH-VO1', voided: true, totalWeight: 77, items: [{ spec: K.SPEC, weight: 77, pieces: 7, salePrice: 3300, saleAmount: 3300, truck: '晋A77660' }] }));
  S.orders.push(Object.assign({}, S.orders.find(o => o._id === 'o1'), { _id: 'cs2', code: 'TH-CS2', stockOwner: 'FAKE_寄存方', totalWeight: 66, items: [{ spec: K.SPEC, weight: 66, pieces: 7, salePrice: 3300, saleAmount: 3300, truck: '晋A77660' }] }));
  const s1 = await run('stock', {}, 'b'), o1 = await run('outbound', Object.assign({}, F), 'b');
  ok('2a', s0 === s1, '2a 加寄存入库单、未来日期入库单，库存不变：' + (s0 === s1 ? '一致' : s0.slice(0, 60) + ' ≠ ' + s1.slice(0, 60)));
  ok('2b', o0 === o1, '2b 加作废出库单、寄存出库单，出库不变：' + (o0 === o1 ? '一致' : o0.slice(0, 60) + ' ≠ ' + o1.slice(0, 60)));
}
(async () => {
  console.log('\n【d1953】J06 回答末尾局限');
  await suite('', {});
  await facts();
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  await K.rev('又单独下发 lim 行', async () => { await suite('', { ai: [{ from: "    return done(Object.assign({ intent, quicks: quicksFor(me) }, sent, { hsig:", to: "    return done(Object.assign({ intent, quicks: quicksFor(me) }, sent, { lim: '只算山晋国贸这本账，不含未来单', hsig:" }] }); });
  await K.rev('没影响也补一句', async () => { await suite('', { ai: [{ from: "if (ln && text.indexOf(ln) < 0) text =", to: "text = text.replace(/\\s+$/, '') + '\\n只算山晋国贸这本账，不含未来单'; if (ln && text.indexOf(ln) < 0) text =" }] }); });
  await K.rev('有影响也不补', async () => { await suite('', { ai: [{ from: "if (ln) sent.text =", to: "if (false) sent.text =" }] }); });
  K.done('d1953');
})();
