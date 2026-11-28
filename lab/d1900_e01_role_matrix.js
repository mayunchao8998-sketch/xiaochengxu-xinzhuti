// d1900 · 2026-10-16 E01 问 AI 一句话导出：各岗位能导 / 不能导，和直接调 export 的判定逐一致；无权照 export 的原话回；AI 侧不放宽
//   1 每张表 × 每个岗位（运维 / 公司领导 / 分公司领导 / 库管 / 物采 / 业务经理 / 分公司业务经理）：经 AI（exportDo）与直接调 export，成败一致、失败原话一致、成功时表内容逐格一致
//   2 客户、闻喜库：exportDo 一律拒，且 export 一次都没被调
//   3 AI 回的失败话就是 export 的原话（不改写成别的）
//   4 没有任何岗位因为走 AI 而多导出一张：矩阵里「直接调被拒」的组合，AI 一律也拒
//   5 工具名单：exportFile 只在内部五岗的工具清单里，客户、闻喜库没有
// 撤修反证：见末尾（换回原文后必须红）
const K = require('./d1900_common');
const { U, ok, calls } = K;
const ROLES = ['admin', 'b', 'u', 'k', 'p', 's', 'e'];
U.admin = { _id: 'adm', _openid: 'o-adm', name: '运维', role: 'admin', status: 'active', phoneVerified: true };
const DAYS = { start: K.sh(-30), end: K.today };
const KINDS = Object.assign({
  flow: {}, ledger: {}, sfc: {}, binder_out: { ym: K.today.slice(0, 7) }, binder_pickup: { ym: K.today.slice(0, 7) }, pickup: {}, inbill: {}, arrival: { confirmed: true }, unitrecon: {},
  outbill: { orderIds: ['o1'] }, salebill: { orderIds: ['o1'] }, salebilldata: { orderIds: ['o1'] }, jtoutbill: { orderIds: ['o1'] }, finrecon: { orderIds: ['o1'] }
}, ...['settle_todo', 'settle_done', 'inv_todo', 'inv_done', 'inventory', 'unit_bal', 'unit_flow', 'mill', 'profit', 'climit', 'prices'].map(k => ({ [k]: {} })), { vehicle: { truck: '晋A77660' } });

async function suite(tag, mk) {
  const ai = mk.ai, X = mk.X;
  let diff = 0, n = 0, bothNo = 0, bothYes = 0;
  const bad = [];
  for (const kind of Object.keys(KINDS)) {
    for (const who of ROLES) {
      K.seed();
      const c = X.CATALOG[kind], extra = KINDS[kind];
      // 直接调 export（本人身份）
      const p = X.paramsOf(kind, Object.assign({}, DAYS, extra), K.today);
      if (extra.orderIds) p.orderId = extra.orderIds[0];
      const one = c.per ? Object.assign({}, p, { orderId: extra.orderIds[0] }) : p;
      K.as(U[who]._openid);
      const direct = await K.exCall(one);
      K.seed();
      K.as(U[who]._openid);
      const viaAi = await ai.main(Object.assign({ action: 'exportDo', kind }, DAYS, extra));
      n++;
      const aiOk = !!(viaAi.ok && viaAi.data.files && viaAi.data.files.length);
      const aiMsg = viaAi.ok ? (viaAi.data.fails[0] || {}).msg : viaAi.msg;
      if (aiOk !== !!direct.ok || (!direct.ok && aiMsg !== direct.msg)) { diff++; bad.push(kind + '/' + who + ' 直接=' + (direct.ok ? '成' : direct.msg) + ' AI=' + (aiOk ? '成' : aiMsg)); }
      else if (aiOk) {
        bothYes++;
        const aR = K.readFileSafe(viaAi.data.files[0].fileID), bR = K.readFileSafe(direct.fileID);
        // 问1226-11：问 AI 导出的每页标题只多一个「（自营／集采／本部账）」后缀（仅 AI 路径），其余格子一字不差；后缀必须恰好接在直导标题后面，别的差异一律算不同
        let tagOk = true;
        if (Array.isArray(aR) && Array.isArray(bR) && Array.isArray(aR[0]) && Array.isArray(bR[0]) && typeof aR[0][0] === 'string' && /（(自营|集采|本部)账）$/.test(aR[0][0])) {
          const t0 = aR[0][0].replace(/（(自营|集采|本部)账）$/, '');
          if (aR[0][0] !== bR[0][0]) {   // 直导标题本身已带「账）」（入库明细、到货等）时，AI 那份与它一字不差，不再叠加
            if (t0 !== bR[0][0]) tagOk = false;
            aR[0] = aR[0].slice(); aR[0][0] = t0;
          }
        }
        const a = JSON.stringify(aR), b = JSON.stringify(bR);
        // 文件内容里不会有文件名之外的随机量；制表时刻（到分）同一分钟内一致
        if (a !== b || !tagOk) { diff++; bad.push(kind + '/' + who + ' 成功但表内容不同'); }
      } else bothNo++;
    }
  }
  ok('1', diff === 0, tag + '1 ' + Object.keys(KINDS).length + ' 张表 × ' + ROLES.length + ' 岗位 = ' + n + ' 组：经 AI 与直接调 export 成败、原话、表内容全一致（能导 ' + bothYes + '、不能导 ' + bothNo + '；不一致 ' + diff + (bad.length ? '：' + bad.slice(0, 3).join('；') : '') + '）');
  ok('1b', bothYes > 40 && bothNo > 20, tag + '1b 矩阵里既有能导的（' + bothYes + '）也有被拒的（' + bothNo + '），不是空转');
  // 2 客户、闻喜库
  let leak = 0;
  for (const who of ['g', 'w']) for (const kind of ['flow', 'inventory', 'salebill', 'sfc']) {
    K.seed(); calls.length = 0; K.as(U[who]._openid);
    const r = await ai.main({ action: 'exportDo', kind, orderIds: ['o1'] });
    if (r.ok || calls.length) leak++;
  }
  ok('2', leak === 0, tag + '2 客户、闻喜库 exportDo 一律拒、export 一次都没被调（漏 ' + leak + '）');
  // 3 原话
  K.seed(); K.as(U.k._openid);
  const r3 = await ai.main({ action: 'exportDo', kind: 'salebill', orderIds: ['o1'] });
  ok('3', r3.ok && r3.data.fails.length === 1 && r3.data.fails[0].msg === '销售单据由业务经理导出', tag + '3 库管借 AI 导销售结算单：回的就是 export 的话「' + (r3.data && r3.data.fails[0] && r3.data.fails[0].msg) + '」');
  K.seed(); K.as(U.s._openid);
  const r3b = await ai.main({ action: 'exportDo', kind: 'sfc', start: K.sh(-30), end: K.today });
  ok('3b', r3b.ok && r3b.data.fails.length === 1 && r3b.data.fails[0].msg === '该单据由库管导出', tag + '3b 业务经理借 AI 导收发存：原话「' + (r3b.data && r3b.data.fails[0] && r3b.data.fails[0].msg) + '」');
  // 5 工具名单
  const names = role => mk.asst.toolsFor(role).map(t => t.name);
  ok('5', ['boss', 'admin', 'keeper', 'purchase', 'sales'].every(r => names(r).indexOf('exportFile') >= 0) && ['guest', 'wenxi', ''].every(r => names(r).indexOf('exportFile') < 0), tag + '5 exportFile 只在内部五岗工具清单，客户、闻喜库、未登录没有');
  calls.length = 0;
  const g = await mk.asst.answer(U.g, 'exportFile', { kind: 'flow' }, K.today, {});
  ok('5b', g.refused === true && !calls.length, tag + '5b 客户硬调 exportFile 工具：拒，并且没碰 export');
}
(async () => {
  console.log('\n【d1900】E01 岗位矩阵：经 AI 导 = 直接导');
  K.setExport();
  const mk = { ai: K.mkAi(), asst: K.mkAsst(), X: K.mkX() };
  await suite('', mk);
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  const rev = async (name, f) => {
    const b0 = K.badN(), log = console.log, lines = [];
    console.log = x => lines.push(x);
    try { await f(); } catch (e) { lines.push('  ❌ 抛错 ' + e.message); }
    console.log = log;
    const red = lines.filter(l => /❌/.test(l)); K.resetBad(b0);
    ok('r', red.length > 0, '反证 ' + name + '：撤回后红了 ' + red.length + ' 条（' + (red[0] || '').replace(/^\s*❌\s*/, '').slice(0, 60) + '…）');
  };
  await rev('AI 改写 export 的拒绝话', async () => { K.setExport(); await suite('', { ai: K.mkAi([{ from: "fails: [{ msg: r.msg }], text: r.msg });", to: "fails: [{ msg: '导出失败，请稍后重试。' }], text: '导出失败，请稍后重试。' });" }]), asst: K.mkAsst(), X: K.mkX() }); });
  await rev('exportDo 放进客户、闻喜库', async () => { K.setExport(); await suite('', { ai: K.mkAi([{ from: "  exportDo:     INTERNAL,", to: "  exportDo:     INTERNAL.concat(['guest', 'wenxi'])," }]), asst: K.mkAsst(), X: K.mkX() }); });
  await rev('导出工具开给客户', async () => { K.setExport(); await suite('', { ai: K.mkAi(), asst: K.mkAsst([{ from: "exportFile: { roles: ['boss', 'admin', 'keeper', 'purchase', 'sales'] }", to: "exportFile: { roles: ['boss', 'admin', 'keeper', 'purchase', 'sales', 'guest', 'wenxi'] }" }, { from: "sellHold: '卖还是压', priority: '先处理哪个规格', exportFile: '导出',", to: "sellHold: '卖还是压', priority: '先处理哪个规格'," }]), X: K.mkX() }); });
  K.setExport();
  K.done('d1900');
})();
