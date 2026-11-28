// -*- coding: utf-8 -*-
// d4002 · 问695：运维切到「业务经理视图」（本机 getRole 已不是 admin）但没代办时，代录仍要选业务经理
//   前端凡「运维代录必选业务经理」的判断，一律按真实身份 actAdmin()（运维本人且没带 asUid）判，不按 getRole()==='admin' 判。
//   场景：①运维本人 ②运维切业务经理视图、没代办 ③运维代办李京（asUid）④真业务经理 ⑤库管。
//   反证：把计划页 isAdmin 判断还原成 getRole()==='admin'，切视图那一格必须变红。
const fs = require('fs'), path = require('path');
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const R = p => fs.readFileSync(path.join(__dirname, '..', 'miniprogram', p), 'utf8');
const W = globalThis.wx;
let calls = [];
const PEOPLE = [{ uid: 'u1', name: '李京', unit: '总公司' }, { uid: 'u2', name: '李四', unit: '分公司' }];
const call = async (a, d) => { calls.push([a, d]); if (a === 'qSalesNames') return d && d.people ? { names: ['李京', '李四'], people: PEOPLE } : ['李京', '李四']; return []; };
// 场景 → 本机存储：role＝当前页签角色，preview＝运维切了视图，proxy＝代办对象
function setScene(s) {
  W.getStorageSync = k => (k === 'user_role' ? s.role : k === 'role_preview' ? (s.preview ? 1 : '') : k === 'proxy_as' ? (s.proxy || '') : '');
  W.setStorageSync = () => {}; W.removeStorageSync = () => {}; W.pageScrollTo = () => {};
}
async function open(s, rel, srcReplace) {
  setScene(s); calls = [];
  const pg = mkPage(rel, { call, askNotice: async () => true, alert: () => {}, srcReplace: srcReplace, me: { _openid: 'o', companyKey: 'CK', role: s.realRole || s.role } });
  pg.onLoad({}); if (pg.onShow) pg.onShow(); await sleep(80); return pg;
}
const SC = {
  admin: { role: 'admin' },
  view: { role: 'sales', preview: true, realRole: 'admin' },
  proxy: { role: 'sales', preview: true, realRole: 'admin', proxy: { uid: 'u1', role: 'sales', name: '李京' } },
  sales: { role: 'sales' },
  keeper: { role: 'keeper' }
};
async function checkPlan(rel, tag, srcReplace) {
  const out = [];
  let pg = await open(SC.admin, rel, srcReplace);
  out.push([pg.data.isAdmin === true, tag + '：运维本人 → 要选业务经理']);
  pg = await open(SC.view, rel, srcReplace);
  out.push([pg.data.isAdmin === true, tag + '：运维切业务经理视图、没代办 → 仍要选业务经理（出选人控件、不选就拦）']);
  out.push([calls.some(c => c[0] === 'qSalesNames' && c[1] && c[1].people === true), tag + '：切视图后照样取在册业务经理名单']);
  pg = await open(SC.proxy, rel, srcReplace);
  out.push([pg.data.isAdmin === false, tag + '：运维代办李京 → 按被代办人办，不出选人控件']);
  pg = await open(SC.sales, rel, srcReplace);
  out.push([pg.data.isAdmin === false, tag + '：真业务经理 → 不出选人控件']);
  return out;
}
(async () => {
  console.log('\n【d4002】问695 运维切视图后代录仍按运维本人判');
  (await checkPlan('pages/plan/index.js', '计划页')).forEach(x => ok(x[0], x[1]));
  // 出入库页（出库／直发代录选人）
  let ap = await open(SC.view, 'pages/add/index.js');
  ok(ap.data.isAdmin === true && ap.data.salesPeople.length === 2, '出入库页：运维切视图、没代办 → 要选业务经理，名单取到');
  ap = await open(SC.proxy, 'pages/add/index.js');
  ok(ap.data.isAdmin === false, '出入库页：运维代办李京 → 不出选人控件');
  ap = await open(SC.keeper, 'pages/add/index.js');
  ok(ap.data.isAdmin === false, '出入库页：库管 → 不出选人控件');
  // AI 草稿页：缺项判断里「运维缺业务经理」按真实身份
  let dp = await open(SC.view, 'pages/plandraft/index.js');
  ok(dp.data.role === 'admin', '计划草稿页：运维切视图、没代办 → 按运维判缺业务经理');
  dp = await open(SC.proxy, 'pages/plandraft/index.js');
  ok(dp.data.role === 'sales', '计划草稿页：运维代办李京 → 按业务经理判，不缺');
  // 静态：提交闸、生成件、凡判「运维代录」处不再直接比 getRole()
  const js = R('pages/plan/index.js'), lp = R('pages/add-tool/logic-plan.js'), ad = R('pages/add/index.js'), lg = R('pages/add-tool/logic.js'), dr = R('pages/plandraft/index.js'), rl = R('utils/proxy.js');
  ok(/isAdmin: actAdmin\(\)/.test(js) && /isAdmin: actAdmin\(\)/.test(lp), '静态：计划页（及 add-tool 生成件）isAdmin 取 actAdmin()');
  ok(/const adm = actAdmin\(\)/.test(js) && /const adm = actAdmin\(\)/.test(lp), '静态：计划页取名单（带 people）按 actAdmin()');
  ok(/this\.data\.isAdmin && !this\.data\.salesUid\) \{ this\.setData\(\{ perr: '请选择业务经理'/.test(js), '静态：计划提交前运维不选人仍拦（拦在前端）');
  ok(/actAdmin\(\)/.test(ad) && /actAdmin\(\)/.test(lg), '静态：出入库页（及生成件）按 actAdmin()');
  ok(/actAdmin\(\) \? 'admin' : getRole\(\)/.test(dr), '静态：计划草稿页 role 按 actAdmin()');
  ok(/function actAdmin\(\) \{ const R = require\('\.\/role\.js'\); return R\.getRole\(\) === 'admin' \|\| \(R\.isPreview\(\) && !asUid\(\)\); \}/.test(rl), '静态：actAdmin ＝ 运维本人，或运维切了视图且没代办');
  // 这几处提交页里不能再剩「按本机页签角色判运维代录」
  const left = [['pages/plan/index.js', js], ['pages/add/index.js', ad], ['pages/plandraft/index.js', dr]].filter(x => /isAdmin\s*[:=]\s*getRole\(\) === 'admin'|const adm = getRole\(\) === 'admin'/.test(x[1])).map(x => x[0]);
  ok(!left.length, '静态：提交页不再用 getRole()==="admin" 定代录必选（剩 ' + left.join('、') + '）');
  // 服务端三道拦照旧（d3992／d721b 另跑，这里只看源码三处 proxyNoPick 还在）
  const api = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/api/index.js'), 'utf8');
  ok((api.match(/if \(proxyNoPick\(px\)\) return fail/g) || []).length >= 3, '服务端：三处 proxyNoPick 拦截都在，没放松');
  // 反证：计划页还原成按本机角色判 → 切视图那一格必须红
  const mut = await checkPlan('pages/plan/index.js', '反证', [{ from: 'isAdmin: actAdmin(),', to: "isAdmin: getRole() === 'admin'," }, { from: 'const adm = actAdmin();', to: "const adm = getRole() === 'admin';" }]);
  const reds = mut.filter(x => !x[0]).length;
  ok(reds >= 2, '反证：计划页 isAdmin 还原成 getRole()==="admin" → 本演练变红（红 ' + reds + ' 处，要求 ≥2）');
  console.log(bad ? '\n❌ d4002 有 ' + bad + ' 处不对' : '\n✅ d4002 全部通过'); process.exit(bad ? 1 : 0);
})();
