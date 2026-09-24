// d277 · 2026-09-24 云会话代码：客户存货「已完成但台账没这一笔」再点确认（Codex 第七八轮正式回复第 2 部分第 6 问，审核定）
// 口径：拒绝普通再次确认，回「状态与台账不一致，已转运维核实」；开一件差异事项（先落 recon_exceptions，稳定 _id，同一单再点不多开）；
// 不改单、不补账、不发通知。正常已入账的再点照旧回「已确认」（护栏）。补账动作在第 3-4 批 4-12 做，本文件不核
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, stub, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const A = '山西测试甲钢铁有限公司';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
function seed(extra) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('k', 'keeper'), U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' })];
  S.customer_stock_jobs = [Object.assign({ _id: 'cs1', code: 'KH-T-01', customerOpenid: 'o-g', companyKey: A, company: A, direction: 'in', status: 'completed', ledgered: false,
    truck: '晋测·A0001', rows: [{ spec: 'Φ20×12', pieces: 64, weight: 25.6 }], actualRows: [{ spec: 'Φ20×12', pieces: 64, weight: 25.6 }],
    wenxiBills: [{ ver: 1 }], logs: [], rev: 7, confirmTime: new Date('2026-09-20T10:00:00+08:00') }, extra || {})];
  S.customer_stock_ledger = [];
  ['orders', 'plans', 'requests', 'counters', 'oplogs', 'reqResults', 'recon_exceptions'].forEach(c => { S[c] = []; });
  stub.__clearSent();
}
const J = () => S.customer_stock_jobs[0];

(async () => {
  console.log('\n【d277】客户存货已完成但没入账，再点确认');
  seed();
  const before = JSON.stringify(J());
  as('o-k'); let r = await api.main({ action: 'confirmCustStock', id: 'cs1' });
  ok(!r.ok && r.msg === '状态与台账不一致，已转运维核实', '★ 回「状态与台账不一致，已转运维核实」（' + r.msg + '）');
  ok(JSON.stringify(J()) === before && S.customer_stock_ledger.length === 0, '★ 不改单、不补账（台账还是 0 笔，单上 rev / 确认时间都没动）');
  ok(stub.__sent().length === 0, '　不发通知（' + stub.__sent().length + ' 条）');
  const ex = S.recon_exceptions;
  ok(ex.length === 1 && ex[0]._id === 'csledger_cs1' && ex[0].status === 'open' && ex[0].kind === 'custLedgerGap' && ex[0].custJobCode === 'KH-T-01', '★ 开一件差异事项：稳定 _id、状态 open、类型「状态与台账不一致」（' + ex.map(x => x._id).join(',') + '）');
  ok(ex[0] && ex[0].custStatus === 'completed' && ex[0].ledgered === false && ex[0].wenxiVer === 1, '　来源并排：原单状态、台账查询结果、现场凭证版本');
  ok(!/1[3-9]\d{9}/.test(JSON.stringify(ex[0] || {})), '　差异事项里没有号码');
  as('o-a'); r = await api.main({ action: 'confirmCustStock', id: 'cs1' });
  ok(!r.ok && r.msg === '状态与台账不一致，已转运维核实' && S.recon_exceptions.length === 1 && S.recon_exceptions[0].seen === 2, '★ 同一单再点（运维）：还是这一句，差异事项不多开（' + S.recon_exceptions.length + ' 件，看到 ' + (S.recon_exceptions[0] || {}).seen + ' 次）');
  ok((S.oplogs || []).filter(l => /状态与台账不一致/.test(l.act)).length === 2, '　每次都记一条操作日志');
  as('o-k'); r = await api.main({ action: 'qReconExceptions' });
  ok(r.ok && (r.data || []).some(x => x._id === 'csledger_cs1' && x.kindText === '状态与台账不一致'), '　库管的对账异常待办里看得到');

  console.log('\n护栏');
  seed({ ledgered: true });
  as('o-k'); r = await api.main({ action: 'confirmCustStock', id: 'cs1' });
  ok(r.ok && S.recon_exceptions.length === 0, '正常已入账的再点：照旧回成功（已确认），不开差异事项（' + (r.msg || 'ok') + '）');
  seed({ status: 'keeper_export' });
  as('o-k'); r = await api.main({ action: 'confirmCustStock', id: 'cs1' });
  ok(!r.ok && r.msg === '现场资料尚未传齐' && S.recon_exceptions.length === 0, '还没传齐的：照旧「现场资料尚未传齐」');
  as('o-g'); seed(); r = await api.main({ action: 'confirmCustStock', id: 'cs1' });
  ok(!r.ok && S.recon_exceptions.length === 0, '客户点：岗位闸先拦，不开差异事项（' + r.msg + '）');

  console.log(bad ? '\n❌ d277 有 ' + bad + ' 处不对' : '\n✅ d277 全部通过');
  process.exit(bad ? 1 : 0);
})();
