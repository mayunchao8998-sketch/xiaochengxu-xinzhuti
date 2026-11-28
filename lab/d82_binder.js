// 演练八十二 · 2026-09-18：月末装订清单（马超：单位要求每个自然月装订一本盖章的出库单、提货单）
const fs = require('fs'), path = require('path');
const { load, S, as } = require('./load');
const exp = load('cloudfunctions/export/index.js');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const { binderRows, sheetBinder } = exp._t;

function order(o) {
  return Object.assign({ mode: 'out', voided: false, items: [], party: '某公司' }, o);
}

(async () => {
  console.log('\n【d82】月末装订清单');

  // ① 只收本月的出库单，按日期排序，序号即装订顺序
  const orders = [
    order({ _id: 'a', code: 'SJTH-202609-002', date: '2026-09-08', truck: '晋M2', items: [{ spec: 'Φ12×9000', weight: 20, truck: '晋M2' }],
            wenxiBills: [{ truck: '晋M2', bill: ['b'], stamp: ['s'], head: ['h'], tail: ['t'] }], wbConfirmed: true }),
    order({ _id: 'b', code: 'SJTH-202609-001', date: '2026-09-03', truck: '晋M1', items: [{ spec: 'Φ16×9000', weight: 30, truck: '晋M1' }],
            warehouseBills: [{ truck: '晋M1', files: ['f1', 'f2'], at: 1 }] }),
    order({ _id: 'c', code: 'SJTH-202609-003', date: '2026-09-20', truck: '晋M3', items: [{ spec: 'Φ25×9000', weight: 35, truck: '晋M3' }],
            wenxiBills: [{ truck: '晋M3', bill: ['b'], stamp: ['s'], head: [], tail: ['t'] }] }),
    order({ _id: 'd', code: '上月的', date: '2026-08-30', items: [{ spec: 'Φ12×9000', weight: 5 }] }),
    order({ _id: 'e', code: '作废的', date: '2026-09-09', voided: true, items: [{ spec: 'Φ12×9000', weight: 9 }] }),
    order({ _id: 'f', mode: 'in', code: '入库的', date: '2026-09-09', items: [{ spec: 'Φ12×9000', weight: 40 }] })
  ];
  const c = binderRows(orders, '2026-09');
  ok(c.rows.length === 3, '只列本月、未作废的出库单（上月、作废、入库都不列）：' + c.rows.length);
  ok(c.rows.map(r => r.no).join() === '1,2,3' && c.rows[0].code === 'SJTH-202609-001' && c.rows[2].code === 'SJTH-202609-003',
     '按出库日期从早到晚排，序号就是装订顺序');
  ok(c.rows[0].stamp === '齐' && c.rows[1].stamp === '齐', '传了盖章件的标「齐」');
  ok(c.rows[2].stamp === '缺' && c.rows[2].note === '缺车头照', '缺哪一类写清楚：' + c.rows[2].note);
  ok(c.miss === 1, '缺件张数：' + c.miss);
  ok(c.rows[0].spec.indexOf('Φ16×9000') === 0 && c.rows[0].weight === 30 && c.rows[0].truck === '晋M1', '规格吨数、车牌照单填');
  ok(!/salePrice|3200|金额/.test(JSON.stringify(c.rows)), '装订清单不带金额（是给装订用的，不是对账）');

  // ② 表：表头、序号说明、合计
  const ws = sheetBinder(c);
  ok(String(ws.A1.v).indexOf('2026 年 9 月') > 0 && String(ws.A1.v).indexOf('装订清单') > 0, '标题带月份');
  // 2026-10-17 审核：X12（22d829ea，10-16 导出 D 组照定稿）表头上方这行改成只写「导出时间：」，说明语删掉
  ok(/^导出时间：/.test(String(ws.A2.v)) && String(ws.A2.v).indexOf('序号即装订顺序') < 0, '表头上方一行是「导出时间：」（X12）');
  ok(ws.A3.v === '装订序号' && ws.B3.v === '单号' && ws.I3.v === '盖章件' && ws.J3.v === '备注', '列头照清单');
  ok(ws.A7.v === '合计' && String(ws.J7.v).indexOf('还有 1 张缺盖章件') >= 0, '合计行提示还缺几张：' + ws.J7.v);

  // ③ 权限：库管、领导、运维能导，别人不能
  S.users = [
    { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true },
    { _id: 'b', _openid: 'o-b', name: '领导', role: 'boss', status: 'active', phoneVerified: true },
    { _id: 's', _openid: 'o-s', name: '业务', role: 'sales', status: 'active', phoneVerified: true },
    { _id: 'p', _openid: 'o-p', name: '物采', role: 'purchase', status: 'active', phoneVerified: true },
    { _id: 'g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true },
    { _id: 'w', _openid: 'o-w', name: '闻喜库', role: 'wenxi', status: 'active', phoneVerified: true }
  ];
  S.orders = orders; S.prices = []; S.exports = [];
  for (const [o, want] of [['o-k', true], ['o-b', true], ['o-s', false], ['o-p', false], ['o-g', false], ['o-w', false]]) {
    as(o);
    const r = await exp.main({ type: 'binder', ym: '2026-09' });
    ok(!!r.ok === want, o + (want ? ' 能导装订清单' : ' 不能导装订清单') + '：' + (r.msg || r.fileName));
  }
  as('o-k');
  let r = await exp.main({ type: 'binder', ym: '2026-9' });
  ok(!r.ok, '月份格式不对 → 拒：' + r.msg);
  r = await exp.main({ type: 'binder', ym: '2026-07' });
  ok(!r.ok && /没有出库单/.test(r.msg || ''), '那个月没有出库单 → 说清楚，不给空表：' + r.msg);

  // ④ 页面要的数：两本各自几张、缺几张（2026-09-19 分开两本）
  as('o-k');
  r = await api.main({ action: 'qBinder', ym: '2026-09' });
  ok(r.ok && r.data.n === 3 && r.data.out && r.data.out.ok === 2 && r.data.out.missPhoto === 1 && r.data.out.miss === 1,
     'qBinder 出库单本：3 张 2 齐 1 缺照片：' + JSON.stringify(r.data.out));
  // 提货单本：a、c 有盖章提货单(bill)，b 只有库房盖章件(无 wenxiBills) → 提货单缺
  ok(r.data.pickup && r.data.pickup.ok === 2 && r.data.pickup.miss === 1,
     'qBinder 提货单本：2 张有盖章提货单、1 张缺：' + JSON.stringify(r.data.pickup));
  // 提货单本单独导（book=pickup），列头改「提货单」
  const wp = sheetBinder(binderRows(orders, '2026-09', 'pickup'));
  ok(String(wp.A1.v).indexOf('提货单装订清单') > 0 && wp.I3.v === '提货单', '提货单本：标题和列头写「提货单」');
  as('o-g');
  r = await api.main({ action: 'qBinder', ym: '2026-09' });
  ok(!r.ok, '客户读不到装订清单的数');

  // ⑤ 页面登记、入口、跳转
  const mp = f => fs.readFileSync(path.join(__dirname, '..', 'miniprogram', f), 'utf8');
  const appJson = JSON.parse(mp('app.json'));
  ok(require('./apppages.js')(appJson).indexOf('pages/binder/index') >= 0, 'binder 页登记在 app.json 里（09-28 起在分包）');
  ok(/binder:\s*'\/pages\/binder\/index'/.test(mp('utils/todonav.js')), '待办点「本月出库单该装订了」能跳过去');
  ok(/goBinder/.test(mp('pages/mine/index.js')) && /装订清单/.test(mp('pages/mine/index.wxml')), '「我的」里有装订清单入口');
  ok(/装订清单/.test(mp('pages/sfc/index.wxml')) && /收发存报表/.test(mp('pages/binder/index.wxml')), '两页互相串门');

  console.log(bad === 0 ? '\n✅ d82 全部通过' : ('\n❌ d82 有 ' + bad + ' 处不对'));
  process.exit(bad === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
