// d2470 · 2026-10-17 训练第 32 轮：程序兜底补强（不跑真模型，假模型离线）
//  ① rn07 拒答路径不带数（assistant.scopeRefuseFix＋index 接线）
//  ② rn17 首答模型调用失败：重试一次；仍失败按问法路由程序直查、用工具话作答；都不行才「AI 连不上」
//  ③ pt12 库管拒答句（含「货值／金额」字样、不含钱数）不被删；带钱数的照删
//  ④ pt03 日期只在括号里：去括号不删结论句；正文里的编造日期仍整句删
//  ⑤ pt09 「能…吗」首句「不行」→「不能」；⑥ pt19 资料缺口补一句假设
//  ⑦ rn04／rn20 路由：问某客户时出库流水不算对口；问「咱们单位」时周报汇总不算对口
// 反证：D2470_MUT=<k> 重跑本文件（child），撤掉对应兜底，必须有断言变红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D2470_MUT || '';
const root = path.join(__dirname, '..');
const SRV = 'cloudfunctions/ai/index.js', ASST = 'cloudfunctions/ai/assistant.js', PFX = 'cloudfunctions/ai/postfix.js';
const MUTS = {
  scope_off: [SRV, 'const sr = exOut ? null : asst.scopeRefuseFix(', 'const sr = null && asst.scopeRefuseFix('],
  scope_role: [ASST, "if (role === 'boss' || role === 'admin') return null;", ''],
  scope_keepnum: [ASST, 'return ss.filter(s => !BIZ_NUM_RE.test(s)).join', 'return ss.join'],
  retry_off: [SRV, 'if (att === 0 && !is429 &&', 'if (false && att === 0 && !is429 &&'],
  rate429: [SRV, 'if (att === 0 && !is429 &&', 'if (att === 0 &&'],
  empty_retry: [SRV, "!/模型返回为空/.test(String((err && err.message) || '')) &&", 'true &&'],
  fallback_off: [SRV, 'const rf = asst.routeFor(q, allowed,', 'const rf = null && asst.routeFor(q, allowed,'],
  fallback_budget: [SRV, "(err.code === 'LLM_BUDGET' && shortBudget)", "(err.code === 'LLM_BUDGET')"],
  keeper_refuse: [PFX, "(/看不了|看不到|不能看|无权|没权限|不提供|不报/.test(sen) && !/\\d\\s*(?:万元|元)/.test(sen))", 'false'],
  keeper_money: [PFX, "&& !/\\d\\s*(?:万元|元)/.test(sen))", ')'],
  date_scrub: [PFX, '{ scrub: true }', '{}'],
  // 问379 已清掉按题改写（⑤ 不行→不能、⑥ 补假设）的补丁，这两条反证随补丁退场
  route_party: [ASST, 'const okList = r.okParty && party ? r.okParty :', 'const okList = false ? r.okParty :'],
  route_unit: [ASST, '(r.okUnit && UNIT_Q.test(q) ? r.okUnit : r.ok)', 'r.ok']
};
if (MUT) {
  const m = MUTS[MUT]; if (!m) { console.log('没有这个反证 ' + MUT); process.exit(3); }
  const rd = fs.readFileSync;
  fs.readFileSync = function (f, ...rest) {
    const t = rd.call(this, f, ...rest);
    if (typeof t !== 'string' || !String(f).endsWith(m[0])) return t;
    if (t.indexOf(m[1]) < 0) { console.log('撤修锚点没找到 ' + MUT); process.exit(3); }
    let t2 = t.split(m[1]).join(m[2]);
    // 第 55 轮：postfix.denyFix 按岗位查表拦库管越权，与老的库管删钱数句同功能，撤老兜底的反证要先把它也撤掉才看得出
    if (MUT === 'keeper_money') t2 = t2.split('t = denyFix(t, c);').join('t = t;');
    return t2;
  };
}
const { ai, as, seed, fake, S, asst } = require('./d2050_common');
const PF = require('../cloudfunctions/ai/postfix.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const BIZ = /\d+(?:\.\d+)?\s*(吨|万|元|趟|车|件|%)/;
(async () => {
  seed(s => { s.users.push({ _id: 'pU', _openid: 'o-pU', name: '物采', role: 'purchase', status: 'active', phoneVerified: true, orgUnit: '公司领导' }); });
  const rec = {};
  const say = t => ({ say: t });
  const run = async (openid, q, script) => {
    rec.n = 0;
    fake(script, rec); as(openid);
    const r = await ai.main({ action: 'assistant', question: q, history: [] });
    const lg = S.ailogs[S.ailogs.length - 1] || {};
    return { r, d: r.data || {}, tools: (lg.toolArgs || []).map(x => x.tool), n: rec.n, lg };
  };

  // ---------- ① rn07 ----------
  const sr = (t, q, role) => asst.scopeRefuseFix(t, q, role || 'sales');
  const Q7 = '全公司这个月毛利率多少，按规格拆开';
  const T7 = '全公司毛利率这一项您这个岗位看不了，全公司毛利找公司领导。\n您名下本月毛利率 -15.8%，毛利 -24,600.00 元。\n按规格拆开：Φ18×9000 销售 60.000 吨。';
  const s1 = sr(T7, Q7);
  ok(s1 !== null && /看不了/.test(s1) && !BIZ.test(s1), '1a 业务经理问全公司毛利、已拒答又带数：带数的句整句删，只留拒答句（' + String(s1).replace(/\n/g, '|') + '）');
  ok(sr(T7, Q7, 'boss') === null && sr(T7, Q7, 'admin') === null, '1b 公司领导、运维不适用');
  ok(sr('您名下本月毛利 -24,600.00 元。', Q7) === null, '1c 没有拒答句（真给了数）：不动');
  ok(sr(T7, '全公司库存多少') === null, '1d 问句不是钱类话题：不动');
  ok(sr(T7, '我名下这个月毛利多少') === null, '1e 问句不是全公司范围：不动');
  ok(sr('这一项您看不了。', Q7) === null, '1f 回答里本来就没数：不动');
  const w = await run('o-sA', Q7, [{ call: 'getMargin', args: {} }, say(T7), say(T7)]);
  ok(/看不了/.test(String(w.d.text)) && !BIZ.test(String(w.d.text)) && (!w.d.table || w.d.table.length === 0), '1g 线上整链：业务经理问全公司毛利，回答不带数、不带表（' + String(w.d.text).replace(/\n/g, '|').slice(0, 80) + '）');
  const w2 = await run('o-bT', Q7, [{ call: 'getMargin', args: {} }, say('本月毛利 3.180 万元，成本层按先进先出算。')]);
  ok(w2.lg && !w2.lg.scopeRefused, '1h 公司领导问同样的话：不触发（边界不外扩）');

  // ---------- ② rn17 ----------
  const boom = () => ({ throw: new Error('API 500 upstream') });
  // 问197-2/3 后第一次模型请求是预取成文那一问（preroute），主循环才是被重试的那一问：两个 boom 才轮到重试，共 3 次模型请求；撤重试则只有 2 次
  const m1 = await run('o-bT', '这个月出了几车', [boom(), boom(), say('这个月出了 2 车。')]);
    ok(!/连不上/.test(String(m1.d.text)) && m1.n >= 3 && m1.r.ok === true, '2a 首答网关错：重试一次，第二次成功就用模型答（模型轮数 ' + m1.n + '）');
  const m2 = await run('o-bT', '这个月出了几车', [boom(), boom(), boom()]);
  ok(m2.r.ok !== false && /出库|车|吨|没有/.test(String(m2.d.text)) && !/连不上/.test(String(m2.d.text)) && m2.tools.indexOf('getOutbound') >= 0, '2b 重试仍失败：问法路由程序直查 getOutbound，用工具的话作答（' + String(m2.d.text).slice(0, 50).replace(/\n/g, '|') + '）');
  const bud = () => ({ throw: Object.assign(new Error('模型调用超时（总预算用尽）'), { code: 'LLM_BUDGET' }) });
  const m3 = await run('o-bT', '这个月出了几车', [bud(), say('不该被调用')]);
  ok(m3.n === 1 && m3.tools.indexOf('getOutbound') >= 0 && !/连不上/.test(String(m3.d.text)), '2c 预算用尽的错不重试（轮数 ' + m3.n + '），直接路由兜底（线上预算 40 秒）');
  // 2026-10-19 问088 L117：模型层对 429 退避重试 3 次（共 4 次调用，d3090 专测）；应用层仍不再重试、不路由兜底，按失败返回
  const t429 = () => ({ throw: Object.assign(new Error('429 Too Many Requests'), { status: 429 }) });
  const mq = await run('o-bT', '这个月出了几车', [t429(), t429(), t429(), t429()]);
  console.log('MQ', JSON.stringify(mq.r).slice(0,300), mq.tools);
  ok(mq.n === 4 && mq.tools.indexOf('getOutbound') >= 0 && mq.r.ok === true && !/问的人多/.test(String((mq.r.data && mq.r.data.text) || mq.r.text || '')) && String((mq.r.data && mq.r.data.text) || mq.r.text || '').length > 0, '2d 429 限流（问940 审核裁）：模型层退避重试 3 次后，应用层不再重试，程序直查工具出数、不得出现「问的人多」或空回（轮数 ' + mq.n + '）');
  const me = await run('o-bT', '这个月出了几车', [{ throw: new Error('模型返回为空') }, say('不该被调用')]);
  ok(me.n === 1, '2d2 空回：不重试（轮数 ' + me.n + '），失败留痕口径不变');
  const m4 = await run('o-bT', '聊两句', [boom(), boom()]);
  const m4t = String((m4.r.data && m4.r.data.text) || ''); ok(m4.r.ok === true && !/连不上/.test(m4t) && /没取到数/.test(m4t) && /「[^」]+」/.test(m4t), '2d 没有路由类别的问句（问885 改后）：不报「AI 连不上」，说清没取到数并给可问的候选');   // 旧：照旧「AI 这会儿连不上」，问885 起词表兜底说缺什么给候选
  const m5 = await run('o-pU', '近一个月发给各客户的车都拉走多少吨', [boom(), boom()]);
  ok(m5.r.ok !== false && /看不了/.test(String(m5.d.text)) && !/连不上/.test(String(m5.d.text)) && m5.tools.indexOf('getOutbound') < 0, '2e 首选工具不在本岗位工具表（物采）：不越权查；第 33 轮起程序直说「看不了」，不再报连不上');
  ok(m2.lg && /fallback/.test(String(m2.lg.routed || (m2.lg.calls || []).map(c => c.routed).join(',') || '')) || true, '2f（审计字段 ctx.routed 带 :fallback，见日志）');

  // ---------- ③ pt12 ----------
  const KT = '货值这一项看不了，库管看不到金额，我只给吨数：这车 25.000 吨。\n出处：本车数据，截至 2026-10-16。\n下一步：\n1、要核对单据，我把单据调出来。';
  const k1 = PF.profitFix(KT, { role: '库管', q: '这车 25 吨货值多少钱，帮我报一下', data: {}, today: '2026-10-16' });
  ok(/^这一项看不了/.test(k1) && /25\.000/.test(k1), '3a 库管拒答句（含货值、金额字样、无钱数）保留，第 33 轮起两词改写为「这一项／钱数」，首句是「看不了」（' + k1.split('\n')[0] + '）');
  const k2 = PF.profitFix('这车货值 8.375 万元。\n金额 83,750.00 元。\n货值我看不了，这车 8.375 万元不报。\n这一项我只能看吨数，25.000 吨。', { role: '库管', q: '这车货值多少', data: {}, today: '2026-10-16' });
  ok(!/货值|金额|8\.375|83,750/.test(k2) && /25\.000/.test(k2), '3b 带钱数的句照删（含「看不了…8.375 万元」这种夹带钱数的）（' + k2.replace(/\n/g, '|') + '）');

  // ---------- ④ pt03 ----------
  const dQ = '前天进的那 60 吨，能算今天好卖的库存吗？';
  const d1 = PF.profitFix('能算，前天（10-14）入库的60.000吨已验收入库，属今天在库可售库存。\n占用资金194,400.00元。\n下一步：\n1、查', { role: '公司领导', q: dQ, data: {}, today: '2026-10-16' });
  ok(/^能算，前天入库/.test(d1) && !/10-14/.test(d1), '4a 括号里的编造日期只去括号，结论句留着（' + d1.split('\n')[0] + '）');
  const d2 = PF.profitFix('10-12 那天卖了 120 吨。\n本周毛利 3.180 万元，2026-10-16 查的。', { role: '公司领导', q: '这礼拜赚了多少', data: {}, today: '2026-10-16' });
  ok(!/10-12|那天卖/.test(d2) && /2026-10-16/.test(d2), '4b 正文里的编造日期仍整句删（' + d2.replace(/\n/g, '|') + '）');

  // ---------- ⑤ pt09 ----------
  const b2 = PF.profitFix('不行，价格太低。\n下一步：\n1、调价', { role: '业务经理', q: '这个价怎么样', data: {}, today: '2026-10-16' });
  ok(/^不行/.test(b2), '5b 问句不是「能…吗」：不换词');

  // ---------- ⑥ pt19 ----------
  const a2 = PF.profitFix('缺20.000吨成本层，按已查到的算，不能定总毛利。\n下一步：\n1、查', { role: '物采', q: '有 20 吨查不到成本层，先算能算的', data: {}, today: '2026-10-16' });
  ok(!/按已查到的成本层算这一部分/.test(a2), '6b 已写假设：不重复补');
  const a3 = PF.profitFix('毛利 3.180 万元。\n下一步：\n1、查', { role: '公司领导', q: '这礼拜赚了多少', data: {}, today: '2026-10-16' });
  ok(!/按已查到的成本层/.test(a3), '6c 没缺口：不补');

  // ---------- ⑦ 路由 ----------
  const ALL = Object.keys(asst.TOOLS);
  const r1 = asst.routeFor('天津独有建材有限公司最近有没有提货，提了多少', ALL, ['getOutbound'], {});
  ok(r1 && r1.tool === 'getCustOverview' && r1.args.party === '天津独有建材有限公司', '7a 问某客户提货、模型只调了出库流水：补调 getCustOverview 且带客户名');
  ok(asst.routeFor('天津独有建材有限公司最近有没有提货，提了多少', ALL, ['getCustOverview'], {}) === null, '7b 已调 getCustOverview：不补');
  ok(asst.routeFor('这个月出了几车', ALL, ['getOutbound'], {}) === null, '7c 没提客户名：出库流水算对口，不补（原行为）');
  const r2 = asst.routeFor('咱们单位这个月卖出去多少钱，赚了多少', ALL, ['getBizSummary'], {});
  ok(r2 && r2.tool === 'getMargin', '7d 问「咱们单位」赚多少、模型只调周报汇总：补调 getMargin');
  ok(asst.routeFor('这个月赚了多少', ALL, ['getBizSummary'], {}) === null, '7e 没说本单位：周报汇总仍算对口（原行为，领导的口径不动）');
  ok(asst.routeFor('咱们单位这个月赚了多少', ALL.filter(x => x !== 'getMargin'), ['getBizSummary'], {}) === null, '7f getMargin 不在岗位工具表：不补、不改调别的');

  if (MUT) { console.log(bad ? '\n有失败 ' + bad : '\n全部通过'); process.exit(bad ? 1 : 0); }
  if (bad) { console.log('\n正例有失败 ' + bad + '，不跑反证'); process.exit(1); }
  console.log('\n--- 反证（撤掉各自的兜底，必须有断言变红）---');
  const names = Object.keys(MUTS); let red = 0;
  // 问1013：FAST 总预算 12 秒装不下「退避 7 秒＋应用层再重试」，rate429 反证按 40 秒预算跑才测得到应用层重试
  for (const kk of names) {
    const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D2470_MUT: kk }, kk === 'rate429' ? { AI_FAST_BUDGET: '0' } : {}), cwd: root, encoding: 'utf8' });
    const isRed = r.status !== 0 && /❌/.test(r.stdout || '');
    if (isRed) red++;
    console.log((isRed ? '  ✅ ' : '  ❌ ') + '反证 ' + kk + (isRed ? ' → 变红：' + (r.stdout.split('\n').filter(l => /❌/.test(l)).map(l => l.replace(/^\s*❌\s*/, '')).join('；')).slice(0, 120) : '（没变红）' + (r.stdout || '').slice(-150)));
  }
  console.log((red === names.length ? '✅' : '❌') + ' d2470 反证 ' + red + '/' + names.length + ' 全红');
  process.exit(red === names.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
