// 演练九十七 · 2026-09-19：装订标记（分两本、标/撤留痕、只库管运维能标、标后补单只提示）。
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
function order(o) { return Object.assign({ mode: 'out', voided: false, items: [], party: '某公司' }, o); }

(async () => {
  console.log('\n【d97】装订标记（两本 · 留痕 · 越权 · 标后补单）');
  S.users = [
    { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true },
    { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true },
    { _id: 'b', _openid: 'o-b', name: '领导', role: 'boss', status: 'active', phoneVerified: true },
    { _id: 's', _openid: 'o-s', name: '业务', role: 'sales', status: 'active', phoneVerified: true }
  ];
  S.orders = [
    order({ _id: 'a', code: 'SJTH-202609-001', date: '2026-09-03', truck: '晋M1',
            items: [{ spec: 'Φ16×9000', weight: 30 }], wenxiBills: [{ truck: '晋M1', bill: ['b'], stamp: ['s'], head: ['h'], tail: ['t'] }] }),
    order({ _id: 'b', code: 'SJTH-202609-002', date: '2026-09-08', truck: '晋M2',
            items: [{ spec: 'Φ12×9000', weight: 20 }], wenxiBills: [{ truck: '晋M2', bill: ['b'], stamp: ['s'], head: ['h'], tail: ['t'] }] })
  ];
  S.binder_marks = []; S.oplogs = [];

  // ① 越权：领导、业务不能标
  as('o-b'); let r = await api.main({ action: 'markBinder', ym: '2026-09', type: 'out' });
  ok(!r.ok, '领导不能标装订（只读）：' + r.msg);
  as('o-s'); r = await api.main({ action: 'markBinder', ym: '2026-09', type: 'out' });
  ok(!r.ok, '业务不能标装订：' + r.msg);

  // ② 库管标出库单本 → 成功，记标记时张数
  as('o-k'); r = await api.main({ action: 'markBinder', ym: '2026-09', type: 'out' });
  ok(r.ok, '库管标出库单本成功');
  r = await api.main({ action: 'qBinder', ym: '2026-09' });
  ok(r.ok && r.data.out.marked === true && r.data.out.markedCount === 2 && r.data.out.hasNew === false,
     '出库单本已标记、记下 2 张、无新增：' + JSON.stringify(r.data.out));
  ok(r.data.pickup.marked === false, '提货单本还没标（两本各自独立）');

  // ③ 标记后又补一张单 → 只提示 hasNew，不自动改状态
  S.orders.push(order({ _id: 'c', code: 'SJTH-202609-003', date: '2026-09-20', truck: '晋M3',
    items: [{ spec: 'Φ25×9000', weight: 35 }], wenxiBills: [{ truck: '晋M3', bill: ['b'], stamp: ['s'], head: ['h'], tail: ['t'] }] }));
  r = await api.main({ action: 'qBinder', ym: '2026-09' });
  ok(r.data.out.marked === true && r.data.out.hasNew === true && r.data.n === 3 && r.data.out.markedCount === 2,
     '补单后：仍显示已标记（不自动改）+ 提示有新增（3 现在 / 2 标记时）：' + JSON.stringify(r.data.out));

  // ④ 运维撤销 → 留痕（history 有 mark + unmark），状态回未标记
  // 问1004-51 起装订标记按账本分（_id＝年月_类型_账本）：运维的账本是「all」，不是库管标的「self」那本——运维撤库管那本被拒，库管撤自己标的那本成功
  as('o-a'); r = await api.main({ action: 'unmarkBinder', ym: '2026-09', type: 'out' });
  ok(r.ok === true, '问1300-18：运维跟所选账（未切＝自营），和库管同一本自营账——运维撤库管标的那本成功');
  as('o-k'); r = await api.main({ action: 'unmarkBinder', ym: '2026-09', type: 'out' });
  ok(r.ok === false && /还没标过/.test(String(r.msg)), '已撤过：库管再撤被拒');
  const mk = S.binder_marks.find(x => x._id === '2026-09_out_self');
  ok(mk && mk.marked === false && Array.isArray(mk.history) && mk.history.length === 2
     && mk.history[0].action === 'mark' && mk.history[1].action === 'unmark',
     '撤销留痕：history 记了 mark→unmark 两条：' + JSON.stringify(mk && mk.history.map(h => h.action)));
  r = await api.main({ action: 'qBinder', ym: '2026-09' });
  ok(r.data.out.marked === false, '撤销后出库单本回到未标记');

  // ⑤ 撤销一本没标过的 → 拒
  as('o-k'); r = await api.main({ action: 'unmarkBinder', ym: '2026-09', type: 'pickup' });
  ok(!r.ok, '提货单本没标过、撤销被拒：' + r.msg);

  // ⑥ 标提货单本 → 独立于出库单本
  r = await api.main({ action: 'markBinder', ym: '2026-09', type: 'pickup' });
  ok(r.ok, '库管标提货单本成功');
  r = await api.main({ action: 'qBinder', ym: '2026-09' });
  ok(r.data.pickup.marked === true && r.data.out.marked === false, '两本状态各是各的：提货单已标、出库单未标');

  console.log(bad === 0 ? '\n✅ d97 全部通过' : ('\n❌ d97 有 ' + bad + ' 处不对'));
  process.exit(bad === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
