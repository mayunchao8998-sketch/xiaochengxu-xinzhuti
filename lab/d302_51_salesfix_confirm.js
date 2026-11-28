// d302 · 2026-09-25 本机代码：审核 5v / 5w 第 51 条（Codex 第九轮第 4 项）——出库单资料待补期间确认
// 只缺司机电话这类：挂 salesFix，库管照常确认，确认后「资料待补」待办和标记还在，装订清单带具体缺项；补齐走修改申请，批准日志留原值、新值、批准人
// 缺车号、司机 / 提货人、证件号这类关键事实：不挂 salesFix，直接 C8 标异常（资料缺失），4-2 带着异常不能确认
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const ex = load('cloudfunctions/export/index.js');
const ST12 = require('../miniprogram/utils/state12.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const SP = 'Φ20×12', TR = '晋测·A0001';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('bt', 'boss', { orgUnit: '公司领导' }), U('k', 'keeper'), U('w', 'wenxi'), U('s', 'sales', { orgUnit: '电商分公司' })];
  S.orders = [{ _id: 'O1', code: 'SJTH-T-1', mode: 'out', date: '2026-09-20', party: '山西测试甲钢铁有限公司', truck: TR, driver: '张三', driverPhone: '', exported: true, wbRequired: true, voided: false,
    salesOpenid: 'o-s', orgUnit: '电商分公司', items: [{ spec: SP, weight: 25.6, pieces: 64, truck: TR, salePrice: 3500 }], logs: [], rev: 1, createTime: new Date() }];
  ['plans', 'requests', 'customer_stock_jobs', 'counters', 'oplogs', 'reqResults', 'diff_cases'].forEach(c => { S[c] = []; });
}
const O = () => S.orders[0];
const call = async (who, ev) => { as(who); return api.main(ev); };
const toWx = async () => call('o-w', { action: 'uploadWenxiBill', id: 'O1', truck: TR, bill: ['b'], stamp: ['s'], head: ['h'], tail: ['t'], pieces: [{ spec: SP, pieces: 64 }] });
const BACK = fields => ({ action: 'returnForMore', docKind: 'order', to: 'sales', id: 'O1', type: '资料缺失', note: '资料没填全', fields: fields, seenRev: O().rev });
const flags = () => ST12.flags('order', O(), { role: 'keeper' }).map(f => f.label);
const todo = async who => { as(who); const r = await api.main({ action: 'qTodo' }); return (r.data && r.data.mine) || []; };

(async () => {
  console.log('\n【d302】51 出库单资料待补期间确认');

  console.log('\n一 · 只缺司机电话：挂资料待补，确认照常，确认后待办、标记还在');
  seed(); await toWx();
  let r = await call('o-k', BACK(['driverPhone']));
  ok(r.ok && O().salesFix && O().salesFix.status === 'pending' && O().exception !== true, '51-1 只缺司机电话：挂 salesFix，不转异常');
  r = await call('o-k', { action: 'keeperConfirmBill', id: 'O1' });
  ok(r.ok && O().wbConfirmed === true, '51-2 资料待补期间库管确认：照常成功（' + (r.msg || 'ok') + '）');
  const fx = (await todo('o-s')).find(x => x.label === '补资料');
  ok(O().salesFix.status === 'pending' && flags().indexOf('资料待补') >= 0 && fx && fx.items.some(i => i._id === 'O1'), '★ 51-3 确认后：「资料待补」标记还在，业务经理待办「补资料」还有这张');
  const br = ex._t.binderRows([O()], '2026-09', 'out');
  ok(/资料待补：司机电话/.test(br.rows[0].note), '★ 51-4 装订清单带具体缺项「资料待补：司机电话」（' + br.rows[0].note + '）');
  r = await call('o-s', { action: 'applyRequest', orderId: 'O1', type: 'edit', reason: '补司机电话', changes: { fields: { driverPhone: '13900001111' } } });
  const rid = (r.data && (r.data.id || r.data._id)) || (S.requests[0] || {})._id;
  r = await call('o-bt', { action: 'reviewRequest', id: rid, pass: true });
  const lg = (O().logs || []).filter(l => l.act === '批准修改').slice(-1)[0] || {};
  ok(r.ok && O().salesFix.status === 'done' && /→/.test(lg.note || '') && lg.by === '人bt' && lg.sign, '51-5 补齐：批准修改那条日志留原值 → 新值、批准人、签名（' + (lg.by || '') + '）');

  // 2026-09-25 审核 5aa 51b：流水表、对账表也带缺项（原来只有装订清单带）
  const XLSX = require('xlsx-js-style'), files = {};
  const stub = require('./load').stub;
  stub.uploadFile = async o => { files[o.cloudPath] = o.fileContent; return { fileID: 'cloud://lab/' + o.cloudPath }; };
  const rd = r => { const wb = XLSX.read(files[String(r.fileID || '').replace('cloud://lab/', '')], { type: 'buffer' }); return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' }); };
  seed(); await toWx(); await call('o-k', BACK(['driverPhone']));
  as('o-a'); let fr = await ex.main({ type: 'flow', start: '2026-09-01', end: '2026-09-30' });
  const fa = fr.fileID ? rd(fr) : [], ci = (fa[3] || []).indexOf('资料待补'), frow = fa.find(x => x[1] === 'SJTH-T-1') || [];
  ok(fr.fileID && ci === (fa[3] || []).indexOf('改过') + 1 && frow[ci] === '资料待补：司机电话', '★ 51b-1 流水表：「改过」后一列「资料待补」，这张写「资料待补：司机电话」（' + (frow[ci] || fr.msg) + '）');
  // 2026-09-25 审核 5al 51d：对账表不带缺项格（settle 只认入库；按前端 orderId 查任何单是越权口子）
  as('o-a'); const sr = await ex.main({ type: 'settle', data: { result: [{ status: 'ok', orderId: 'O1', code: 'SJTH-T-1', itemIndex: 0, ourQty: 25.6, diff: 0, row: { qty: 25.6, truck: TR, spec: SP } }] } });
  const sa = sr.fileID ? rd(sr) : [];
  ok(sr.fileID && !sa.some(x => x.some(c => /资料待补/.test(String(c)))), '★ 51d 对账表：塞一张资料待补的出库单号，表里也不出「资料待补」');
  ok(!/settleSfx|orders'\)\.where\(\{ _id: _\.in\(ids/.test(require('fs').readFileSync(path.join(__dirname, '../cloudfunctions/export/index.js'), 'utf8')), '51d 导出代码里不再按前端 orderId 查出库单');

  console.log('\n二 · 缺车号 / 司机 / 证件号：先转异常，不挂资料待补，带着异常不能确认');
  for (const f of [['truck'], ['driver', 'driverPhone'], ['driverIdNo']]) {
    seed(); await toWx();
    r = await call('o-k', BACK(f));
    ok(r.ok && r.data.toException === true && O().exception === true && O().excType === '资料缺失' && !O().salesFix && /缺：/.test(O().excNote), '★ 51-6 缺 ' + f.join('、') + '：不挂 salesFix，标异常「资料缺失」（' + O().excNote + '）');
    r = await call('o-k', { action: 'keeperConfirmBill', id: 'O1' });
    ok(!r.ok && O().wbConfirmed !== true, '51-7 带着异常：库管确认拒（' + r.msg + '）');
  }
  // 2026-09-25 审核 5an 51e：已转异常的关键缺项，流水表、装订清单、每日流水表同一格写「异常：资料缺失（缺：车号、司机电话）」，不印库管手写的说明
  seed(); await toWx();
  await call('o-k', Object.assign(BACK(['truck', 'driverPhone']), { note: '司机电话13900001111联系不上' }));
  const e1 = ex._t.binderRows([O()], '2026-09', 'out').rows[0].note;
  as('o-a'); const fr2 = await ex.main({ type: 'flow', start: '2026-09-01', end: '2026-09-30' });
  const fa2 = rd(fr2), fc2 = (fa2[3] || []).indexOf('资料待补'), fl2 = (fa2.find(x => x[1] === 'SJTH-T-1') || [])[fc2];
  const core = load('cloudfunctions/dailyExportMail/exportCore.js');
  const dws = await core.buildFlowSheet('2026-09-01', '2026-09-30', '演练'), daa = XLSX.utils.sheet_to_json(dws, { header: 1, defval: '' });
  const dl = (daa.find(x => x[1] === 'SJTH-T-1') || [])[(daa[3] || []).indexOf('资料待补')];   // 2026-09-28 V5：末列加了「回款状态」，按表头名取
  const W = '异常：资料缺失（缺：车号、司机电话）';
  ok(O().exception === true && /异常：资料缺失（缺：车号、司机电话）/.test(e1) && fl2 === W && dl === W, '★ 51e 已转异常：装订清单、流水表、每日流水表都写「' + W + '」（' + [e1, fl2, dl].join(' | ') + '）');
  ok(![e1, fl2, dl].some(t => /1390000|联系不上/.test(String(t))), '51e 不印库管手写的说明（里面可能有电话）');
  seed(); await toWx();
  const rs = await call('o-s', BACK(['truck']));
  ok(!rs.ok && O().exception !== true, '51-8 业务经理调退回（带关键缺项）：照旧拒，不借道标异常');

  console.log(bad ? '\n❌ d302 有 ' + bad + ' 处不对' : '\n✅ d302 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
