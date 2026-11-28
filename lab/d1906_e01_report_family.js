// d1906 · 2026-10-16 E01 补接（审核退回 1）：salebilldata、batchpnl、report、settle、custstocknotice 经问 AI
//   1 salebilldata：与直接调 export salebill 同闸同口径，成功时表内容逐格一致；未结算的单被拒（原话）
//   2 batchpnl 开关关着：任何岗位都拿到 export 的原话「正式报告暂停导出」，api.qBatchPnl 一次都没碰（不白算、不留凭证）
//   3 batchpnl 开关开着：运维、公司领导能导，且文件内容与「本人亲手取凭证再调 export」逐格一致；分公司领导、库管、物采、业务经理被拒原话，也没去取凭证
//   4 report / settle / custstocknotice：只问闸——开关关着 report 回「正式报告暂停导出」；被拒的岗位回 export 原话；过闸后给一句「要去原页面」，没生成任何文件、没写 exports
//   5 客户、闻喜库：这五种 kind 也一律拒，export 一次都没被调
//   6 AI 不另放宽：各岗位 × 这五种 kind，与直接调 export 同样的放行 / 拒绝
// 撤修反证见末尾
const K = require('./d1900_common');
const { U, ok, calls, S } = K;
const ROLES = ['admin', 'b', 'u', 'k', 'p', 's', 'e'];
U.admin = { _id: 'adm', _openid: 'o-adm', name: '运维', role: 'admin', status: 'active', phoneVerified: true };
const DAYS = { start: K.sh(-30), end: K.today };
const envOf = (mk, who) => mk.ai._t.envLazy(U[who]);
const sw = open => { S.switches = (S.switches || []).filter(x => x._id !== 'formalReport'); if (open !== null) S.switches.push({ _id: 'formalReport', open }); };
const apiN = () => calls.filter(c => c.action === 'qBatchPnl').length;   // calls 只记 export；api 调用另记
let apiCalls = 0;
const rawCF = require('./load').stub.callFunction;
require('./load').stub.callFunction = async (o) => { if (o && o.name === 'api' && o.data && o.data.action === 'qBatchPnl') apiCalls++; return rawCF(o); };

// 走 exportx 本身（撤修反证能换 exportx 的原文）：返回与 exportDo 同形的 { ok, data:{files,fails} }
async function viaX(mk, who, kind, extra) {
  const X = mk.X, env = envOf(mk, who), td = K.today;
  const p = X.paramsOf(kind, Object.assign({}, DAYS, extra), td);
  let r;
  if (X.CATALOG[kind].voucher) r = await X.runBatch(env, kind, p, td);
  else r = await X.run(env, kind, Object.assign(p, { orderId: extra.orderId }), td);
  return { ok: true, data: r.ok ? { files: [r.file], fails: [] } : { files: [], fails: [{ msg: r.msg }] } };
}
// 亲手走一遍：问闸 → 本人取凭证 → 带凭证导（和页面同路）。返回 export 的原回包
async function byHand(who, p) {
  K.as(U[who]._openid);
  const r0 = await K.exCall({ type: 'batchpnl', start: p.start, end: p.end });
  if (r0.msg !== '数据已过期，请回到报告页刷新后再导出') return r0;
  const q = await K.L.stub.callFunction({ name: 'api', data: { action: 'qBatchPnl', start: p.start, end: p.end } });
  const v = q.result && q.result.ok && q.result.data && q.result.data.voucher;
  if (!v) return { ok: false, msg: (q.result && q.result.msg) || '无凭证' };
  return K.exCall({ type: 'batchpnl', start: p.start, end: p.end, voucher: v });
}

async function suite(tag, mk) {
  const X = mk.X, ai = mk.ai;
  // 1 salebilldata
  let d1 = 0, y1 = 0, n1 = 0;
  for (const who of ROLES) {
    K.setExportReal(); K.seed(); K.as(U[who]._openid);
    const direct = await K.exCall({ type: 'salebill', orderId: 'o1' });
    K.seed(); K.as(U[who]._openid);
    const via = await viaX(mk, who, 'salebilldata', { orderId: 'o1' });
    const aiOk = !!(via.ok && via.data.files.length), aiMsg = via.ok ? (via.data.fails[0] || {}).msg : via.msg;
    n1++;
    if (aiOk !== !!direct.ok || (!direct.ok && aiMsg !== direct.msg)) d1++;
    else if (aiOk) { y1++; if (JSON.stringify(K.readFileSafe(via.data.files[0].fileID)) !== JSON.stringify(K.readFileSafe(direct.fileID))) d1++; }
  }
  ok('1', d1 === 0 && y1 >= 2, tag + '1 salebilldata ' + n1 + ' 岗位：与直接导 salebill 成败、原话、表内容一致（能导 ' + y1 + '，不一致 ' + d1 + '）');
  K.seed(); S.orders.find(o => o._id === 'o1').saleSettleStatus = ''; K.as(U.s._openid);
  const unst = await viaX(mk, 's', 'salebilldata', { orderId: 'o1' });
  const dUn = await K.exCall({ type: 'salebilldata', orderId: 'o1' });
  ok('1b', unst.ok && !unst.data.files.length && unst.data.fails[0].msg === dUn.msg && !!dUn.msg, tag + '1b 没开单的结算单被拒，原话「' + (unst.data && unst.data.fails[0] && unst.data.fails[0].msg) + '」');

  // 2 batchpnl 开关关着
  let leak2 = 0, wrong2 = 0;
  for (const who of ROLES) {
    K.setExportReal(); K.seed(); sw(null); apiCalls = 0; K.as(U[who]._openid);
    const r = await viaX(mk, who, 'batchpnl', {});
    const msg = r.ok ? (r.data.fails[0] || {}).msg : r.msg, files = r.ok ? r.data.files.length : 0;
    if (files || msg !== '正式报告暂停导出') wrong2++;
    if (apiCalls) leak2++;
  }
  ok('2', wrong2 === 0 && leak2 === 0, tag + '2 开关关着：7 岗位都回 export 原话「正式报告暂停导出」，api.qBatchPnl 没被碰（错 ' + wrong2 + '、碰 ' + leak2 + '）');

  // 3 batchpnl 开关开着
  let diff3 = 0, yes3 = 0, no3 = 0, leak3 = 0; const bad3 = [];
  for (const who of ROLES) {
    K.setExportReal(); K.seed(); sw(true); K.as(U[who]._openid);
    const hand = await byHand(who, DAYS);
    K.seed(); sw(true); apiCalls = 0; K.as(U[who]._openid);
    const via = await viaX(mk, who, 'batchpnl', {});
    const aiOk = !!(via.ok && via.data.files.length), aiMsg = via.ok ? (via.data.fails[0] || {}).msg : via.msg;
    if (aiOk !== !!hand.ok || (!hand.ok && aiMsg !== hand.msg)) { diff3++; bad3.push(who + ' 亲手=' + (hand.ok ? '成' : hand.msg) + ' AI=' + (aiOk ? '成' : aiMsg)); }
    else if (aiOk) {
      yes3++;
      const aR = K.readFileSafe(via.data.files[0].fileID), bR = K.readFileSafe(hand.fileID); let tagOk = true;
      // 问1226-11：问 AI 导出每页标题只多一个「（自营／集采／本部账）」后缀（仅 AI 路径）；后缀必须恰好接在亲手导出的标题后面，其余格子一字不差
      if (Array.isArray(aR) && Array.isArray(bR) && Array.isArray(aR[0]) && Array.isArray(bR[0]) && typeof aR[0][0] === 'string' && /（(自营|集采|本部)账）$/.test(aR[0][0]) && aR[0][0] !== bR[0][0]) {
        const t0 = aR[0][0].replace(/（(自营|集采|本部)账）$/, '');
        if (t0 !== bR[0][0]) tagOk = false;
        aR[0] = aR[0].slice(); aR[0][0] = t0;
      }
      if (!tagOk || JSON.stringify(aR) !== JSON.stringify(bR)) { diff3++; bad3.push(who + ' 内容不同'); }
    }
    else { no3++; if (apiCalls && who !== 'admin' && who !== 'b') leak3++; }
  }
  ok('3', diff3 === 0 && yes3 >= 1, tag + '3 开关开着：与亲手走同路逐格一致（能导 ' + yes3 + '、被拒 ' + no3 + '、不一致 ' + diff3 + (bad3.length ? '：' + bad3.slice(0, 3).join('；') : '') + '）');
  ok('3b', leak3 === 0 && no3 >= 4, tag + '3b 被拒的岗位没去取凭证（碰 ' + leak3 + '）');
  // 公司领导 / 运维的口径：分公司领导拒
  K.seed(); sw(true); K.as(U.u._openid);
  const ru = await viaX(mk, 'u', 'batchpnl', {});
  ok('3c', ru.ok && !ru.data.files.length && ru.data.fails[0].msg === '正式报告暂停导出', tag + '3c 分公司领导（不在能看批次涨跌页的岗位里，开关开着也按 export 原话拒）：原话「' + (ru.data && ru.data.fails[0] && ru.data.fails[0].msg) + '」');

  // 4 probe 三类
  const PQ = { report: { off: '正式报告暂停导出', who: ['admin', 'b'] }, settle: { who: ['admin', 'b', 'u', 'p', 's', 'e'] }, custstocknotice: { who: ['admin', 'k'] } };
  let d4 = 0, files4 = 0; const bad4 = [];
  for (const kind of Object.keys(PQ)) for (const who of ROLES) for (const swOpen of (kind === 'report' ? [false, true] : [true])) {
    K.setExportReal(); K.seed(); sw(swOpen); K.as(U[who]._openid);
    const direct = await K.exCall({ type: kind, dryRun: true });
    K.seed(); sw(swOpen); K.as(U[who]._openid); const ex0 = Object.keys(K.store).length;
    const a = await X.answer(U[who], { kind }, K.today, envOf(mk, who));
    if (a.file || Object.keys(K.store).length !== ex0) files4++;
    const expect = direct.ok ? X.CATALOG[kind].probe : direct.msg;
    if (a.text !== expect) { d4++; bad4.push(kind + '/' + who + '/' + swOpen + ' 期望「' + expect + '」得「' + a.text + '」'); }
  }
  ok('4', d4 === 0 && files4 === 0, tag + '4 report/settle/custstocknotice：问闸结果与 export 一致、没生成文件（不一致 ' + d4 + '、出文件 ' + files4 + (bad4.length ? '：' + bad4[0] : '') + '）');
  K.setExportReal(); K.seed(); sw(false); K.as(U.b._openid);
  const rOff = await X.answer(U.b, { kind: 'report' }, K.today, envOf(mk, 'b'));
  ok('4b', rOff.text === '正式报告暂停导出' && rOff.refused === true, tag + '4b 开关关着公司领导问经营报告：原话「' + rOff.text + '」');
  K.seed(); sw(true); K.as(U.b._openid);
  const rOn = await X.answer(U.b, { kind: 'report' }, K.today, envOf(mk, 'b'));
  ok('4c', rOn.text === X.CATALOG.report.probe && !rOn.file, tag + '4c 开关开着：过闸后给「要去原页面」，没出文件');
  K.seed(); sw(true); K.as(U.k._openid);
  const sK = await X.answer(U.k, { kind: 'settle' }, K.today, envOf(mk, 'k'));
  ok('4d', sK.text === '无权限或不存在', tag + '4d 库管问结算对账表：原话「' + sK.text + '」（结算对账表对库管不开放）');

  // 3d 真接线：exportDo 本身（ai/index.js 里的分支）对这两种 kind 也走到 exportx
  K.setExportReal(); K.seed(); sw(true); K.as(U.admin._openid);
  const wb = await ai.main({ action: 'exportDo', kind: 'batchpnl', start: DAYS.start, end: DAYS.end });
  K.seed(); sw(true); K.as(U.s._openid);
  const wd = await ai.main({ action: 'exportDo', kind: 'salebilldata', orderIds: ['o1'] });
  ok('3d', wb.ok && wb.data.files.length === 1 && wd.ok && wd.data.files.length === 1, tag + '3d exportDo 真接线：运维导批次涨跌出 ' + (wb.data && wb.data.files.length) + ' 个文件、业务经理导 salebilldata 出 ' + (wd.data && wd.data.files.length) + ' 个');
  // 5 客户、闻喜库
  let leak5 = 0;
  for (const who of ['g', 'w']) for (const kind of ['salebilldata', 'batchpnl', 'report', 'settle', 'custstocknotice']) {
    K.setExportReal(); K.seed(); sw(true); calls.length = 0; apiCalls = 0; K.as(U[who]._openid);
    const r = await ai.main({ action: 'exportDo', kind, orderIds: ['o1'], start: DAYS.start, end: DAYS.end });
    if ((r.ok && ((r.data.files || []).length)) || calls.length || apiCalls) leak5++;
  }
  ok('5', leak5 === 0, tag + '5 客户、闻喜库 × 五种 kind：全拒，export / api 一次都没被调（漏 ' + leak5 + '）');
}
(async () => {
  console.log('\n【d1906】E01 补接：salebilldata / batchpnl / report / settle / custstocknotice');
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
  // 先取凭证再问闸 → 开关关着也会白算、留凭证
  await rev('批次涨跌先取凭证再问闸', async () => { await suite('', { ai: K.mkAi(), asst: K.mkAsst(), X: K.mkX([{ from: "  const pr = await run(env, kind, p, today);\n  if (pr.ok) return pr;   // 不会发生（没凭证导不出），真发生了就是文件\n  if (pr.msg !== VOUCHER_WAIT) return pr;\n", to: "  const pr = { ok: false, msg: VOUCHER_WAIT };\n" }]) }); });
  // 问闸结果被 AI 吞掉改成统一话
  await rev('问闸被拒的话被改写', async () => { await suite('', { ai: K.mkAi(), asst: K.mkAsst(), X: K.mkX([{ from: "if (!r || r.ok !== true) return { text: String((r && r.msg) || '导出失败，请稍后重试。'), table: [], exportFail: true, refused: true };", to: "if (!r || r.ok !== true) return { text: '这个导不了', table: [], exportFail: true, refused: true };" }]) }); });
  // 过闸后偷偷自己放行：probe 类直接按 dryRun 通过就出一份空文件的反例——用「probe 话被换」代替不出文件的约束
  await rev('过闸后给的话被换', async () => { await suite('', { ai: K.mkAi(), asst: K.mkAsst(), X: K.mkX([{ from: "return { text: c.probe, table: [], exportFail: true };", to: "return { text: '好了，已生成', table: [], exportFail: true };" }]) }); });
  // salebilldata 不走 salebill 的闸（改成不要求已开单）
  await rev('salebilldata 脱离 salebill 的闸', async () => { await suite('', { ai: K.mkAi(), asst: K.mkAsst(), X: K.mkX([{ from: "salebilldata: { type: 'salebill', title: '销售结算单', per: 'settled' }", to: "salebilldata: { type: 'flow', title: '销售结算单', per: 'settled' }" }]) }); });
  K.setExport();
  K.done('d1906');
})();
