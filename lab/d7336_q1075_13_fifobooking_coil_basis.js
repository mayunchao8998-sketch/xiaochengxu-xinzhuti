// -*- coding: utf-8 -*-
// ============ 演练 d7336 · 2026-11-14 问1075-13：fifoBooking 盘螺磅差只取 _basisMilli>0 的层当除数 ============
// 正证：盘螺入 10 吨 @3000、出 10.004 吨（公差内）→ 磅差 4/1000 吨按最后一批进价计入，不待核（行为不变）。
// 反证：公差外 10.020 吨 → 超出整段待核（行为不变）。
// 镜像：shared/fifo.js 与 7 份生成镜像（去生成头后逐字一致）都带这条过滤；红：把过滤抹掉，锚点转红。
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const F = require(path.join(ROOT, 'shared/fifo.js'));
const SPEC = 'Φ8盘螺';
const mk = outW => [
  { _id: 'in1', code: 'RK-1', mode: 'in', voided: false, date: '2026-09-01', items: [{ spec: SPEC, weight: 10, settled: true, costPrice: 3000, costAmount: 30000 }] },
  { _id: 'out1', code: 'CK-1', mode: 'out', wxStatus: 'done', voided: false, date: '2026-09-05', items: [{ spec: SPEC, weight: outW, saleAmount: 1 }] }
];
const costOf = it => ({ amount: +it.costAmount || 0, priced: (+it.costAmount || 0) > 0, settled: it.settled === true });
(async function () {
  console.log('\n【d7336】问1075-13 fifoBooking 盘螺基准');
  let R = F.fifoBuild(mk(10.004), costOf, { attribution: 'booking', asOf: '2026-12-31' });
  let x = (R.outs || []).filter(q => q.code === 'CK-1')[0];
  ok(!(R.issues || []).length && x && x.pendMilli === 0 && (x.allocs || []).some(a => a.kind === 'COIL_EXCESS' && a.milli === 4), '公差内 4 千分之一吨：不待核、按最后一批进价计入（issues ' + JSON.stringify(R.issues) + '）');
  R = F.fifoBuild(mk(10.020), costOf, { attribution: 'booking', asOf: '2026-12-31' });
  x = (R.outs || []).filter(q => q.code === 'CK-1')[0];
  ok(!(R.issues || []).length && x && x.pendMilli === 0 && x.okMilli === 10020 && (x.allocs || []).some(a => a.kind === 'COIL_EXCESS' && a.milli === 20), '公差外 20 千分之一吨（问1166 口径）：不待核、超出按最后一批进价计入（pendMilli ' + (x && x.pendMilli) + '、okMilli ' + (x && x.okMilli) + '）');
  const FILT = 'const prior = R.layers.filter(l => l.key === X.key && l.dayNo <= X.dayNo && !l.corrOf && l._basisMilli > 0);';
  const copies = ['shared/fifo.js', 'cloudfunctions/api/fifo.js', 'cloudfunctions/ai/fifo.js', 'cloudfunctions/settle/fifo.js', 'cloudfunctions/export/fifo.js', 'cloudfunctions/dailyExportMail/fifo.js', 'cloudfunctions/aitrade/runtime/fifo.js', 'miniprogram/utils/fifo.js'];
  const body = f => fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/^\/\/ 生成文件[^\n]*\n/, '');
  const base = body('shared/fifo.js');
  copies.forEach(f => ok(body(f).indexOf(FILT) >= 0 && body(f) === base, f + '：带过滤且与正本逐字一致'));
  console.log(bad ? '\n❌ d7336 有 ' + bad + ' 处不对' : '\n✅ d7336 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
