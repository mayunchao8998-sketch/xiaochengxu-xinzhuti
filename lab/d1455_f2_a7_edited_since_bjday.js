// d1455 · 2026-10-10 F2 A7：qEditedSince 的 from/to 是北京日，改单时间 lastEdit.at 按北京日比，不按 UTC 日。
// 样本：改单时间 UTC 2026-10-05T17:00:00Z ＝ 北京 10-06 01:00。查 [10-06, 10-06] 应含此单；查 [10-05, 10-05] 不含。
// 用法：node lab/d1455_f2_a7_edited_since_bjday.js
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
S.users = [{ _id: 'u-b', _openid: 'o-b', name: '领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' }];
S.orders = [{ _id: 'E1', code: 'E1', mode: 'out', date: '2026-10-01', voided: false, editCount: 1, party: '客户', totalWeight: 5, lastEdit: { at: '2026-10-05T17:00:00Z', by: '谁' }, items: [{ spec: 'Φ12×9000', weight: 5 }] }];
(async () => {
  as('o-b');
  const q = async (a, b) => { const r = await api.main({ action: 'qEditedSince', from: a, to: b }); return r.ok ? (r.data.list || r.data || []).length : -1; };
  const inBj = await q('2026-10-06', '2026-10-06'), inUtc = await q('2026-10-05', '2026-10-05');
  ok(inBj === 1, '北京 10-06 01:00 的改单，按北京日 10-06 查得到（得 ' + inBj + ' 条）');
  ok(inUtc === 0, '按 10-05 查不含此单（得 ' + inUtc + ' 条）');
  console.log(bad ? '❌ d1455 ' + bad + ' 项不过' : '✅ d1455 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
