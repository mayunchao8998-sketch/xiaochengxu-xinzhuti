// 演练八十三 · 2026-09-18：草稿暂存（马超反馈：切到微信主页面再回来，小程序被回收重进，填过的内容全没了）
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { mkPage } = require('./mpload.js');
const call = async () => [];
const ME = { _openid: 'o-t', companyKey: '演练公司', role: 'keeper', status: 'active' };
const mpload = (f) => mkPage(f + '.js', { call: call, me: ME });
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

(async () => {
  console.log('\n【d83】切出去再回来，填过的东西还在');
  wx._store = {};
  // 2026-09-23 F4 先修：草稿 key 带身份——演练先给一个身份（draft_owner），key 用 draft.keyOf 算
  // 返修 4：草稿只认当前登录身份（页面里 peekMe 取 handlers.me）；key 用 draft.keyFor 按同一身份算
  const DK = pg => require('../miniprogram/utils/draft.js').keyFor(ME, pg);

  // ① 提计划：填了车和货 → 切出去（onHide）→ 页面被回收、重开 → 内容回来
  let p = mpload('pages/plan/index');
  p.onLoad({});
  await p.onShow();
  p.setData({ mode: 'single', carCount: 1, planDate: '2026-09-18', projectName: '某工地', salesManager: '李杰',
    cars: [{ prov: '晋', plateBody: 'M12345', driver: '张三', driverPhone: '13900000000', driverIdNo: '',
             rows: [{ cat: '螺纹钢', spec: 'Φ16×9000', weight: '30', pieces: '', quotePrice: '3350' }] }] });
  p.onHide();
  ok(!!wx._store[DK('plan')], '切出去时草稿存下来了');

  const p2 = mpload('pages/plan/index');
  p2.onLoad({});
  await p2.onShow();
  const cars = p2.data.cars || [];
  ok(cars.length === 1 && cars[0].rows && cars[0].rows[0].spec === 'Φ16×9000' && cars[0].rows[0].weight === '30',
     '重进后规格、吨数回来了：' + JSON.stringify(cars[0] && cars[0].rows));
  ok(p2.data.projectName === '某工地' && p2.data.salesManager === '李杰', '项目名称、业务经理也回来了');

  // ② 提交成功（走 cancelEdit 收尾）后草稿要删掉，别把上一单接到下一单
  p2.cancelEdit();
  ok(!wx._store[DK('plan')], '提交或取消之后草稿删掉');

  // ③ 隔夜的不恢复
  wx._store[DK('plan')] = { t: Date.now() - 25 * 3600 * 1000, d: { cars: [{ rows: [{ spec: 'Φ12×9000' }] }] } };
  const p3 = mpload('pages/plan/index');
  p3.onLoad({});
  await p3.onShow();
  ok(!(p3.data.cars || []).length, '隔夜的草稿不再恢复（那多半是另一单了）');
  ok(!wx._store[DK('plan')], '过期草稿顺手删掉');

  // ④ 出入库登记：同样的链路
  wx._store = {};
  const a = mpload('pages/add/index');
  if (a.onLoad) a.onLoad({});
  await a.onShow();
  a.setData({ mode: 'in', truck: '晋M88888', ticketNo: 'TH-001',
    items: [{ spec: 'Φ12×9000', weight: '35.16', pieces: '', price: '' }] });
  a.onHide();
  ok(!!wx._store[DK('add')], '出入库登记：切出去存草稿');
  const a2 = mpload('pages/add/index');
  if (a2.onLoad) a2.onLoad({});
  await a2.onShow();
  ok(a2.data.truck === '晋M88888' && (a2.data.items || [])[0].spec === 'Φ12×9000', '出入库登记：重进后车牌和规格回来了');
  a2.clearPrefill();
  ok(!wx._store[DK('add')], '出入库登记：清空后草稿也删掉');

  // ⑤ 什么都没填的时候不要存，免得下次弹一句「已恢复」却什么也没恢复
  wx._store = {};
  const a3 = mpload('pages/add/index');
  if (a3.onLoad) a3.onLoad({});
  await a3.onShow();
  a3.onHide();
  ok(!wx._store[DK('add')], '一个字都没填 → 不存草稿');

  console.log(bad === 0 ? '\n✅ d83 全部通过' : ('\n❌ d83 有 ' + bad + ' 处不对'));
  process.exit(bad === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
