// d1891 · 2026-10-15 G03/G04 接进 AI 助手与 qPriority 动作（真走 assistant.answer / ai.main，库用桩）
// 样本同 d1890：Φ20×12000 层 A 40@1000（09-15）、B 25@900（09-25）、C 60@1010（10-05），今天 2026-10-15。
//   1 公司领导问「Φ20×12000 30 吨按 910」：结果里 sellhold.cases＝−2700／−3105／−3510，文字带三个数、带「挂牌价统计，不是成交预测」。
//   2 不给报价：暂不可算，文字不含任何盈亏数，sellhold.cases 为空。
//   3 两张待审计划（P1 50＋P2 50 共 100 吨）真从库里读出来占用：本次 20 吨@1100 → 成本 1010、+1800（读不到计划则不该是这个数）。
//   4 分公司领导：问770 没有层级先进先出成本，暂不可算（UNIT_NO_FIFO）、不出盈亏数；返回整体 JSON 里没有逐层价 1000/900/1010、日期、批次号 A/B/C。
//   5 岗位：业务经理、库管、客户、闻喜库、没登录的 getSellOrHold／getSpecPriority 都不在工具清单；qPriority 业务经理／库管／客户拒；
//     qPriority 不占模型额度（NO_QUOTA）；公司领导拿到成本层并带标签，分公司领导只有规格、吨、库龄档、每日利息。
//   6 读计划失败：暂不可算，不当没有待审往下算。
// 撤修反证：见末尾。
process.env.FIXED_NOW = '2026-10-15T02:00:00Z';
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_fixed');
const { load, S, as } = require('./load');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const SPEC = 'Φ20×12000', TODAY = '2026-10-15', E = '贸易分公司';
const IN = (code, date, w, pr) => ({ _id: code, code, mode: 'in', date, voided: false, totalWeight: w, items: [{ spec: SPEC, weight: w, settled: true, costAmount: w * pr, costPrice: pr }] });
const seed = (plans) => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'u-b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'u-bE', _openid: 'o-bE', name: '电商领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: E },
    { _id: 'u-s', _openid: 'o-s', name: '业务', role: 'sales', status: 'active', phoneVerified: true },
    { _id: 'u-k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true },
    { _id: 'u-p', _openid: 'o-p', name: '物采', role: 'purchase', status: 'active', phoneVerified: true },
    { _id: 'u-g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: '甲公司' }
  ];
  ['ailogs', 'aichecks', 'aipredicts', 'aidocs', 'oplogs', 'requests', 'counters', 'prices'].forEach(c => { S[c] = []; });
  S.orders = [IN('A', '2026-09-15', 40, 1000), IN('B', '2026-09-25', 25, 900), IN('C', '2026-10-05', 60, 1010)];
  S.plans = plans || [];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: false }];
};
const PL = (id, st, ct, w) => ({ _id: id, status: st, createTime: ct, rows: [{ spec: SPEC, weight: w }] });
const mkEnv = () => ({ orders: async () => S.orders.slice(), prices: async () => [], asOf: () => '2026-10-15 10:00' });
const me = o => S.users.filter(u => u._openid === o)[0];
const pn = r => (r.cases || []).map(c => c.pnl).join('/');

async function suite(asst, ai, tag) {
  seed();
  const rb = await asst.answer(me('o-b'), 'sellHold', { spec: SPEC, tons: 30, quote: 910 }, TODAY, mkEnv());
  ok(rb.sellhold && pn(rb.sellhold) === '-2700/-3105/-3510' && /-2700/.test(rb.text) && /-3105/.test(rb.text) && /-3510/.test(rb.text) && /挂牌价统计，不是成交预测/.test(rb.text + (rb.sellhold.rangeLabel || '')), tag + '1 公司领导：−2700／−3105／−3510，文字带三个数与口径（实得 ' + pn(rb.sellhold || {}) + '）');
  const r2 = await asst.answer(me('o-b'), 'sellHold', { spec: SPEC, tons: 30 }, TODAY, mkEnv());
  ok(r2.sellhold && r2.sellhold.status === 'unavailable' && r2.sellhold.cases.length === 0 && /暂不可算/.test(r2.text) && !/-?\d{4}/.test(r2.text.replace(/Φ20×12000/, '')), tag + '2 缺报价：暂不可算，文字里没有盈亏数');
  seed([PL('P1', 'pending', 1000, 50), PL('P2', 'pending', 2000, 50), PL('P3', 'approved', 500, 99)]);
  const r3 = await asst.answer(me('o-b'), 'sellHold', { spec: SPEC, tons: 20, quote: 1100 }, TODAY, mkEnv());
  ok(r3.sellhold && pn(r3.sellhold) === '1800/1530/1260' && r3.sellhold.costPerTon === 1010, tag + '3 两张待审（共 100 吨）真从库里读出来占用：成本 1010、+1800／1530／1260（实得 ' + pn(r3.sellhold || {}) + '）');
  seed();
  const ru = await asst.answer(me('o-bE'), 'sellHold', { spec: SPEC, tons: 30, quote: 910 }, TODAY, mkEnv());
  const js = JSON.stringify(ru);
  ok(ru.sellhold && ru.sellhold.status === 'unavailable' && ru.sellhold.cases.length === 0 && ru.sellhold.reasons.indexOf('UNIT_NO_FIFO') >= 0 && !/-?\d{4}/.test(String(ru.text || '').replace(/Φ20×12000/, '')), tag + '4 分公司领导：问770 暂不可算、文字里没有盈亏数（reasons ' + ((ru.sellhold || {}).reasons || []) + '）');
  ok(!/\b(1000|900|1010|984\.8|993\.08)\b/.test(js) && !/2026-09|2026-10-05|"A"|"B"|"C"/.test(js) && !/先进先出线|fifoLine|evenLine/.test(js), tag + '4b 分公司领导：整体返回里没有逐层价、入库日期、批次号、两条成本线');
  // G04
  const pg = await asst.answer(me('o-b'), 'priority', {}, TODAY, mkEnv());
  ok(pg.priority && pg.priority.rows.length === 1 && pg.priority.rows[0].daily === 56.3 && pg.priority.rows[0].layers.length === 3 && pg.priority.layerLabel === '账面成本层，不是实物批次' && /账面成本层，不是实物批次/.test(pg.text) && /没有报价，只按库龄档和每日利息提醒，不给卖出结论/.test(pg.text), tag + '5 G04 公司领导无报价：每日利息 56.3，三层，带标签，文字写明不给卖出结论');
  const pgU = await asst.answer(me('o-bE'), 'priority', {}, TODAY, mkEnv());
  const jp = JSON.stringify(pgU);
  ok(pgU.priority && pgU.priority.rows.length === 1 && Object.keys(pgU.priority.rows[0]).sort().join() === 'band,basis,daily,spec,tons' && !/\b(1000|900|1010)\b/.test(jp) && !/账面成本层/.test(jp), tag + '5b G04 分公司领导：只有规格、吨、库龄档、每日利息，没有层与价');
  const pq = await asst.answer(me('o-b'), 'priority', { spec: SPEC, tons: 30, quote: 910 }, TODAY, mkEnv());
  ok(pq.priority.rows[0].basis === 'quote' && Math.abs(pq.priority.rows[0].pnl - (910 - 1013.5) * 30) < 1e-6, tag + '5c G04 给了报价：按最老批先进先出保本盈亏差，30 吨 −3105（实得 ' + pq.priority.rows[0].pnl + '）');
  // 岗位
  const names = role => asst.toolsFor(role).map(t => t.name);
  ok(['keeper', 'guest', 'wenxi', ''].every(r => names(r).indexOf('getSellOrHold') < 0 && names(r).indexOf('getSpecPriority') < 0) && ['boss', 'admin', 'purchase', 'sales'].every(r => names(r).indexOf('getSellOrHold') >= 0 && names(r).indexOf('getSpecPriority') >= 0), tag + '6 工具清单：公司领导／分公司领导（boss）、运维、物采、业务经理（问736 只看）有；库管、客户、闻喜库、无身份都没有');
  for (const o of ['o-s', 'o-k', 'o-g']) {
    as(o); const r = await ai.main({ action: 'qPriority' });
    ok(!r.ok, tag + '6b qPriority 拒 ' + me(o).role + '（' + (r.msg || r.err || '') + '）');
  }
  as('o-b'); const qb = await ai.main({ action: 'qPriority' });
  ok(qb.ok && qb.data.priority && qb.data.priority.rows[0].layers && qb.data.priority.layerLabel === '账面成本层，不是实物批次', tag + '7 qPriority 公司领导：成本层 + 标签');
  as('o-bE'); const qe = await ai.main({ action: 'qPriority' });
  ok(qe.ok && qe.data.priority && qe.data.priority.rows[0].layers === undefined && !/\b(1000|900|1010)\b/.test(JSON.stringify(qe.data)), tag + '7b qPriority 分公司领导：无层无价');
  ok(ai._t.NO_QUOTA.indexOf('qPriority') >= 0 && JSON.stringify(ai._t.ALLOW.qPriority) === '["boss","admin","purchase"]', tag + '7c qPriority 不占模型额度，岗位表 boss/admin/purchase');
  // 先进先出来源有误（规格缺失的一笔）：G03、G04 都暂不可算
  seed(); S.orders = S.orders.concat([{ _id: 'Z', code: 'Z', mode: 'out', wbConfirmed: true, date: '2026-10-08', voided: false, items: [{ spec: '', weight: 5 }] }]);
  const rn = await asst.answer(me('o-b'), 'sellHold', { spec: SPEC, tons: 30, quote: 910 }, TODAY, mkEnv());
  const pn2 = await asst.answer(me('o-b'), 'priority', {}, TODAY, mkEnv());
  ok(rn.sellhold && rn.sellhold.status === 'unavailable' && rn.sellhold.reasons.indexOf('FIFO_NOT_READY') >= 0 && !(rn.sellhold.cases || []).length && pn2.priority && pn2.priority.status === 'unavailable' && !pn2.priority.rows.length, tag + '9 先进先出来源有误：G03 暂不可算（FIFO_NOT_READY）、G04 不排序');
  // 订正待核（孤儿订正笔）：层剩余不确定，同样暂不可算
  seed(); S.orders = S.orders.concat([{ _id: 'X', code: 'X', mode: 'out', wbConfirmed: true, date: '2026-10-08', voided: false, correctsCode: 'NOPE', items: [{ spec: SPEC, weight: -1, settled: true }] }]);
  const rp = await asst.answer(me('o-b'), 'sellHold', { spec: SPEC, tons: 30, quote: 910 }, TODAY, mkEnv());
  const pp = await asst.answer(me('o-b'), 'priority', {}, TODAY, mkEnv());
  ok(rp.sellhold && rp.sellhold.status === 'unavailable' && rp.sellhold.reasons.indexOf('PENDING') >= 0 && !(rp.sellhold.cases || []).length && pp.priority && pp.priority.skipped.some(x => x.reason === 'PENDING') && !pp.priority.rows.length, tag + '9b 订正待核：G03 暂不可算（PENDING）、G04 该规格不排');
  // 读计划失败
  seed([PL('P1', 'pending', 1000, 50)]);
  const dataMod = require(path.join(__dirname, '..', 'cloudfunctions/ai/data.js'));
  const keep = dataMod.plans; dataMod.plans = async () => { throw new Error('boom'); };
  let rf; try { rf = await asst.answer(me('o-b'), 'sellHold', { spec: SPEC, tons: 20, quote: 1100 }, TODAY, mkEnv()); } finally { dataMod.plans = keep; }
  ok(rf.sellhold && rf.sellhold.status === 'unavailable' && /暂不可算/.test(rf.text) && !(rf.sellhold.cases || []).length, tag + '8 读计划失败：暂不可算，不当没有待审往下算');
}

(async () => {
  console.log('\n【d1891】G03/G04 接进 AI 助手与 qPriority');
  const ai = load('cloudfunctions/ai/index.js'), asst = require('../cloudfunctions/ai/assistant.js');
  await suite(asst, ai, '');
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  const rev = async (tag, from, to) => {
    let a2, i2; try { a2 = load('cloudfunctions/ai/assistant.js', { replace: [{ from, to }] }); i2 = ai; } catch (e) { ok(false, '反证 ' + tag + ' 加载失败：' + e.message); return; }
    const b0 = bad, n0 = n, log = console.log, lines = []; console.log = x => lines.push(x);
    try { await suite(a2, i2, ''); } catch (e) { lines.push('  ❌ 抛错 ' + e.message); }
    console.log = log; const red = lines.filter(l => /❌/.test(l)); bad = b0; n = n0;
    ok(red.length > 0, '反证 ' + tag + '：去掉修复后红了 ' + red.length + ' 条（' + (red[0] || '').replace(/^\s*❌\s*/, '').slice(0, 56) + '…）');
  };
  await rev('不读待审计划', "plG = await data.plans(['pending', 'locked'], true);", "plG = [];");
  await rev('读计划失败当没有', "plG = await data.plans(['pending', 'locked'], true);", "plG = await data.plans(['pending', 'locked'], true).catch(() => []);");
  await rev('分公司领导不走汇总口径', "UB = unitBoss(me), todayNo = require('./bjday.js')", "UB = false, todayNo = require('./bjday.js')");
  await rev('先进先出没就绪也算', "const R = pool && pool.R, ready = !!R && R.ready !== false && !(Array.isArray(R.issues) && R.issues.length);", "const R = pool && pool.R, ready = true;");
  await rev('G03 工具对库管开放', "roles: ['boss', 'admin', 'purchase', 'sales'] },   // 2026-10-15 G03", "roles: ['boss', 'admin', 'purchase', 'sales', 'keeper'] },   // 2026-10-15 G03");
  await rev('G04 不标账面成本层', "(UB ? '' : core.G04_LAYER_LABEL + '。')", "''");
  console.log(bad ? ('\n❌ d1891 有 ' + bad + ' 处不对（共 ' + n + ' 条）') : ('\n✅ d1891 全部通过（共 ' + n + ' 条）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
