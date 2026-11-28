// d61 · 车辆照片谁能传（马超 2026-09-13：「入库照片无法上传」——他切成物采视角，点「＋」没反应）
// 归位：出库/直发＝库管或业务经理；入库＝库管或物采（「闻喜库只管出库，入库物采和库管」）。
const path = require('path'), fs = require('fs');
console.log('读的根路径：' + path.join(__dirname, '..'));
const sdk = require('wx-server-sdk');
const S = sdk.__STORE;
const { load } = require('./load');
const apiFn = load('cloudfunctions/api/index.js');

['users', 'orders', 'plans', 'prices', 'requests', 'counters'].forEach(k => { if (!Array.isArray(S[k])) S[k] = []; });
let FAIL = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) FAIL++; };

['keeper', 'purchase', 'sales', 'boss', 'admin'].forEach(r =>
  S.users.push({ _id: 'u-' + r, _openid: 'o-' + r, name: r, role: r, status: 'active' }));
S.orders.push(
  { _id: 'I1', mode: 'in', voided: false, date: '2026-09-12', code: 'RK-202609-021',
    party: '山西建龙实业', truck: '晋M02327D', totalWeight: 36.358, carMedia: {},
    items: [{ spec: 'Φ12×9000', weight: 36.358, pieces: 14 }] },
  { _id: 'O1', mode: 'out', voided: false, date: '2026-09-10', code: 'SJTH-202609-022', salesOpenid: 'o-sales',  // 2026-09-23 待办 0.3：只按账号认单（0.9）
    party: '超跃', truck: '晋L1', totalWeight: 30, carMedia: {},
    items: [{ spec: 'Φ12×9000', weight: 30, salePrice: 3200 }] }
);
const as = r => sdk.__setOpenid('o-' + r);
S.__env = 'cloud-test';
const put = (id, truck, file = 'cloud://cloud-test.bucket/carphoto/head.jpg', raw) => apiFn.main(Object.assign({ action: 'carMedia', id: id, op: 'set', truck: truck,
  field: 'head', files: [file] }, raw ? { _rawFiles: true } : {}));

(async () => {
  console.log('\n【d61】车辆照片谁能传');

  console.log('\n══ ① 入库单：库管、物采能传；业务经理不能 ══');
  for (const r of ['keeper', 'purchase', 'admin']) {
    as(r); const res = await put('I1', '晋M02327D');
    ok(res.ok, r.padEnd(9) + ' 能传入库照片' + (res.ok ? '' : '：' + res.msg));
  }
  as('sales'); let res = await put('I1', '晋M02327D');
  ok(!res.ok && /库管或物采|无权限或不存在/.test(res.msg || ''), '业务经理传入库照片被拒（09-26 58j 起和不存在同一句）：' + res.msg);

  console.log('\n══ ② 出库单：库管、业务经理能传；物采不能 ══');
  for (const r of ['keeper', 'sales', 'admin']) {
    as(r); res = await put('O1', '晋L1');
    ok(res.ok, r.padEnd(9) + ' 能传出库照片' + (res.ok ? '' : '：' + res.msg));
  }
  as('purchase'); res = await put('O1', '晋L1');
  ok(!res.ok && /库管或业务经理|无权限或不存在/.test(res.msg || ''), '物采传出库照片被拒（09-26 58j 起和不存在同一句）：' + res.msg);

  console.log('\n══ ③ 领导不录数据 ══');
  as('boss'); res = await put('I1', '晋M02327D');
  ok(!res.ok, '领导被拒：' + res.msg);

  console.log('\n══ ④ 真的写进单据了 ══');
  const o = S.orders.find(x => x._id === 'I1');
  ok(!!(o.carMedia && o.carMedia['晋M02327D'] && o.carMedia['晋M02327D'].head), '入库单车头照落库');
  as('keeper');
  for (const file of ['cloud://foreign-env.bucket/carphoto/head.jpg', 'cloud://cloud-test.bucket/payproof/other.jpg']) {
    const denied = await put('I1', '晋M02327D', file, true);
    ok(!denied.ok, '外环境或非照片目录被拒，不因岗位有权限放行');
  }

  console.log('\n══ ⑤ 详情页按单据类型算这个开关 ══');
  const src = fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'pages', 'detail', 'index.js'), 'utf8');
  ok(/canCarMedia: hands && \(d\.mode === 'in'/.test(src), '详情页按 mode 重算 canCarMedia（且只对自己能动的单）');
  ok(/isPurchase\(getRole\(\)\)/.test(src), '入库单算上物采');
  ok(/入库照片由库管或物采传/.test(src), '不能传时给提示，不是干点没反应');

  console.log(FAIL ? `\nd61 不通过：${FAIL} 项` : '\nd61 通过');
  process.exit(FAIL ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
