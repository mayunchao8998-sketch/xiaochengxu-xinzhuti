// -*- coding: utf-8 -*-
// 问1004 d7151②③＋问1011 审核裁定验收（撤修即红）：
//  ② 库管（自营库管 kb、空单位库管 uk，问1014：库管只有一个、三家共用）问集采／本部：数量类放行（标账本），金额类／单据类拒
//  ③ getReconEx 三本账分开出数、不跨账合计；recon_exceptions 登记进 READ_COLLS
//  问1011 AI 权限＝页面权限：有本部提货权（unitStockSubmitUnits 含物资贸易总部）的贸易业务经理可问本人名下的本部单据，每张标账本、一次一本账；
//        不给本部全账汇总、他人单据、货值；本部可售库存给吨数；集采一律不给；无提货权的业务经理照旧拦。
// 反证：kbCross／ukGate／hqOwnAll／hqWide／hqFence／reconMix／collsOff 撤修必红。
const C = require('./d7150_q1004_common.js');
const { ok, finish } = C;
(async () => {
  C.reset(function (S) {
    const sb = S.users.find(u => u._openid === 'o-sb'); sb.unitStockSubmitUnits = [C.H];
    S.users.push(C.U('sx', 'sales', { orgUnit: '贸易分公司' }));   // 无提货权对照
    const base = S.orders.find(o => o._id === 'o1ZZH');
    const bp = S.plans.find(x => x._id === 'p1ZZH');
    S.plans.push(Object.assign({}, bp, { _id: 'p4ZZH', code: 'JH-ZZHX', schemeCode: 'JH-ZZHX', salesOpenid: 'o-sb', _openid: 'o-sb' }));
    S.orders.push(Object.assign({}, base, { _id: 'o3ZZH', code: 'SJTH-ZZHX', customer: '客户ZZHX丙公司', customerName: '客户ZZHX丙公司', party: '客户ZZHX丙公司', salesOpenid: 'o-sb', _openid: 'o-sb', salesManager: '人sb' }));
  });
  const win = { start: C.dayStr(40), end: C.dayStr(0) };
  // ② 自营库管
  {
    const bad = [];
    for (const t of ['getMargin', 'getSales', 'getUnbilled', 'getReceivables', 'getStockValue']) for (const u of [C.J, C.H]) {   // 问1004-56：库管钱类工具；问1004-58：getHolding／getPlanProgress／getApprovals 是数量类，按账本放行（d7196 管）
      const r = await C.toolCall('o-kb', t, Object.assign({ unit: u }, win));
      if (C.booksIn(r).length) bad.push(t + '@' + u.slice(0, 2));
    }
    ok(bad.length === 0, '②自营库管问集采／本部的金额类工具拿不到别家账（漏：' + bad.join('、') + '）');
    const s = await C.toolCall('o-kb', 'getStock', { unit: C.J }), sh = await C.toolCall('o-kb', 'getStock', { unit: C.H });
    ok(C.booksIn(s).length === 0 && C.booksIn(sh).join() === '本部', '问1018 注册贸易的库管：集采账拦下、本部账可看吨数（' + C.booksIn(s) + '／' + C.booksIn(sh) + '）');
    const MONEY = ['getMargin', 'getSales', 'getUnbilled', 'getReceivables', 'getStockValue'];
    const bad2 = [];
    for (const t of MONEY) for (const u of [C.J, C.H]) {
      const r = await C.toolCall('o-uk', t, Object.assign({ unit: u }, win));
      if (C.booksIn(r).length) bad2.push(t + '@' + u.slice(0, 2));
    }
    ok(bad2.length === 0, '②空单位库管问集采／本部的金额类工具同样拿不到别家账（漏：' + bad2.join('、') + '）');
    for (const t of ['getPrices', 'getMyPlans', 'draftPlan']) for (const u of [C.J, C.H]) {   // 放行清单之外的意图，共用库管点别家账必拦（kbCross 反证靠这一条咬住）
      const r = await C.toolCall('o-uk', t, { unit: u });
      ok(!!(r && r.refused), '②空单位库管 ' + t + ' 点别家账：拦下');
    }
    const s2 = await C.toolCall('o-uk', 'getStock', { unit: C.J }), s3 = await C.toolCall('o-uk', 'getStock', { unit: C.H });
    ok(C.booksIn(s2).join() === '集采' && C.booksIn(s3).join() === '本部', '问1014 空单位库管数量类三家都能问，每回只一本账、标账本（' + C.booksIn(s2) + '／' + C.booksIn(s3) + '）');
  }
  // ③ 对账异常
  {
    const r = await C.toolCall('o-gl', 'getReconEx', { status: 'all' });
    const t = String(r.text || '');
    ok(/自营/.test(JSON.stringify(r.table)) && !/ZZJ|ZZH/.test(JSON.stringify(r.table)) && /请点名账本再问/.test(t) && !/3 条/.test(t), '③公司领导问对账异常：一次只出一本账（自营），别账只提示点名、不跨账合计（' + t.slice(0, 90) + '）');
    ok((r.table || []).every(x => x['账本'] === '自营') && r.data && r.data.n === 1, '③每行标账本、条数只是这一本账的');
    const j = await C.toolCall('o-gl', 'getReconEx', { status: 'all', unit: C.J });
    ok(/ZZJ/.test(JSON.stringify(j)) && !/ZZS|ZZH/.test(JSON.stringify(j)), '③点集采只出集采账');
    const dd = require(C.REPO + '/cloudfunctions/ai/data.js');
    ok(dd.READ_COLLS.indexOf('recon_exceptions') >= 0, '③recon_exceptions 已登记进 READ_COLLS');
  }
  // 问1011
  {
    const f1 = await C.askSay('o-sb', '帮我看下本部的库存');
    ok(f1.modelCalled, '问1011 有提货权的业务经理问本部：不被固定句拦、进模型');
    const f2 = await C.askSay('o-sb', '集采的库存');
    const REFUSE_JC = '这个单位的账你看不了，只能看本单位的。';   // 问1083-04：点集采现由取数入口那道（tools239 REFUSE）先答，不再走 selfFence 的 FIXED；仍不进模型、仍是固定句，两句之一都认
    ok(f2.rec.n === 0 && f2.text === REFUSE_JC, '问1011 点集采：模型调用 0 次、回包与固定句逐字全等（问1083-07）');
    const f3 = await C.askSay('o-sx', '帮我看下本部的库存');
    // 问1083-04：问1025 起注册在贸易分公司的业务经理（含无提货权者）同岗位权限看本部（取数层按本人名下裁），不再固定句；集采永不给——对照改为点集采固定句
    ok(f3.modelCalled, '问1011 对照（问1025 后）：无提货权的贸易业务经理问本部进模型，不被固定句拦');
    const f4 = await C.askSay('o-sx', '集采的库存');
    ok(f4.rec.n === 0 && f4.text === REFUSE_JC, '问1011 对照：无提货权的业务经理点集采：模型调用 0 次、固定句逐字全等（问1083-07）');
    const st = await C.toolCall('o-sb', 'getStock', { unit: C.H });
    ok(/^【本部账/.test(String(st.text)) && C.booksIn(st).join() === '本部', '本部可售库存给吨数、标本部账、不混别账（' + String(st.text).slice(0, 60) + '）');
    // 问1305-151：问1180／1181 总数问法只给一句话（table 空、data.n 才是笔数），明细要 view:'detail'；总数句也核：只算本人名下 1 笔、标本部账
    const slT = await C.toolCall('o-sb', 'getSales', Object.assign({ unit: C.H }, win));
    ok(/本部账·本人名下/.test(String(slT.text)) && slT.data && slT.data.n === 1 && !/SJTH-ZZH1|SJTH-ZZH2/.test(JSON.stringify(slT)), '本部成交总数句：只算本人名下 1 笔、标本部账（问1180）');
    const sl = await C.toolCall('o-sb', 'getSales', Object.assign({ unit: C.H, view: 'detail' }, win));
    const js = JSON.stringify(sl);
    ok(/ZZHX/.test(js) && !/SJTH-ZZH1|SJTH-ZZH2/.test(js) && (sl.table || []).every(x => x['账本'] === '本部'), '本部成交只给本人名下（ZZHX），不给他人单据，每行标本部');
    const pp = await C.toolCall('o-sb', 'getPlanProgress', { unit: C.H });
    const jp = JSON.stringify(pp);
    ok(/在途计划 1 张/.test(String(pp.text)) && !/JH-ZZH[123]/.test(jp), '本部计划进度只给本人名下（JH-ZZHX），不带他人计划（' + String(pp.text).slice(0, 60) + '）');
    const mp = await C.toolCall('o-sb', 'getMyPlans', { unit: C.H });
    ok(!/JH-ZZH[123]/.test(JSON.stringify(mp)), '本部我的计划不带他人计划');
    const bad = [];
    for (const t of ['getMargin', 'getStockValue', 'getHolding', 'getReceivables', 'getOutbound', 'getBizSummary', 'getInboundBatches', 'getDaily']) {
      const r = await C.toolCall('o-sb', t, Object.assign({ unit: C.H }, win));
      if (!r.refused) bad.push(t);
    }
    ok(bad.length === 0, '本部全账汇总／货值／他人单据类工具一律拒（漏：' + bad.join('、') + '）');
    const jc = [];
    for (const t of ['getStock', 'getSales', 'getMyPlans', 'getOutbound']) { const r = await C.toolCall('o-sb', t, Object.assign({ unit: C.J }, win)); if (!r.refused) jc.push(t); }
    ok(jc.length === 0, '集采一律不给（漏：' + jc.join('、') + '）');
    const nx = await C.toolCall('o-sx', 'getStock', { unit: C.H });
    ok(nx.refused !== true && C.booksIn(nx).every(b => b === '本部'), '无提货权的贸易业务经理问本部库存（问1025 同岗位权限，只出本部那本、不拒；本人名下由取数层裁）');
    const nj = await C.toolCall('o-sx', 'getStock', { unit: C.J });
    ok(nj.refused === true, '无提货权的业务经理问集采库存工具拒（集采永不给，问1025）');
  }
  // 问1083-07：本部「本人名下」各层单元级钉死（每层单独撤必红）；端到端另见文末层组合反证
  {
    const T239 = require(C.REPO + '/cloudfunctions/ai/tools239.js'), DATA = require(C.REPO + '/cloudfunctions/ai/data.js'), OS = require(C.REPO + '/cloudfunctions/ai/ownerscope.js');
    const sb = Object.assign({}, C.S.users.find(u => u._openid === 'o-sb'));
    const codes = rs => (rs || []).map(o => o.code).sort().join();
    ok(OS.hqBiz(sb) === true && OS.hqBiz(Object.assign({}, sb, { unitStockSubmitUnits: [] })) === false && OS.hqBiz(Object.assign({}, sb, { role: 'boss' })) === false, '层A hqBiz：有本部提货权的贸易业务经理真、无提货权假、非业务经理假');
    const lo = await DATA.ledgerOrders(Object.assign({}, sb, { _lv: C.H }));
    ok(codes(lo) === 'SJTH-ZZHX', '层C data.ledgerOrders：业务经理挂 _lv 点本部只出本人名下（别人的 SJTH-ZZH1／ZZH2 一张不出，实 ' + codes(lo) + '）');
    const env0 = { ledgerOrders: async () => C.S.orders.filter(o => o.stockOwner === C.H) };
    const e1 = require(C.REPO + '/cloudfunctions/ai/assistant.js').ledgerEnv(Object.assign({}, sb, { _lv: C.H, _ownOnly: true }), env0);
    ok(codes(await e1.ledgerOrders()) === 'SJTH-ZZHX', '层B ledgerEnv：挂 _ownOnly 后订单只剩本人名下（实 ' + codes(await e1.ledgerOrders()) + '）');
    const sc = await T239.scope(Object.assign({}, sb), { unit: C.H }, { ordersAll: async () => C.S.orders, topStaff: async () => false }, C.S.orders);
    ok(!sc.refused && codes(sc.os) === 'SJTH-ZZHX', '层D tools239.scope：业务经理点本部只按本人名下裁（实 ' + codes(sc.os) + '）');
    ok(C.BG.selfFence('集采库存', Object.assign({}, sb, { _lv: C.H })) === null && !!C.BG.selfFence('集采库存', sb), '层E selfFence：_lv 先于 selfFence 挂上就放过（hqBiz 那行对授权者是死分支，留着不删）；没挂 _lv 才走固定句');
    const out = await C.toolCall('o-sb', 'getSales', Object.assign({ unit: C.H }, win));
    ok(!/SJTH-ZZH1|SJTH-ZZH2|客户ZZH甲|客户ZZH乙/.test(JSON.stringify(out)), '别人名下的本部订单（SJTH-ZZH1／ZZH2）端到端不出现在 getSales 回包');
  }
  if (!process.env.MUT) {
    for (const n of ['kbCross', 'ukGate', 'hqOwnAll', 'hqWide', 'hqFence', 'reconMix', 'collsOff', 'hqLayerGate', 'hqLayerData', 'hqLayer239', 'hqLayerOwnOnly+hqLayerData+hqLayer239']) {   // 问1083-07：A 层必红；C／D 单撤由单元级 pin 咬住，B 与 C 冗余、靠下面的组合反证（B 留着即绿、三层全撤才红）；三层全撤端到端红
      const r = require('child_process').spawnSync('perl', ['-e', 'alarm 300; exec @ARGV', 'node', __filename], { env: Object.assign({}, process.env, { MUT: n }), encoding: 'utf8' });
      ok(r.status === 1, '反证 ' + n + '：撤修后必须有断言变红（退出码 ' + r.status + '）');
    }
  }
  if (!process.env.MUT) {   // 问1083-07：冗余层「留一层即绿」——撤任意两层（C 或 B 留着）端到端不红；D 层只管订单类工具、管不到计划进度，故只留 D 不够（实测，如实钉）
    for (const [n, want] of [['hqLayerData+hqLayer239', 0], ['hqLayerOwnOnly+hqLayer239', 0], ['hqLayerOwnOnly+hqLayerData', 1]]) {
      const r = require('child_process').spawnSync('perl', ['-e', 'alarm 300; exec @ARGV', 'node', __filename], { env: Object.assign({}, process.env, { MUT: n }), encoding: 'utf8' });
      const failedUnitOnly = (r.stdout || '').split('\n').filter(l => /✗/.test(l) && !/^  ✗ 层[ABCD]/.test(l));
      if (want === 0) ok(failedUnitOnly.length === 0, '留一层：撤 ' + n + ' 后端到端仍绿（除被撤那层自己的单元 pin）');
      else ok(failedUnitOnly.length > 0, '只留 D 层：撤 ' + n + ' 后端到端必红（D 管不到计划进度）');
    }
  }
  finish('d7160 问1004 d7151②③＋问1011');
})();
