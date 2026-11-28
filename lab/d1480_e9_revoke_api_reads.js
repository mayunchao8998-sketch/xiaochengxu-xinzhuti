// d1480 · 2026-10-10 E9（总清单九「授权撤销后全出口」，隔离专项）：api 读出口——撤销方式 × 出口，真调 api
// 撤销方式：停用 retired / 停用 disabled / 客户员工被移除 removed / 注册被驳回 rejected / 业务经理转客户账号 / 客户换公司 / 分公司领导换单位
// 出口：api 分发表里全部读动作（q* / my* / list* / custStock* / getConfig / resolveBiz，列表、详情、消息标题）＋已读（markNoticeRead）＋通知直达（resolveBiz）
// 判据：库里种带 ZZMARK 的业务名 / 标题，被撤销身份的任何回包里不许出现 ZZMARK；对照组（在职同岗）必须能读到，证明探针不是瞎的
// 不定口径的：业务经理换单位后仍按 salesOpenid 看自己名下的老单——规格没写，本演练只打印不断言（回报「待审核定」）
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const UNDO = process.env.E9_UNDO;   // 撤修反证：E9_UNDO=isactive 时把 api 的启用判据换成只看「有这个人」，重载后本演练必须红
const MUT = path.join(__dirname, '../cloudfunctions/api/index.__e9undo.js');
const SRC = path.join(__dirname, '../cloudfunctions/api/index.js');
let apiRel = 'cloudfunctions/api/index.js';
if (UNDO === 'isactive') { const t = fs.readFileSync(SRC, 'utf8').rg("function isActive(u) { return !!u && u.status === 'active'; }", 'function isActive(u) { return !!u; }'); fs.writeFileSync(MUT, t); apiRel = 'cloudfunctions/api/index.__e9undo.js'; process.on('exit', () => { try { fs.unlinkSync(MUT); } catch (e) {} }); }
const api = load(apiRel);
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const E = '电商分公司', TJ = '天津分公司', JIA = '山西甲钢铁有限公司', YI = '山西乙建材有限公司', MARK = 'ZZMARK';
// 2026-10-15：原写死行号窗口 slice(17900,18300)，b5581a7e 往 index.js 前面加了 78 行后分发表滑出窗口、读出口只剩 1 个（对照组红，撤权组因而空转）；
// 改成从 exports.main 起到文件尾，不再依赖行号
const SRC_ALL = fs.readFileSync(path.join(__dirname, '../cloudfunctions/api/index.js'), 'utf8');
const src = SRC_ALL.slice(SRC_ALL.indexOf('exports.main = async (event)'));
const READS = Array.from(new Set((src.match(/case '[A-Za-z0-9]+'/g) || []).map(x => x.slice(6, -1))))
  .filter(a => /^(q[A-Z]|my[A-Z]|list[A-Z])/.test(a) || ['custStockList', 'custStockLedger', 'resolveBiz', 'getConfig'].indexOf(a) >= 0);
const U = (id, role, extra) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: id, role, status: 'active', phoneVerified: true, phone: '1390000' + String(1000 + id.length * 7 + role.length) }, extra || {});
function seed(v) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__sent = [];
  S.users = [U('ad', 'admin'), U('bt', 'boss', { orgUnit: '公司领导' }), U('be', 'boss', { orgUnit: E }), U('k', 'keeper'), U('g0', 'guest', { company: JIA, companyKey: JIA, companyRole: 'owner' }), v];
  S.orders = [{ _id: 'O1', code: 'SJTH-V-1', mode: 'out', voided: false, date: '2026-10-01', exported: true, salesOpenid: 'o-s1', orgUnit: E, party: JIA + MARK, items: [{ spec: 'Φ16×9000', weight: 10, salePrice: 3000 }], totalWeight: 10, createTime: new Date() },
    { _id: 'in1', code: 'RK-1', mode: 'in', voided: false, date: '2026-08-01', items: [{ spec: 'Φ16×9000', weight: 500, pieces: 200 }], totalWeight: 500 }];
  S.plans = [{ _id: 'P1', schemeCode: 'FA-S' + MARK, status: 'pending', salesOpenid: 'o-s1', _openid: 'o-s1', orgUnit: E, companyKey: JIA, customerName: JIA, rows: [], trucks: [], totalWeight: 5, createTime: new Date() },
    { _id: 'P2', schemeCode: 'FA-G' + MARK, status: 'customer_submitted', _openid: 'o-g0', companyKey: JIA, customerName: JIA, rows: [], trucks: [], totalWeight: 5, createTime: new Date() }];
  S.requests = [{ _id: 'R1', _openid: 'o-s1', status: 'pending', kind: 'order', orderId: 'O1', orgUnit: E, reason: MARK, logs: [], createTime: new Date() }];
  S.customer_stock_jobs = [{ _id: 'J1', code: 'KC-V' + MARK, customerOpenid: 'o-g0', customerName: 'g0', company: JIA, companyKey: JIA, direction: 'in', status: 'pending_approval', rows: [{ spec: 'Φ16×9000', pieces: 5, weight: 10 }], truck: '晋A80003', logs: [], createTime: new Date() }];
  S.customer_stock_ledger = [{ customerOpenid: 'o-g0', companyKey: JIA, direction: 'in', spec: 'Φ16×9000', pieces: 10, weight: 20 }];
  const nt = (id, to, t, b, title, co, unit) => ({ _id: id, to, bizType: t, bizId: b, event: 'e', round: '1', title: title + MARK, page: '', createdAt: Date.now(), pushState: '', readAt: 0, stateAtSend: '', coKey: co, unit });
  S.notices = [nt('n1', 'o-v', 'order', 'O1', '单标题', JIA, E), nt('n2', 'o-v', 'plan', 'P2', '客户标题', JIA, ''), nt('n3', 'o-v', 'cs', 'J1', '存货标题', JIA, '')];
  S.counters = []; S.oplogs = []; S.prices = []; S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }]; S.ailogs = []; S.aidaily = [];
}
const ARGS = { qOrderDoc: { id: 'O1' }, qPlanDoc: { id: 'P2' }, qCustStockDoc: { id: 'J1' }, resolveBiz: { bizType: 'plan', bizId: 'P2' } };
async function sweep(sc) {
  const hit = [];
  for (const a of READS) {
    for (const ev of [Object.assign({ action: a }, ARGS[a] || {}), { action: a, id: 'P1' }, { action: a, id: 'P2' }, { action: a, id: 'J1' }, { action: a, id: 'R1' }, { action: a, id: 'O1' }]) {
      as('o-v'); let r; try { r = await api.main(ev); } catch (e) { r = { ok: false }; }
      if (r && r.ok && JSON.stringify(r).indexOf(MARK) >= 0) { hit.push(a + (ev.id ? '(' + ev.id + ')' : '')); break; }
    }
  }
  return hit;
}
(async () => {
  console.log('\n【d1480】E9 授权撤销后 api 读出口（读动作 ' + READS.length + ' 个）' + (UNDO ? '  [撤修：' + UNDO + ']' : ''));
  const SC = [
    ['业务经理 停用 retired', U('v', 'sales', { orgUnit: E, status: 'retired' })],
    ['业务经理 停用 disabled', U('v', 'sales', { orgUnit: E, status: 'disabled' })],
    ['业务经理 被移除 removed', U('v', 'sales', { orgUnit: E, status: 'removed' })],
    ['业务经理 驳回 rejected', U('v', 'sales', { orgUnit: E, status: 'rejected' })],
    ['客户员工 被移除 removed', U('v', 'guest', { company: JIA, companyKey: JIA, companyRole: 'staff', status: 'removed' })],
    ['客户 停用 retired', U('v', 'guest', { company: JIA, companyKey: JIA, status: 'retired' })],
    ['客户 换到乙公司', U('v', 'guest', { company: YI, companyKey: YI, companyRole: 'staff' })],
    ['业务经理 改成乙公司客户', U('v', 'guest', { company: YI, companyKey: YI, name: 'v' })],
    ['分公司领导 换到天津', U('v', 'boss', { orgUnit: TJ })]
  ];
  for (const [name, v] of SC) {
    seed(v);
    const hit = await sweep(name);
    ok(hit.length === 0, name + '：所有读出口不回业务数据' + (hit.length ? '——漏：' + hit.join(',') : ''));
    as('o-v'); let r = await api.main({ action: 'markNoticeRead', ids: ['n1', 'n2', 'n3'] });
    ok(!r.ok && S.notices.every(n => !n.readAt), name + '：标已读拒、库里 readAt 没动（' + r.msg + '）');
    as('o-v'); r = await api.main({ action: 'resolveBiz', bizType: 'plan', bizId: 'P2' });
    ok(!(r.ok && r.data && r.data.ok), name + '：通知直达 resolveBiz 不放行（' + JSON.stringify(r.data || r.msg).slice(0, 60) + '）');
  }
  console.log('\n对照：在职同岗必须读得到（探针不是瞎的）');
  seed(U('v', 'guest', { company: JIA, companyKey: JIA, companyRole: 'staff' }));
  let h = await sweep('ctl'); ok(h.length >= 4 && h.indexOf('qNotices') >= 0 && h.indexOf('qPlanDoc(P2)') >= 0, '在职客户主账号：' + h.length + ' 个出口读到本公司数据（含 qNotices、qPlanDoc）');
  as('o-v'); let r = await api.main({ action: 'markNoticeRead', ids: ['n2'] });
  ok(r.ok && S.notices.find(n => n._id === 'n2').readAt > 0, '在职客户标已读成功');

  console.log('\n待审核定（只打印不断言）：业务经理换到天津后，名下老单仍可读？');
  seed(U('s1', 'sales', { orgUnit: TJ, name: 's1' }));
  as('o-s1'); r = await api.main({ action: 'qOrderDoc', id: 'O1' });
  console.log('  业务经理 s1 已改属天津，qOrderDoc(电商分公司的老单 O1)：' + (r.ok ? '读到（按 salesOpenid 名下）' : '拒 ' + r.msg));
  console.log(bad ? '\n❌ d1480 有 ' + bad + ' 处不对' : '\n✅ d1480 全部通过');
  process.exit(bad ? 1 : 0);
})();
