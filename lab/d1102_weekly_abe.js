// d1102 周报 A/B/E + 吨三位 + 未结清订单金额 + 在库口径版本：每一条都带一份「把实现改坏」的临时副本，必须报红
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const rd = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const tmpFiles = [];
function mutate(rel, from, to, tag) {   // 返回改坏后的源码；找不到锚点直接失败，防反证空转
  const s = rd(rel);
  assert(from instanceof RegExp ? from.test(s) : s.includes(from), '反证锚点没找到：' + rel + ' ' + from);
  return from instanceof RegExp ? s.replace(from, to) : s.split(from).join(to);
}
function loadModule(rel, src) {         // 把（改坏的）源码放到同目录临时文件里 require，跑完删
  const tmp = path.join(ROOT, path.dirname(rel), '_d1102_' + path.basename(rel));
  fs.writeFileSync(tmp, src); tmpFiles.push(tmp);
  delete require.cache[tmp];
  return require(tmp);
}
process.on('exit', () => tmpFiles.forEach(f => { try { fs.unlinkSync(f); } catch (e) {} }));
let n = 0;
function ok(c, m) { n++; assert(c, m); console.log('PASS', m); }
function red(fn, m) { n++; let threw = false; try { fn(); } catch (e) { threw = true; } assert(threw, '反证应报红却通过：' + m); console.log('PASS 反证红：' + m); }

// ---------- 夹具 ----------
const log = console.log; console.log = () => {};
const base = require('./d600_weeklyreport_math.js'); console.log = log;
const fx = (mut) => { const i = JSON.parse(JSON.stringify(base.input)), d = JSON.parse(JSON.stringify(base.docs));
  d[1].items[0].settled = false; d[1].items[0].costPrice = 0; delete d[1].items[0].costAmount;      // 9-21 进货暂估
  i.sources.orders.rows = d; i.approvalHours = 24;
  i.sources.plans.rows = [{ _id: 'p1', status: 'pending', createTime: '2026-10-01T00:00:00Z' }, { _id: 'p2', status: 'pending', createTime: '2026-09-30T00:00:00Z' }];
  return Object.assign(i, mut || {}); };
const tons3 = m => (m / 1000).toFixed(3);
const mk = (f, S, C, extra) => Object.assign({ ready: true, complete: true, period: { kind: 'week' }, summary: Object.assign({ grossFen: 1000000, pendingMilli: 0 }, S), comparison: Object.assign({ grossFen: 600000 }, C), factors: f, bottlenecks: [], missing: [] }, extra || {});
const ex = (v, p, c) => ({ exact: { volume: { numerator: String(v * 100), denominator: '1' }, price: { numerator: String(p * 100), denominator: '1' }, cost: { numerator: String(c * 100), denominator: '1' } } });

// ---------- A：结论句 ----------
function checkSay(SAY) {
  const t = (v, p, c, kind, diffFen) => SAY.conclusion(mk(ex(v, p, c), { grossFen: 600000 + (diffFen === undefined ? v + p + c : diffFen) * 100 }, {}, { period: { kind } }), tons3);
  // 问810：结论句固定两行「本周毛利比上周同期」＋「多/少 X 万元，多/少 Y%」；主因（卖得多了…）只留作 cause 字段，不进句子
  const c1 = t(3000, 2000, -1000, 'week');
  ok(c1.text === '本周毛利比上周同期 多 0.400 万元，多 66.7%' && c1.pre === '本周毛利比上周同期' && c1.verb === '多' && c1.amt === '0.400 万元' && c1.pct === '66.7%' && c1.cause === '卖得多了', '量最大且正：两行句＋主因 cause 卖得多了');
  ok(t(-3000, 100, 100, 'week').cause === '卖得少了', '量最大且负：卖得少了');
  ok(t(100, 3000, 100, 'week').cause === '售价高了', '价正：售价高了');
  ok(t(100, -3000, 100, 'week').cause === '售价低了', '价负：售价低了');
  ok(t(100, 100, 3000, 'week').cause === '进价低了', '成本正（成本因素带来的毛利增加）：进价低了');
  ok(t(100, 100, -3000, 'week').cause === '进价高了', '成本负：进价高了');
  ok(t(1000, -3000, 500, 'week').cause === '售价低了', '取绝对值最大的一份，不是代数最大');
  ok(!/主要是/.test(c1.text) && c1.post === '', '句子里不再出「主要是」');
  ok(t(3000, 2000, -1000, 'lastWeek').pre === '上周毛利比上上周', '期间说法 上周/上上周');
  ok(t(3000, 2000, -1000, 'month').pre === '本月毛利比上月同期', '期间说法 本月/上月同期');
  ok(t(3000, 2000, -1000, 'custom').pre === '这段时间毛利比上一段', '期间说法 这段时间/上一段');
  const less = t(-3000, -2000, 1000, 'week');
  ok(less.pre === '本周毛利比上周同期' && less.verb === '少' && less.amt === '0.400 万元' && less.pct === '66.7%' && less.cls === 'dn', '变少：少 0.400 万元、少 66.7%、降色');
  const flat = SAY.conclusion(mk(ex(0, 0, 0), { grossFen: 600000 }, {}), tons3);
  ok(flat.flat && flat.pre === '本周毛利比上周同期' && flat.flatTxt === '持平' && flat.amt === '' && flat.pct === '', '差为零：持平');
  ok(SAY.conclusion(mk(ex(1, 1, 1), { grossFen: 600030 }, {}), tons3).flat, '差不到 0.0005 万元也读持平，不写 0.000 万元');
  ok(t(3000, 3000, 3000, 'week', 9000).cause === '卖得多了', '并列取量');
  // 降级：不出句
  ok(SAY.conclusion(mk(null, {}, {}), tons3) === null, '拆不了因素：整句不出，不编原因');
  ok(SAY.conclusion(Object.assign(mk(ex(1, 2, 3)), { ready: false }), tons3) === null, '没就绪不出句');
  ok(SAY.conclusion(Object.assign(mk(ex(1, 2, 3)), { complete: false }), tons3) === null, '取数不完整不出句');
  ok(SAY.conclusion(Object.assign(mk(ex(1, 2, 3)), { comparison: null }), tons3) === null, '没有比较期不出句');
  ok(SAY.conclusion(Object.assign(mk(ex(1, 2, 3)), { bottlenecks: [{ code: 'VERSION_MISMATCH' }] }), tons3) === null, '版本不同不出句');
  ok(SAY.conclusion(Object.assign(mk(ex(1, 2, 3)), { missing: ['UNIT_COMPARISON_SPECS_NOT_SEALED'] }), tons3) === null, '比较期未封存不出句');
  // 暂估 / 待核不被盖住
  const hid = SAY.conclusion(Object.assign(mk(ex(3000, 2000, -1000), { pendingMilli: 4000 }), { bottlenecks: [{ code: 'ESTIMATE_NOT_SETTLED', quantityMilli: 15000 }] }), tons3);
  // 问1166 旧：ok(hid.note === '含暂估 15.000 吨，待核 4.000 吨未计入', '暂估、待核吨数随句写出');
  ok(hid.note === '含暂估 15.000 吨，缺进价或售价 4.000 吨未计入', '暂估、缺进价或售价吨数随句写出');
  ok(!/待核|磅差|‰/.test(hid.note), '句中不得含 待核/磅差/‰');
  ok(SAY.conclusion(mk(ex(3000, 2000, -1000), {}), tons3).note === '', '没有暂估、待核则不写');
}
const SAYP = 'miniprogram/pages/report/weeklysay.js';
checkSay(require('../' + SAYP));
const sayBad = (from, to, m) => red(() => checkSay(loadModule(SAYP, mutate(SAYP, from, to))), m);
sayBad("['卖得多了', '卖得少了']", "['卖得少了', '卖得多了']", '量的两句说反');
sayBad("['售价高了', '售价低了']", "['售价低了', '售价高了']", '价的两句说反');
sayBad("['进价低了', '进价高了']", "['进价高了', '进价低了']", '成本的两句说反');
sayBad('abs(k) * BigInt(ex[best].denominator) > abs(best)', 'abs(k) * BigInt(ex[best].denominator) < abs(best)', '取最小而不是最大');
sayBad("week: ['本周', '上周同期']", "week: ['本周', '上上周']", '期间说法写错');
sayBad('if (diff === 0 || Number(wan) === 0) {', 'if (false) {', '持平被吞');
sayBad("if (B.some(b => b && b.code === 'VERSION_MISMATCH')) return null;", '', '版本不同仍出句');
sayBad("if (est) notes.push", "if (false) notes.push", '暂估说明被藏');
// 问1166 旧锚点：if (S.pendingMilli > 0) notes.push（已对不上现源码 r.summary.pendingMilli）
sayBad("if (r.summary.pendingMilli > 0) notes.push", "if (false) notes.push", '缺进价或售价说明被藏');
sayBad('|| !r.factors) return null', ') return null', '没有拆分仍出句');

// ---------- 服务端：E 的 ref、B 的口径、6 的版本 ----------
const WR = 'cloudfunctions/api/weeklyreport.js';
function checkServer(W) {
  const r = W.build(fx());
  const by = c => r.bottlenecks.filter(b => b.code === c)[0];
  ok(JSON.stringify(by('ESTIMATE_NOT_SETTLED').ref.ids) === '["i2"]', '暂估：只带暂估的入库单（i2），不带已结算的 i1');
  // 2026-10-17 审核：9612951e W8「结算没核只数本期」——本期 9-28，o1（9-20）是早于本期的老单，不进本期
  ok(JSON.stringify(by('SALE_SETTLEMENT_PENDING').ref.ids) === '["o2"]', '结算没核：只带本期没核的出库单（9-20 的 o1 早于本期不算）');
  ok(JSON.stringify(by('APPROVAL_DELAYED').ref.ids) === '["p2","p1"]', '等审批：按等待从久到短（p2 先于 p1）');
  ok(by('APPROVAL_DELAYED').ref.total === 2 && by('APPROVAL_DELAYED').ref.capped === false, 'ref 带总数与是否截断');
  ok(!('ref' in by('PENDING')), '待核（不是单据项）不带 ref，不造假链接');
  ok(r.inventoryValuationVersion === 'inv-fifo-v1' && r.calculationVersion === 'weekly-fifo-v1', '在库口径版本独立，FIFO 版本不变');
  ok(r.inventoryComparable === true && r.inventoryComparison && r.inventoryComparison.quantityMilli === -20000, '版本相同：出在库吨差');
  const o = W.build(fx({ comparisonInventoryVersion: 'inv-other' }));
  ok(o.inventoryComparable === false && o.inventoryComparison === null, '在库版本不同：不出在库差额');
  ok(o.comparison && o.factors && o.comparison.grossFen !== undefined, '在库版本不同时盈亏比较照常');
  ok(r.inventory.valueLabel === '在库货值' && r.inventory.cutoff === '2026-09-28' && /先进先出/.test(r.inventory.valueBasis), '在库货值带口径与截止日');
  // 2026-10-17 审核：9612951e W 组删未结清订单金额（先款后货，不做应收类）——周报 inventory 不再带应收数与口径
  ok(!('receivableFen' in r.inventory) && !('receivableBasis' in r.inventory), '周报不再带应收（未结清订单金额）');
  // 手算（10-09 Codex §一-3 混堆按比例出，d1c7e392 movingPool）：09-01 入 25 吨@3000；09-20 出 10 → 15 吨有价；09-21 入 15 吨无价（暂估 costPrice 0）→ 30 吨＝15 有价＋15 未计价；
  //   09-28 出 20 吨按比例：有价 20×15/30＝10、未计价 10 → 余 10 吨＝有价 5 吨（5×3000＝15,000 元）＋未计价 5 吨。旧期望 10000 是旧算法「先扣有价货」的结果（Codex 判不可任选先扣有价货）。
  ok(r.inventory.unpricedMilli === 10000 && r.inventory.quantityMilli === 10000 && r.inventory.bookValueFen === 0, '未定价吨单列（2026-10-11 先进先出：09-28 出 20 先扣老层有价 15 吨再扣未计价 5 吨，余 10 吨全是未计价、货值 0；原移动加权混堆按比例 有价 5 吨 15,000 元＋未计价 5 吨）');
  const big = fx(); big.sources.orders.rows = big.sources.orders.rows.concat(Array.from({ length: 320 }, (_, i) => ({ _id: 'x' + i, code: 'OUT-X' + i, mode: 'out', date: '2026-09-28', orgUnit: '电商分公司', salesOpenid: 'fake-sales-a', payStatus: 'unpaid', items: [{ spec: 'Φ16×9000', weight: 0.001, saleAmount: 1 }] })));
  const bg = W.build(big).bottlenecks.filter(b => b.code === 'SALE_SETTLEMENT_PENDING')[0];
  ok(bg.ref.ids.length === 300 && bg.ref.total === 321 && bg.ref.capped === true, '单据太多：截 300 张并明说总数、已截断（W8 只数本期：320＋o2＝321，9-20 的 o1 不算）');
}
checkServer(require('../' + WR));
const srvBad = (from, to, m) => red(() => checkServer(loadModule(WR, mutate(WR, from, to))), m);
srvBad("l.est && l.src && (!q.inScope || q.inScope(l.src))", 'l.src', '暂估把不暂估的也带上');
srvBad("delayed.sort((a, b) => new Date(a.createTime).getTime() - new Date(b.createTime).getTime());", '', '审批不按等待排序');
srvBad("const INV_VERSION = 'inv-fifo-v1'", "const INV_VERSION = 'x'", '在库版本号被改');
srvBad("q.comparisonInventoryVersion === INV_VERSION", 'true', '版本不同仍出差额');
srvBad("valueLabel: '在库货值'", "valueLabel: '账面货值'", '在库货值叫回旧名');
srvBad(/const REF_MAX = \d+/, 'const REF_MAX = 1000', '不截断');

// ---------- 页面：B 命名、4 吨三位、5 命名、E 可点 ----------
function pageView(src, jump) {
  const c = { require: m => /weeklysay/.test(m) ? require('../miniprogram/pages/report/weeklysay.js') : (/reportjump/.test(m) ? Object.assign({ canJump: () => true }, jump || {}) : { specShort: s => s }), Page() {} };
  vm.runInNewContext(src + '\nthis.render = view;', c, { filename: 'report.js' });
  return c.render;
}
const PG = 'miniprogram/pages/report/index.js';
function checkPage(src) {
  const rep = W0 => { const r = W0.build(fx()); return r; };
  const r = rep(require('../' + WR));
  const v = pageView(src)(r, { fundOk: true });
  const inv = k => v.inv.filter(x => x.k === k)[0];
  ok(inv('value').cells[0].k === '货值（万元）' && inv('value').tap === true, '货值：数格标签带单位、整组可点');
  ok(!/账面货值|非 FIFO/.test(JSON.stringify(v.inv)), '卡片上没有「账面货值·非 FIFO」灰字');
  ok(!inv('recv') && !/未结清|应收/.test(JSON.stringify(v.inv)), '页面不再出未结清订单金额行（W 组删）');
  const vb = pageView(src)(require('../'+WR).build(base.input), { fundOk: true });
  ok(inv('stock').cells[0].v === '10.000' && vb.cards.filter(c => c.key === 'tons')[0].val === '20.000', '吨三位小数（在库吨、出库吨）');
  ok(/^[+−]\d+\.\d{3}$/.test(inv('stock').cells.filter(c => /^比上周同期/.test(c.k))[0].v), '在库吨差额三位小数');
  const st = v.stuck.map(x => x.k + ':' + x.tap).join('|');
  ok(/est:true/.test(st) && /settle:true/.test(st) && /delay:true/.test(st), '卡在哪三行可点');
  ok(v.stuck.filter(x => x.k === 'est')[0].v === '10.000', '暂估吨三位（问094-6-01：卡在哪读暂估层剩余在库吨 15−5＝10；原 15 是暂估入库总吨，口径已换，数更小更严）');
  const v2 = pageView(src, { canJump: () => false })(r, { fundOk: true });
  ok(v2.stuck.every(x => !x.tap), '没有 ref（旧快照、分公司快照）的行不可点');
  const o = pageView(src)(Object.assign({}, r, { inventoryComparable: false, inventoryComparison: null }), { fundOk: true });
  { const cc = o.inv.filter(x => x.k === 'stock')[0].cells.filter(c => /^比上周同期/.test(c.k)); ok(cc.length === 1 && /版本不同，暂不比较/.test(cc[0].v), '在库版本不同：对比格写「版本不同，暂不比较」'); }
  ok(!!v.con && /毛利/.test(v.con.text), '页面带结论句');
  const dg = pageView(src)(Object.assign({}, r, { comparison: null }), { fundOk: true });
  ok(dg.con === null, '降级帧：不出结论句');
}
checkPage(rd(PG));
const pgBad = (from, to, m) => red(() => checkPage(mutate(PG, from, to)), m);
pgBad("label: '在库货值'", "label: '账面货值（现行口径·非 FIFO）'", '在库货值叫回旧名');
pgBad("    if (ctx.fundOk) inv.push({ k: 'fund'", "    inv.push({ k: 'recv', label: '未结清订单金额', v: '0', u: '万' }); if (ctx.fundOk) inv.push({ k: 'fund'", '未结清订单金额行加回来');
pgBad(/const tonsOf = milli => \(num\(milli\) \? fixed\(milli \/ 1000, 3\)/, "const tonsOf = milli => (num(milli) ? fixed(milli / 1000, 1)", '吨退回一位小数');
pgBad('tap: RJ.canJump(', 'tap: false && RJ.canJump(', '卡在哪不可点');
pgBad('版本不同，暂不比较', '', '版本不同不说明');
pgBad('con: SAY.conclusion(r, tonsOf)', 'con: null', '结论句不挂到页面');

// ---------- 跳转：参数来自服务端、历史期明说 ----------
function mkRJ(src) {
  const calls = { go: [], open: [], goTab: [], modal: [], ctx: [], store: {} };
  const ctx = { module: { exports: {} }, Date, JSON, Array, Object, Number, String, encodeURIComponent,
    wx: { setStorageSync: (k, v) => { calls.store[k] = v; }, getStorageSync: k => calls.store[k], removeStorageSync: k => { delete calls.store[k]; }, showModal: o => { calls.modal.push(o); o.success({ confirm: true }); } },
    require: m => /go\.js/.test(m) ? { go: (t, u) => calls.go.push([t, u]), goTab: u => calls.goTab.push(u) }
      : /route/.test(m) ? { open: o => calls.open.push(o), saveCtx: (k, v) => calls.ctx.push([k, v]) }
      : /role/.test(m) ? { getRole: () => 'boss', isTabBarPage: s => /tab/.test(s) }
      : { slotOf: p => (/list|planapprove/.test(p) ? 'tab' : 'nav') } };
  vm.runInNewContext(src, ctx, { filename: 'reportjump.js' });
  return { RJ: ctx.module.exports, calls };
}
const RJP = 'miniprogram/utils/reportjump.js';
function checkJump(src) {
  let { RJ, calls } = mkRJ(src);
  ok(RJ.openInventory('2026-09-28', '2026-10-09') === 'modal' && /不是 9-28 当时的/.test(calls.modal[0].content) && calls.go[0][1] === '/pages/inventory/index?asOf=2026-09-28', '历史期进库存：先明说是现在的库存，并带截止日 asOf');
  ({ RJ, calls } = mkRJ(src));
  ok(RJ.openInventory('2026-10-09', '2026-10-09') === 'go' && calls.modal.length === 0 && /asOf=2026-10-09/.test(calls.go[0][1]), '本期当天进库存：不弹说明，照带截止日');
  ({ RJ, calls } = mkRJ(src));
  RJ.start('est', { ref: { ids: ['i2'], total: 1 } }, {});
  ok(calls.open.length === 1 && calls.open[0].bizId === 'i2' && calls.open[0].bizType === 'order', '只有一张单：直接进该单（编号来自服务端）');
  ({ RJ, calls } = mkRJ(src));
  RJ.start('est', { ref: { ids: ['i2', 'i3'], total: 2 } }, { kind: 'week', cStart: 'a', cEnd: 'b', scrollTop: 88 });
  ok(calls.store.rpFilter.ids.join() === 'i2,i3' && calls.store.rpFilter.to === '/pages/list/index', '多张单：筛选集合来自服务端 ref，存一次性钥匙');
  ok(calls.goTab[0] === '/pages/list/index' && calls.ctx[0][1].scrollTop === 88 && calls.ctx[0][1].filter.kind === 'week', '页签目标：存期间与滚动位置再切页');
  ({ RJ, calls } = mkRJ(src));
  RJ.start('settle', { ref: { ids: ['o1', 'o2'], total: 2 } }, {});
  ok(calls.go[0][0] === 'navigateTo' && calls.go[0][1] === '/pages/settle/index' && calls.goTab.length === 0, '非页签目标：navigateTo，返回自然回原位');
  ({ RJ, calls } = mkRJ(src));
  ok(RJ.start('delay', { ref: { ids: [], total: 0 } }, {}) === false && RJ.start('delay', {}, {}) === false && RJ.start('est', { ref: { ids: [1], total: 1 } }, {}) === false, '没有 ref / 空 ref / 非字符串编号：不跳、不造链接');
  ({ RJ, calls } = mkRJ(src));
  RJ.start('delay', { ref: { ids: ['p1', 'p2'], total: 2 }, hours: 24 }, {});
  ok(RJ.take('/pages/list/index') === null && !!calls.store.rpFilter, '不是给本页的钥匙原样留着');
  ok(RJ.take('/pages/planapprove/index').ids.join() === 'p1,p2' && RJ.take('/pages/planapprove/index') === null, '目标页取一次就删');
  calls.store.rpFilter = { to: '/pages/settle/index', ids: ['o1'], at: Date.now() - 11 * 60000 };
  ok(RJ.take('/pages/settle/index') === null, '过 10 分钟的钥匙作废');
  ok(/不存在|无权/.test(RJ.GONE), '单据没了：有明说的一句');
}
checkJump(rd(RJP));
const rjBad = (from, to, m) => red(() => checkJump(mutate(RJP, from, to)), m);
rjBad("'?asOf=' + encodeURIComponent(cutoff)", "''", '截止日没带给库存页');
rjBad('cutoff < today', 'false', '历史期不先明说');
rjBad('ref.ids.length === 1 && ref.total === 1', 'false', '单张单不直接进详情');
rjBad('G.goTab(T.page)', 'G.go("navigateTo", T.page)', '页签目标改走 navigateTo');
rjBad("require('./route.js').saveCtx(", '(function(){})(', '不存回报告的位置');
rjBad('function refOk(ref) { return !!ref &&', 'function refOk(ref) { return true ||', '空 ref 也放行');
rjBad('v.to !== page', 'false', '钥匙不认目标页');
rjBad('Date.now() - (v.at || 0) > TTL', 'false', '钥匙不过期');
rjBad("try { wx.removeStorageSync(KEY); } catch (e) {}", '', '钥匙取了不删');

// ---------- 目标页接收筛选（源码层） ----------
const has = (rel, re, m) => ok(re.test(rd(rel)), m);
has('miniprogram/pages/list/index.js', /reportjump\.js'\)\.take\('\/pages\/list\/index'\)/, '流水页 onShow 接收 rpFilter');
has('miniprogram/pages/settle/index.js', /reportjump\.js'\)\.take\('\/pages\/settle\/index'\)/, '结算对账页接收 rpFilter');
has('miniprogram/pages/planapprove/logic.js', /reportjump\.js'\)\.take\('\/pages\/planapprove\/index'\)/, '审批页接收 rpFilter');
has('miniprogram/pages/planapprove/logic.js', /createTime/, '审批页按等待时间排');
has('miniprogram/pages/report/index.js', /takeCtx\('\/pages\/report\/index'\)/, '报告页恢复期间与滚动');
console.log('d1102 通过 ' + n + ' 条（含反证）');
