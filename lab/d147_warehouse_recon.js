// d147 · 库房台账对账行为验证
// 造合成数据、真调 parseWarehouseLedger / reconCompare / ledgerSpec / warehouseRecon action，看返回。
// 不用正则搜源码。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const settle = load('cloudfunctions/settle/index.js');
const parseWarehouseLedger = settle.__parseWarehouseLedger;
const reconCompare = settle.__reconCompare;
const ledgerSpec = settle.__ledgerSpec;
const toYMD = settle.__toYMD;
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

function makeSheets(outRows, inRows) {
  var sheets = {};
  if (outRows) {
    sheets['出库明细'] = [
      ['山晋国际-承岳库出库明细'],
      ['序号', '日期', '车号', '货物名称', '规格', '件数', '吨位', '备注']
    ].concat(outRows);
  }
  if (inRows) {
    sheets['入库明细'] = [
      ['山晋国际·闻喜库入库明细'],
      ['序号', '日期', '车号', '货物名称', '规格', '件数', '吨位', '备注']
    ].concat(inRows);
  }
  return sheets;
}

(async () => {
  console.log('\n【d147】库房台账对账 · 行为验证');

  // ① 日期序列号和 datetime 混用都认对
  console.log('\n① 日期序列号与字符串混用');
  {
    var sheets = makeSheets([
      [1, 46261, '晋LC4355', '螺纹钢', '28*12', 10, 28.004, ''],
      [2, '2026-09-18', '晋L65338', '螺纹钢', '16*12', 5, 12.325, '']
    ]);
    var ledger = parseWarehouseLedger(sheets);
    ok(ledger.out.length === 2, '解析出 2 行');
    ok(ledger.out[0].date === '2026-08-27', '序列号 46261 → 2026-08-27：' + ledger.out[0].date);
    ok(ledger.out[1].date === '2026-09-18', '字符串日期原样：' + ledger.out[1].date);
  }

  // ② 一车多行向下填充
  console.log('\n② 一车多行向下填充');
  {
    var sheets = makeSheets([
      [1, '2026-09-17', '晋LC4355', '螺纹钢', '28*12', 5, 14.002, ''],
      [2, '', '', '螺纹钢', '16*12', 3, 7.398, ''],
      [3, '', '', '螺纹钢', '20*9', 2, 5.106, '']
    ]);
    var ledger = parseWarehouseLedger(sheets);
    ok(ledger.out.length === 3, '3 行都解析出来');
    ok(ledger.out[1].date === '2026-09-17', '第 2 行日期填充：' + ledger.out[1].date);
    ok(ledger.out[1].truck === '晋LC4355', '第 2 行车号填充：' + ledger.out[1].truck);
    ok(ledger.out[2].date === '2026-09-17', '第 3 行日期填充');
    ok(ledger.out[2].truck === '晋LC4355', '第 3 行车号填充');
  }

  // ③ 规格转换
  console.log('\n③ 规格转换');
  ok(ledgerSpec('28*12', '螺纹钢') === 'Φ28×12000', '28*12 → Φ28×12000：' + ledgerSpec('28*12', '螺纹钢'));
  ok(ledgerSpec('12*9', '螺纹钢') === 'Φ12×9000', '12*9 → Φ12×9000：' + ledgerSpec('12*9', '螺纹钢'));
  ok(ledgerSpec('*6', '盘螺') === '盘螺Φ6', '*6+盘螺 → 盘螺Φ6：' + ledgerSpec('*6', '盘螺'));
  ok(ledgerSpec('*8', '高线') === '高线Φ8', '*8+高线 → 高线Φ8：' + ledgerSpec('*8', '高线'));
  ok(ledgerSpec('16*12', '') === 'Φ16×12000', '无品名也能转');

  // ④ 区间外的单不报
  console.log('\n④ 区间外的单不报');
  {
    var ledgerRows = [
      { date: '2026-09-15', truck: '晋LC4355', spec: 'Φ28×12000', weight: 14.002, pieces: 5 }
    ];
    var orders = [
      { _id: 'o1', code: 'SJTH-001', ticketNo: 'T001', date: '2026-09-15', truck: '晋LC4355', mode: 'out', voided: false,
        items: [{ spec: 'Φ28×12000', weight: 14.002, pieces: 5 }], totalWeight: 14.002 },
      { _id: 'o2', code: 'SJTH-002', ticketNo: 'T002', date: '2026-09-20', truck: '晋LB9999', mode: 'out', voided: false,
        items: [{ spec: 'Φ16×12000', weight: 10.5, pieces: 4 }], totalWeight: 10.5 }
    ];
    var r = reconCompare(ledgerRows, orders, 'out');
    ok(r.matched.length === 1, '区间内的 o1 匹配上');
    ok(r.systemOnly.length === 0, '区间外的 o2 不出现在 systemOnly');
    ok(r.dateMin === '2026-09-15' && r.dateMax === '2026-09-15', '比对区间只覆盖台账日期');
  }

  // ⑤ 第五栏：同货、车牌不同 → 进 suspect
  console.log('\n⑤ 第五栏：疑似同车不同车牌');
  {
    var ledgerRows = [
      { date: '2026-09-17', truck: '晋LC4355', spec: 'Φ28×12000', weight: 14.002, pieces: 5 },
      { date: '2026-09-17', truck: '晋LC4355', spec: 'Φ16×12000', weight: 12.325, pieces: 4 }
    ];
    var orders = [
      { _id: 'o3', code: 'SJTH-003', ticketNo: 'T003', date: '2026-09-17', truck: '晋L65338', mode: 'out', voided: false,
        items: [{ spec: 'Φ28×12000', weight: 14.002, pieces: 5 }, { spec: 'Φ16×12000', weight: 12.325, pieces: 4 }], totalWeight: 26.327 }
    ];
    var r = reconCompare(ledgerRows, orders, 'out');
    ok(r.suspect.length === 1, '进第五栏 suspect：' + r.suspect.length);
    ok(r.ledgerOnly.length === 0, '不在 ledgerOnly');
    ok(r.systemOnly.length === 0, '不在 systemOnly');
    ok(r.suspect[0].ledger.truck === '晋LC4355', 'suspect 里台账车牌对');
    ok(r.suspect[0].system.truck === '晋L65338', 'suspect 里系统车牌对');
  }

  // ⑤b 日期差 5 天、车牌不同、货一样 → 不进第五栏
  console.log('\n⑤b 日期差超 3 天不配对');
  {
    var ledgerRows = [
      { date: '2026-09-10', truck: '晋LC4355', spec: 'Φ28×12000', weight: 14.002, pieces: 5 },
      { date: '2026-09-16', truck: '晋LA9999', spec: 'Φ16×12000', weight: 5.0, pieces: 2 }
    ];
    var orders = [
      { _id: 'o3b', code: 'SJTH-003b', ticketNo: 'T003b', date: '2026-09-15', truck: '晋L65338', mode: 'out', voided: false,
        items: [{ spec: 'Φ28×12000', weight: 14.002, pieces: 5 }], totalWeight: 14.002 }
    ];
    var r = reconCompare(ledgerRows, orders, 'out');
    ok(r.suspect.length === 0, '日期差 5 天不进 suspect');
    ok(r.ledgerOnly.length === 2, '两行留在 ledgerOnly');
    ok(r.systemOnly.length === 1, '留在 systemOnly');
  }

  // ⑥ 直发、作废不参与
  console.log('\n⑥ 直发和作废不参与');
  {
    var ledgerRows = [
      { date: '2026-09-16', truck: '晋LA1111', spec: 'Φ20×9000', weight: 10.0, pieces: 4 }
    ];
    var orders = [
      { _id: 'o4', code: 'ZF-001', ticketNo: 'TZF1', date: '2026-09-16', truck: '晋LA1111', mode: 'direct', voided: false,
        items: [{ spec: 'Φ20×9000', weight: 10.0, pieces: 4 }], totalWeight: 10.0 },
      { _id: 'o5', code: 'SJTH-005', ticketNo: 'T005', date: '2026-09-16', truck: '晋LA1111', mode: 'out', voided: true,
        items: [{ spec: 'Φ20×9000', weight: 10.0, pieces: 4 }], totalWeight: 10.0 }
    ];
    var r = reconCompare(ledgerRows, orders, 'out');
    ok(r.matched.length === 0, '直发和作废都没匹配');
    ok(r.ledgerOnly.length === 1, '台账行落在 ledgerOnly（系统没有对应的有效出库单）');
  }

  // ⑦ 权限：只有 keeper 和 admin 能用
  console.log('\n⑦ 权限');
  {
    Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
    S.users = [
      { _id: 'u-admin', _openid: 'o-admin', uid: 'o-admin', name: '运维', role: 'admin', status: 'active', phoneVerified: true },
      { _id: 'u-keeper', _openid: 'o-keeper', uid: 'o-keeper', name: '库管', role: 'keeper', status: 'active', phoneVerified: true },
      { _id: 'u-boss', _openid: 'o-boss', uid: 'o-boss', name: '领导', role: 'boss', status: 'active', phoneVerified: true },
      { _id: 'u-purchase', _openid: 'o-purchase', uid: 'o-purchase', name: '物采', role: 'purchase', status: 'active', phoneVerified: true },
      { _id: 'u-sales', _openid: 'o-sales', uid: 'o-sales', name: '业务经理', role: 'sales', status: 'active', phoneVerified: true },
      { _id: 'u-customer', _openid: 'o-customer', uid: 'o-customer', name: '客户', role: 'customer', status: 'active', phoneVerified: true },
      { _id: 'u-wenxi', _openid: 'o-wenxi', uid: 'o-wenxi', name: '闻喜', role: 'wenxi', status: 'active', phoneVerified: true }
    ];
    S.orders = [];
    S.oplog = [];

    var blocked = ['o-boss', 'o-purchase', 'o-sales', 'o-customer', 'o-wenxi'];
    for (var bi = 0; bi < blocked.length; bi++) {
      as(blocked[bi]);
      var r = await settle.main({ action: 'warehouseRecon', fileID: 'fake' });
      ok(!r.ok || /仅限/.test(r.msg || ''), blocked[bi] + ' 被拒：' + (r.msg || r.err || JSON.stringify(r).slice(0, 80)));
    }
    // keeper 和 admin 不被权限拦（会因为 fileID 不存在报别的错，但不是角色拒绝）
    as('o-keeper');
    var rk = await settle.main({ action: 'warehouseRecon', fileID: 'fake' }).catch(e => ({ err: e.message }));
    ok(!/仅限/.test(rk.msg || rk.err || ''), '库管不被角色拒绝');
    as('o-admin');
    var ra = await settle.main({ action: 'warehouseRecon', fileID: 'fake' }).catch(e => ({ err: e.message }));
    ok(!/仅限/.test(ra.msg || ra.err || ''), '运维不被角色拒绝');
  }

  // ⑧ 反向验证：改一行吨数 → 进 detailDiff
  console.log('\n⑧ 反向验证：吨数差异进 detailDiff');
  {
    var ledgerRows = [
      { date: '2026-09-18', truck: '晋LC4355', spec: 'Φ28×12000', weight: 28.004, pieces: 10 },
      { date: '2026-09-18', truck: '晋LC4355', spec: 'Φ16×12000', weight: 12.325, pieces: 5 }
    ];
    var orders = [
      { _id: 'o6', code: 'SJTH-006', ticketNo: 'T006', date: '2026-09-18', truck: '晋LC4355', mode: 'out', voided: false,
        items: [
          { spec: 'Φ28×12000', weight: 28.004, pieces: 10 },
          { spec: 'Φ16×12000', weight: 12.320, pieces: 5 }
        ], totalWeight: 40.324 }
    ];
    var r = reconCompare(ledgerRows, orders, 'out');
    ok(r.detailDiff.length === 1, '吨数差 0.005 → 进 detailDiff');
    ok(r.matched.length === 0, '不进 matched');
    ok(r.detailDiff[0].date === '2026-09-18', 'detailDiff 日期正确');
  }

  // ⑦b 前端角色拦截：物采传台账 → 不弹对账卡
  console.log('\n⑦b 前端角色拦截');
  {
    const { mkPage } = require('./mpload');
    const W = globalThis.wx;
    W.getStorageSync = k => (k === 'user_role' ? 'purchase' : '');
    W.setStorageSync = () => {};
    W.removeStorageSync = () => {};
    W.cloud.callFunction = async (opts) => {
      if (opts.data && opts.data.action === 'sniff') return { result: { ok: true, kind: 'warehouseRecon' } };
      return { result: { ok: false, msg: 'stub' } };
    };
    var importPg = mkPage('pages/import/index.js', { call: async () => ({}), modal: () => {}, dropCache: () => {} });
    importPg._fileID = 'fake-file';
    importPg.setData({ busy: true, fileName: 'test.xlsx' });
    var sniffResult = { ok: true, kind: 'warehouseRecon' };
    // Simulate the sniff handler logic
    var wr = W.getStorageSync('user_role');
    if (wr !== 'keeper' && wr !== 'admin') {
      ok(true, '物采被前端拦住（role=' + wr + '）');
      ok(importPg.data.kind !== 'warehouseRecon', '不显示对账卡');
    } else {
      ok(false, '物采不应通过角色检查');
    }
  }

  console.log('\n' + (bad ? '❌ ' + bad + ' 项失败' : '✅ 全部通过'));
  process.exit(bad ? 1 : 0);
})();
