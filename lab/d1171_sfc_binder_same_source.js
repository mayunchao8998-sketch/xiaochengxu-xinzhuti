// d1171 · 2026-10-10：装订状态列与 binder 页（api qBinder）同源同口径：已装订／还没标装订／标记后新增 N 张；整月张数不被统计期间截断
const C = require('./d117x_common'); const ok = C.mkOk();
const api = C.load('cloudfunctions/api/index.js');
const say = (name, b) => b.marked ? name + '已装订' + (b.hasNew ? '（标记后新增 ' + (b.n - b.markedCount) + ' 张）' : '') : name + '还没标装订';
(async () => {
  console.log('\n【d1171】新列与 qBinder 同源');
  for (const marks of [undefined, [], [{ _id: '2026-09_out', ym: '2026-09', type: 'out', marked: true, count: 3 }, { _id: '2026-09_pickup', ym: '2026-09', type: 'pickup', marked: true, count: 4 }],
    [{ _id: '2026-09_out', ym: '2026-09', type: 'out', marked: false, count: 4 }]]) {
    C.seed({ marks });
    C.S.users.push({ _id: 'a', _openid: 'o-a', name: 'FAKE_运维', role: 'admin', status: 'active', phoneVerified: true });
    C.as('o-k'); const q = await api.main({ action: 'qBinder', ym: '2026-09' });
    const want = say('出库单', q.data.out) + '；' + say('提货单', q.data.pickup);
    // 统计期间只到 9/20：10/02 之后那张不在期间内，但整月张数（含 9/28、9/29）仍要算进「标记后新增」
    const { ws } = await C.gen('o-k', '2026-09-01', '2026-09-20');
    const got = C.colS(ws).map(x => x.v);
    ok(got.length >= 1 && got.every(v => v === want), JSON.stringify(marks && marks.map(m => m.type + m.count)) + '：新列「' + got[0] + '」＝ binder 页口径「' + want + '」（n=' + q.data.n + '）');
  }
  C.seed({ marks: [{ _id: '2026-09_out', ym: '2026-09', type: 'out', marked: true, count: 3 }] });
  const { ws } = await C.gen('o-k', '2026-09-01', '2026-09-20');
  ok(C.colS(ws).every(x => /^出库单已装订（标记后新增 1 张）；提货单还没标装订$/.test(x.v)), '标记后又新增：只提示张数，不改「已装订」');
  if (ok.bad()) { console.log('❌ d1171 失败 ' + ok.bad()); process.exit(1); } console.log('✅ d1171 通过');
})();
