// d260 · E1 状态字典与迁移表（规格-E1 §一、§二、§四；演练断言-C7E4E5批 §五；设计 09-24 草稿，给代码抄进 lab/）
// 先红后绿。TODO（代码定名后改）：撤单 / 标异常动作名 cancelCustStock / markCustException、flags() 函数名
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const ROOT = path.join(__dirname, '..');
const ST12 = require(path.join(ROOT, 'cloudfunctions/api/state12.js'));
const CUST = require(path.join(ROOT, 'cloudfunctions/api/custstock.js'));
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const TT = (d, s, a) => { try { return CUST.transition(d, s, a); } catch (e) { return 'ERR'; } };
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
(async () => {
  console.log('\n【d260】E1 状态字典与迁移表');

  console.log('\n§一 字典：服务端写得出的每个状态都认得（不落 unknown）');
  const W = { plan: ['customer_submitted', 'pending', 'approved', 'locked', 'rejected', 'canceled'],
    request: ['pending', 'approved', 'rejected', 'canceled'],
    custstock: ['pending_approval', 'keeper_export', 'wenxi_pending', 'keeper_confirm', 'completed', 'rejected', 'canceled', 'exception'] };
  for (const k of Object.keys(W)) {
    const miss = W[k].filter(s => ST12.of(k, { status: s, direction: 'in' }).code === 'unknown');
    ok(miss.length === 0, k + '：' + W[k].length + ' 个状态都认得（认不出：' + (miss.join('、') || '无') + '）');
  }
  ok(ST12.of('plan', { status: '乱写' }).code === 'unknown', '认不出的落 unknown，不冒充 exception（§115 已改）');
  ok(fs.readFileSync(path.join(ROOT, 'miniprogram/utils/state12.js'), 'utf8') === fs.readFileSync(path.join(ROOT, 'cloudfunctions/api/state12.js'), 'utf8'), '前后端两份 state12.js 逐字一致');

  console.log('\n§二 迁移表 · 客户存货（custstock.js FLOW）');
  ok(TT('in', 'pending_approval', 'reject') === 'rejected', '入库 待审批 → 驳回 → rejected 走状态机（现在驳回直接写 status，不经 FLOW）');
  ok(TT('in', 'pending_approval', 'cancel') === 'canceled' && TT('out', 'keeper_export', 'cancel') === 'canceled', 'D8 撤单：待审批 / 待库管导出 → canceled（状态机里现在没有）');
  ok(['keeper_export', 'wenxi_pending', 'keeper_confirm'].every(s => TT('in', s, 'markException') === 'exception'), 'D8 标异常：非终态 → exception');   // 2026-09-24 第 1-2 批（审核）：动作名统一 markException，同 docs 版 d260
  ok(TT('in', 'completed', 'confirm') === 'ERR' && TT('out', 'canceled', 'export') === 'ERR', '非法迁移一律抛（已完成再确认、已取消再导出）');

  console.log('\n§二 非法迁移在接口上也拒');
  const A = '山西测试甲钢铁有限公司';
  const seed = () => { Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
    S.users = [U('a', 'admin'), U('bt', 'boss', { orgUnit: '公司领导' }), U('k', 'keeper'), U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' })];
    S.plans = [{ _id: 'P1', schemeCode: 'JH-T-1', _openid: 'o-g', status: 'approved', exported: true, companyKey: A, rows: [], trucks: [], logs: [] }];
    S.customer_stock_jobs = [{ _id: 'cs1', code: 'KH-T-1', customerOpenid: 'o-g', companyKey: A, company: A, direction: 'in', status: 'completed', rows: [], wenxiBills: [], logs: [] }];
    S.orders = []; S.requests = []; S.counters = []; S.oplogs = []; S.customer_stock_ledger = []; S.reqResults = []; };
  seed(); as('o-bt'); let r = await api.main({ action: 'reviewPlan', id: 'P1', pass: true });
  ok(!r.ok && S.plans[0].status === 'approved', '已批准的计划再批：拒，状态不动（' + r.msg + '）');
  seed(); as('o-k'); r = await api.main({ action: 'confirmCustStock', id: 'cs1', zone: 'A1' });
  ok(!r.ok && S.customer_stock_jobs[0].status === 'completed', '已完成的客户存货再确认：拒（' + r.msg + '）');

  console.log('\n§三 状态字段 · 不读旧字段');
  ok(ST12.of('custstock', { status: 'keeper_export', currentRole: 'boss' }).role === 'keeper', 'state12 客户存货按 status 算岗位，不读旧 currentRole（现在还读）');

  console.log('\n§四 附加标记 flags()（§1.1 表）');
  ok(typeof ST12.flags === 'function', 'state12 有 flags(kind, doc, me)（现在没有）');

  console.log('\n异常要有写入路径（C8 / F9）');
  seed(); S.customer_stock_jobs[0].status = 'keeper_confirm';
  as('o-k'); r = await api.main({ action: 'markCustException', id: 'cs1', kind: '件数差异', note: '实点 62 计划 64' });
  ok(r.ok && S.customer_stock_jobs[0].status === 'exception' && S.customer_stock_jobs[0].prevState === 'keeper_confirm', '客户存货能标异常、记 prevState（现在没有这个动作）');

  console.log(bad ? '\n❌ d260 有 ' + bad + ' 处不对' : '\n✅ d260 全部通过');
  process.exit(bad ? 1 : 0);
})();
