// d414 · 2026-09-27 代码：T2（Codex 第十轮 §73 重开）——审计闭环
// ① 留痕两处都没写上、回话也没到人：定时对账按 reqResults 完成点补出 am_<编号>（本次写过的单、操作者全文），只补一次；对上了记 auditChk；读失败这条不动下轮再对；7 天外不扫
// ② 待办：读失败 / 集合没建出「审计待办暂时查不到」不当零；满 200 写「至少 200 笔」；新前端 go:'auditMiss'、旧前端照旧 'reqverify'
// ③ 已补记：原记录已在（只是回话超时）→ how:'found' 不补第二条；没有 → 补写 op_<编号> 一条；重复点不多写；补写失败不关
// ④ qAuditMiss：只运维本人；列的和待办同一批；关掉后列表、待办一起少
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as, stub } = require('./load');
const settle = load('cloudfunctions/settle/index.js');
const api = load('cloudfunctions/api/index.js');
S.__env = 'cloud-test';
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const rid = () => 'r' + require('crypto').randomBytes(16).toString('hex');
const say = r => r && (r.ok ? 'ok' : r.msg);
let seq = 0;
const shipRow = (tk, truck) => ({ ticketNo: tk, date: '2026-08-13', grade: 'HRB400E', spec: 'Φ16×12000', pieces: 10, weight: 2.5, truck: truck, contractNo: '', handler: '', recvAddr: '', shipTime: '' });
function base() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwOn = null; S.__addThrowOn = null; S.__missing = []; S.__newGate = 'on';
  S.users = [U('a', 'admin', { name: '运维甲' }), U('p', 'purchase', { name: '物采员', orgUnit: '贸易分公司' }), U('k', 'keeper', { name: '库管乙', orgUnit: '贸易分公司' })];
  ['orders', 'plans', 'requests', 'counters', 'oplogs', 'reqResults', 'prices', 'auditMiss', 'reqVerify'].forEach(c => { S[c] = []; });
}
const ship = (id) => { const k = ++seq; as('o-p'); return settle.main({ action: 'shipImport', warehouse: '闻喜承岳库', rows: [shipRow('FH-D414-' + k, '晋A' + k)], reqId: id, _fv: 2 }); };
const tick = (ms) => { as(''); return api.main({ Type: 'Timer', nowMs: ms || Date.now() }); };
const call = (oid, ev) => { as(oid); return api.main(Object.assign({ _fv: 2 }, ev)); };
const card = async (fv) => { as('o-a'); const t = await api.main({ action: 'qTodo', _fv: fv === undefined ? 2 : fv }); return ((t.data && t.data.mine) || []).filter(x => /^审计/.test(x.label))[0] || null; };
const ops = (id) => (S.oplogs || []).filter(x => x._id === id);
(async () => {
  console.log('\n【d414】T2 审计闭环');

  // ① 对账补出
  base(); let R = rid();
  S.__addThrowOn = { oplogs: 'database request timeout', auditMiss: 'database request timeout' };
  let r = await ship(R);
  S.__addThrowOn = null;
  const rr = (S.reqResults || []).find(x => x._id === R);
  ok(r.ok && !S.auditMiss.length && !ops('op_' + R).length && rr && rr.data && rr.data.aud === 1, '414-0 造场：发货表办成、两处留痕都没写上，完成点带 aud（' + say(r) + '）');
  let t = await tick();
  const am = S.auditMiss.find(x => x._id === 'am_' + R);
  const ordIds = (S.orders || []).filter(o => /^FH-D414-/.test(String(o.ticketNo || ''))).map(o => String(o._id)).sort();
  ok(t.ok && t.data.auditSweep && t.data.auditSweep.made === 1 && am && am.src === 'sweep' && am.opKey === R && am.reqId === R && am.act === '导入建龙发货表', '★ 414-1 定时对账按完成点补出 am_<编号>（made=' + (t.data && t.data.auditSweep && t.data.auditSweep.made) + '）');
  ok(am && am.byOpenid === 'o-p' && am.by === '物采员' && am.byRole === 'purchase' && JSON.stringify((am.objs || {}).orders || []) === JSON.stringify(ordIds) && ordIds.length === 1, '★ 414-2 补出的这件：操作者全文 openid、姓名、岗位，本次写过的单按 doneReqs 回查（' + JSON.stringify(am && am.objs) + '）');
  ok((S.reqResults.find(x => x._id === R) || {}).auditChk === true, '414-3 对上后完成点记 auditChk');
  let c = await card();
  ok(c && c.label === '审计没写上' && c.n === 1 && c.go === 'auditMiss', '★ 414-4 运维待办出「审计没写上」1 笔，新前端 go:auditMiss（' + JSON.stringify(c && [c.label, c.n, c.go]) + '）');
  t = await tick();
  ok(t.data.auditSweep.made === 0 && S.auditMiss.length === 1, '414-5 再扫一轮不重复补');

  base(); R = rid();
  r = await ship(R); t = await tick();
  ok(r.ok && ops('op_' + R).length === 1 && t.data.auditSweep.made === 0 && t.data.auditSweep.seen === 1 && !S.auditMiss.length && S.reqResults.find(x => x._id === R).auditChk === true, '414-6 留痕写上了：对账只记 auditChk，不补');

  base(); R = rid();
  S.__addThrowOn = { oplogs: 'x', auditMiss: 'x' }; await ship(R); S.__addThrowOn = null;
  S.__throwOn = { oplogs: 'database request timeout' };
  t = await tick();
  S.__throwOn = null;
  ok(!S.auditMiss.length && S.reqResults.find(x => x._id === R).auditChk !== true, '★ 414-7 对账时读 oplogs 失败：这条不补、不记 auditChk');
  t = await tick();
  ok(t.data.auditSweep.made === 1 && S.auditMiss.length === 1, '414-8 下一轮读得到了照补');

  base(); R = rid();
  S.__addThrowOn = { oplogs: 'x', auditMiss: 'x' }; await ship(R); S.__addThrowOn = null;
  t = await tick(Date.now() + 8 * 86400000);
  ok(t.data.auditSweep.made === 1 && S.auditMiss.length === 1, '414-9 7 天外的完成点照补（2026-09-27 U4 起不按 7 天截断，原断言反过来）');

  // ② 待办读失败 / 满 200
  base(); S.auditMiss = [{ _id: 'am_x1', act: '核销', at: new Date(), ymd: '2026-09-27', by: '物采员' }];
  S.__throwOn = { auditMiss: 'database request timeout' };
  c = await card();
  S.__throwOn = null;
  ok(c && c.label === '审计待办暂时查不到' && c.nText === '笔数未知' && c.go === 'auditMiss', '★ 414-10 待办读 auditMiss 失败：出「审计待办暂时查不到」，不当零（' + JSON.stringify(c && [c.label, c.nText]) + '）');
  base(); S.__missing = ['auditMiss'];
  c = await card();
  S.__missing = [];
  ok(c && c.label === '审计待办暂时查不到', '★ 414-11 auditMiss 集合没建：同样出「暂时查不到」');
  base(); for (let i = 0; i < 205; i++) S.auditMiss.push({ _id: 'am_' + String(i).padStart(4, '0'), act: '核销', at: new Date(), ymd: '2026-09-27', by: '物采员' });
  c = await card();
  ok(c && c.n === 200 && c.nText === '至少 200 笔', '★ 414-12 满 200：写「至少 200 笔」（' + JSON.stringify(c && [c.n, c.nText]) + '）');
  r = await call('o-a', { action: 'qAuditMiss' });
  ok(r.ok && r.data.more === true && r.data.list.length === 200, '414-13 qAuditMiss 满 200 带 more');
  c = await card(0);
  ok(c && c.go === 'reqverify', '★ 414-14 旧前端（没带 _fv）照旧 go:reqverify（' + (c && c.go) + '）');

  // ③ 已补记
  base();
  S.oplogs = [{ _id: 'op_k1', act: '核销', by: '物采员', opKey: 'k1', t: new Date() }];
  S.auditMiss = [{ _id: 'am_k1', opKey: 'k1', reqId: 'k1', act: '核销', note: '核销 2 笔', objs: { invoices: ['i1', 'i2'] }, bulk: {}, by: '物采员', byRole: 'purchase', byOpenid: 'o-p', at: new Date(), ymd: '2026-09-27', src: 'settle', v: 2 }];
  r = await call('o-a', { action: 'auditMissDone', id: 'am_k1' });
  let a = S.auditMiss[0];
  ok(r.ok && r.data.how === 'found' && ops('op_k1').length === 1 && a.done === true && a.evidence && a.evidence.oplogId === 'op_k1' && a.evidence.how === 'found', '★ 414-15 原记录已在（回话超时那种）：how:found，不补第二条，记证据（' + say(r) + '）');

  base();
  S.auditMiss = [{ _id: 'am_k2', opKey: 'k2', reqId: 'k2', act: '核销', note: '核销 1 笔', objs: { invoices: ['i9'] }, bulk: {}, by: '物采员', byRole: 'purchase', byOpenid: 'o-p', at: new Date(), ymd: '2026-09-27', src: 'sweep', v: 2 }];
  S.__addThrowOn = { oplogs: 'database request timeout' };
  let s0 = JSON.stringify(S.auditMiss);
  r = await call('o-a', { action: 'auditMissDone', id: 'am_k2' });
  S.__addThrowOn = null;
  ok(!r.ok && r.msg === '暂时办不了，请稍后再试' && JSON.stringify(S.auditMiss) === s0 && !ops('op_k2').length, '★ 414-16 补写失败：回系统忙，这件不关（' + say(r) + '）');
  r = await call('o-a', { action: 'auditMissDone', id: 'am_k2' });
  const o2 = ops('op_k2')[0];
  a = S.auditMiss[0];
  ok(r.ok && r.data.how === 'backfill' && o2 && o2.act === '核销' && o2.by === '物采员' && o2.opKey === 'k2' && JSON.stringify(o2.objs) === JSON.stringify({ invoices: ['i9'] }) && o2.backfill && o2.backfill.by === '运维甲' && o2.backfill.from === 'am_k2' && a.done === true && a.evidence.how === 'backfill', '★ 414-17 没有原记录：补写 op_<编号> 一条（原动作、原操作者、补记人），再关（' + say(r) + '）');
  ok(o2 && o2.openid && o2.openid !== 'o-p' && JSON.stringify(o2).indexOf('"o-p"') < 0, '414-18 补写进 oplogs 的 openid 是脱敏的');
  r = await call('o-a', { action: 'auditMissDone', id: 'am_k2' });
  ok(!r.ok && r.msg === '这一件刚处理过' && ops('op_k2').length === 1, '★ 414-19 再点一次：拒，op_ 仍只一条');
  // 上次补写进去了、关的那步没成：再点认成 found，不多写
  base();
  S.oplogs = [{ _id: 'op_k3', act: '核销', opKey: 'k3', backfill: { from: 'am_k3' } }];
  S.auditMiss = [{ _id: 'am_k3', opKey: 'k3', reqId: 'k3', act: '核销', note: '', objs: {}, bulk: {}, by: '物采员', byOpenid: 'o-p', at: new Date(), ymd: '2026-09-27', v: 2 }];
  r = await call('o-a', { action: 'auditMissDone', id: 'am_k3' });
  ok(r.ok && r.data.how === 'found' && ops('op_k3').length === 1, '414-20 半截重来：认成 found，op_ 仍一条');

  base();
  S.auditMiss = [{ _id: 'am_k4', opKey: 'k4', reqId: 'k4', act: '核销', note: '', objs: {}, bulk: {}, by: '物采员', byOpenid: 'o-p', at: new Date(), ymd: '2026-09-27', v: 2 }];
  S.__throwNth = { col: 'oplogs', skip: 1, when: w => w._id === 'op_k4' };   // 补写报成功、回读那一下失败
  r = await call('o-a', { action: 'auditMissDone', id: 'am_k4' });
  S.__throwNth = null;
  ok(!r.ok && r.msg === '暂时办不了，请稍后再试' && S.auditMiss[0].done !== true && ops('op_k4').length === 1, '★ 414-20b 补写后回读失败：回系统忙，这件不关（' + say(r) + '）');
  r = await call('o-a', { action: 'auditMissDone', id: 'am_k4' });
  ok(r.ok && r.data.how === 'found' && S.auditMiss[0].done === true && ops('op_k4').length === 1, '414-20c 再点：认成 found 关掉，op_ 仍一条');

  // ④ qAuditMiss
  base();
  S.auditMiss = [
    { _id: 'am_q1', opKey: 'q1', act: '导入建龙发货表', note: '入账 1 车', objs: { orders: ['o1'] }, by: '物采员', at: new Date(), ymd: '2026-09-27' },
    { _id: 'am_q2', opKey: 'q2', act: '核销', note: '核销 2 笔', objs: { invoices: ['i1', 'i2'] }, by: '物采员', at: new Date(), ymd: '2026-09-27' },
    { _id: 'am_q3', opKey: 'q3', act: '核销', note: '', objs: {}, by: '物采员', at: new Date(), ymd: '2026-09-27', done: true }
  ];
  r = await call('o-a', { action: 'qAuditMiss' });
  c = await card();
  const ids = r.ok ? r.data.list.map(x => x._id).join(',') : '';
  ok(r.ok && ids === 'am_q1,am_q2' && c.items.map(x => x._id).join(',') === ids && r.data.list[1].n === 2 && r.data.more === false, '★ 414-21 qAuditMiss 列的和待办同一批（' + ids + '）');
  r = await call('o-k', { action: 'qAuditMiss' });
  ok(!r.ok && r.msg === '无权限或不存在', '★ 414-22 库管调 qAuditMiss：拒');
  r = await call('o-a', { action: 'qAuditMiss', as: 'keeper' });
  ok(!r.ok && r.msg === '无权限或不存在', '★ 414-23 运维 as 成库管：拒');
  await call('o-a', { action: 'auditMissDone', id: 'am_q1' });
  r = await call('o-a', { action: 'qAuditMiss' }); c = await card();
  ok(r.ok && r.data.list.map(x => x._id).join(',') === 'am_q2' && c.n === 1, '414-24 关掉一件：列表、待办一起少');
  S.__throwOn = { auditMiss: 'database request timeout' };
  r = await call('o-a', { action: 'qAuditMiss' });
  S.__throwOn = null;
  ok(!r.ok && r.msg === '审计待办暂时查不到', '414-25 qAuditMiss 读失败：说查不到，不回空表');

  // 库房台账对账：没编号、补不出——两处都没写上就事前停，异常待办不落；只 oplogs 没写上照办、回 auditMiss
  const XLSX = require('xlsx');
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['出库明细'], ['序号', '日期', '车号', '货物名称', '规格', '件数', '吨位', '备注'], [1, '2026-09-18', '晋L41401', '螺纹钢', '16*12', 5, 12.325, '']]), '出库明细');
  const LEDGER = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  stub.downloadFile = async () => ({ fileContent: LEDGER });
  const recon = () => { as('o-k'); return settle.main({ action: 'warehouseRecon', fileID: 'cloud://cloud-test.bucket/settle/d414.xlsx' }); };
  base(); S.recon_exceptions = []; S.customer_stock_jobs = [];
  S.__addThrowOn = { oplogs: 'database request timeout', auditMiss: 'database request timeout' };
  r = await recon();
  S.__addThrowOn = null;
  ok(!r.ok && r.msg === '暂时办不了，请稍后再试' && !S.recon_exceptions.length && !S.auditMiss.length && !(S.oplogs || []).length, '★ 414-28 对账两处留痕都没写上：事前停「暂时办不了」，异常待办一条不落（' + say(r) + '，异常 ' + S.recon_exceptions.length + '）');
  base(); S.recon_exceptions = []; S.customer_stock_jobs = [];
  S.__addThrowOn = { oplogs: 'database request timeout' };
  r = await recon();
  S.__addThrowOn = null;
  ok(r.ok && r.auditMiss === true && S.recon_exceptions.length === 1 && S.auditMiss.length === 1 && S.auditMiss[0].act === '库房台账对账' && S.auditMiss[0].byOpenid === 'o-k', '414-29 只 oplogs 没写上：照办、异常待办落、auditMiss 记全文 openid、回话带 auditMiss（' + say(r) + '）');

  // 前端落点
  const ROOT = path.join(__dirname, '..', 'miniprogram');
  const nav = fs.readFileSync(path.join(ROOT, 'utils/todonav.js'), 'utf8');
  const rvJs = fs.readFileSync(path.join(ROOT, 'pages/reqverify/index.js'), 'utf8');
  const mine = fs.readFileSync(path.join(ROOT, 'pages/mine/index.wxml'), 'utf8');
  ok(/auditMiss:\s*'\/pages\/reqverify\/index\?kind=auditMiss'/.test(nav) && /kind\s*===\s*'auditMiss'/.test(rvJs) && /'qAuditMiss'/.test(rvJs) && /'auditMissDone'/.test(rvJs), '★ 414-26 go:auditMiss 落 reqverify?kind=auditMiss，页里读 qAuditMiss、按钮调 auditMissDone');
  ok((mine.match(/\{\{item\.nText \|\| item\.n \+ ' 笔'\}\}/g) || []).length === 2, '414-27 两处新版数格优先显示 nText，只有确知计数才另列笔单位');

  console.log(bad ? '❌ d414 有 ' + bad + ' 处不对（' + (n - bad) + ' 过）' : '✅ d414 全部通过（' + n + ' 条）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
