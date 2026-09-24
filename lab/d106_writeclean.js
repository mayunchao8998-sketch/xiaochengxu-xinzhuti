// d106 · 写库前统一净化 + 桩与真机对齐（2026-09-19，JH-202609-003 的根治）
// 两件事：
//  ① 桩对齐：云库不接受文档含 undefined 字段，桩的 add/update/set 现在也照抛（原来 JSON.clone 悄悄丢掉）；
//  ② 全局净化：api 的 db 被包了一层，任何 add/update/set 之前把 data 里的 undefined 递归剔掉——
//     所以哪怕 order 里带着老的脏字段（bills/logs），上传也不再抛，字段被净化后正常写入。
//  ③ 命令 / serverDate / Date 不能被净化误伤。
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const sdk = require('wx-server-sdk');
const _ = sdk.database().command;
const rawdb = sdk.database();          // 未包装的桩 db，直接写用来验"桩会拒 undefined"
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const threw = async (fn) => { try { await fn(); return false; } catch (e) { return true; } };

S.users = [
  { _id: 'u-k', _openid: 'o-k', name: '张库管', role: 'keeper', status: 'active' },
  { _id: 'u-s', _openid: 'o-s', name: '李杰',   role: 'sales',  status: 'active' }
];

(async () => {
  console.log('【d106】写库前统一净化 + 桩对齐');

  console.log('\n① 桩对齐：直接写 undefined 会被拒（跟真机一致）');
  S.probe = [];
  ok(await threw(() => rawdb.collection('probe').add({ data: { a: 1, bad: undefined } })),
     'add 含 undefined → 抛（原来会被 JSON.clone 悄悄吞掉）');
  ok(await threw(() => rawdb.collection('probe').add({ data: { nest: { deep: undefined } } })),
     'add 深层 undefined → 抛');
  S.probe = [{ _id: 'p1', v: 0 }];
  ok(await threw(() => rawdb.collection('probe').doc('p1').update({ data: { v: undefined } })),
     'update 含 undefined → 抛');
  // 干净写照常过
  ok(!(await threw(() => rawdb.collection('probe').doc('p1').update({ data: { v: 9 } }))),
     '干净 update 正常');
  // 命令 / serverDate / Date 不被误伤
  ok(!(await threw(() => rawdb.collection('probe').doc('p1').update({ data: { v: _.inc(1), t: rawdb.serverDate(), d: new Date() } }))),
     '命令 inc / serverDate / Date 照常写、不被当 undefined 拒');

  console.log('\n② 全局净化端到端：order 带脏字段，上传出库单不再抛');
  // 造一张"待传出库单"的单，且 warehouseBills 里塞一条带 undefined 的老脏数据
  S.orders = [{
    _id: 'oDirty', _openid: 'o-s', code: 'SJTH-202609-003', mode: 'out', channel: 'external',
    party: '山西立昂钢铁有限公司', date: '2026-09-04', voided: false, exported: true,
    wbRequired: true, settleStatus: 'none', saleSettleStatus: 'none',
    truck: '晋L65338',
    // 脏：老流程/失败残留，含 undefined 字段——真机原样 concat 回去会整条 update 被拒
    warehouseBills: [{ truck: undefined, billNo: 'X', junk: undefined, at: new Date('2026-09-01') }],
    logs: [{ t: new Date('2026-09-01'), by: '旧', act: '旧', note: undefined }],
    items: [
      { spec: 'Φ16×12000', pieces: 0, weight: 24.650, salePrice: 3200, saleAmount: 78880, extra: undefined },
      { spec: 'Φ28×9000',  pieces: 0, weight: 2.565,  salePrice: 3200, saleAmount: 8208 },
      { spec: 'Φ20×9000',  pieces: 0, weight: 10.224, salePrice: 3200, saleAmount: 32716.8 }
    ],
    totalWeight: 37.439, totalPieces: 0, totalSale: 119804.8
  }];
  as('o-k');
  let r = await api.main({ action: 'uploadWarehouseBill', id: 'oDirty',
    files: ['cloud://x/jh3.jpg'], billNo: 'SJTH-202609-003', shipDate: '2026-09-05', truck: '晋L65338',
    rows: [
      { spec: 'Φ16×12000', weight: 24.650, pieces: 0 },
      { spec: 'Φ28×9000',  weight: 2.565,  pieces: 0 },
      { spec: 'Φ20×9000',  weight: 10.224, pieces: 0 }
    ] });
  ok(r.ok, '带脏字段的单上传成功（净化兜住，不再掉兜底）　' + (r.ok ? '' : r.msg));
  // 落库后不应再有 undefined（净化生效）——扫一遍存下来的这条
  const saved = S.orders.find(o => o._id === 'oDirty');
  const hasUndef = (function scan(v){
    if (v === undefined) return true;
    if (v && typeof v === 'object' && !(v instanceof Date)) return Object.keys(v).some(k => scan(v[k]));
    return false;
  })(saved);
  ok(!hasUndef, '落库后的这条 order 里已无 undefined 字段');

  console.log(bad ? '\nd106 不通过：' + bad + ' 项' : '\nd106 通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('drv 崩了', e); process.exit(1); });
