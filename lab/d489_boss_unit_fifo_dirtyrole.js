// d489 · 2026-10-02 待办 1.7 补丁甲（审核 10-02，76675f9）。依据：审核 10-02 对 D9 1.7 第 3 条的解读：汇总成本可给，入库单据层面（单号、供应商、车牌、逐批进价，以及能把日期对上批次成本的批次明细）不给——不是 D9 原文就有这句。
//   ① 保本价：分公司/科室领导只给加权均价和保本价，先进先出那一批的单号、入库日、逐批进价（fifo.code/date/cost）文字、表、对象里都没有；
//      公司领导照旧有。换问法（问批次、哪天进的、上批进价）一律拒或不带批次。快捷（程序直出）和模型两路都核。
//   ② 日报 qDaily / getDaily：oldest[] 对分公司领导按字段白名单下发，批次单号、入库日抹掉；avg、even 照给。快捷和模型两路都核。
//   ③ 审批风险 approveRisk / qRisk：「低于保本价 X」照给（汇总成本口径），不带批次。
//   ④ 脏角色：'boss '、'BOSS'、['boss']、null、['keeper'] 在 api、ai、export 三处一律当未启用；export 白名单内岗位实跑出 xlsx（flow、pickup、binder），
//      ['boss'] 跨单位导 outbill 拒。
// 反证（临时副本改坏，子进程重跑）：F1 保本价不分单位 → b1、b2、l1 红；F2 oldest 不抹 → q1、l3 红；R1 api 不核原值 → r1 红；
//   R2 ai 认人不核原值 → r2 红（ai 后面还有按动作的岗位表兜底，r2 要求在认人那一步就回「账号未启用」）；R3 export 门口不核 → r3 红。
//   补丁乙（审核 10-02 隔离审、口径审）加：⑥ settle 认人同一判据（['admin']、['purchase']、['keeper'] 等过不了 priceParse、shipImport、warehouseRecon、outParse），
//      合法 purchase、admin、keeper 照旧过岗位闸；⑦ 业务经理的 qDaily.oldest 也走白名单（q3）；⑧ api findMe 判到脏值打一行 warn，带 _id 和类型、不带 openid（r1c）。
//   反证加 R5 settle 认人不核原值 → s1 红；R4 只把 export 的 _r4 改回 String(role)、门口留着 → 记录红几项（门口在，String() 对合法原值是恒等，预期 0 项红）。
//   R2 是冗余防线：只靠回话文案分红绿，后面还有动作岗位表兜底——去掉认人这层也不会越权，只是回话变了。
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
require('./clock_fixed');   // 10-04 月初设防补口：固定月中（月初头 7 天本月停在上月末，另见 d880），本演练验的是月中常态，不随真实日期漂
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const XLSX = require('xlsx-js-style');
const { load, stub, S, as, ROOT } = require('./load');
const CHILD = process.env.D489_CHILD === '1';
const CF = process.env.D489_CF || path.join(ROOT, 'cloudfunctions');
const rel = p => path.relative(ROOT, path.join(CF, p));
let bad = 0; const R = {};
const ok = (id, c, m) => { R[id] = !!c; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10), m1 = today.slice(0, 8) + '01';
const E = '电商分公司';
// 上一完整自然周（周一～周日，今天所在周之前那周）——照 ucweek.js 判据另写一份
const LFW = (() => { const sh = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
  const mon = sh(today, -((new Date(Date.parse(today + 'T00:00:00Z')).getUTCDay() + 6) % 7)); return [sh(mon, -7), sh(mon, -1)]; })();
const SNAP_AVG = 3080;
// 单据层面的「秘密」：入库单号、入库日、供应商、车牌（逐批进价 3123 与均价同数，单独看 fifo 字段和表头）
// 10-19 修红：答后处理（683dc792、02553f2d 等训练轮 postfix ⑤）在讲毛利／保本的回答里固定补口径句「按先进先出算。」「按先进先出算，成本层是账面的，不是实物批次。」，
//   这是口径声明（看板毛利一律 FIFO），不带任何批次、单号；核漏时先剥掉这两句固定口径句再查「先进先出」，别的位置出现仍算漏。
//   同时加严：公司领导才有的「最老那批（」措辞、非空的 "fifo":{ 字段出现也算漏
const SECRET = ['RK-0001', 'RK-0002', '建龙供应商甲', '晋M12345', m1, '先进先出', '"code"', '"inDate"', '"lots"', '最老那批（', '"fifo":{'];
const FIFO_LABELS = ['按先进先出算，成本层是账面的，不是实物批次。', '按先进先出算。', '看板毛利、库存货值一律按 FIFO（先进先出）算。'];
const leaks = js => { const t = FIFO_LABELS.reduce((a, l) => a.split(l).join(''), String(js)); return SECRET.filter(x => t.indexOf(x) >= 0); };
function seed(extra) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'bT', _openid: 'o-bT', name: '总经理', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'bE', _openid: 'o-bE', name: '电商领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: E },
    { _id: 'sE', _openid: 'o-sE', name: '电商业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: E },
    { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true }].concat(extra || []);
  S.orders = [
    { _id: 'in1', code: 'RK-0001', mode: 'in', voided: false, date: m1, party: '建龙供应商甲', truck: '晋M12345', settleStatus: 'settled',
      items: [{ spec: 'Φ16×9000', weight: 100, pieces: 40, settled: true, costPrice: 3123, costAmount: 312300, price: 3123, truck: '晋M12345' }], totalWeight: 100, totalPieces: 40, createTime: new Date() },
    { _id: 'in2', code: 'RK-0002', mode: 'in', voided: false, date: m1, party: '建龙供应商甲', truck: '晋M12345',
      items: [{ spec: 'Φ16×9000', weight: 50, pieces: 20, costPrice: 3200, costAmount: 160000, price: 3200, truck: '晋M12345' }], totalWeight: 50, totalPieces: 20, createTime: new Date() },
    { _id: 'oE', code: 'SJTH-E1', mode: 'out', voided: false, date: today, party: '电商客户', customerName: '电商客户', truck: '晋AE001', salesOpenid: 'o-sE', orgUnit: E, totalWeight: 10, exported: true,
      items: [{ spec: 'Φ16×9000', weight: 10, pieces: 4, salePrice: 4000, saleAmount: 40000, truck: '晋AE001' }], wenxiBills: [], logs: [], createTime: new Date() },
    { _id: 'oT', code: 'SJTH-T1', mode: 'out', voided: false, date: today, party: '天津客户', customerName: '天津客户', truck: '晋AT001', salesOpenid: 'o-sT', orgUnit: '天津分公司', totalWeight: 5, exported: true,
      items: [{ spec: 'Φ16×9000', weight: 5, pieces: 2, salePrice: 4000, saleAmount: 20000, truck: '晋AT001' }], wenxiBills: [], logs: [], createTime: new Date() }];
  S.prices = [{ _id: 'p1', date: m1, spec: 'Φ16×9000', price: 4100, items: { 'Φ16×9000': 4100 }, createTime: new Date() }];
  S.requests = []; S.counters = []; S.oplogs = []; S.exports = []; S.aichecks = []; S.ailogs = []; S.config = [{ _id: 'subscribe' }];
  // 2026-10-03 V1-3 甲①（10dc971）口径补：分公司/科室领导的均价只认上一整周封存快照。种子入库都在本月 1 日，赶上封存周日之后就是「待周结」，
  //   b1、b2、l1 测不到保本价——这里预置一份电商的封存快照（均价 3080，故意和实时加权均价 3148.67、先进先出 3123 都不同），证明分公司领导拿的是快照
  S.uc_week_snap = [{ _id: 'ucw_lab_' + LFW[0] + '_v1', unit: E, weekFrom: LFW[0], weekTo: LFW[1], asOf: LFW[1], ver: 1, avg: { 'Φ16×9000': SNAP_AVG }, rem: {}, bal: {}, used: 0, win: null, fifo: null, fb: null }];
  S.plans = [{ _id: 'pl1', status: 'pending', orgUnit: E, customerName: '电商客户', schemeCode: 'JH-1', totalWeight: 10, rows: [{ spec: 'Φ16×9000', weight: 10, quotePrice: 3000 }], _openid: 'o-sE', byRole: 'sales', salesOpenid: 'o-sE' }];
  // 每日批量那份：压库最久带上批次单号、入库日（模拟以后有人往 oldest 里加字段），核下发时抹没抹
  // 入库日期哨兵不能与合法封存周截至日重合，否则把汇总截至日误判为批次泄露。
  S.aidaily = [{ _id: today, day: today, aiOk: true, status: 'done', digest: '综述', oldest: [{ spec: 'Φ16×9000', bal: 140, avg: 3148, age: 1, even: 3148.45, noPriceW: 0, code: 'RK-0001', inDate: '1999-02-13', lots: [{ code: 'RK-0002', date: '1999-02-13' }] }], advices: [], bands: [] }];
}

const files = {};
stub.uploadFile = async (o) => { files[o.cloudPath] = o.fileContent; return { fileID: 'cloud://lab/' + o.cloudPath }; };
const xlsxText = r => { const wb = XLSX.read(files[String(r.fileID || '').replace('cloud://lab/', '')], { type: 'buffer' });
  return wb.SheetNames.map(n => XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '' }).map(x => x.join('|')).join('\n')).join('\n'); };

async function main() {
  const api = load(rel('api/index.js'));
  const ai = load(rel('ai/index.js'));
  const llm = require(path.join(CF, 'ai/llm.js'));
  // 模型桩：按剧本调工具，最后把看到的工具结果原样念出来（最坏情况：模型把工具给的全说了）
  let SCRIPT = [], SEEN = [];
  llm._setModel(async p => {
    const sys = String(p.messages[0].content);
    if (!/当前用户岗位/.test(sys)) return { text: '（模型）', usage: { total_tokens: 1 } };
    p.messages.filter(m => m.role === 'tool').forEach(m => SEEN.push(String(m.content || '')));
    const st = SCRIPT.shift() || { say: true };
    const msg = st.call ? { role: 'assistant', content: '', tool_calls: [{ id: 'c' + Math.random(), type: 'function', function: { name: st.call, arguments: JSON.stringify(st.args || {}) } }] }
      : { role: 'assistant', content: '答：' + SEEN.join('\n') };
    return { text: msg.content, messages: p.messages.concat([msg]), usage: { total_tokens: 10 } };
  });
  const ask = async (who, q, calls) => { seed(); SCRIPT = calls.slice(); SEEN = []; as(who); const r = await ai.main({ action: 'assistant', question: q }); return { r: r, seen: SEEN.join('\n') }; };
  const asst = require(path.join(CF, 'ai/assistant.js'));

  console.log('\n① 保本价（程序直出）');
  {
    seed(); as('o-bE'); const me = S.users.find(u => u._id === 'bE');
    const data = require(path.join(CF, 'ai/data.js'));
    const env = { asOf: () => '', orders: () => data.orders(), ownOrders: () => data.scopedOrders(me), prices: () => data.prices(), plans: () => data.scopedPlans(me) };
    const r = await asst.answer(me, 'breakeven', { spec: 'Φ16×9000', quote: 3300 }, today, env), js = JSON.stringify(r);
    const b = r.breakeven || {};
    // 2026-10-03 改期望（V1-3 甲① 口径变化，不是为变绿）：均价＝封存快照均价 3080（不是实时），保本价＝快照均价＋档中点库龄成本、不低于均价（≤7 天档中点成本取 0）
    // 2026-11-08 问770 改令：不再有均价口径保本价；分公司领导没有层级先进先出成本，也就不给保本价（不是快照均价）
    ok('b1', !r.breakeven && /保本价现在给不出，不显示/.test(String(r.text)) && !/均价|批次成本|3080|3148/.test(js) && !leaks(js).length,
      '分公司领导：不给保本价（无 breakeven 对象），文字 ' + String(r.text).slice(0, 40) + '，漏 ' + (leaks(js).join('、') || '无'));
    seed(); as('o-bT'); const meT = S.users.find(u => u._id === 'bT');
    const envT = { asOf: () => '', orders: () => data.orders(), ownOrders: () => data.scopedOrders(meT), prices: () => data.prices(), plans: () => data.scopedPlans(meT) };
    const rT = await asst.answer(meT, 'breakeven', { spec: 'Φ16×9000', quote: 3300 }, today, envT);
    // 2026-10-03 改期望（审核 10-03 清单 187 补 越C／越E，改动清单 189 口径变更，不是为变绿）：分公司领导的保本价按库龄档中点算、取到 10 元，
    //   公司领导照旧精确值——两边不再逐分同数，改核「公司领导的数取到 10 元＝分公司领导的数」
    // 2026-10-03 再改期望（V1-3 甲① 口径变化）：分公司领导改按封存快照均价算，和公司领导实时数不再「取到 10 元相等」——改核公司领导照旧实时（先进先出批次在、保本价≠分公司领导的快照数）
    ok('b2', rT.breakeven && rT.breakeven.fifo && rT.breakeven.fifo.code === 'RK-0001' && /最老那批（RK-0001/.test(rT.text) &&   // 2026-10-11 用户令④（保本价措辞）：原值 /先进先出/（文字里有「先进先出成本」「先进先出口径」）→ 新值 /最老那批（RK-0001/：st.avg 叫「在库均价」、最老一批叫「最老那批（批号，日期 入库）」，文字不再出现「先进先出」字样；公司领导仍带批号这一正面保证不丢
    Math.round(rT.breakeven.even / 10) * 10 !== b.even,
      '公司领导照旧有先进先出批次（' + (rT.breakeven && rT.breakeven.fifo && rT.breakeven.fifo.code) + '），保本价 ' + (rT.breakeven && rT.breakeven.even) + ' 实时；分公司领导 ' + b.even + ' 按快照');
    // 2026-10-03 审核 1635 K3：上面 b2 的「≠分公司领导」判据太松，补一条公司领导保本价＝手算实时值：
    //   先进先出最老批 RK-0001 进价 3123 ＋ 资金占用 0.45 元/吨/天（planpl HOLD_RATE）× 入库日（本月 1 日）到今天的天数，取到 0.1 元
    const heldDays = Math.round((Date.parse(today + 'T00:00:00Z') - Date.parse(m1 + 'T00:00:00Z')) / 86400000);
    const handEven = Math.round((3123 + 0.45 * heldDays) * 100) / 100;
    ok('b2h', rT.breakeven && Math.abs(rT.breakeven.even - handEven) < 0.005 &&   // 服务端与手算都是两位小数，按差小于 0.005 判等
       handEven !== SNAP_AVG,
      '公司领导保本价＝手算 3123＋0.45×' + heldDays + '天＝' + handEven + '（实得 ' + (rT.breakeven && rT.breakeven.even) + '），不是快照 ' + SNAP_AVG);
    // 换问法：问批次、哪天进的、上批进价——直出走 inboundBatches / 按批毛利，分公司领导一律拒
    seed(); as('o-bE');
    const ib = await asst.answer(me, 'inboundBatches', { spec: 'Φ16×9000', n: 1 }, today, env);
    const mg = await asst.answer(me, 'margin', { groupBy: 'batch', spec: 'Φ16×9000' }, today, env);
    ok('b3', ib.refused && mg.refused && !leaks(JSON.stringify([ib, mg])).length, '换问法（上批进价 / 按批次毛利）：' + ib.text + ' / ' + mg.text);
  }

  console.log('\n② 保本价 / 换问法（模型路）');
  {
    const qs = [['Φ16×9000 的保本价是多少，报 3300 赚多少', [{ call: 'getBreakeven', args: { spec: 'Φ16×9000', quote: 3300 } }]],
      ['Φ16×9000 最老那批是哪天进的、什么价', [{ call: 'getBreakeven', args: { spec: 'Φ16×9000' } }, { call: 'getInboundBatches', args: { spec: 'Φ16×9000', n: 1 } }]],
      ['上批进价多少', [{ call: 'getInboundBatches', args: { n: 1 } }]],
      ['按批次看毛利', [{ call: 'getMargin', args: { groupBy: 'batch' } }]]];
    let all = '', hasEven = false;
    for (const [q, calls] of qs) { const x = await ask('o-bE', q, calls); const js = JSON.stringify(x.r) + x.seen; all += js; if (/3148\.45/.test(js) || /保本价 \d/.test(js) || /均价/.test(js)) hasEven = true; }
    ok('l1', !hasEven && !leaks(all).length, '分公司领导四种问法：问770 不给保本价、不出均价，批次单号/入库日/供应商/车牌一个不漏（漏 ' + (leaks(all).join('、') || '无') + '）');
    const xT = await ask('o-bT', qs[0][0], qs[0][1]);
    ok('l2', /RK-0001/.test(xT.seen), '公司领导模型路照旧拿到先进先出批次');
  }

  console.log('\n③ 日报 oldest（快捷 qDaily ＋ 模型 getDaily）');
  {
    seed(); as('o-bE'); const r = await ai.main({ action: 'qDaily' }); const o = (r.data && r.data.oldest) || [];
    // 2026-10-03 改期望（审核 10-03 清单 187 补 越C，改动清单 189）：分公司领导 oldest 的 age 只给档、avg / even 取到 10 元（3148→3150、3148.45→3150）
    ok('q1', o.length === 1 && o[0].avg === 3150 && o[0].even === 3150 && o[0].age === '≤7' && !leaks(JSON.stringify(o)).length && !JSON.stringify(r).includes('1999-02-13') && !('code' in o[0]) && !('inDate' in o[0]) && !('lots' in o[0]),
      '分公司领导 qDaily.oldest：' + JSON.stringify(o));
    seed(); as('o-bT'); const rT = await ai.main({ action: 'qDaily' });
    ok('q2', /RK-0001/.test(JSON.stringify(rT)), '公司领导 qDaily 照原样下发');
    seed(); as('o-sE'); const rS = await ai.main({ action: 'qDaily' }); const oS = (rS.data && rS.data.oldest) || [];
    ok('q3', oS.length === 1 && oS[0].even === 3148.45 && !('code' in oS[0]) && !('inDate' in oS[0]) && !('lots' in oS[0]),
      '业务经理 qDaily.oldest 也走白名单：' + JSON.stringify(oS));
    const x = await ask('o-bE', '今天经营提示', [{ call: 'getDaily' }]);
    // 2026-10-03 改期望（同 q1，越C）：模型路看到的保本价也是取到 10 元的 3150，精确值 3148.45 不该再出现
    const dailySecrets = SECRET.filter(v => v !== m1).concat('1999-02-13');
    ok('l3', /3150/.test(x.seen) && !/3148\.45/.test(x.seen) && !dailySecrets.some(v => (JSON.stringify(x.r) + x.seen).includes(v)), '模型路 getDaily：保本价在、批次哨兵一个不漏');
  }

  console.log('\n④ 审批风险（快捷 approveRisk / qRisk ＋ 模型 getApprovals）');
  {
    seed(); as('o-bE');
    const a = await ai.main({ action: 'approveRisk', planId: 'pl1' }), q = await ai.main({ action: 'qRisk', planIds: ['pl1'] });
    const js = JSON.stringify([a, q]);
    ok('k1', /低于保本价 \d/.test(js) && !leaks(js).length, '「低于保本价」照给、不带批次：' + JSON.stringify((a.data && a.data.hits) || a.msg));
    const x = await ask('o-bE', '待审批的计划有什么风险', [{ call: 'getApprovals', args: {} }]);
    ok('k2', !leaks(JSON.stringify(x.r) + x.seen).length, '模型路 getApprovals 不带批次');
  }

  console.log('\n⑤ 脏角色：api、ai、export 一律当未启用');
  const DIRTY = [['boss '], ['BOSS'], [['boss']], [null], [['keeper']]].map(x => x[0]);
  {
    let res = [];
    for (const role of DIRTY) for (const a of ['qFlow', 'qTodo', 'qOrders', 'qBoot', 'qSettled']) {
      seed([{ _id: 'bX', _openid: 'o-bX', name: '脏', role: role, status: 'active', phoneVerified: true, orgUnit: E }]); as('o-bX');
      const r = await api.main({ action: a }); res.push(JSON.stringify(role) + ' ' + a + '：' + (r.ok ? '放行' : r.msg));
    }
    seed([{ _id: 'bX', _openid: 'o-bX', name: '脏', role: ['boss'], status: 'active', phoneVerified: true, orgUnit: E, phone: '13800001111' }]); as('o-bX');
    const W0 = console.warn, warns = []; console.warn = function () { warns.push(Array.prototype.join.call(arguments, ' ')); };
    let me; try { me = await api.main({ action: 'me' }); } finally { console.warn = W0; }
    const u = me.data && me.data.user;
    const wl = warns.filter(x => /岗位脏值/.test(x));
    ok('r1c', wl.length >= 1 && /bX/.test(wl[0]) && /array/.test(wl[0]) && !/o-bX|13800001111/.test(wl.join('\n')), 'findMe 脏值打 warn：' + (wl[0] || '没打'));
    const open = res.filter(x => /放行/.test(x));
    ok('r1', !open.length && u && u.status !== 'active' && u.role === '', 'api：' + res.length + ' 次读全拒（放行 ' + open.length + (open.length ? '：' + open.slice(0, 3).join('；') : '') + '），me 回 role=' + JSON.stringify(u && u.role) + ' status=' + (u && u.status));
    // 差距表登记的代价（审核口径审 f）：已驳回、待审批、已移除的脏岗位账号显示「停用」、actRegisterCore 重申不进库；运维把岗位改回原值后恢复
    const reg = [];
    for (const st of ['rejected', 'pending', 'removed']) {
      seed([{ _id: 'bY', _openid: 'o-bY', name: '脏申请', role: ['sales'], status: st, phoneVerified: true }]); as('o-bY');
      const W1 = console.warn; console.warn = () => {};
      let m1, rg, m2;
      try {
        m1 = await api.main({ action: 'me' });
        rg = await api.main({ action: 'register', name: '脏申请', role: 'sales', phone: '13800002222' });
        const row = S.users.find(x => x._id === 'bY');
        reg.push(st + '：显示 ' + (m1.data.user || {}).status + '，重申 ' + (rg.data && rg.data.already ? '没进库' : '进库了') + '，库里 ' + JSON.stringify(row.role) + '/' + row.status);
        if (!(m1.data.user.status === 'disabled' && rg.data && rg.data.already && Array.isArray(row.role) && row.status === st)) reg.push('✗');
        row.role = 'sales'; as('o-bY'); m2 = await api.main({ action: 'me' });
        if ((m2.data.user || {}).status !== st) reg.push('✗ 修好后 ' + (m2.data.user || {}).status);
      } finally { console.warn = W1; }
    }
    ok('r1d', !reg.some(x => /✗/.test(x)), '脏岗位的已驳回/待审批/已移除：显示停用、重申不进库、运维修好后恢复（' + reg.join('；') + '）');
    seed(); as('o-k'); const kOk = await api.main({ action: 'qFlow' });
    ok('r1b', kOk.ok, '对照：正常库管 qFlow 放行');
  }
  {
    let res = [];
    for (const role of DIRTY) for (const ev of [{ action: 'qDaily' }, { action: 'assistant', quick: 'stock' }, { action: 'qRisk', planIds: ['pl1'] }]) {
      seed([{ _id: 'bX', _openid: 'o-bX', name: '脏', role: role, status: 'active', phoneVerified: true, orgUnit: E }]); as('o-bX');
      const r = await ai.main(ev); res.push(JSON.stringify(role) + ' ' + ev.action + '：' + (r.ok ? '放行 ' + JSON.stringify(r).slice(0, 60) : r.msg));
      if (!r.ok && r.msg !== '账号未启用') res.push('（没在认人那一步当未启用，落到后面的闸：' + r.msg + '）放行');
    }
    const open = res.filter(x => /放行/.test(x));
    ok('r2', !open.length, 'ai：' + res.length + ' 次全拒（放行 ' + open.length + (open.length ? '：' + open.slice(0, 3).join('；') : '') + '）');
  }
  {
    const st = load(rel('settle/index.js'));
    const ACTS = ['priceParse', 'shipImport', 'warehouseRecon', 'outParse'];
    let res = [];
    for (const role of DIRTY.concat([['admin'], ['purchase'], 'purchase '])) for (const a of ACTS) {
      seed([{ _id: 'bX', _openid: 'o-bX', name: '脏', role: role, status: 'active', phoneVerified: true }]); as('o-bX');
      const r = await st.main({ action: a, text: 'x', orders: [] }); res.push(JSON.stringify(role) + ' ' + a + '：' + (r.msg || '放行'));
    }
    const open = res.filter(x => !/账号未启用/.test(x));
    ok('s1', !open.length, 'settle：' + res.length + ' 次全在认人那步当未启用（漏 ' + open.length + (open.length ? '：' + open.slice(0, 3).join('；') : '') + '）');
    const pass = [];
    for (const [role, a] of [['purchase', 'priceParse'], ['purchase', 'shipImport'], ['admin', 'warehouseRecon'], ['keeper', 'warehouseRecon'], ['sales', 'outParse']]) {
      seed([{ _id: 'bY', _openid: 'o-bY', name: '净', role: role, status: 'active', phoneVerified: true }]); as('o-bY');
      const W0 = console.error; console.error = function () {};
      let r; try { r = await st.main({ action: a, text: 'x', orders: [] }); } finally { console.error = W0; }
      pass.push(role + ' ' + a + '：' + (/账号未启用|仅限/.test(r.msg || '') ? '被岗位闸拦 ' + r.msg : '过岗位闸'));
    }
    ok('s2', pass.every(x => /过岗位闸/.test(x)), 'settle 正例：' + pass.join('；'));
  }
  {
    const exp = load(rel('export/index.js'));
    const R0 = { start: m1, end: today };
    let res = [];
    for (const role of DIRTY) for (const ev of [{ type: 'flow' }, { type: 'pickup' }, { type: 'binder', ym: today.slice(0, 7) }, { type: 'outbill', orderId: 'oT' }, { type: 'ledger' }, { type: 'sfc' }]) {
      seed([{ _id: 'bX', _openid: 'o-bX', name: '脏', role: role, status: 'active', phoneVerified: true, orgUnit: E }]); as('o-bX');
      const r = await exp.main(Object.assign({}, R0, ev)); res.push(JSON.stringify(role) + ' ' + ev.type + '：' + (r.ok ? '导出了' : r.msg));
    }
    const open = res.filter(x => /导出了/.test(x));
    ok('r3', !open.length, 'export：' + res.length + ' 次全拒（导出 ' + open.length + (open.length ? '：' + open.slice(0, 3).join('；') : '') + '）');
    // 白名单内照旧实跑出 xlsx：分公司领导 flow、pickup、binder 只本单位；库管全公司；分公司领导跨单位逐单拒
    const run = async (who, ev) => { seed(); as(who); const r = await exp.main(Object.assign({}, R0, ev)); return { r: r, t: r.ok ? xlsxText(r) : '' }; };
    const f = await run('o-bE', { type: 'flow' }), p = await run('o-bE', { type: 'pickup' }), b = await run('o-bE', { type: 'binder', ym: today.slice(0, 7) });
    ok('x1', f.r.ok && p.r.ok && /晋AE001/.test(p.t) && !/晋AT001|天津客户/.test(p.t) && b.r.ok && /SJTH-E1/.test(b.t) && !/SJTH-T1/.test(b.t),
      '分公司领导实跑 xlsx：流水 ' + (f.r.ok ? '出了' : f.r.msg) + '，提货申请单 ' + (p.r.ok ? '只电商' : p.r.msg) + '，装订清单 ' + (b.r.ok ? '只电商' : b.r.msg));
    const pk = await run('o-k', { type: 'pickup' }), bk = await run('o-k', { type: 'binder', ym: today.slice(0, 7) });
    ok('x2', pk.r.ok && /晋AE001/.test(pk.t) && /晋AT001/.test(pk.t) && bk.r.ok && /SJTH-T1/.test(bk.t), '库管实跑 xlsx：提货申请单、装订清单全公司');
    const cx = await run('o-bE', { type: 'outbill', orderId: 'oT' });
    ok('x3', !cx.r.ok && cx.r.msg === '无权限或不存在', '分公司领导逐单导别单位出库单：' + cx.r.msg);
  }
}

const rep = (f, a, b, a2, b2) => ({ f: f, a: a, b: b, a2: a2, b2: b2 });   // a2/b2：同一文件再换一处（两层一起拆），找不到也算没找到
const MUTS = {
  F1: { want: ['b1', 'l1'], e: rep('ai/assistant.js', "if (!UB && !(me.role === 'boss' && data.unitScope(me))) {", 'if (true) {') },
  // 2026-10-03：187 补越C 在 ai/index.js 又给分公司领导加了一层 oldest 白名单（unit && … map），只拆第一层分公司领导这条已测不到——
  //   F2 两层一起拆（q1、l3、q3 红）；F2a 只拆第一层，只有业务经理那条（q3）红，分公司领导被第二层兜住
  F2: { want: ['q1', 'l3', 'q3'], e: rep('ai/index.js', "  if (!(me.role === 'boss' && !unit) && me.role !== 'keeper' && Array.isArray(base.oldest)) base.oldest = base.oldest.map(", "  if (false && Array.isArray(base.oldest)) base.oldest = base.oldest.map(", "  if (unit && Array.isArray(base.oldest)) base.oldest = base.oldest.map(", "  if (false && Array.isArray(base.oldest)) base.oldest = base.oldest.map(") },
  F2a: { want: ['q3'], e: rep('ai/index.js', "  if (!(me.role === 'boss' && !unit) && me.role !== 'keeper' && Array.isArray(base.oldest)) base.oldest = base.oldest.map(", "  if (false && Array.isArray(base.oldest)) base.oldest = base.oldest.map(") },
  R1: { want: ['r1', 'r1c'], e: rep('api/index.js', "  if (!u || roleRawOk(u)) return u;\n", '  return u;\n') },
  R2: { want: ['r2'], e: rep('ai/index.js', "  if (u && !(typeof u.role === 'string' && ['keeper', 'purchase', 'sales', 'boss', 'admin', 'guest', 'wenxi', 'settle'].indexOf(u.role) >= 0)) return null;\n", '') },
  R5: { want: ['s1'], e: rep('settle/index.js', "  if (u && !(typeof u.role === 'string' && ['keeper', 'purchase', 'sales', 'boss', 'admin', 'guest', 'wenxi', 'settle'].indexOf(u.role) >= 0)) return null;\n", '') },
  R4: { want: [], obs: true, e: rep('export/index.js', '    const _r4 = _role;', "    const _r4 = String(_u.data[0].role || '');") },
  R3: { want: ['r3'], e: rep('export/index.js', "    if (!(typeof _u.data[0].role === 'string' && ['keeper', 'purchase', 'sales', 'boss', 'admin', 'guest', 'wenxi', 'settle'].indexOf(_u.data[0].role) >= 0)) return { ok: false, msg: '账号未启用，无权导出' };\n", '') }
};
function mutate(k) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd489-'));
  ['api', 'ai', 'export', 'settle'].forEach(d => { fs.mkdirSync(path.join(tmp, d)); fs.readdirSync(path.join(CF, d)).filter(f => /\.(js|json)$/.test(f)).forEach(f => fs.copyFileSync(path.join(CF, d, f), path.join(tmp, d, f))); });
  const e = MUTS[k].e, fp = path.join(tmp, e.f), src = fs.readFileSync(fp, 'utf8');
  const found = (src.indexOf(e.a) >= 0 && (!e.a2 || src.indexOf(e.a2) >= 0)) ? 1 : 0;
  if (found) { let t = src.replace(e.a, e.b); if (e.a2) t = t.replace(e.a2, e.b2); fs.writeFileSync(fp, t); }
  const r = found ? cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D489_CHILD: '1', D489_CF: tmp }), encoding: 'utf8', maxBuffer: 1 << 26 }) : { stdout: '' };
  fs.rmSync(tmp, { recursive: true, force: true });
  const out = r.stdout || '';
  return { found, allRed: (out.match(/RESULT \w+=0/g) || []).map(x => x.slice(7, -2)), red: MUTS[k].want.filter(id => out.indexOf('RESULT ' + id + '=0') >= 0), tail: (out + (r.stderr || '')).trim().split('\n').slice(-2).join(' | ') };
}

(async () => {
  console.log('\n【d489】分公司领导保本价/日报不带批次、风险照给；脏角色 api/ai/export 当未启用');
  try { await main(); } catch (e) { console.error(e); bad++; }
  if (CHILD) { Object.keys(R).forEach(k => console.log('RESULT ' + k + '=' + (R[k] ? 1 : 0))); process.exit(0); }
  console.log('\n══ 反证：改坏后目标项必须报红 ══');
  Object.keys(MUTS).forEach(k => {
    const x = mutate(k);
    if (MUTS[k].obs) { ok('m' + k, x.found && x.allRed.length === 0, k + '（观察项：只改 _r4、门口留着）红 ' + x.allRed.length + ' 项' + (x.allRed.length ? '：' + x.allRed.join('、') : '——门口已拦脏值，合法原值 String() 恒等，这层在门口后面测不到')); return; }
    ok('m' + k, x.found && x.red.length === MUTS[k].want.length, k + (x.found ? '' : '（没找到要改的行）') + ' 报红 ' + x.red.length + '/' + MUTS[k].want.length + '（' + MUTS[k].want.join('、') + '）' + (x.red.length === MUTS[k].want.length ? '' : ' 子进程末行：' + x.tail));
  });
  console.log(bad ? `\n❌ d489 有 ${bad} 处不对` : '\n✅ d489 全部通过');
  process.exit(bad ? 1 : 0);
})();
