// d416 · 2026-09-27 代码：T3（Codex 第十轮 §二.5 D28-4）预付批次追责字段最小下发
// 凭证号 payRef、意图编号 intentId、重复确认 dupAck（关联批次 of、操作者 by）只给本部公司领导和运维；
// 分公司领导、库管、物采照看额度和批次（日期、金额、备注、谁记的），不带这几项；getConfig、qBoot 同一规则；AI、导出不下发批次明细
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const go = (who, ev) => { as(who); return api.main(ev); };
const AUD = ['payRef', 'intentId', 'dupAck'];
const hasAud = list => (list || []).some(b => AUD.some(k => b[k] !== undefined));
(async () => {
  console.log('\n【d416】T3 D28-4 预付批次追责字段最小下发');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('bt', 'boss', { orgUnit: '公司领导' }), U('b0', 'boss'), U('bf', 'boss', { orgUnit: '太原分公司' }), U('a', 'admin'),
    U('trade', 'boss', { orgUnit: '贸易分公司' }), U('k', 'keeper'), U('p', 'purchase'), U('s', 'sales', { orgUnit: '太原分公司' })];
  S.millstock = [{ _id: 'CONFIG', fundBatches: [
    { id: 'FB1', date: '2026-09-01', amount: 1000000, note: '一批', byName: '人bt', at: new Date(), payRef: 'HX-001', intentId: 'IT-1' },
    { id: 'FB2', date: '2026-09-02', amount: 500000, note: '', byName: '人a', at: new Date(), payRef: 'HX-002', intentId: 'IT-2', dupAck: { of: 'FB1', by: '人a', at: new Date() } }] }];
  S.orders = []; S.plans = []; S.prices = []; S.oplogs = [];
  const cfg = async who => { const r = await go(who, { action: 'getConfig' }); return r.ok ? r.data : null; };
  // 本部公司领导、老领导账号没填单位（按公司领导算）、运维：全带
  for (const [who, lab] of [['o-bt', '本部公司领导'], ['o-b0', '没填单位的领导'], ['o-trade', '贸易分公司领导'], ['o-a', '运维']]) {   // 2026-10-11 用户令①（运维看和改都放开）：运维从下面「全部不下发」名单翻到这里——原期望 canSeeBatch=false、不带追责字段，新期望同公司领导全带；负例仍有 o-bf、o-k、o-p、o-s
    const d = await cfg(who);
    const b2 = d && d.fundBatches.find(x => x.id === 'FB2');
    ok(!!b2 && b2.payRef === 'HX-002' && b2.intentId === 'IT-2' && b2.dupAck && b2.dupAck.by === '人a' && b2.dupAck.of === 'FB1', '★ 416-' + lab + '：凭证号、意图、重复确认（关联、操作者）都带');
  }
  // 分公司领导、库管、物采：批次和额度照看，追责字段一项不带
  for (const [who, lab] of [['o-bf', '非贸易分公司领导']]) { // 10-04额度专属岗位，不放宽隔离。2026-10-11 用户令①：运维已移到上面「全带」那组
    const d = await cfg(who);
    const l = (d && d.fundBatches) || [];
    // 2026-10-03 改期望（审核 10-02 清单 187 越5，改动清单 187 口径变更，不是为变绿）：分公司领导的 fundBatches 只带 id / date / amount，备注、记录人不再下发
    ok(!!d && d.canSeeBatch === false && d.fundLimit === undefined && l.length === 0,
      '★ 416-' + lab + '：额度、批次及追责字段全部不下发（10-04）');
    ok(!!d && !hasAud(l) && !/HX-00|IT-\d/.test(JSON.stringify(d)), '★ 416-' + lab + '：凭证号、意图编号、重复确认（关联批次、操作者）都不带');
  }
  for (const who of ['o-k', 'o-p']) { const d = await cfg(who); ok(!!d && d.canSeeBatch === false && !(d.fundBatches || []).length && d.fundLimit === undefined, '★ 416-' + who + '：额度、批次都不给（2026-09-29 用户令：预付额度只给领导、运维）'); }
  // 业务经理：批次本来就看不到
  // 2026-11-16 问1081-38-37（审核裁，原文问736「所有金额对业务经理全部开放，只看不改，数据范围照旧本人名下」）：旧断言「批次明细不下发」被问736取代，改判为「金额放开＋追责/留痕收紧＋不能改」，只更严不放宽
  { const d = await cfg('o-s'), l = (d && d.fundBatches) || [];
    ok(!!d && d.canSeeBatch === true && l.length === 2 && l.every(b => typeof b.amount === 'number' && b.date && b.id), '★ 416-业务经理：批次金额、日期放开（问736，只看）');
    ok(!!d && !hasAud(l) && !/HX-00|IT-\d/.test(JSON.stringify(d)) && l.every(b => b.note === undefined && b.byName === undefined && b.at === undefined && b.reason === undefined && b.refNo === undefined) && !d.byName && !d.updText, '★ 416-业务经理：凭证号、意图、重复确认、备注、记录人都不带（留痕不是金额）');
    // 只看不改：改额度的口子业务经理一个都进不去
    for (const ev of [{ action: 'addFundBatch', date: '2026-09-03', amount: 1 }, { action: 'delFundBatch', id: 'FB1' }, { action: 'setFundLimit', fundLimit: 1 }]) {
      const before = JSON.stringify(S.millstock);
      const r = await go('o-s', ev);
      ok(!(r && r.ok && !(r.data && r.data.ok === false)) && JSON.stringify(S.millstock) === before, '★ 416-业务经理：' + ev.action + ' 被拒、库不变（只看不改）');
    } }
  // qBoot 同一规则
  for (const [who, full] of [['o-bf', false], ['o-bt', true], ['o-trade', true], ['o-a', true]]) {   // 2026-10-11 用户令①：运维 full false→true（原值 false，运维额度关；新值 true，运维看和改都放开）
    const r = await go(who, { action: 'qBoot', _fv: 2 });
    const l = (r.ok && r.data.config && r.data.config.fundBatches) || [];
    // 2026-10-03 V1-3 甲②（审核 10dc971 核后返修 A，口径变）：分公司领导 o-bf 的 qBoot 不再随看板带分批（看板按裁过的单暂估每批已用），分批在额度页按封存快照看——0 批即不带追责字段
    const nWant = full ? 2 : 0;
    ok(r.ok && l.length === nWant && hasAud(l) === full, '★ 416-qBoot ' + who + '：' + (full ? '带追责字段' : '不带分批（甲②）、自然不带追责字段') + '（' + l.length + ' 批）');
  }
  // 2026-09-27 审核定：计划上的重复确认 dupAck 同一规则——操作者（by）只给本部公司领导和运维；别的岗留关联哪张（of / no，详情「相近」小签用）
  const DA = () => ({ of: 'P1', no: 'FA-1', by: '人追责', at: new Date() });
  const base = { salesManager: '人s', salesOpenid: 'o-s', customerName: '甲公司', companyKey: '甲公司', projectName: 'X', address: 'Y', createTime: new Date(), rows: [{ spec: 'Φ14×9000', weight: 20 }], totalWeight: 20, orgUnit: '太原分公司' };
  const seedP = () => {
    S.users = S.users.filter(u => u._id !== 'u-g').concat([U('g', 'guest', { company: '甲公司', companyKey: '甲公司' })]);
    S.plans = [Object.assign({ _id: 'P1', _openid: 'o-s', status: 'pending', schemeCode: 'FA-1' }, base),
      Object.assign({ _id: 'P2', _openid: 'o-s', status: 'pending', schemeCode: 'FA-2', dupAck: DA() }, base),
      Object.assign({ _id: 'P3', _openid: 'o-g', status: 'customer_submitted', schemeCode: 'FA-3', dupAck: DA() }, base)];
  };
  const dupOf = (r, id) => { const d = r && r.ok && r.data; const l = Array.isArray(d) ? d : d && d.plan ? [d.plan] : []; const p = l.find(x => x && String(x._id) === id); return p ? (p.dupAck || null) : undefined; };
  for (const [act, ev] of [['qPlanDoc', { id: 'P2' }], ['qPlans', { status: 'pending' }]]) {
    for (const [who, full] of [['o-bt', true], ['o-a', true], ['o-bf', false], ['o-s', false], ['o-k', false]]) {
      seedP(); const r = await go(who, Object.assign({ action: act, _fv: 2 }, ev)); const d = dupOf(r, 'P2');
      ok(!!d && d.of === 'P1' && d.no === 'FA-1' && (full ? d.by === '人追责' : d.by === undefined && !JSON.stringify(r).includes('人追责')),
        '★ 416-计划 ' + act + ' ' + who + '：' + (full ? '重复确认带操作者' : '只留关联哪张，操作者不带'));
    }
  }
  { seedP(); const r = await go('o-s', { action: 'myPlans', _fv: 2 }); const d = dupOf(r, 'P2'); ok(!!d && d.of === 'P1' && d.by === undefined && !JSON.stringify(r).includes('人追责'), '★ 416-计划 myPlans 业务经理：操作者不带'); }
  for (const act of ['qPlanDoc', 'myPlans']) { seedP(); const r = await go('o-g', { action: act, id: 'P3', _fv: 2 }); ok(!JSON.stringify(r).includes('人追责'), '416-计划 ' + act + ' 客户：操作者不带'); }
  // AI、导出：源码里不下发批次明细（只按批次合计出额度）
  const rd = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8').replace(/\/\/[^\n]*/g, '');
  const aiAll = ['cloudfunctions/ai/index.js', 'cloudfunctions/ai/assistant.js', 'cloudfunctions/ai/data.js'].map(rd).join('\n');
  // 2026-10-16 额度总数求和挪进 fundbatch.js 的 fundLimitOf（utils 正本＋api/ai/aitrade 副本，智能体可用现金同源）；ai/data.js 只留一行转调，不碰批次明细
  const fbAll = rd('cloudfunctions/ai/fundbatch.js'), fbLim = fbAll.slice(fbAll.indexOf('function fundLimitOf(cfg) {'), fbAll.indexOf('\n}\n', fbAll.indexOf('function fundLimitOf(cfg) {')));
  // 2026-10-17 审核：N16（a613a1bb，定稿预览）可用现金出处半屏给公司领导、运维看各批余额——assistant.js cashBatches 读 fundBatches 走额度页同一份分摊，只回 { date, remain }；
  //   这一个函数单独核（只出日期、余额两项，不带凭证号、重复确认、备注、录入人），其余 AI 源码照旧不许碰批次
  const cbI = aiAll.indexOf('function cashBatches(cfg, orders, prices, book) {'), cbE = aiAll.indexOf('\n}\n', cbI);
  const cbFn = cbI >= 0 ? aiAll.slice(cbI, cbE) : '';
  const aiRest = cbI >= 0 ? aiAll.slice(0, cbI) + aiAll.slice(cbE) : aiAll;
  ok(!!cbFn && /\.map\(function \(b\) \{ return \{ date: String\(b\.date\)\.slice\(0, 10\), remain: Number\(b\.remain\) \}; \}\)/.test(cbFn) && !/payRef|dupAck/.test(cbFn), '416-AI N16 各批余额只回日期、余额两项');
  // 10-19 修红：index.js 新增函数名 postfix.prepayRefuse（含子串 payRef，非凭证号字段）；aiRest 改按词边界核 \bpayRef\b，真字段名 payRef／dupAck 出现仍红
  // 问1298-03：fundLimitOf 多了 book 参数——寄存账没配过额度＝0（只看有没有配，不求和）；求和仍只转调 fundbatch.js。包装函数整段单独核，其余 AI 源码仍不许出现 fundBatches
  const wI = aiRest.indexOf('function fundLimitOf(cfg, book) {'), wE = aiRest.indexOf('\n}', wI), wFn = wI >= 0 ? aiRest.slice(wI, wE) : '';
  const aiRest2 = wI >= 0 ? aiRest.slice(0, wI) + aiRest.slice(wE) : aiRest;
  ok(!!wFn && /return require\('\.\/fundbatch\.js'\)\.fundLimitOf\(cfg\);/.test(wFn) && !/fundTotal|\.reduce|payRef|dupAck/.test(wFn), '416-AI：fundLimitOf 包装只判寄存账未配、求和仍转调 fundbatch.js');
  ok(!/\bpayRef\b|dupAck/.test(aiRest2) && (aiRest2.match(/fundBatches/g) || []).length === 0 && wI >= 0 &&
    !/payRef|dupAck/.test(fbLim) && /Array\.isArray\(cfg\.fundBatches\) \? cfg\.fundBatches\.filter/.test(fbLim), '416-AI：不碰凭证号和重复确认，批次只在 fundLimitOf 里求和（ai/data.js 转调 fundbatch.js 那一份）');
  // 2026-11-16 问1081-38-37：导出照旧不带批次明细；plans 只许「按出库单自带的 planId 逐张取 doc」（问774c 两案），不许列表／where 扫 plans；
  //   业务经理导出的单据只收本人名下（salesOpenid 白名单），planId 跟着这些单走，别人名下的 plans 进不来。三条任一被撤就红（下面反证）
  const expSrc = rd('cloudfunctions/export/index.js');
  const expGate = src => {
    const plansUse = src.match(/collection\('plans'\)[^;]{0,40}/g) || [];
    return {
      noFund: !/payRef|dupAck|fundBatches|\bPLANS\b/.test(src),
      plansOnlyDoc: plansUse.length >= 1 && plansUse.every(x => /^collection\('plans'\)\.doc\(pid\)/.test(x)),
      planIdFromOwnOrder: /const pid = String\(\(o && o\.planId\) \|\| ''\); if \(!pid\) return null;/.test(src),
      ownerGate: /if \(salesOwner\) \{\s*orders = orders\.filter\(function \(o\) \{[\s\S]{0,400}?return !!oid && salesOwner\.openids\.indexOf\(oid\) >= 0;/.test(src),
      noRaw: !/\.plans\b|\bplans:/.test(src.replace(/collection\('plans'\)/g, ''))
    };
  };
  const g0 = expGate(expSrc);
  ok(g0.noFund && g0.plansOnlyDoc && g0.planIdFromOwnOrder && g0.ownerGate && g0.noRaw && !/payRef|dupAck|fundBatches/.test(rd('cloudfunctions/dailyExportMail/index.js')), '★ 416-导出：不带批次明细；plans 只按本人名下单据的 planId 逐张取，不扫表');
  // 撤闸必红：把任一道闸拿掉，gate 必须报红
  const mut = (re, to) => { const t = expSrc.replace(re, to); ok(t !== expSrc, '★ 416-反证替换真命中（否则反证无效）'); return t; };
  ok(!expGate(mut(/return !!oid && salesOwner\.openids\.indexOf\(oid\) >= 0;/, 'return true;')).ownerGate, '★ 416-反证：撤掉业务经理本人名下过滤 → 导出闸红');
  ok(!expGate(mut(/collection\('plans'\)\.doc\(pid\)/, "collection('plans').where({}).limit(1000)")).plansOnlyDoc, '★ 416-反证：plans 改成扫表 → 导出闸红');
  ok(!expGate(expSrc + "\nconst x = fundBatches;").noFund, '★ 416-反证：导出夹带批次 → 导出闸红');
  // 行为：别人名下的 plans 业务经理 myPlans 一条不带
  { seedP(); S.users.push(U('s2', 'sales', { orgUnit: '太原分公司' }));
    S.plans.push(Object.assign({ _id: 'PX', _openid: 'o-s2', status: 'pending', schemeCode: 'FA-9' }, base, { salesManager: '人s2', salesOpenid: 'o-s2', customerName: '乙公司', companyKey: '乙公司' }));
    const r = await go('o-s', { action: 'myPlans', _fv: 2 }); const ids = (r.ok && Array.isArray(r.data) ? r.data : []).map(x => String(x._id));
    ok(r.ok && ids.indexOf('P1') >= 0 && ids.indexOf('PX') < 0 && !JSON.stringify(r).includes('FA-9'), '★ 416-业务经理 myPlans：本人名下的看得到，别人名下的一条不带');
    const r2 = await go('o-s', { action: 'qPlanDoc', id: 'PX', _fv: 2 }); ok(!JSON.stringify(r2).includes('FA-9'), '★ 416-业务经理 qPlanDoc：别人名下的单号直接调也拿不到'); }
  // D28-3：云函数不认调用参数里的 userInfo（客户端能随便填）；库房对账建单人取服务端 OPENID
  { const fns = fs.readdirSync(path.join(__dirname, '..', 'cloudfunctions')).filter(d => fs.existsSync(path.join(__dirname, '..', 'cloudfunctions', d, 'index.js')));
    const all = fns.map(d => rd('cloudfunctions/' + d + '/index.js')).join('\n');
    ok(!/userInfo/.test(all) && /saveReconExceptions\(\[\['out', outResult\], \['inn', inResult\]\], cloud\.getWXContext\(\)\.OPENID \|\| ''\)/.test(rd('cloudfunctions/settle/index.js')),
      '★ 416-D28-3：各云函数不认参数里的 userInfo，库房对账建单人取服务端身份'); }
  console.log('\n' + (bad ? '❌ ' + bad + ' 条没过（共 ' + n + '）' : '✅ 全部 ' + n + ' 条通过'));
  process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error(e); process.exitCode = 1; });
