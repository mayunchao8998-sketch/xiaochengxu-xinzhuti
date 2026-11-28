// d3096 · 2026-10-19 问088 工具层：L124 导出 kind 进 enum／L153 命名空间别名／L110 参数别名／L122 数字防呆／L151 缺参追问／L106+L154 分页／L150+L163 说明
//   对外工具名、参数名这一版不换（原名永远可用，新名也认）；说明总字数不超过改前（d2296 另锁）
// 撤修反证：别名不认、数字不校验、缺参照查、分页不切、enum 与导出清单对不上，套件必须变红
process.env.AI_PREROUTE = '0';
const K = require('./d3090_common');
const { ok } = K;
const { llm, S, as, seed: seed0, fake, d } = require('./d2050_common');
// 问1081-05：出库单要闻喜库确认（wxStatus）才算数，夹具的出库单一律补 done
const seed = extra => seed0(s => { if (extra) extra(s); (s.orders || []).forEach(o => { if (o.mode === 'out' && !o.wxStatus) o.wxStatus = 'done'; }); });
async function suite(rep) {
  const rTG = rep && rep.filter(x => x.f === 'tg'), rFN = rep && rep.filter(x => x.f === 'fn'), rIX = rep && rep.filter(x => x.f !== 'tg' && x.f !== 'fn');
  const TG = K.load('cloudfunctions/ai/toolguard.js', rTG && rTG.length ? { replace: rTG } : undefined);
  const ai = K.load('cloudfunctions/ai/index.js', rIX && rIX.length ? { replace: rIX } : undefined);
  const A = K.load('cloudfunctions/ai/assistant.js');
  const X = K.load('cloudfunctions/ai/exportx.js');
  // —— 纯函数
  ok('1', TG.canonName('stock_get') === 'getStock' && TG.canonName('getStock') === 'getStock' && TG.canonName('cust_overview') === 'getCustOverview', '153-1 命名空间名换回原名，原名不变');
  ok('2', Object.keys(TG.NS_ALIAS).every(k => (/^(stock|plan|settle|cust)_/.test(k) || k === 'price_sim' || k === 'price_lowsale') && A.TOOLS[TG.NS_ALIAS[k]]), '153-2 别名只用 stock_／plan_／settle_／cust_ 四个前缀（另 price_sim、price_lowsale 两个，问953-B11 加），且都指向真工具');
  const pr = n => A.TOOLS[n].parameters.properties;
  ok('3', TG.canonArgs({ customer_name: '甲客户' }, pr('getReceivables')).party === '甲客户' && TG.canonArgs({ date_from: '2026-09-01', date_to: '2026-09-10' }, pr('getOutbound')).from === '2026-09-01' && TG.canonArgs({ date_from: '2026-09-01' }, pr('getMyProfit')).start === '2026-09-01', '110-1 customer_name／date_from／date_to 换成本工具实际有的参数名');
  ok('4', TG.canonArgs({ party: 'x', customer_name: 'y' }, pr('getReceivables')).party === 'x', '110-2 模型自己写了原名的不覆盖');
  const nums = (a, n) => TG.checkNums(a, pr(n));
  ok('5', nums({ tons: '30吨', quote: '3300元', spec: 'x' }, 'getSellOrHold').args.tons === 30 && nums({ tons: '500公斤' }, 'getSellOrHold').args.tons === 0.5 && nums({ amountWan: '120万元' }, 'getCashEnough').args.amountWan === 120, '122-1 单位固定：吨、公斤折吨、万元、元');
  ok('6', nums({ tons: '很多' }, 'getSellOrHold').bad[0] === 'tons' && nums({ tons: -3 }, 'getSellOrHold').bad[0] === 'tons' && nums({ quote: 'abc' }, 'getSellOrHold').bad[0] === 'quote', '122-2 认不出、负数的回 bad，不猜');
  const tgv = A.TOOLS.getVehicleTrips;
  ok('7', TG.missingOf('getVehicleTrips', {}, tgv).join() === 'truck' && TG.missingOf('getVehicleTrips', { truck: '晋A12345' }, tgv).length === 0 && TG.missingOf('getHoldInterest', {}, A.TOOLS.getHoldInterest).join() === 'days', '151-1 缺车牌、缺天数要追问');
  const rows = Array.from({ length: 70 }, (_, i) => ({ i }));
  const p1 = TG.pageOf(rows, {}), p2 = TG.pageOf(rows, { format: 'detail' }), p3 = TG.pageOf(rows, { limit: 20, offset: 60 }), p4 = TG.pageOf(Array.from({ length: 120 }, (_, i) => ({ i })), { format: 'detail' });
  ok('8', p1.rows.length === 30 && p1.page.next === 30 && p2.rows.length === 70 && p2.page === null && p3.rows.length === 30 && p3.page.offset === 0 && p3.page.next === 30 && p4.rows.length === 100 && p4.page.next === 100, '154-1 brief 30 行、detail 一页 100 行；limit／offset 不再收，传了照忽略（3b-a）');
  // —— L124 导出 kind
  const en = A.TOOLS.exportFile.parameters.properties.kind.enum || [];
  ok('9', en.length === X.KINDS.length && X.KINDS.every(k => en.indexOf(k) >= 0), '124-1 exportFile 的 kind enum 与导出清单逐个一致（' + en.length + ' 个）');
  ok('10', A.TOOLS.exportFile.description.length <= 130 && /^导出文件用：/.test(A.TOOLS.exportFile.description) && /unit_bal 导寄存余额表/.test(A.TOOLS.exportFile.description), '124-2 说明只留一句（' + A.TOOLS.exportFile.description.length + ' 字），枚举搬进参数');
  seed(); as('o-bT');
  const bad = await X.answer({ role: 'boss' }, { kind: 'nope' }, '2026-09-20', {});
  ok('11', /kind 只能取：/.test(bad.text) && /flow 可带 cust、spec/.test(bad.text), '124-3 取值口径放进报错提示');
  // —— 说明
  ok('12', /未来单不算在库/.test(A.TOOLS.getStock.description) && /先进先出/.test(A.TOOLS.getHolding.description) && /先进先出/.test(A.TOOLS.getMargin.description), '163-1 数据字典进工具说明（未来单、先进先出）；价差 103 不在说明里（问1083-10 说明缩短、字数不加），判据挪到 12b 工具结果');
  // 问1101 #12b：价差 103 的口径在工具结果层（getPurchasePrice 的说明按问1083-10 不带 103）：给指导价 3300，采购价必须＝3300−103＝3197，且写明 103＝运费 93＋让价 10
  const FN = K.load('cloudfunctions/ai/finnum.js', rFN && rFN.length ? { replace: rFN } : undefined);
  const prRows = [{ _id: 'pq1', diameter: 18, category: '螺纹钢', date: '2026-09-10', mill: 3100, spread: 103, createTime: '2026-09-10T08:00:00Z' }];
  const pp = await FN.answer({ role: 'boss' }, 'fnPurchase', { spec: 'Φ18×9000', guide: 3300 }, '2026-09-10', { prices: async () => prRows }, {});
  ok('12b', pp && pp.data && pp.data.purchase === 3197 && pp.data.spread === 103 && /采购价 3,197\.00/.test(pp.text) && /价差＝运费 93＋让价 10/.test(pp.text), '1101 价差 103 判在工具结果：指导价 3300 → 采购价 3197（＝3300−103），并写明 103＝运费 93＋让价 10（' + String(pp && pp.text).slice(0, 60) + '…）');
  ok('13', ['getOutbound', 'getSales'].every(n => { const p = pr(n); return p.format && !p.limit && !p.offset && /brief 30 行；detail 100 行/.test(p.format.description); }), '154-2 列表类工具只带 format（brief 30 行、detail 100 行写在说明里），limit／offset 已删（3b-a）');
  // —— 经 ai.main 走一遍
  const seen = async (calls, q) => { seed(); const rec = {}; fake(calls.concat(calls, [{ say: '好的。' }]), rec); as('o-bT'); const r = await ai.main({ action: 'assistant', question: q, history: [] }); return { rec, r }; };
  let o = await seen([{ call: 'stock_get', args: {} }], '那个数据给我看看');
  ok('14', o.rec.seen.length > 0 && !/没有权限|未知|不存在/.test(o.rec.seen[0]) && /吨|在库/.test(o.rec.seen[0]), '153-3 模型写 stock_get 照样查到在库（' + String(o.rec.seen[0]).slice(0, 40) + '…）');
  o = await seen([{ call: 'getSellOrHold', args: { spec: 'Φ16×9000', tons: '很多', quote: 3300 } }], '那个数据给我看看');
  ok('15', o.rec.seen.some(x => /不是有效数字/.test(x)), '122-3 吨数认不出：回「不是有效数字」，不当 0 去算');
  o = await seen([{ call: 'getVehicleTrips', args: {} }], '那个数据给我看看');
  ok('16', o.rec.seen.some(x => /还差「车牌」/.test(x)), '151-2 没给车牌：回「还差车牌」，不查');
  // 分页：40 笔出库
  seed(s => { for (let i = 0; i < 40; i++) s.orders.push({ _id: 'ob' + i, code: 'SJTH-9' + i, mode: 'out', voided: false, date: d(2), party: '客户' + i, truck: '晋A' + (10000 + i), salesOpenid: 'o-sA', salesManager: '业务甲', orgUnit: '公司领导', channel: 'external', payStatus: 'unpaid', saleSettleStatus: 'settled', exported: true, totalWeight: 5, totalSale: 16500, items: [{ spec: 'Φ16×9000', weight: 5, pieces: 2, salePrice: 3300, saleAmount: 16500, truck: '晋A' + (10000 + i) }] }); });
  const rec2 = {}; fake([{ call: 'getOutbound', args: { from: d(10), to: d(0), limit: 10 } }, { call: 'getOutbound', args: { from: d(10), to: d(0), limit: 10 } }, { say: '好的。' }], rec2); as('o-bT');
  await ai.main({ action: 'assistant', question: '那个数据给我看看', history: [] });
  const sj = rec2.seen.filter(x => /"行":\[/.test(x));
  ok('17', sj.length > 0 && sj.every(x => !/offset 填/.test(x) && (JSON.parse(x.split('\n')[1]).table['行'] || []).length === 20), '154-3 老调用带 limit:10 照忽略：41 车给工具自己的 20 行，不再写 offset 翻页（3b-a）');
}
(async () => {
  console.log('\n【d3096】工具层 L124／L153／L110／L122／L151／L106／L154／L150／L163');
  await suite();
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  const T = (from, to) => ({ f: 'tg', from, to });
  await K.rev('别名不认', suite, [T("(typeof n === 'string' && own.call(NS_ALIAS, n)) ? NS_ALIAS[n] : n;", 'n;')]);
  await K.rev('数字不校验', suite, [T("if (!/^\\d+(\\.\\d+)?$/.test(s)) return { bad: true };", '')]);
  await K.rev('分页不切', suite, [T('if (rows.length <= lim && off === 0)', 'if (true)')]);
  await K.rev('缺参照查', suite, [{ from: 'if (miss.length) {', to: 'if (false) {' }]);
  await K.rev('数字防呆不接', suite, [{ from: 'if (nc.bad.length) {', to: 'if (false) {' }]);
  await K.rev('别名不换', suite, [{ from: 'const name = TG.canonName(name0);   // 问088 L153：命名空间别名换回原名', to: 'const name = name0;   // 问088 L153：命名空间别名换回原名' }]);
  await K.rev('分页不接', suite, [{ from: 'if (def.parameters.properties.limit) {', to: 'if (false) {' }]);
  const F = (from, to) => ({ f: 'fn', from, to });
  await K.rev('103 算成别的数', suite, [F('const p = core.r2(g - spread);', 'const p = core.r2(g - spread - 1);')]);
  await K.rev('103 的拆法不写', suite, [F("(spread === 103 ? '，价差＝运费 93＋让价 10' : '') + '）。' + tail('价格库当期价差', env)", "'）。' + tail('价格库当期价差', env)")]);
  K.done('d3096');
})();
