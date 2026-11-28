// d105 · 复现 JH-202609-003 上传出库单失败（2026-09-19 用户实机，一笔卡住全角色待办）
// 形态照用户截图逐条造：单车、待传出库单(exported, 无 warehouseBill)、三行合计 37.439，
// shipDate 空、上传车牌是 OCR 读错的非法串「晋65338 8」、billNo 误印成 -002。
// 目的：把 actUploadWarehouseBill 的真实异常原样打出来——兜底 catch 里有 console.error，跑起来就看得到。
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const call = async (who, ev) => { as(who); return await api.main(ev); };
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

S.users = [
  { _id: 'u-k', _openid: 'o-k', name: '张库管', role: 'keeper', status: 'active' },
  { _id: 'u-s', _openid: 'o-s', name: '李杰',   role: 'sales',  status: 'active' }
];

// 三行，合计 37.439（照截图）。单车单：截图车牌栏是占位、没真车牌 → 单据 truck 先按「空」造，
// 另用一组对照把单头 truck 设成合法车牌，两种都试。
const ITEMS = [
  { spec: 'Φ16×12000', pieces: 0, weight: 24.650, salePrice: 3200, saleAmount: 78880 },
  { spec: 'Φ28×9000',  pieces: 0, weight: 2.565,  salePrice: 3200, saleAmount: 8208 },
  { spec: 'Φ20×9000',  pieces: 0, weight: 10.224, salePrice: 3200, saleAmount: 32716.8 }
];
function mkOrder(over) {
  return Object.assign({
    _id: 'oJH3', _openid: 'o-s', code: 'SJTH-202609-003', mode: 'out', channel: 'external',
    party: '山西立昂钢铁有限公司', date: '2026-09-04', voided: false, exported: true,
    wbRequired: true, settleStatus: 'none', saleSettleStatus: 'none', logs: [],
    items: JSON.parse(JSON.stringify(ITEMS)), totalWeight: 37.439, totalPieces: 0, totalSale: 119804.8
  }, over || {});
}
// 上传事件：照截图——shipDate 空、车牌是非法 OCR 串、billNo 误印 -002、三行实发原样
function mkUpload(over) {
  return Object.assign({
    action: 'uploadWarehouseBill', id: 'oJH3',
    files: ['cloud://x/jh3.jpg'],
    billNo: 'SJTH-202609-002',
    shipDate: '',
    truck: '晋65338 8',
    rows: [
      { spec: 'Φ16×12000', weight: 24.650, pieces: 0 },
      { spec: 'Φ28×9000',  weight: 2.565,  pieces: 0 },
      { spec: 'Φ20×9000',  weight: 10.224, pieces: 0 }
    ]
  }, over || {});
}

async function trial(name, orderOver, upOver) {
  S.orders = [mkOrder(orderOver)];
  console.log('\n—— ' + name + ' ——');
  let r;
  try {
    r = await call('o-k', mkUpload(upOver));
  } catch (e) {
    console.log('  ‼️ 抛到 main 外（未被兜底 catch 住）：', e && (e.stack || e.message || e));
    bad++;
    return;
  }
  console.log('  返回：ok=' + r.ok + '  msg=' + JSON.stringify(r.msg));
  if (!r.ok) console.log('     data=' + JSON.stringify(r.data));
}

(async () => {
  console.log('【d105】复现 JH-202609-003 上传失败');

  // 单头 truck 空（截图里车牌栏是占位，从没选过）
  await trial('A · 单头无车牌 + 未结算(全量回写)', { truck: '', saleSettleStatus: 'none' });
  await trial('B · 单头无车牌 + 已结算(archiveOnly)', { truck: '', saleSettleStatus: 'settled' });
  // 单头有合法车牌（万一订单建单时落了车牌）
  await trial('C · 单头合法车牌 + 未结算', { truck: '晋L65338', saleSettleStatus: 'none' });
  await trial('D · 单头合法车牌 + 已结算', { truck: '晋L65338', saleSettleStatus: 'settled' });

  // 边界值逐个单独试（在 C 基础上，只改一个变量）
  console.log('\n===== 边界值逐个隔离（单头合法车牌、未结算为基线）=====');
  await trial('E · 只改：车牌合法', { truck: '晋L65338' }, { truck: '晋L65338' });
  await trial('F · 只改：shipDate 有值', { truck: '晋L65338' }, { shipDate: '2026-09-05' });
  await trial('G · 只改：billNo 对上 -003', { truck: '晋L65338' }, { billNo: 'SJTH-202609-003' });
  await trial('H · 全部合法（车牌+日期+单号都对）', { truck: '晋L65338' },
    { truck: '晋L65338', shipDate: '2026-09-05', billNo: 'SJTH-202609-003' });

  console.log(bad ? '\nA-H：有 ' + bad + ' 例异常（见上）' : '\nA-H：全部走通，纯逻辑未复现异常——说明真机异常在 DB/事务层（桩不建模），兜底必须能诊断。');

  // ===== 验兜底可诊断：强制事务层抛不同错误，看是否被分类 + 原样带回前端（不再只有"请重试"）=====
  console.log('\n===== 兜底诊断化验证（强制事务层抛错）=====');
  const sdk = require('wx-server-sdk');
  const db = sdk.database();
  const origRT = db.runTransaction.bind(db);
  async function forceErr(name, rejectVal, wantKind) {
    S.orders = [mkOrder({ truck: '晋L65338' })];
    db.runTransaction = function () { return Promise.reject(rejectVal); };
    // 2026-09-25 审核 5br 58f ③：带编号的写动作出意外一律回结果未明（不分类）——分类器只管不带编号的请求，这里按不带编号的旧前端调（闻喜库 / 库房上传是现场事实类，旧前端照常放行）
    const r = await call('o-k', mkUpload({ truck: '晋L65338', _fv: undefined }));
    S.orders = [mkOrder({ truck: '晋L65338' })];
    const rk = await call('o-k', mkUpload({ truck: '晋L65338' }));
    db.runTransaction = origRT;
    ok(!rk.ok && rk.unknown && rk.msg === '还没确认是否提交上', name + '：带编号的同一种意外 → 结果未明，不带内部错误串（58f）');
    const hitKind = !r.ok && r.msg.indexOf(wantKind) >= 0;
    const carriesRaw = !r.ok && /发管理员/.test(r.msg);
    ok(hitKind, name + '：分类为「' + wantKind + '」　得 ' + JSON.stringify(r.msg));
    ok(carriesRaw, name + '：原样带回真实错误串（可截图给管理员）');
  }
  await forceErr('体积超限', { errMsg: 'update:fail document size exceeds limit' }, '数据体积超限');
  await forceErr('并发冲突', { errMsg: 'transaction conflict, please retry' }, '并发冲突');
  await forceErr('字段异常', { errMsg: 'invalid parameter: undefined value in doc' }, '数据字段异常');
  await forceErr('网络超时', new Error('request timeout'), '网络超时');
  await forceErr('未知错误', new Error('something weird'), '未知错误');
  // 校验 _fail 仍原样透出（不被分类器套壳）
  S.orders = [mkOrder({ truck: '晋L65338' })];
  db.runTransaction = function () { return Promise.reject({ _fail: '该单据已作废' }); };
  let rf = await call('o-k', mkUpload({ truck: '晋L65338' }));
  db.runTransaction = origRT;
  ok(!rf.ok && rf.msg === '该单据已作废', '_fail 校验错误仍原样透出，不被兜底分类器套壳　得 ' + JSON.stringify(rf.msg));

  console.log(bad ? '\nd105 不通过：' + bad + ' 项' : '\nd105 通过（诊断化兜底就位；纯逻辑对该单形态无异常）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('drv 崩了', e); process.exit(1); });
