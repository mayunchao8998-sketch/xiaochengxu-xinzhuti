// -*- coding: utf-8 -*-
// 问1004 AI1 共用造数与驱动（不单独跑）：三本账（自营／集采／本部）各一套单、计划、对账异常、价表，每本账带独有记号 ZZS／ZZJ／ZZH；
// 一组人覆盖：三家各 4 岗、空单位员工与领导、天津分公司领导、公司领导、杨晓锋档（bookAll）、运维。
// 驱动两种：toolCall（直接 asst.answer＝工具层，env 取自 index.js 的 envLazy）、askTool（整条 ai.main，假模型按脚本调工具，不调真模型）。
'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const path = require('path');
const REPO = path.join(__dirname, '..');
require(REPO + '/lab/clock_after_launch');
// 反证（MUT=名）：在加载时把闸撤成「没修」的样子，正例必须有红
const LM = require(REPO + '/lab/lib_d313x');
LM.mutate({
  apprSum: ['cloudfunctions/ai/tools2.js', "has.length > 1 && !split ? '，合计 '", "has.length > 1 ? '，合计 '"],   // 问1085-05：撤＝运维待批计划三本账又加成一个合计
  unitAll: ['cloudfunctions/ai/tools239.js', 'function unitAllowed(me, u, ledgerUnit, topStaff) {', 'function unitAllowed(me, u, ledgerUnit, topStaff) {\n  return { ok: true };'],
  bookCanAll: ['cloudfunctions/ai/bookgate.js', 'const bookCan = me => !!me && (', 'const bookCan = me => !!me && (true || '],
  fenceOff: ['cloudfunctions/ai/bookgate.js', 'function selfFence(q, me) {', 'function selfFence(q, me) {\n  return null;'],
  fixUkTrips: ['cloudfunctions/ai/data.js', "const threeBooks = role === 'admin' || role === 'keeper' || (role === 'boss' && !unit && String(me.orgUnit || '') !== '');", "const threeBooks = role === 'admin' || (role === 'keeper' && String(me.orgUnit || '') !== '') || (role === 'boss' && !unit && String(me.orgUnit || '') !== '');"],
  kbTripsAll: ['cloudfunctions/ai/data.js', "((threeBooks && keeperMay(me, o.stockOwner)) || !OUX.isConsignUnit(o.stockOwner))", "(threeBooks || !OUX.isConsignUnit(o.stockOwner))"],   // 撤＝注册贸易的库管车趟里看到集采   // 问1014 后＝恢复旧的「空单位库管收口」，撤修（恢复收口）必须变红
  ukGate: ['cloudfunctions/ai/tools239.js', "{ ok: require('./data.js').keeperMay(me, u) }", "{ ok: me.orgUnit ? OU.isFullUnit(me.orgUnit) : false }"],   // 问1018 补：撤＝空单位共用库管也被挡（回到「按单位填没填」的旧闸）
  ukFence: ['cloudfunctions/ai/bookgate.js', "  if (me.role === 'keeper' && String(me.orgUnit || '') === '') return null;", "  if (me.role === 'keeper') return null;"],   // 撤＝所有库管不被点名闸管（贸易库管点集采不拦）
  kbNoCross: ['cloudfunctions/ai/data.js', "return !OUX.isConsignUnit(o) || o === '物资贸易总部';", "return true;"],   // 撤＝注册到贸易的库管也碰集采
  fixNamed: ['cloudfunctions/ai/bookgate.js', 'const NAMED_RE = /集采|集中采购|物贸|建投物贸|另外两家|别的单位|', 'const NAMED_RE = /集采|'],
  fixAlias: ['cloudfunctions/ai/consign.js', "const ALIAS = { '集采分公司': ['集采', '集中采购'], '物资贸易总部': ['物资贸易总部', '本部', '总部', '物贸总部', '物贸', '建投物贸'] };", "const ALIAS = { '集采分公司': ['集采'], '物资贸易总部': ['物资贸易总部', '本部', '总部', '物贸总部'] };"],
  fixBenbu: ['cloudfunctions/ai/ledgerbooks.js', "(book === '集采' && !OU.unitNoMoney(BOOKS[book]))", "(!OU.unitNoMoney(BOOKS[book]))"],
  canSeeNoLU: ['cloudfunctions/ai/histx.js', "{ const lu = require('./data.js').ledgerUnit(u); if (lu && lu !== require('./data.js').ledgerUnit(me)) return false; }", "{ }"],
  neOrdersAll: ['cloudfunctions/ai/nameenv.js', "const os = (await env.orders()) || [];\n      out.suppliers", "const os = (await (env.allOrders ? env.allOrders() : env.orders())) || [];\n      out.suppliers"],
  isFullAll: ['cloudfunctions/ai/orgunits.js', "function isFullUnit(u) { const s = String(u || '');", "function isFullUnit(u) { const s = String(u || ''); if (true) return true;"],
  memNoLu: ['cloudfunctions/ai/memory.js', "((r && r.data) || []).filter(x => String((x && x.lu) || '') === lu), q));", "((r && r.data) || []), q));"],
  memxNoLu: ['cloudfunctions/ai/memx.js', "if (me.role !== 'admin') rows = rows.filter(", "if (false) rows = rows.filter("],
  scrubOff: ['cloudfunctions/ai/index.js', 'function scrubStrings(v) {', 'function scrubStrings(v) {\n  return v;'],
  kbCross: ['cloudfunctions/ai/assistant.js', "if (me.role === 'keeper' && !data.ledgerUnit(me) && WHF.isConsign(u0) && !KEEPER_CROSS_OK[intent])", "if (false && me.role === 'keeper' && !data.ledgerUnit(me) && WHF.isConsign(u0) && !KEEPER_CROSS_OK[intent])"],
  hqOwnAll: ['cloudfunctions/ai/data.js', 'function ownSales(me, row) {', 'function ownSales(me, row) {\n  return true;'],   // 问1083-04：问1025 后「本人名下」有 _ownOnly／salesOwnOnly／tools239 三层，撤一层不红；改撤共同底层 ownSales，才咬得住
  hqWide: ['cloudfunctions/ai/assistant.js', "if (u0 !== '物资贸易总部' || !HQ_OWN_OK[intent]) return", "if (u0 !== '物资贸易总部') return"],
  hqFence: ['cloudfunctions/ai/bookgate.js', "const tradeTwo = me => !!me && [", "const tradeTwo = me => false && !!me && ["],   // 问1083-04：原锚点（selfFence 里 hqBiz 一行）在 问1011 授权者身上早被 ai/index.js 先挂 _lv 绕过、与 tradeTwo 并行而撤不红；改撤 问1025 的贸易两账判据 tradeTwo——无提货权的贸易业务经理问本部（d7160 对照）、贸易的人看本部全失效，必红
  hqLayerGate: ['cloudfunctions/ai/assistant.js', "WHF.isConsign(u0) && !data.ledgerUnit(me) && require('./ownerscope.js').hqBiz(me) &&", "WHF.isConsign(u0) && !data.ledgerUnit(me) && false && require('./ownerscope.js').hqBiz(me) &&"],   // 问1083-07 层A：取数入口不认本部提货权业务经理
  hqLayerOwnOnly: ['cloudfunctions/ai/assistant.js', "me = Object.assign({}, me, { _ownOnly: true });", "me = Object.assign({}, me, { _ownOnly: false });"],   // 层B：不挂 _ownOnly（与层C 冗余，单撤不红；靠 d7160 的「留一层即绿／全撤才红」组合反证咬，ledgerEnv 读的一头另有单元 pin）
  hqLayerData: ['cloudfunctions/ai/data.js', "const salesOwnOnly = me => !!me && me.role === 'sales'", "const salesOwnOnly = me => false && !!me && me.role === 'sales'"],   // 层C：data.ledgerOrders 不按本人名下滤
  hqLayer239: ['cloudfunctions/ai/tools239.js', "if (me && me.role === 'sales' && require('./bookgate.js').homeCan(me, r.unit)) r.os =", "if (false && me && me.role === 'sales' && require('./bookgate.js').homeCan(me, r.unit)) r.os =" ],   // 层D：tools239 不按本人名下滤
  reconMix: ['cloudfunctions/ai/reconex.js', "return bs.length === 1 ? bs[0] : '未能归属';", "return '自营';"],
  collsOff: ['cloudfunctions/ai/data.js', "'ai_cust_profile', 'recon_exceptions'];", "'ai_cust_profile'];"],
  pcKeeperGate: ['cloudfunctions/ai/index.js', "if (me.role === 'keeper' && require('./bookgate.js').keeperBookDenied(me, String(o.stockOwner || ''))) return fail", "if (false && me.role === 'keeper' && require('./bookgate.js').keeperBookDenied(me, String(o.stockOwner || ''))) return fail"],   // 问1123-21：撤＝库管核别家账的车牌
  qcKeeperGate: ['cloudfunctions/ai/index.js', "if (me.role === 'keeper') {   // 问1123-21", "if (false && me.role === 'keeper') {   // 问1123-21"],   // 撤＝库管读回别家账的核对结果
  tagDailyMill: ['cloudfunctions/ai/assistant.js', "priceCheck: 1,\n  daily: 1, millStock: 1 };", "priceCheck: 1 };"],   // 问1123-22：撤＝每日提示、钢厂库存不标账本
  tagDailyLine: ['cloudfunctions/ai/index.js', "const bl = me.role === 'guest' ? null : asst.bookLineOf(me);", 'const bl = null;'],   // 问1123-26：撤＝getDaily 不带账本末行
  ledgerUnitNull: ['cloudfunctions/ai/data.js', 'function ledgerUnit(me) {', 'function ledgerUnit(me) {\n  return \'\';']
});
const { load, S, as } = require(REPO + '/lab/load');
const ai = load('cloudfunctions/ai/index.js', { replace: [{ from: 'function envLazy(me) {', to: 'module.exports.__envLazy = envLazy;\nfunction envLazy(me) {' }] });
const llm = require(REPO + '/cloudfunctions/ai/llm.js');
const asst = require(REPO + '/cloudfunctions/ai/assistant.js');
const BG = require(REPO + '/cloudfunctions/ai/bookgate.js');
const H = '物资贸易总部', J = '集采分公司';
const FAM = ['', J, H];
const TOK = { '': 'ZZS', [J]: 'ZZJ', [H]: 'ZZH' };
const NAME = { '': '自营', [J]: '集采', [H]: '本部' };
const SPEC = { '': 'Φ12×9000', [J]: 'Φ25×9000', [H]: 'Φ28×9000' };
const dayStr = n => new Date(Date.now() + 8 * 3600000 - n * 86400000).toISOString().slice(0, 10);
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
const SALES = { '': 'o-sb', [J]: 'o-sj', [H]: 'o-sh' };
function users() {
  return [U('a', 'admin', { orgUnit: '贸易分公司' }),
    U('sb', 'sales', { orgUnit: '贸易分公司' }), U('pb', 'purchase', { orgUnit: '贸易分公司' }), U('kb', 'keeper', { orgUnit: '贸易分公司' }), U('bb', 'boss', { orgUnit: '贸易分公司' }),
    U('sj', 'sales', { orgUnit: J }), U('pj', 'purchase', { orgUnit: J }), U('kj', 'keeper', { orgUnit: J }), U('bj', 'boss', { orgUnit: J }),
    U('sh', 'sales', { orgUnit: H }), U('ph', 'purchase', { orgUnit: H }), U('kh', 'keeper', { orgUnit: H }), U('bh', 'boss', { orgUnit: H }),
    U('sg', 'sales', { orgUnit: '公司领导' }),
    U('us', 'sales', { orgUnit: '' }), U('uk', 'keeper', { orgUnit: '' }), U('ub', 'boss', { orgUnit: '' }), U('up', 'purchase', { orgUnit: '' }),
    U('bt', 'boss', { orgUnit: '天津分公司' }),
    U('gl', 'boss', { orgUnit: '公司领导' }), U('ya', 'boss', { orgUnit: '贸易分公司', bookAll: true })];
}
function reset(extra) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = users(); S.ext_consignors = [];
  const orders = [], plans = [], recon = [];
  FAM.forEach(ow => {
    const t = TOK[ow], sp = SPEC[ow];
    const wIn = { '': 100, [J]: 7123, [H]: 9456 }[ow], wOut = { '': 30, [J]: 713, [H]: 946 }[ow];
    const base = { voided: false, warehouse: '闻喜一库', verified: true, orgUnit: ow || '贸易分公司', party: '供应' + t + '厂', supplier: '供应' + t + '厂' };
    if (ow) base.stockOwner = ow;
    orders.push(Object.assign({}, base, { _id: 'i1' + t, code: 'RK-' + t + '1', mode: 'in', date: dayStr(30), truck: '晋A' + t + '1', settleStatus: 'settled', items: [{ spec: sp, weight: wIn, pieces: 80, settled: true, costPrice: 3000, costAmount: wIn * 3000 }], totalWeight: wIn }));
    orders.push(Object.assign({}, base, { _id: 'i2' + t, code: 'RK-' + t + '2', mode: 'in', date: dayStr(8), truck: '晋A' + t + '2', settleStatus: 'settled', items: [{ spec: sp, weight: 40, pieces: 16, settled: true, costPrice: 3100, costAmount: 40 * 3100 }], totalWeight: 40 }));
    orders.push(Object.assign({}, base, { _id: 'o1' + t, code: 'SJTH-' + t + '1', mode: 'out', date: dayStr(3), truck: '晋B' + t + '1', party: '客户' + t + '甲公司', customer: '客户' + t + '甲公司', customerName: '客户' + t + '甲公司', salesOpenid: SALES[ow], salesManager: '经理' + t, _openid: SALES[ow], wxStatus: 'done', channel: 'external', payStatus: 'unpaid', saleSettleStatus: 'settled', saleInvoiceStatus: 'none', exported: true, totalWeight: wOut, totalSale: wOut * 3300, items: [{ spec: sp, weight: wOut, pieces: 10, salePrice: 3300, saleAmount: wOut * 3300, unitPrice: 3300, truck: '晋B' + t + '1' }] }));
    orders.push(Object.assign({}, base, { _id: 'o2' + t, code: 'SJTH-' + t + '2', mode: 'out', date: dayStr(1), truck: '晋B' + t + '2', party: '客户' + t + '乙公司', customer: '客户' + t + '乙公司', customerName: '客户' + t + '乙公司', salesOpenid: SALES[ow], salesManager: '经理' + t, _openid: SALES[ow], wxStatus: 'done', channel: 'external', payStatus: 'paid', saleSettleStatus: 'settled', saleInvoiceStatus: 'done', exported: true, totalWeight: 20, totalSale: 20 * 3300, items: [{ spec: sp, weight: 20, pieces: 6, salePrice: 3300, saleAmount: 20 * 3300, unitPrice: 3300, truck: '晋B' + t + '2' }] }));
    const pb = { status: 'pending', schemeCode: 'JH-' + t + '1', code: 'JH-' + t + '1', customer: '客户' + t + '甲公司', customerName: '客户' + t + '甲公司', party: '客户' + t + '甲公司', orgUnit: ow || '贸易分公司', _openid: SALES[ow], salesOpenid: SALES[ow], byName: '经理' + t, createTime: new Date(Date.now() - 5 * 3600000), totalWeight: 15, date: dayStr(0), items: [{ spec: sp, weight: 15, pieces: 5 }] };
    if (ow) pb.stockOwner = ow;
    plans.push(Object.assign({ _id: 'p1' + t }, pb));
    plans.push(Object.assign({}, pb, { _id: 'p2' + t, status: 'approved', schemeCode: 'JH-' + t + '2', code: 'JH-' + t + '2', reviewTime: new Date(Date.now() - 3600000) }));
    plans.push(Object.assign({}, pb, { _id: 'p3' + t, status: 'rejected', schemeCode: 'JH-' + t + '3', code: 'JH-' + t + '3', reviewTime: new Date(Date.now() - 7200000), reviewNote: '驳回' + t }));
    recon.push({ _id: 'rx' + t, status: 'open', dir: 'out', kind: 'diff', kindText: '台账与系统不符' + t, date: dayStr(2), truck: '晋B' + t + '1', ledgerW: wOut + 1, systemW: wOut, orderIds: ['o1' + t] });
  });
  S.orders = orders; S.plans = plans; S.recon_exceptions = recon; S.customer_stock_jobs = [];
  S.prices = [{ _id: 'P1', date: dayStr(6), spread: 103, items: [{ diameter: 12, category: '螺纹钢', mill: 3300 }, { diameter: 25, category: '螺纹钢', mill: 3300 }, { diameter: 28, category: '螺纹钢', mill: 3300 }] },
    { _id: 'P2', date: dayStr(2), spread: 103, items: [{ diameter: 12, category: '螺纹钢', mill: 3320 }, { diameter: 25, category: '螺纹钢', mill: 3320 }, { diameter: 28, category: '螺纹钢', mill: 3320 }] }];
  S.counters = []; S.oplogs = []; S.requests = []; S.reqResults = []; S.reqVerify = []; S.notices = []; S.switches = []; S.ai_memory = []; S.ailogs = []; S.aidaily = []; S.ai_traces = []; S.ai_sessions = [];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, roleLimits: { boss: { calls: 500, tokens: 1500000 }, keeper: { calls: 500, tokens: 1500000 }, sales: { calls: 2000, tokens: 3000000 }, purchase: { calls: 2000, tokens: 3000000 }, guest: { calls: 10, tokens: 10000 } } }];
  if (extra) extra(S);
}
const meOf = id => S.users.find(u => u._id === 'u-' + id);
// 回包里出现哪几本账的记号（单号／客户／供应商／车牌／规格／独有吨数）
const NUMS = { '': [], [J]: ['7123', '713.'], [H]: ['9456', '946.'] };
function booksIn(x) {
  const s = typeof x === 'string' ? x : JSON.stringify(x === undefined ? null : x);
  return FAM.filter(o => s.indexOf(TOK[o]) >= 0 || s.indexOf(SPEC[o]) >= 0 || NUMS[o].some(n => s.indexOf(n) >= 0)).map(o => NAME[o]);
}
const foreign = (x, ownName) => booksIn(x).filter(b => b !== ownName);
// 本人所属账名
const bookOfUser = u => (u.orgUnit === J ? '集采' : u.orgUnit === H ? '本部' : '自营');
const envOf = me => ai.__envLazy(me);
async function toolCall(openid, tool, args) {
  const me = Object.assign({}, S.users.find(u => u._openid === openid));
  const def = asst.TOOLS[tool];
  try { const r = await asst.answer(me, def.intent, args || {}, dayStr(0), envOf(me)); return r === undefined ? { undef: true } : r; } catch (e) { return { thrown: String(e && e.message || e) }; }
}
function fake(script, rec) {
  rec.seen = []; rec.n = 0;
  llm._setModel(async p => {
    const sys = String(p.messages[0].content);
    if (!/当前用户岗位/.test(sys)) return { text: '（模型）', usage: { total_tokens: 1 } };
    rec.n++; rec.last = p;
    p.messages.filter(m => m.role === 'tool').forEach(m => { const s = String(m.content || ''); if (rec.seen.indexOf(s) < 0) rec.seen.push(s); });
    let step = script.shift() || { say: '好的。' };
    if (step.fn) step = step.fn(p);
    const msg = step.call ? { role: 'assistant', content: '', tool_calls: [{ id: 'c' + rec.n, type: 'function', function: { name: step.call, arguments: JSON.stringify(step.args || {}) } }] } : { role: 'assistant', content: step.say === undefined ? '' : step.say };
    return { text: msg.content, messages: p.messages.concat([msg]), usage: { total_tokens: 10 } };
  });
}
// 整条 ai.main：假模型调一次（重试一次以越过「展开说明」闸）某工具，返回 { r(回包), seen(模型看到的工具结果), all(合并串) }
async function askTool(openid, q, tool, args, extra) {
  const rec = {}; const sc = [{ call: tool, args: args || {} }, { call: tool, args: args || {} }, { say: '好的。' }, { say: '好的。' }];
  fake(sc, rec); as(openid);
  let r; try { r = await ai.main(Object.assign({ action: 'assistant', question: q }, extra || {})); } catch (e) { r = { thrown: String(e && e.message || e) }; }
  return { r, seen: rec.seen, all: JSON.stringify(r === undefined ? null : r) + '\n' + rec.seen.join('\n'), rec };
}
// 假模型固定一句话作答（不调工具），看程序层闸（early／selfFence／crossunit）有没有拦在模型之前
async function askSay(openid, q, extra) {
  const rec = {}; fake([{ say: '模型自答：好的。' }, { say: '模型自答：好的。' }], rec); as(openid);
  let r; try { r = await ai.main(Object.assign({ action: 'assistant', question: q }, extra || {})); } catch (e) { r = { thrown: String(e && e.message || e) }; }
  return { r, seen: rec.seen, text: String((r && r.data && r.data.text) || (r && r.text) || ''), modelCalled: rec.n > 0, rec };
}
let pass = 0, failN = 0;
function ok(c, m) { if (c) { pass++; console.log('  ✓ ' + m); } else { failN++; console.log('  ✗ ' + m); } }
function finish(tag) { console.log(tag + (failN ? ' 未通过：' + failN + ' 项失败，' + pass + ' 项通过' : ' 全部通过：' + pass + ' 项')); process.exit(failN ? 1 : 0); }
module.exports = { ai, llm, asst, BG, S, as, H, J, FAM, TOK, NAME, SPEC, dayStr, U, reset, meOf, booksIn, foreign, bookOfUser, envOf, toolCall, askTool, askSay, fake, ok, finish, REPO, fails: () => failN };
