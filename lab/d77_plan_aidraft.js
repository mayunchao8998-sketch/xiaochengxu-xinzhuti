// 演练七十七 · 2026-09-17：计划页读 AI 助手草稿（只预填、不提交、读一次就删、30 分钟有效）
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const W = globalThis.wx;
let store = {}, role = 'guest', aiOn = true, calls = [];
W.getStorageSync = k => (k === 'user_role' ? role : store[k] === undefined ? '' : store[k]);
W.setStorageSync = (k, v) => { store[k] = v; };
W.removeStorageSync = k => { delete store[k]; };
W.pageScrollTo = () => {};
W.cloud.callFunction = async ({ name, data }) => {
  if (name === 'ai' && data.action === 'aiConfig') return { result: { ok: true, data: { on: aiOn } } };
  return { result: { ok: false } };
};
const call = async (a) => { calls.push(a); return []; };
const DRAFT = { rows: [{ spec: 'Φ16×9000', pieces: 3, weight: 0 }, { spec: 'Φ18×12000', pieces: 0, weight: 10 }, { spec: '盘螺Φ8', weight: 5.5 }, { spec: '黄金', weight: 3 }],
  customerName: '山西超跃贸易有限公司', planDate: '2099-01-02', projectName: '太原二期', address: '山西省太原市小店区北营路 8 号', truckNo: '晋A12345', driver: '王师傅', driverPhone: '13800001111' };
// 2026-09-27 U3：计划页只收当前身份键（账号|公司|岗位|视角|单位|预览）带来的草稿
const meOf = () => ({ _openid: 'o_' + role, companyKey: 'CK1', role });
const keyOf = () => 'o_' + role + '|CK1|' + role + '|' + role + '||';
async function open(opts, box, owner) {
  store = {}; calls = [];
  if (box && typeof box === 'object') box = Object.assign({ owner: owner === undefined ? keyOf() : owner }, box);
  if (box !== undefined) store.aiPlanDraft = box;
  const pg = mkPage('pages/plan/index.js', { call, askNotice: async () => true, alert: () => {}, me: meOf() });
  pg.onLoad(opts || {}); pg.onShow();
  await sleep(80);
  return pg;
}
const noSubmit = () => !calls.some(a => /submitPlan|savePlan|createPlan|fillLock/.test(a));

(async () => {
  console.log('\n【d77】计划页读 AI 草稿');
  for (const r of ['guest', 'sales']) {
    role = r;
    const pg = await open({ ai: '1' }, { at: Date.now(), draft: DRAFT });
    const c = pg.data.cars[0] || {};
    const rows = c.rows || [];
    ok(pg.data.mode === 'single' && pg.data.cars.length === 1, r + '：进单车表单');
    ok(rows.length === 3 && rows[0].spec === 'Φ16×9000' && rows[0].pieces === 3 && rows[0].weight > 0 && rows[0].ok, r + '：Φ16×9000 3 件，吨数按件重算（' + rows[0].weight + ' 吨）');
    ok(rows[1].pieces > 0 && Math.abs(rows[1].weight - 10) < 3 && rows[1].ok, r + '：只给吨数的螺纹钢折成整捆（' + rows[1].pieces + ' 件 ' + rows[1].weight + ' 吨）');
    ok(rows[2].cat === '盘螺' && rows[2].pieces === 0 && rows[2].weight === 5.5 && rows[2].ok, r + '：盘螺按吨、不填件数');
    ok(!rows.some(x => /黄金/.test(x.spec)), r + '：非标准规格被丢掉');
    ok(c.prov === '晋' && c.plateBody === 'A12345' && c.driver === '王师傅' && c.driverPhone === '13800001111', r + '：车牌拆成省+号，司机电话带上');
    ok(pg.data.projectName === '太原二期' && pg.data.addrRegion[0] === '山西省' && /北营路/.test(pg.data.addrDetail) && pg.data.planDate === '2099-01-02', r + '：项目、地址、日期预填');
    ok(pg.data.isStaff === (r === 'sales') && pg.data.customerName === (r === 'sales' ? '山西超跃贸易有限公司' : ''), r + '：客户名只给业务经理预填（客户本人表单不填）');
    ok(store.aiPlanDraft === undefined, r + '：草稿读完就删');
    ok(noSubmit() && pg.data.submitting === false, r + '：没有自动提交');
  }
  role = 'guest';
  let pg = await open({}, { at: Date.now(), draft: DRAFT });
  ok(pg.data.mode === '' && store.aiPlanDraft !== undefined, '不带 ai=1 进来：不读草稿，表单和原来一样');
  pg = await open({ ai: '1' }, { at: Date.now() - 31 * 60000, draft: DRAFT });
  ok(pg.data.mode === '' && store.aiPlanDraft === undefined, '草稿超过 30 分钟：不预填，并删掉');
  pg = await open({ ai: '1' }, { at: Date.now() + 3600000, draft: DRAFT });
  ok(pg.data.mode === '', '草稿时间在未来（被篡改）：不预填');
  pg = await open({ ai: '1' }, undefined);
  ok(pg.data.mode === '' && pg.data.cars.length === 0, '没有草稿：和原来一样');
  pg = await open({ ai: '1' }, 'garbage');
  ok(pg.data.mode === '', '草稿是坏数据：和原来一样');
  aiOn = false;
  pg = await open({ ai: '1' }, { at: Date.now(), draft: DRAFT });
  ok(pg.data.mode === '' && store.aiPlanDraft === undefined, 'AI 关着：不预填，草稿也删掉');
  aiOn = true;
  pg = await open({ ai: '1' }, { at: Date.now(), draft: DRAFT });
  pg.onShow(); await sleep(50);
  ok(pg.data.cars[0].rows.length === 3, '再回到页面（onShow 第二次）：不重复预填、不清掉人改过的');
  pg = await open({ ai: '1' }, { at: Date.now(), draft: Object.assign({}, DRAFT, { rows: [{ spec: 'Φ25×12000', weight: 50 }], planDate: '2020-01-01', truckNo: '', driverPhone: 'x' }) });
  ok(/超过每车 40 吨/.test(pg.data.perr), '超 40 吨：给出提示，不替人拆车');
  // 2026-10-05 终版合并期望值改：wg ec1fca2d「10-04 用户定第 3 条：电话不卡格式，只把打码值清掉」——非打码的电话照预填（人自己改），打码值仍清掉
  ok(pg.data.planDate !== '2020-01-01' && pg.data.cars[0].plateBody === '' && pg.data.cars[0].driverPhone === 'x', '过去的日期、空车牌不预填；电话不卡格式照预填');
  pg = await open({ ai: '1' }, { at: Date.now(), draft: Object.assign({}, DRAFT, { driverPhone: '138****1111' }) });
  ok(pg.data.cars[0].driverPhone === '', '打码的电话不预填');
  pg = await open({ ai: '1' }, { at: Date.now(), draft: Object.assign({}, DRAFT, { rows: [] }) });
  ok(pg.data.mode === 'single' && pg.data.cars[0].rows.length === 1 && !pg.data.cars[0].rows[0].spec, '没认出规格：给一行空的让人填');
  // 2026-09-27 U3：别的身份存的、没带身份键的、身份键为空的草稿都不收
  for (const [ow, why] of [['o_sales|CK1|sales|sales||', '别的账号 / 岗位存'], ['o_guest|CK2|guest|guest||', '同账号换了公司存'], ['o_guest|CK1|guest|guest|U2|', '换了单位存'], ['o_guest|CK1|guest|guest||pv', '预览视角存'], [null, '没带身份键'], ['', '身份键为空']]) {
    pg = await open({ ai: '1' }, { at: Date.now(), draft: DRAFT }, ow);
    ok(pg.data.mode === '' && store.aiPlanDraft === undefined, 'U3 ' + why + '的草稿：不预填，并删掉');
  }
  // 读草稿时正在改别的计划（editPlanId 已有）→ 不覆盖
  store = { aiPlanDraft: { at: Date.now(), draft: DRAFT, owner: keyOf() } };
  pg = mkPage('pages/plan/index.js', { call, askNotice: async () => true, alert: () => {}, me: meOf() });
  pg.onLoad({ ai: '1' }); pg.data.editPlanId = 'p1'; pg.data.mode = 'single'; pg.data.cars = [{ rows: [] }];
  pg.onShow(); await sleep(80);
  ok(pg.data.cars[0].rows.length === 0, '正在改别的计划：不覆盖');

  console.log(bad === 0 ? '\n✅ d77 全部通过' : ('\n❌ d77 有 ' + bad + ' 处不对'));
  process.exit(bad === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
