'use strict';
// -*- coding: utf-8 -*-
// d5905 · 问529（11-03）免息只免账期内的利息：免息＋逾期利率，过了到期日必须照逾期利率计息
//   ① 账期内（含到期当天）利息为 0；过到期日按逾期利率：1000.00 元、10 天账期、逾期 1‰/日，算到到期后 14 天 ＝ 14.00 元
//   ② 年化口径同理：逾期年化 3.65%（每日 0.01%）逾期 20 天 ＝ 2.00 元
//   ③ 校验：免息不填（或空串）逾期利率 → 拒（不得缺省成 0）；免息填了 → 记账条件里账期内利率 0、逾期利率照存（批准快照 arSnap 用同一校验结果）；填 0 也算填
//   ④ 有利率时逾期不填仍缺省＝利率（旧口径不变）
//   ⑤ 付款条件摘要（前端 arpay.termsText、api／export 的 arcalc.termsText）：免息一律「免息，逾期日息 X‰」「免息，逾期年化 X%」；有利率的文案不变
//   反证：D5905_MUT=0..N 撤掉某条后端改动 → 必须变红（本文件无参数运行时会逐个子进程跑一遍；api 与 export 两份镜像各撤一遍）
//   跑法：perl -e 'alarm 300; exec @ARGV' node lab/d5905_q529_free_overdue.js
const cp = require('child_process');
const L = require('./load');
const CHK = "  if (rate === 0 && (t.overdueRate == null || t.overdueRate === '' || !(Number(t.overdueRate) > 0))) return { ok: false, msg: '免息只免账期内的利息，须自己填大于 0 的逾期利率' };   // 问529：免息≠不计逾期息，逾期利率不得缺省成 0；问499 复查1：账期内利率为 0（开不开免息都算）时逾期利率也不许显式填 0\n";
const MUTS = [
  ['M0 api：免息不填逾期利率也放行（缺省成 0）', 'cloudfunctions/api/arcalc.js', CHK, ''],
  ['M1 export 镜像：同上', 'cloudfunctions/export/arcalc.js', CHK, ''],
  ['M2 api：逾期利率落库时被抹成账期内利率', 'cloudfunctions/api/arcalc.js', 'overdueRate: r4(ou) } };', 'overdueRate: r4(rate) } };'],
  ['M4 前端 arpay：免息摘要不带逾期利率', 'miniprogram/utils/arpay.js', "'免息' + ov;", "'免息';"],
  ['M5 api：免息摘要不带逾期利率', 'cloudfunctions/api/arcalc.js', "return '免息，逾期' +", "return '免息' + '' +"],
  ['M6 export 镜像：免息摘要不带逾期利率', 'cloudfunctions/export/arcalc.js', "return '免息，逾期' +", "return '免息' + '' +"],
  ['M7 api：逾期利率显式填 0 也放行', 'cloudfunctions/api/arcalc.js', " || !(Number(t.overdueRate) > 0))) return { ok: false, msg: '免息只免账期内的利息，须自己填", ")) return { ok: false, msg: '免息只免账期内的利息，须自己填"],
  ['M8 export 镜像：逾期利率显式填 0 也放行', 'cloudfunctions/export/arcalc.js', " || !(Number(t.overdueRate) > 0))) return { ok: false, msg: '免息只免账期内的利息，须自己填", ")) return { ok: false, msg: '免息只免账期内的利息，须自己填"],
  ['M9 前端 arlib：自填利率 0、逾期留空也放行', 'miniprogram/pages/arbook/arlib.js', "if (r === 0 && !(num(t.overdueRate) > 0)) return", "if (false) return"],
  ['M3 api：过账期不换逾期利率', 'cloudfunctions/api/arcalc.js', 'it.r2 = dailyRate(t.overdueRate == null ? t.rate : t.overdueRate, t.rateUnit);', 'it.r2 = it.r1;']
];
const MI = process.env.D5905_MUT === undefined ? -1 : Number(process.env.D5905_MUT);
const load = f => L.load(f, { replace: MI >= 0 && MUTS[MI][1] === f ? [{ from: MUTS[MI][2], to: MUTS[MI][3] }] : [] });
const files = ['cloudfunctions/api/arcalc.js', 'cloudfunctions/export/arcalc.js'];
let bad = 0, n = 0;
const ok = (c, m) => { n++; if (!c) bad++; if (MI < 0) console.log((c ? '  ✅ ' : '  ❌ ') + m); };
const AP = load('miniprogram/utils/arpay.js');
const F1 = { days: 30, startBy: 'ship', rateUnit: 'day', rate: 0, overdueRate: 0.5 }, F2 = { days: 30, startBy: 'ship', rateUnit: 'year', rate: 0, overdueRate: 7.3 }, N1 = { days: 30, startBy: 'ship', rateUnit: 'day', rate: 0.5, overdueRate: 1 };
ok(AP.termsText(F1) === '30 天，出库日起算，免息，逾期日息 0.5‰' && AP.termsText(F2) === '30 天，出库日起算，免息，逾期年化 7.3%', '⑤ 前端 arpay：免息摘要带逾期日息／逾期年化');
ok(AP.termsText({ days: 30, startBy: 'ship', rateUnit: 'day', rate: 0.5, overdueRate: 0.5 }) === '30 天，出库日起算，日息 0.5‰', '⑤ 前端 arpay：有利率文案不变');
const ship = (id, date, fen, terms) => ({ _id: id, kind: 'ship', customerKey: 'k', outKey: 'K' + id, outCode: 'CK-' + id, shipDate: date, at: date + 'T02:00:00Z', amountFen: fen, payTerm: 'credit', terms: terms });
const FREE = o => Object.assign({ days: 10, startBy: 'ship', rateUnit: 'day', rate: 0, overdueRate: 1 }, o || {});
if (MI < 0) console.log('\n【d5905】免息只免账期内利息');
files.forEach(f => {
  const C = load(f), tag = f.split('/')[1] + '：';
  let r = C.ledger([ship('a', '2026-10-01', 100000, FREE())], '2026-10-11');
  ok(r.interestFen === 0, tag + '① 到期当天：免息、利息 0（实得 ' + r.interestFen + '）');
  r = C.ledger([ship('a', '2026-10-01', 100000, FREE())], '2026-10-25');
  ok(r.interestFen === 1400, tag + '① 免息 10 天账期、逾期 1‰：到期后 14 天 ＝ 14.00 元（实得 ' + (r.interestFen / 100).toFixed(2) + '）');
  r = C.ledger([ship('a', '2026-10-01', 100000, FREE({ rateUnit: 'year', overdueRate: 3.65 }))], '2026-10-31');
  ok(r.interestFen === 200, tag + '② 年化免息、逾期 3.65%：到期后 20 天 ＝ 2.00 元（实得 ' + (r.interestFen / 100).toFixed(2) + '）');
  const T = o => Object.assign({ days: 10, startBy: 'ship', rateUnit: 'day', rate: 0 }, o || {});
  ok(C.checkTerms(T()).ok === false && C.checkTerms(T({ overdueRate: '' })).ok === false && C.checkTerms(T({ overdueRate: null })).ok === false, tag + '③ 免息不填逾期利率：拒');
  const c1 = C.checkTerms(T({ overdueRate: 1 }));
  ok(c1.ok && c1.terms.rate === 0 && c1.terms.overdueRate === 1, tag + '③ 免息填逾期 1‰：账期内利率 0、逾期利率 1 照存');
  const c0 = C.checkTerms(T({ overdueRate: 0 }));
  ok(!c0.ok, tag + '③ 问499 复查1：免息逾期显式填 0：拒（账期内利率 0 时逾期利率须自己填且大于 0）');
  ok(!C.checkTerms(T({ overdueRate: '0' })).ok && !C.checkTerms(T({ overdueRate: -1 })).ok, tag + '③ 逾期填字符串 0、负数：拒');
  const c2 = C.checkTerms({ days: 30, startBy: 'ship', rateUnit: 'day', rate: 0.3 });
  ok(c2.ok && c2.terms.overdueRate === 0.3, tag + '④ 有利率逾期不填＝利率（旧口径不变）');
  ok(C.termsText('credit', F1) === '赊销 30 天 出库日起算 免息，逾期日息 0.5‰' && C.termsText('credit', F2) === '赊销 30 天 出库日起算 免息，逾期年化 7.3%', tag + '⑤ 免息摘要带逾期日息／逾期年化（' + C.termsText('credit', F1) + '；' + C.termsText('credit', F2) + '）');
  ok(C.termsText('credit', N1) === '赊销 30 天 出库日起算 0.5‰/日 逾期1‰/日', tag + '⑤ 有利率文案不变');
});
{   // 问499 复查1：前端 arlib 同口径——不开免息自填利率 0、逾期留空／填 0 都拦；填了大于 0 的通过；有利率逾期留空仍缺省
  const AL = load('miniprogram/pages/arbook/arlib.js');
  const T0 = o => Object.assign({ days: '30', startBy: 'ship', rateUnit: 'day', rate: '0', overdueRate: '' }, o || {});
  ok(!!AL.checkTerms(T0()) && !!AL.checkTerms(T0({ overdueRate: '0' })) && !!AL.checkTerms(T0({ rateUnit: 'year' })), '⑥ 前端 arlib：自填利率 0、逾期留空／填 0：拦');
  ok(AL.checkTerms(T0({ overdueRate: '1' })) === '' && AL.packTerms(T0({ overdueRate: '1' })).overdueRate === 1, '⑥ 前端 arlib：自填利率 0、逾期填 1：通过，照存');
  ok(AL.checkTerms(T0({ rate: '0.5' })) === '' && AL.packTerms(T0({ rate: '0.5' })).overdueRate === 0.5, '⑥ 前端 arlib：有利率逾期留空缺省＝利率（旧口径不变）');
}
if (MI >= 0) process.exit(bad ? 2 : 0);
for (let i = 0; i < MUTS.length; i++) {
  const x = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D5905_MUT: String(i) }), encoding: 'utf8', timeout: 120000 });
  ok(x.status !== 0, '反证 ' + MUTS[i][0] + '：变红（退出码 ' + x.status + '）');
}
console.log(bad ? '❌ d5905 有 ' + bad + ' 项红' : '✅ d5905 全部通过（' + n + ' 项）');
process.exit(bad ? 2 : 0);
