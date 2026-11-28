// d7990 · 问1166：任何单据不出「待核」、不显磅差／‰；闻喜库出库填多少就写多少（用户令 11-17）
//   一、盘螺出库超过入库：不封顶、不记 UNMATCHED、不进待核吨；超出部分一律按该规格最后一批进价计成本，计入毛利，不进 noAvgW。
//   二、无进价走 UNPRICED（真实缺项，pendMilli>0）；此前确无入库的盘螺仍 UNMATCHED（真缺项，不删）。
//   三、看板／日报／经营报告／导出／AI 五处：盘螺超出的行 pendW=0、gSale＝整行销售额。
//   四、aitrade 利润：盘螺超出 → amountQuality 不为 partial、layers 无 UNMATCHED。
//   五、显示文件（去注释后）不得出现「待核」（待核对 工作流状态除外）、「磅差」、「‰」；白名单里的是另外裁定的（见下）。
// 反证：内存里把封顶放回去，一、三、四必须转红；往显示文件里塞「待核」，五必须转红。
const fs = require('fs'), path = require('path');
require('./clock_after_launch');
require('./load');
{ const M = require('module'), _res = M._resolveFilename;
  M._resolveFilename = function (r, ...a) { return r === 'xlsx-js-style' ? path.join(__dirname, 'stubs/xlsx-js-style.js') : _res.call(this, r, ...a); }; }
const ROOT = path.join(__dirname, '..');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const near = (a, b) => Math.abs(a - b) < 0.0051;

function loadFifo(mut) {
  const Module = require('module'), file = path.join(ROOT, 'shared/fifo.js');
  let src = fs.readFileSync(file, 'utf8');
  (mut || []).forEach(([a, b]) => { if (src.indexOf(a) < 0) throw Error('反证锚点没找到：' + a); src = src.split(a).join(b); });
  const m = { exports: {} }, fn = require('vm').runInThisContext(Module.wrap(src), { filename: file });
  fn.call(m.exports, m.exports, Module.createRequire(file), m, file, path.dirname(file));
  return m.exports;
}
const costOf = it => { const a = Number(it.costAmount || 0); return { amount: a, priced: a > 0, settled: it.settled === true }; };
const C8 = '盘螺Φ8';
const inn = (code, date, spec, w, p) => ({ _id: code, code, mode: 'in', date, items: [{ spec, weight: w, costPrice: p, costAmount: Math.round(w * p * 100) / 100, settled: true }] });
const inNoPrice = (code, date, spec, w) => ({ _id: code, code, mode: 'in', date, items: [{ spec, weight: w, settled: true }] });
const out = (code, date, spec, w, p) => ({ _id: code, code, mode: 'out', wxStatus: 'done', date, items: [{ spec, weight: w, salePrice: p, saleAmount: Math.round(w * p * 100) / 100 }] });
const find = (R, code) => R.outs.filter(x => x.code === code)[0];
const MIT = [['const within = true;', 'const within = cum <= base * COIL_TOL + 1e-6;']];   // 反证：把封顶放回去

function engineSuite(F, tag) {
  const B = os => F.fifoBuild(os, costOf);
  // 一、出 100.5、入 100（超出 5‰，旧 1‰ 封顶下超出的 0.5 吨待核）：现在全计、不待核
  const a = find(B([inn('RK-1', '2026-09-01', C8, 100, 3000), out('O-1', '2026-09-05', C8, 100.5, 3500)]), 'O-1');
  ok(a.pendMilli === 0 && a.okMilli === 100500, tag + ' 超出 5‰：pendMilli 0、全 100.500 吨计入（实得 ' + [a.pendMilli, a.okMilli] + '）');
  ok(!a.allocs.some(x => x.kind === 'UNMATCHED') && a.allocs.some(x => x.kind === 'COIL_EXCESS' && x.milli === 500), tag + ' 超出的 0.500 吨是 COIL_EXCESS、无 UNMATCHED');
  ok(Math.abs(a.okCogsFen - 100.5 * 3000 * 100) <= 1, tag + ' 成本＝100.5 吨 × 最后一批进价 3000（实得 ' + a.okCogsFen + ' 分）');
  // 大超出（10%）也不封顶
  const b = find(B([inn('RK-1', '2026-09-01', C8, 100, 3000), out('O-1', '2026-09-05', C8, 110, 3500)]), 'O-1');
  ok(b.pendMilli === 0 && b.okMilli === 110000, tag + ' 超出 10% 也不封顶：pendMilli 0、全计（实得 ' + [b.pendMilli, b.okMilli] + '）');
  // 超出按最后一批进价：两批 3000、3200，超出的按 3200
  const c = find(B([inn('RK-1', '2026-09-01', C8, 50, 3000), inn('RK-2', '2026-09-02', C8, 50, 3200), out('O-1', '2026-09-05', C8, 105, 3500)]), 'O-1');
  ok(c.pendMilli === 0 && Math.abs(c.okCogsFen - (50 * 3000 + 50 * 3200 + 5 * 3200) * 100) <= 2, tag + ' 超出 5 吨按最后一批 3200 计成本（实得 ' + c.okCogsFen + ' 分）');
  // 汇总：fifoSum 的待核吨不含盘螺超出
  const s = F.fifoSum(B([inn('RK-1', '2026-09-01', C8, 100, 3000), out('O-1', '2026-09-05', C8, 110, 3500)]));
  ok(s.pendingMilli === 0 && !(s.reasons && s.reasons.UNMATCHED), tag + ' fifoSum：pendingMilli 0、reasons 无 UNMATCHED（实得 ' + s.pendingMilli + '）');
  // 二、此前确无入库的盘螺：仍 UNMATCHED，真缺项
  const nb = find(B([out('O-1', '2026-09-05', C8, 5, 3500), inn('RK-1', '2026-09-06', C8, 10, 3000)]), 'O-1');
  ok(nb.pendMilli === 5000 && nb.allocs.some(x => x.kind === 'UNMATCHED'), tag + ' 盘螺先出后进（此前无入库）：5 吨仍 UNMATCHED、pendMilli 5000');
  // 二、无进价：UNPRICED，不是 UNMATCHED
  const up = find(B([inNoPrice('RK-1', '2026-09-01', C8, 10), out('O-1', '2026-09-05', C8, 5, 3500)]), 'O-1');
  ok(up.pendMilli === 5000 && up.allocs.some(x => x.kind === 'UNPRICED') && !up.allocs.some(x => x.kind === 'UNMATCHED'), tag + ' 无进价：UNPRICED、不是 UNMATCHED、pendMilli 5000（实得 ' + up.pendMilli + '）');
  // 说明函数不再出磅差、‰
  const d = F.coilDiffs(B([inn('RK-1', '2026-09-01', C8, 100, 3000), out('O-1', '2026-09-05', C8, 110, 3500)]))[0];
  ok(F.coilNote(d) === '' && F.coilBalancedNote(d) === '' && F.coilClearedNote(d) === '', tag + ' coilNote／平账／清零说明一律空串');
  return { a, b, c };
}

console.log('【d7990】一、二 引擎');
engineSuite(loadFifo(), '[现]');
console.log('\n反证一：封顶放回去 → 一的断言变红');
{ let red = 0; const m = (c, t) => { if (!c) red++; };
  const F = loadFifo(MIT), B = os => F.fifoBuild(os, costOf);
  const a = find(B([inn('RK-1', '2026-09-01', C8, 100, 3000), out('O-1', '2026-09-05', C8, 100.5, 3500)]), 'O-1');
  m(a.pendMilli === 0, 'pend'); m(a.okMilli === 100500, 'ok'); m(!a.allocs.some(x => x.kind === 'UNMATCHED'), 'un');
  ok(red >= 2, '反证：封顶放回去后 pendMilli 0／全计／无 UNMATCHED 三条里红了 ' + red + ' 条（要求 ≥2）'); }

console.log('\n【d7990】三、看板／日报／经营报告／导出／AI');
{
  const K = require(ROOT + '/miniprogram/utils/kpi.js'), BM = require(ROOT + '/cloudfunctions/dailyExportMail/brief.js'), core = require(ROOT + '/cloudfunctions/ai/core.js');
  const W = require(ROOT + '/cloudfunctions/api/weeklyreport.js');
  const mkIn = (id, d, spec, w, p) => Object.assign(inn(id, d, spec, w, p), { voided: false, party: '甲', totalWeight: w, logs: [] });
  const mkOut = (id, d, spec, w, p) => Object.assign(out(id, d, spec, w, p), { voided: false, party: '甲', totalWeight: w, totalSale: w * p, logs: [] });
  const ORD = [mkIn('RK-8', '2026-09-01', C8, 70.28, 3202), mkOut('SJTH-A', '2026-09-05', C8, 27.445, 3600), mkOut('SJTH-B', '2026-09-10', C8, 35.315, 3600), mkOut('SJTH-C', '2026-09-15', C8, 5.88, 3600), mkOut('SJTH-TEST-008', '2026-09-20', C8, 2.355, 3600)];
  const whole = Math.round((27.445 + 35.315 + 5.88 + 2.355) * 3600 * 100) / 100;
  const k = K.periodKpi(ORD, [], '2026-09-01', '2026-09-30');
  ok(near(k.noAvgW, 0) && near(k.pendSale, 0) && near(k.gSale, whole) && !k.noAvgCoil, '看板：盘螺超出行 待核吨 0、已计销售额＝整行 ' + whole + '（实得 ' + [k.noAvgW, k.pendSale, k.gSale, k.noAvgCoil] + '）');
  const src = rows => ({ rows, complete: true, stable: true });
  const r8 = W.build({ today: '2026-10-01', asOfMs: Date.parse('2026-10-01T02:00:00Z'), period: { kind: 'custom', start: '2026-09-01', end: '2026-09-30' }, comparePeriod: ['2026-08-01', '2026-08-31'],
    sources: { orders: src(ORD), prices: src([]), users: src([]), plans: src([]), millstock: src([{ _id: 'CONFIG', fundLimit: 4800000 }]) } });
  ok(r8.ready === true && r8.summary.pendingMilli === 0 && !((r8.detail && r8.detail.pendRows) || []).length, '经营报告：盘螺超出 pendingMilli 0、无待补单（实得 ' + (r8.summary && r8.summary.pendingMilli) + '）');
  const bd = BM.buildBrief(ORD, [], {}, '2026-09-20');
  ok(near(bd.out.pendW, 0) && near(bd.out.gSale, bd.out.sale), '日报：当日盘螺超出 pendW 0、gSale＝整行（实得 ' + [bd.out.pendW, bd.out.gSale, bd.out.sale] + '）');
  const bw = core.bizWindow(ORD, [], '2026-09-01', '2026-09-30', null, ORD);
  ok(bw.ready !== false && near(bw.noAvgW, 0) && near(bw.pendSale, 0) && near(bw.gSale, bw.sale), 'AI：盘螺超出 noAvgW 0、pendSale 0、gSale＝sale');
  // 反证：封顶放回去后看板应出待核吨（用同一批订单喂改过的引擎）
  const F2 = loadFifo(MIT), R2 = F2.fifoBuild(ORD, costOf);
  ok(F2.fifoSum(R2).pendingMilli > 0, '反证：封顶放回去后同一批订单 pendingMilli>0（' + F2.fifoSum(R2).pendingMilli + '），说明本节断言有牙');
}

console.log('\n【d7990】四、aitrade 利润');
{
  const P = require(ROOT + '/cloudfunctions/aitrade/profit.js');
  const mkIn = (id, d, spec, w, p) => Object.assign(inn(id, d, spec, w, p), { voided: false, party: '甲', totalWeight: w, logs: [] });
  const mkOut = (id, d, spec, w, p) => Object.assign(out(id, d, spec, w, p), { voided: false, party: '甲', totalWeight: w, totalSale: w * p, logs: [] });
  const ORD = [mkIn('RK-8', '2026-09-01', C8, 70.28, 3202), mkOut('SJTH-A', '2026-09-05', C8, 72.635, 3600)];
  const S = { orders: { rows: ORD, complete: true, stable: true, manifest: { fingerprintAfter: 'x' } }, prices: { rows: [], complete: true, stable: true, manifest: { fingerprintAfter: 'y' } } };
  const fn = P.actual || (P.default && P.default.actual);
  if (typeof fn !== 'function') { ok(false, 'aitrade/profit.js 没有 actual 导出，本节无法核'); }
  else {
    Promise.resolve(fn({ businessRefs: ['SJTH-A'], scope: 'role:admin', asOf: '2026-09-30' }, { sources: S, actor: { role: 'admin' }, knownOtherCostFen: 0 })).then(r => {
      ok(r && r.ready === true && r.pendingMilli === 0 && r.amountQuality !== 'partial', 'aitrade 利润：盘螺超出 pendingMilli 0、amountQuality 不为 partial（实得 ' + [r && r.pendingMilli, r && r.amountQuality] + '）');
      ok(r && Array.isArray(r.layers) && !r.layers.some(l => l.kind === 'UNMATCHED' && l.quantityMilli > 0), 'aitrade 利润：layers 无 UNMATCHED 吨');
      finish();
    }).catch(e => { ok(false, 'aitrade 利润调用异常：' + (e && e.message)); finish(); });
  }
}

function finish() {
  console.log('\n【d7990】五、显示文件不得出现「待核」「磅差」「‰」（去注释后）');
  const strip = (s, ext) => {
    if (ext === '.wxml') return s.replace(/<!--[\s\S]*?-->/g, '');
    s = s.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ''));
    return s.split('\n').map(l => { let q = null, o = '';
      for (let i = 0; i < l.length; i++) { const ch = l[i];
        if (q) { o += ch; if (ch === '\\') o += l[++i] || ''; else if (ch === q) q = null; }
        else if (ch === "'" || ch === '"' || ch === '`') { q = ch; o += ch; }
        else if (ch === '/' && l[i + 1] === '/') break; else o += ch; }
      return o; }).join('\n');
  };
  const RE = /待核(?!对)|磅差|‰/;
  // 本件改过的显示文件。白名单（另行裁定，不在本件范围）：dailyExportMail/exportCore.js 的「回款状态（系统记载）」、arbook 日息‰（利率单位）、各工作流「待核对」状态
  const FILES = [
    'miniprogram/utils/fifo.js', 'miniprogram/utils/kpi.js', 'miniprogram/utils/price.js', 'miniprogram/utils/fundbatch.js',
    'miniprogram/pages/stock/index.wxml', 'miniprogram/pages/stock/index.js', 'miniprogram/pages/profit/index.wxml', 'miniprogram/pages/profit/index.js',
    'miniprogram/pages/climit/index.wxml', 'miniprogram/pages/climit/index.js', 'miniprogram/pages/report/index.wxml', 'miniprogram/pages/report/index.js',
    'miniprogram/pages/report/detail.js', 'miniprogram/pages/report/weeklysay.js',
    'cloudfunctions/ai/coildiff.js', 'cloudfunctions/ai/bizexport.js', 'cloudfunctions/dailyExportMail/brief.js', 'cloudfunctions/export/oprtext.js', 'cloudfunctions/ai/oprtext.js',
    'shared/oprtext.js'
  ];
  const hits = f => { const p = path.join(ROOT, f); if (!fs.existsSync(p)) return null; return strip(fs.readFileSync(p, 'utf8'), path.extname(f)).split('\n').filter(l => RE.test(l)); };
  FILES.forEach(f => { const h = hits(f); if (h === null) return; ok(h.length === 0, f + ' 无「待核」「磅差」「‰」' + (h.length ? '：' + h[0].trim().slice(0, 80) : '')); });
  // 反证：塞一句进去，检测函数必须判红
  ok(RE.test(strip("const x = '有 3 吨待核';", '.js')) && RE.test(strip("const y = '磅差 1.2 吨';", '.js')) && RE.test(strip("const z = '10.17‰';", '.js')) && !RE.test(strip("// 旧：待核\nconst w = 1;", '.js')) && !RE.test(strip('<!-- 磅差 -->', '.wxml')), '反证：检测函数对字符串里的「待核」「磅差」「‰」判红、对注释和「待核对」放过');
  console.log('\n' + (bad ? '❌ d7990 有 ' + bad + ' 处不对（共 ' + n + ' 项）' : '✅ d7990 全过 ' + n + ' 项'));
  process.exit(bad ? 1 : 0);
}
