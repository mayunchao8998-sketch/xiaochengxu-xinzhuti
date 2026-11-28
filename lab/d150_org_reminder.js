// d150 · 老账号补资料提醒 + 客户存货入口 + 公司名不可改（2026-09-23 待办 0.7 / 0.8）
// 服务端：真调 api.main；前端：真 require utils/orgask.js（wx、api 打桩），看弹不弹、提示条哪一态。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const fs = require('fs');
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };
const U = id => S.users.find(u => u._id === id);

function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'gs', _openid: 'o-gs', name: '老客户缺', role: 'guest', status: 'active', phoneVerified: true, company: '' },
    { _id: 'gh', _openid: 'o-gh', name: '老客户有', role: 'guest', status: 'active', phoneVerified: true, company: '山西甲乙贸易有限公司', companyKey: '山西甲乙贸易有限公司' },
    { _id: 'ks', _openid: 'o-ks', name: '老库管缺', role: 'keeper', status: 'active', phoneVerified: true, company: '', orgUnit: '' },
    { _id: 'kf', _openid: 'o-kf', name: '库管齐', role: 'keeper', status: 'active', phoneVerified: true },
    { _id: 'b', _openid: 'o-b', name: '领导', role: 'boss', status: 'active', phoneVerified: true }
  ];
  S.requests = []; S.orders = []; S.plans = []; S.counters = []; S.prices = []; S.oplogs = [];
}

(async function () {
  console.log('\n【d150】补资料提醒 / 公司名不可改 / setCompany 停用');

  console.log('\n① 0.8 已有公司的客户不许经补资料改公司');
  seed();
  // 2026-10-03 审核 1640 乙：已有公司的客户现在要补单位——提交口径变了：带别的公司名来，全称只读，申请里落的仍是原全称（不再整条拒），diffs 只有「所属单位」
  let r = await call('o-gh', { action: 'applyOrgProfile', company: '别的公司名有限公司', orgUnit: '贸易分公司' });
  // 2026-10-16 用户令改口径：客户不选建投物贸科室，有公司全称的客户无需补全——原断言「申请落原全称、diffs 只有所属单位」改为「拒，不建申请」
  ok(!r.ok && /无需补全/.test(r.msg || '') && S.requests.length === 0, '提交处：有公司的客户无需补全，别家全称与单位都不认、不建申请（' + (r.msg || 'ok') + '）');
  S.requests = [];
  // 落地兜底：造一条他还没公司时提的老申请，之后他有了公司名，再批
  S.requests.push({ _id: 'rq-old', _openid: 'o-gh', kind: 'profile', type: 'org', userId: 'gh', status: 'pending',
    changes: { fields: { company: '别的公司名有限公司', orgUnit: '贸易分公司' } }, diffs: [], signers: [{ openid: 'o-b', name: '领导' }], signed: [] });
  r = await call('o-b', { action: 'reviewRequest', id: 'rq-old', pass: true });
  ok(!r.ok && /已有公司全称/.test(r.msg || ''), '审批落地处兜底拦住：' + (r.msg || ''));
  ok(U('gh').company === '山西甲乙贸易有限公司' && U('gh').companyKey === '山西甲乙贸易有限公司', 'company / companyKey 没被改');
  r = await call('o-gs', { action: 'applyOrgProfile', company: '山西甲乙贸易有限公司', orgUnit: '贸易分公司' });
  // 2026-09-24 §113 ⑤（隔离复查）：撞有历史的公司统一回 CO_HIST「该公司已有历史记录，请联系运维」
  ok(!r.ok && /已有历史记录/.test(r.msg || ''), '没公司的客户补一个别人已注册的公司名：拒（唯一性，CO_HIST）：' + (r.msg || ''));
  // 反向：撤掉提交处那道闸也得靠落地处兜住——这里验落地处独立生效（上面已验），再验正常路通
  r = await call('o-gs', { action: 'applyOrgProfile', company: '山西丙丁贸易有限公司', orgUnit: '贸易分公司' });
  ok(r.ok, '没公司的客户补自己的公司名：可以提交' + (r.ok ? '' : '：' + r.msg));

  console.log('\n② setCompany 入口已断（客户自绑不经审批的后门）');
  seed();
  r = await call('o-gs', { action: 'setCompany', company: '山西自绑贸易有限公司' });
  ok(!r.ok, '客户调 setCompany 被拒：' + (r.msg || ''));
  ok(!U('gs').company, '公司名没被写上');

  console.log('\n③ R1 myProfileReq 带回最近一条驳回');
  seed();
  r = await call('o-ks', { action: 'applyOrgProfile', orgUnit: '贸易分公司' });
  const id1 = r.data && r.data.id;
  r = await call('o-ks', { action: 'myProfileReq' });
  ok(r.ok && r.data.req && r.data.req.type === 'org' && !r.data.rejected, '在等批：返回 req（带 type:org），不带 rejected');
  r = await call('o-b', { action: 'reviewRequest', id: id1, pass: false, note: '单位选错了，应是仓储物流分公司' });
  ok(r.ok, '领导驳回' + (r.ok ? '' : '：' + r.msg));
  r = await call('o-ks', { action: 'myProfileReq' });
  ok(r.ok && !r.data.req && r.data.rejected && /仓储物流/.test(r.data.rejected.reviewNote), '驳回后：带回驳回原因「' + (r.data.rejected && r.data.rejected.reviewNote) + '」');
  r = await call('o-kf', { action: 'myProfileReq' });
  ok(r.ok && !r.data.rejected, '资料齐的人不带 rejected');

  console.log('\n④ R2 客户没公司名提计划：提示语不再指向「我的」');
  seed();
  r = await call('o-gs', { action: 'submitPlan', salesManager: '某经理', projectName: '项目', address: '山西省运城市闻喜县', delivery: 'self',
    rows: [{ cat: '螺纹钢', spec: 'Φ16×12000', weight: 10 }] });
  ok(!r.ok && /公司全称/.test(r.msg || '') && !/我的/.test(r.msg || ''), '拒绝话术：' + (r.msg || ''));

  console.log('\n⑤ 前端 utils/orgask.js：提示条四态、弹窗限频');
  const MP = path.join(__dirname, '..', 'miniprogram');
  const shown = [], nav = [];
  let reply = {};
  globalThis.wx = { _s: {}, getStorageSync(k) { return this._s[k] || ''; }, setStorageSync(k, v) { this._s[k] = v; },
    showToast() {}, showModal(o) { shown.push(o); }, navigateTo(o) { nav.push(o.url); } };
  const apiPath = path.join(MP, 'utils/api.js');
  require.cache[apiPath] = { id: apiPath, filename: apiPath, loaded: true, exports: {
    call: async (a) => (a === 'myProfileReq' ? reply : {}), modal: o => shown.push(o), alert() {} } };
  const OA = require(path.join(MP, 'utils/orgask.js'));
  const meK = { role: 'keeper', needsOrgProfile: true, orgProfileBlocked: false };
  const meG = { role: 'guest', needsOrgProfile: true, orgProfileBlocked: false };
  let b = OA.bar(meK, {});
  ok(b && b.state === 'todo' && /所属单位/.test(b.text) && b.actText === '去补全 ›', '① 没补（内部）：' + (b && b.text));
  b = OA.bar(meG, {});
  ok(b && /公司全称/.test(b.text) && /不能提计划/.test(b.text), '① 没补（客户）：' + (b && b.text));
  b = OA.bar(meK, { req: { _id: 'q1', type: 'org', diffs: [{ label: '公司全称', from: '山西建投物资贸易有限公司', to: '山西建投物资贸易有限公司' }, { label: '所属单位', from: '未填写', to: '贸易分公司' }] } });
  ok(b && b.state === 'pending' && b.text === '资料补全等领导批：所属单位 贸易分公司' && b.actText === '撤回', '② 等审批：' + (b && b.text));
  b = OA.bar(meK, { rejected: { _id: 'rj1', reviewNote: '选错了' } });
  ok(b && b.state === 'rejected' && b.text === '没通过：选错了' && b.actText === '重新填 ›', '③ 被驳回：' + (b && b.text));
  ok(OA.bar({ role: 'keeper', needsOrgProfile: false }, {}) === null, '④ 已通过：不显示');
  b = OA.bar({ role: 'keeper', needsOrgProfile: false }, { req: { _id: 'q2', diffs: [{ label: '姓名', from: '甲', to: '乙' }] } });
  ok(b && /资料修改待审批：姓名 甲 → 乙/.test(b.text), '改姓名那条待审照旧显示');

  const T0 = Date.UTC(2026, 8, 23);
  reply = {};
  let x = await OA.maybeAsk(meK, T0);
  ok(x === 'asked' && shown.length === 1 && shown[0].title === '补一下所属单位', '首次立即弹：' + (shown[0] && shown[0].title));
  x = await OA.maybeAsk(meK, T0 + 2 * 86400000);
  ok(x === 'wait' && shown.length === 1, '2 天后再开：不弹');
  x = await OA.maybeAsk(meK, T0 + 3 * 86400000 + 1);
  ok(x === 'asked' && shown.length === 2, '满 3 天：再弹一次');
  reply = { req: { _id: 'q1', type: 'org' } };
  x = await OA.maybeAsk(meK, T0 + 30 * 86400000);
  ok(x === 'pending' && shown.length === 2, '有待审：不弹');
  reply = { rejected: { _id: 'rj1', reviewNote: '选错了' } };
  x = await OA.maybeAsk(meK, T0 + 3 * 86400000 + 5);
  ok(x === 'rejected' && shown.length === 3 && shown[2].title === '资料没通过' && /选错了/.test(shown[2].content), '被驳回：不受 3 天限制弹一次，带原因');
  x = await OA.maybeAsk(meK, T0 + 3 * 86400000 + 6);
  ok(x === 'wait' && shown.length === 3, '同一条驳回不再弹');
  x = await OA.maybeAsk({ role: 'keeper', needsOrgProfile: false }, T0 + 99 * 86400000);
  ok(x === 'skip', '资料齐了：永远不弹');
  x = await OA.maybeAsk({ role: 'sales', needsOrgProfile: true, orgProfileBlocked: true }, T0 + 99 * 86400000);
  ok(x === 'skip', '被锁的新注册不走提醒（app.js 直接强跳）');
  shown[2].success({ confirm: true });
  ok(nav[nav.length - 1] === OA.FIX_URL, '点「重新填」进补全表单');

  console.log('\n⑥ 界面落点（结构断言）');
  const R = f => fs.readFileSync(path.join(MP, f), 'utf8');
  const cuJ = require('./pagesrc').readPageSrc('pages/customer/index.js'), cuW = R('pages/customer/index.wxml'), app = R('app.js');
  ok(!/onLoad\(\) \{[^}]*checkCompany\(\)/.test(cuJ), 'R6 现货页 onLoad 不再调 checkCompany');
  ok(cuW.indexOf('pending-req') >= 0 && cuW.indexOf('pending-req') < cuW.indexOf('sjhero'), 'R5 提示条在首屏视觉带之上');
  ok(cuW.indexOf('goMine') < 0 && cuW.indexOf('cu-mine') < 0 && cuW.indexOf('我的存货') < 0 || /^\s*<!--[^>]*我的存货/m.test(cuW), 'S2「我的存货」卡已撤（§八-13），现货页无此入口');
  // 2026-09-23 返修 Q2：领导在看板弹，其余岗位照第一个页签
  ok(/tabsOf\(me\.role\)\[0\]/.test(app) && /me\.role === 'boss' \? 'pages\/stock\/index'/.test(app) && /maybeAsk\(me\)/.test(app), 'R3 弹窗：领导在看板、其余岗位在第一个页签页');
  ok(require(path.join(MP, 'utils/role.js')).tabsOf('guest').map(t => t.path).join() === '/pages/customer/index,/pages/plan/index,/pages/myplan/index', '0.2 客户页签恢复原样');

  console.log(bad ? ('\n❌ d150 有 ' + bad + ' 处不对') : '\n✅ d150 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
