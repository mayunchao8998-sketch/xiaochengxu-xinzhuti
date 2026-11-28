// d1903 · 2026-10-16 E01 问 AI 整条链路（用假模型：只负责发一次 exportFile 工具调用，嘴上乱说一句）
//   1 公司领导「导流水」：回文件卡（fileID、日期段、行数），回答文字是程序写的，不是模型乱说的那句
//   2 业务经理「导销售结算单」：回选单卡，只有自己名下的单
//   3 库管「导到货表」：回确认卡，不直接导
//   4 业务经理「导收发存」：无权，回的就是 export 的原话，模型编的话不出现
//   5 不会导的表：回能导的清单，exportFail
//   6 12 个列表类逐个导（公司领导）：全部回文件卡；车辆类带车牌
// 撤修反证：去掉「导出结果文字由程序写」、去掉文件卡下发，套件必须变红
const K = require('./d1900_common');
const { U, ok } = K;
const LIE = '已发送到您的邮箱，请查收';
const mkFake = (name, args, extraRep) => { const to = '(async o => { await o.runTool(' + JSON.stringify(name) + ', ' + JSON.stringify(args) + '); return { text: ' + JSON.stringify(LIE) + ', usage: { total_tokens: 1 }, provider: "fake", model: "fake", ms: 1 }; })({ system: agentSys(me, ctx, q0),';
  return K.mkAi([{ from: 'llm.chatTools({ system: agentSys(me, ctx, q0),', to }, { from: 'chatCap({ system: agentSys(me, ctx, q0),', to }].concat(extraRep || [])); };
const ask = async (ai, who, q) => { K.seed(); K.as(U[who]._openid); return ai.main({ action: 'assistant', question: q || '导出' }); };
async function suite(tag, extraRep) {
  K.setExport();
  const r1 = await ask(mkFake('exportFile', { kind: 'flow', start: K.sh(-30), end: K.today }, extraRep), 'b');
  const d1 = r1.data || {};
  ok('1', r1.ok && d1.file && d1.file.fileID && d1.file.period === K.sh(-30) + '～' + K.today && /好了/.test(d1.text) && d1.text.indexOf('邮箱') < 0, tag + '1 公司领导导流水：文件卡 ' + JSON.stringify(d1.file && { p: d1.file.period, r: d1.file.rows }) + ' 文字「' + d1.text + '」');
  const r2 = await ask(mkFake('exportFile', { kind: 'salebill' }, extraRep), 's');
  const d2 = r2.data || {};
  ok('2', r2.ok && d2.pick && d2.pick.items.map(x => x.id).sort().join() === 'o1,o3' && !d2.file, tag + '2 业务经理选单卡只有自己的单：' + (d2.pick ? d2.pick.items.map(x => x.id).join() : r2.msg));
  const r3 = await ask(mkFake('exportFile', { kind: 'arrival', start: K.sh(-10), end: K.today }, extraRep), 'k');
  const d3 = r3.data || {};
  ok('3', r3.ok && d3.confirm && d3.confirm.cars === 2 && !d3.file && K.calls.length === 0, tag + '3 库管到货表只回确认卡，export 调 ' + K.calls.length + ' 次');
  const r4 = await ask(mkFake('exportFile', { kind: 'sfc', start: K.sh(-30), end: K.today }, extraRep), 's');
  const d4 = r4.data || {};
  const direct = { msg: '该单据由库管导出' };   // export 对业务经理导收发存的原话（d1900 3b 已与直接调逐字核过）
  ok('4', r4.ok && !d4.file && d4.text.indexOf('邮箱') < 0 && d4.text === direct.msg, tag + '4 业务经理导收发存无权，回的是 export 原话「' + d4.text + '」');
  const r5 = await ask(mkFake('exportFile', { kind: '随便一张' }, extraRep), 'b');
  const d5 = r5.data || {};
  ok('5', r5.ok && !d5.file && /我还不会导/.test(d5.text) && d5.text.indexOf('邮箱') < 0, tag + '5 不会导的表：' + d5.text);
  let lx = 0, bad = [];
  for (const k of ['settle_todo', 'settle_done', 'inv_todo', 'inv_done', 'inventory', 'unit_bal', 'unit_flow', 'mill', 'profit', 'climit', 'prices', 'vehicle']) {
    const r = await ask(mkFake('exportFile', Object.assign({ kind: k }, k === 'vehicle' ? { truck: '晋A77660' } : {}, k === 'unit_flow' || k === 'unit_bal' ? { unit: '物资贸易总部' } : {}), extraRep), k === 'profit' ? 's' : 'b');
    if (r.ok && r.data.file && r.data.file.fileID) lx++; else bad.push(k + ':' + (r.data ? r.data.text : r.msg));
  }
  ok('6', lx === 12, tag + '6 12 个列表类（岗位按 export 的 listx 名单：毛利走业务经理，其余公司领导）逐个导：' + lx + '/12 ' + bad.join('；'));
}
(async () => {
  console.log('\n【d1903】E01 问答链路');
  await suite('');
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  const rev = async (name, f) => {
    const b0 = K.badN(), log = console.log, lines = [];
    console.log = x => lines.push(x);
    try { await f(); } catch (e) { lines.push('  ❌ 抛错 ' + e.message); }
    console.log = log;
    const red = lines.filter(l => /❌/.test(l)); K.resetBad(b0);
    ok('r', red.length > 0, '反证 ' + name + '：撤回后红了 ' + red.length + ' 条（' + (red[0] || '').replace(/^\s*❌\s*/, '').slice(0, 60) + '…）');
  };
  await rev('回答文字不由程序写', async () => { await suite('', [{ from: 'if (exOut) { text = exOut.result.text; verified = true; }', to: '' }]); });
  await rev('文件卡不下发', async () => { await suite('', [{ from: 'file: exOut ? exOut.result.file : undefined,', to: 'file: undefined,' }]); });
  K.setExport();
  K.done('d1903');
})();
