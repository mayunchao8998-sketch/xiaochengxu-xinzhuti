// -*- coding: utf-8 -*-
// d7001 · 问1000-2／3：①basisgate 起止日不是 YYYY-MM-DD 时不得 NaN 混过——兜不住就按「口径对不上」拦；②followups.addMonths 月末对月末；
//   ③追问胶囊固定取数带上 month／days／period（跟手打同一参数）。REVERT=1 在内存里撤修，对应断言必须变红。
'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const fs = require('fs'), path = require('path'), os = require('os');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
require('./load');
const CF = path.join(__dirname, '..', 'cloudfunctions', 'ai');
const R = !!process.env.REVERT;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'd7001-')); let seq = 0;
const mut = (f, fn) => { const src = fs.readFileSync(path.join(CF, f), 'utf8').replace(/require\('\.\//g, "require('" + CF + '/'); const out = fn(src); if (out === src) { console.log('  ❌ FAIL 撤修没生效 ' + f); process.exit(1); } const p = path.join(dir, 'm' + (++seq) + '_' + f); fs.writeFileSync(p, out); return require(p); };
const BG = R ? mut('basisgate.js', s => s.replace(/const DAYS = [^\n]*\n/, "const DAYS = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000) + 1;\n").replace('a.days != null && b.days != null && (a.days === b.days || (fullMonth(a) && fullMonth(b)))', 'a.days === b.days || (fullMonth(a) && fullMonth(b))').replace(/const fullMonth = [^\n]*\n/, "const fullMonth = b => /^\\d{4}-\\d{2}-01$/.test(b.from) && b.to === b.from.slice(0, 8) + String(monthEnd(+b.from.slice(0, 4), +b.from.slice(5, 7))).padStart(2, '0');\n")) : require(path.join(CF, 'basisgate.js'));
const FU = R ? mut('followups.js', s => s.replace(/, srcLast = [^;]*;/, ';').replace('+m[3] === srcLast ? last : Math.min(+m[3], last)', 'Math.min(+m[3], last)').replace('if (mode !== \'查数\' && sp) {', 'if (mode !== \'查数\' && !(a.month || a.days || a.period)) {').replace(/ex = \{ month: a\.month, days: a\.days, period: a\.period \}, hasEx = [^,]*\), rg = Object\.assign\(\{ from: fr, to: to0 \}, ex\);/, 'hasEx = false, rg = { from: fr, to: to0 };')) : require(path.join(CF, 'followups.js'));
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ FAIL ') + m); if (!c) bad++; };
const live = (f, t, as) => ({ tool: 'getBizSummary', result: { text: 'x', data: { from: f, to: t, asOf: as } } });
console.log('\n【d7001】问1000-2／3' + (R ? '（REVERT）' : ''));
let r;
try { r = BG.apply('本月出库 12.000 吨，比上月多了 3.000 吨。', [live('11/01', '11/11', 'a'), live('2026-10-01', '2026-10-31', 'b')]); } catch (e) { r = { text: '抛错', mixed: false, n: 0 }; }
ok(r.mixed === true && r.n === 1 && !/多了/.test(r.text) && !/NaN/.test(r.text), '1 起止日不是 YYYY-MM-DD（11/01）：判口径对不上，撤比较句，不放 NaN');
try { r = BG.apply('本月出库比上月多了 3.000 吨。', [live('abc', 'def', 'a'), live('also', 'bad', 'b')]); } catch (e) { r = { text: '抛错', mixed: false, n: 0 }; }
ok(r.mixed === true && r.n === 1, '2 两份起止日都认不出：同样拦（NaN===NaN 为假，原来会被放过的反例）');
r = BG.apply('本月出库比上月多了 3.000 吨。', [live('2026-10-01T00:00:00', '2026-10-31T23:59:59', 'a'), live('2026-11-01', '2026-11-30', 'b')]);
ok(r.mixed === false && /比上月多了/.test(r.text), '3 带时间的 ISO 串取前十位照常算整月对整月，不误拦');
const bl = BG.basisList([live('11/01', '11/11', 'a'), live('abc', 'def', 'b')]);
ok(bl.length === 2 && bl.every(b => b.days === null), '3b 认不出的起止日：天数记 null，不是 NaN（Number.isNaN 为假）');
// addMonths 经「和上月同期比」胶囊看
const INTENTS = require(path.join(CF, 'assistant.js')).INTENTS;
const bd = (args, rows) => FU.build({ role: 'boss' }, [{ tool: 'getOutbound', args, result: { text: 'x', table: [{ a: 1 }].concat(rows || []) } }], { INTENTS, qText: '', unitBoss: false, mode: '分析', today: '2026-11-30' });
const cmp = l => l.filter(x => x.t === '和上月同期比')[0];
let c = cmp(bd({ from: '2026-11-30', to: '2026-11-30' }));
ok(c && c.calls && c.calls[1] && c.calls[1].args.from === '2026-10-31' && c.calls[1].args.to === '2026-10-31', '4 11-30 减一月＝10-31（月末对月末）：' + JSON.stringify(c && c.calls && c.calls[1] && c.calls[1].args));
c = cmp(bd({ from: '2026-03-31', to: '2026-03-31' }));
ok(c && c.calls && c.calls[1].args.from === '2026-02-28', '5 03-31 减一月＝02-28（平年二月末）：' + JSON.stringify(c && c.calls && c.calls[1] && c.calls[1].args));
c = cmp(bd({ from: '2026-11-15', to: '2026-11-15' }));
ok(c && c.calls && c.calls[1].args.from === '2026-10-15', '6 非月末照旧同号（11-15→10-15）');
// 胶囊带 month／days／period
const L = bd({ days: 7, period: 'week' });
const byS = L.filter(x => x.t !== '和上月同期比' && x.calls && x.calls.some(k => k.tool === 'getOutbound'));
ok(byS.length > 0 && byS.every(x => x.calls.every(k => k.args.days === 7 && k.args.period === 'week')), '7 上一问是 days=7／period=week：胶囊固定取数同样带上（' + JSON.stringify(byS.map(x => x.calls.map(k => k.args))) + '）');
// 「和上月同期比」：带 days／month／period 时照样出，两次取数化成明确起止、跟本问对齐（审核退补②）
const A = a => { const c = cmp(bd(a)); return c && c.calls && c.calls.map(k => k.args.from + '~' + k.args.to + (k.args.days || k.args.month || k.args.period ? '!带了含糊参数' : '')).join('｜'); };
ok(A({ days: 7 }) === '2026-11-24~2026-11-30｜2026-10-24~2026-10-30', '8a days=7：近 7 天对上月同一段（11-12 审查裁定：两段一样长，不再对上 8 天）（实得 ' + A({ days: 7 }) + '）');
ok(A({ month: '2026-10' }) === '2026-10-01~2026-10-31｜2026-09-01~2026-09-30', '8b month=2026-10：整月对上上月整月，月末对月末（实得 ' + A({ month: '2026-10' }) + '）');
ok(A({ period: 'month' }) === '2026-11-01~2026-11-30｜2026-10-01~2026-10-31', '8c period=month：本月至今对上月（11-30 是月末，对 10-31；实得 ' + A({ period: 'month' }) + '）');
ok(A({ period: 'week' }) === '2026-11-30~2026-11-30｜2026-10-31~2026-10-31', '8d period=week：本周至今（11-30 周一）对上月（月末对月末；实得 ' + A({ period: 'week' }) + '）');
ok(A({ period: 'quarter' }) == null, '8e 认不出的时段：不出这条胶囊，不乱对');
ok(A({}) === '2026-11-30~2026-11-30｜2026-10-31~2026-10-31', '8f 【反向】什么时段都没说：照旧按今天对上月（月末对月末；实得 ' + A({}) + '）');
const M = FU.build({ role: 'boss' }, [{ tool: 'getMargin', args: { month: '2026-10' }, result: { text: 'x', table: [{ a: 1 }] } }], { INTENTS, qText: '', unitBoss: false, mode: '分析', today: '2026-11-30' });
ok(M.some(x => x.calls && x.calls.length && x.calls.every(k => k.args.month === '2026-10')), '9 getMargin month=2026-10：按规格／按客户／看成交 都带 month');
console.log('d7001：' + (bad ? '有红 ' + bad : '全绿')); process.exit(bad ? 1 : 0);
