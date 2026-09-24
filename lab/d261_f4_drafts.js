// d261 · F4 草稿保留（规格-F3F4 F4 §2～§4 + 09-24 对照节；设计 09-24 草稿，给代码抄进 lab/）
// 恢复条 / 3 秒撤销的页面动作见 演练草稿-第1-2批/d247（提计划页）；本份管：接入面、身份隔离、切账号清、离开拦截
// 先红后绿。TODO（代码定名后改）：canLeave 调用方式、各页 draft key 名（custstock / request / register）
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const src = p => { try { return fs.readFileSync(path.join(MP, p), 'utf8'); } catch (e) { return ''; } };
// 假 wx 本地存储：只给 draft.js 用
const store = {};
global.wx = { getStorageSync: k => (k in store ? store[k] : ''), setStorageSync: (k, v) => { store[k] = v; }, removeStorageSync: k => { delete store[k]; },
  getStorageInfoSync: () => ({ keys: Object.keys(store) }) };
let ME = null;
require('module').prototype.require = (orig => function (id) {
  if (/user\.js$/.test(id)) return { peekMe: () => ME, fetchMe: async () => ME };
  return orig.apply(this, arguments);
})(require('module').prototype.require);
const D = require(path.join(MP, 'utils/draft.js'));
const A = { _openid: 'o-gA', companyKey: '山西测试甲钢铁有限公司' }, B = { _openid: 'o-gB', companyKey: '山西测试乙路桥有限公司' }, A2 = { _openid: 'o-gA', companyKey: '山西测试乙路桥有限公司' };
(async () => {
  console.log('\n【d261】F4 草稿');

  console.log('\n隔离与清理（draft.js）');
  ME = A; D.save('plan', { cars: [1] });
  ME = B; ok(!D.load('plan'), '同一台手机换成 B：读不到 A 的草稿');
  ME = A2; ok(!D.load('plan'), '同一个微信换了公司（A2）：读不到原公司的草稿（key 带公司键）');
  ME = A; ok(D.load('plan') && D.load('plan').cars, 'A 回来：自己的草稿还在');
  D.purgeOthers(B); ME = A; ok(!D.load('plan'), '登录成 B 时 purgeOthers(B)：A 的草稿删了');
  ME = A; D.save('plan', { cars: [1] }); store['snap_myplan_x'] = 1; store['guestPlanSnap'] = 1;
  D.purgeOthers(null);
  ok(!Object.keys(store).some(k => /^draft_(?!owner)|^snap_|^guestPlanSnap$/.test(k)), '退出登录 purgeOthers(null)：草稿、客户页快照、老快照全清');
  // 切预览不串（审核 09-24）：运维自己视角存的草稿，切到客户预览读不到；切回还在（TODO：视角取法按代码，这里用 me.viewRole 模拟）
  const ADM = { _openid: 'o-adm', companyKey: '山西建投物资贸易有限公司', viewRole: 'admin' };
  ME = ADM; D.save('plan', { cars: ['adm'] });
  ME = Object.assign({}, ADM, { viewRole: 'guest' });
  ok(!D.load('plan'), '运维切到客户预览：看不到运维自己的提计划草稿（key 带当前视角）');
  ME = ADM; ok(D.load('plan') && D.load('plan').cars[0] === 'adm', '切回运维视角：自己的草稿还在');
  // 09-24 修草稿：上面切预览那条留下了运维的草稿，这里按「存之前 / 存之后」键数比，不再要求一个 draft_plan_ 都没有（原来因此误红）
  const nBefore = Object.keys(store).filter(k => /^draft_plan_/.test(k)).length;
  ME = null; D.save('plan', { cars: [1] }); ok(Object.keys(store).filter(k => /^draft_plan_/.test(k)).length === nBefore, '身份认不出：不存');

  console.log('\n接入面（规格 §2「接入的表单」）');
  for (const [pg, key] of [['plan', 'plan'], ['add', 'add'], ['custstock', 'custstock'], ['request', 'request'], ['register', 'register']]) {
    const js = src('pages/' + pg + '/index.js');
    ok(/draft\.(save|load)\(/.test(js) || /D\.(save|load)\(/.test(js), pg + ' 接了草稿（save / load）');
  }

  console.log('\n自动保存 / 恢复条 / 离开拦截');
  const pj = src('pages/plan/index.js');
  ok(/setTimeout\([^)]*saveDraft|debounce/.test(pj), '提计划：输入停 1 秒自动存（防抖）');
  ok(!/已恢复上次填的内容/.test(pj), '提计划：不再静默恢复 + toast（改恢复条，见 d247）');
  ok(/canLeave/.test(src('custom-tab-bar/index.js')), '切页签前问当前页 canLeave()（custom-tab-bar）');
  // 2026-09-24 代码：开关提醒写在共用的 utils/draftbar.js（edit 开、saved 关），提计划页接了它、且存完调 DB.saved——按「页 + 它接的共用件」一起看
  const pjx = pj + (/require\('\.\.\/\.\.\/utils\/draftbar\.js'\)/.test(pj) && /DB\.saved\(this\)/.test(pj) && /DB\.edit\(this\)/.test(pj) ? src('utils/draftbar.js') : '');
  ok(/enableAlertBeforeUnload/.test(pjx) && /disableAlertBeforeUnload/.test(pjx), '原生返回：有未存改动时开 enableAlertBeforeUnload、存好后关');

  // 2026-09-24 代码补（施工单「页-planexport」：补司机车牌那块接草稿，审核 09-24 定纳入）
  const px = src('pages/planexport/index.js'), pw = src('pages/planexport/index.wxml');
  ok(/draft\.save\('pickup'/.test(px) && /draft\.load\('pickup'\)/.test(px) && /onHide\(\) \{ this\.saveDraft\(\)/.test(px) && /_dirty\[kind \+ p\._id\] = true;[\s\S]{0,200}setTimeout\(this\.saveDraft\.bind\(this\), 1000\)/.test(px),
    'planexport 接了草稿：只存没保存的那几张卡的车辆格，改了停 1 秒存、切出去存');
  ok(/bindtap="draftClear"/.test(pw) && /bindtap="undoClear"/.test(pw) && /draftClear\(\) \{/.test(px) && /undoClear\(\) \{/.test(px) && /canLeave\(\) \{ this\.saveDraft\(\); return true; \}/.test(px),
    'planexport 恢复条 / 清掉 / 撤销；切页签先存草稿再走');
  // 其余几页也有恢复条（清掉 / 撤销两个按钮）
  ['pages/add/index.wxml', 'pages/custstock/index.wxml', 'pages/request/index.wxml', 'pages/register/index.wxml'].forEach(f => {
    const w = src(f); ok(/bindtap="draftClear"/.test(w) && /bindtap="undoClear"/.test(w) && /\{\{draftBar\}\}/.test(w), f.split('/')[1] + ' 有恢复条（清掉 / 撤销）');
  });

  console.log(bad ? '\n❌ d261 有 ' + bad + ' 处不对' : '\n✅ d261 全部通过');
  process.exit(bad ? 1 : 0);
})();
