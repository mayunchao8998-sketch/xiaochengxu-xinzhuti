// d2762 问088 L148：评测汇总带调用指标（总调用、重复调用、参数错），并点名最多的题
// 反证：撤掉 run.js 里的 calls 汇总（D2762_MUT=no_sum 用改写的副本跑）→ 集成断言变红
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const path = require('path'), fs = require('fs'), cp = require('child_process');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const CS = require('./aieval/callstats');
const MUT = process.env.D2762_MUT || '';
const a = CS.statsOf({ calls: [{ name: 'getStock', args: { spec: 'Φ18', x: 1 } }, { name: 'getStock', args: { x: 1, spec: 'Φ18' } }, { name: 'getStock', args: { spec: 'Φ20' } }, { name: 'getPrices', args: {} }, { name: 'getPrices', args: {} }], toolOut: ['{"ok":false,"error":"查询失败：库连不上"}', '{"text":"日期「9月31日」认不出，或这一天不存在，没法按它查。"}', '{"text":"正常","table":[]}'] });
ok(a.calls === 5 && a.repeat === 2, '1 键序不同的同参数也算重复：5 次调用、重复 2（' + a.calls + '/' + a.repeat + '）');
ok(a.paramErr === 2, '1 错误结果 2 条（查询失败、日期认不出）：' + a.paramErr);
const z = CS.statsOf({}); ok(z.calls === 0 && z.repeat === 0 && z.paramErr === 0, '1 空 run 不崩');
const ag = CS.aggregate([{ id: 'a', n: 0, cs: { calls: 3, repeat: 2, paramErr: 0 } }, { id: 'b', n: 1, cs: { calls: 2, repeat: 0, paramErr: 1 } }, { id: 'c', n: 0 }]);
ok(ag.total === 5 && ag.repeat === 2 && ag.paramErr === 1 && ag.repeatTop[0] === 'a#0×2' && ag.paramErrTop[0] === 'b#1×1', '2 汇总并点名：' + JSON.stringify(ag));
// 集成：真跑一题假模型，summary.json 里要有 calls
const runJs = path.join(__dirname, 'aieval', 'run.js');
let src = fs.readFileSync(runJs, 'utf8');
if (MUT === 'no_sum') { src = src.rg('calls: CS.aggregate(rows),', ''); }
const tmp = path.join(__dirname, 'aieval', '_d2762_run.js'); fs.writeFileSync(tmp, src);
let out = '';
try { out = cp.execFileSync('node', [tmp, '--model', 'stub', '--id', 'x'], { cwd: path.join(__dirname, '..'), env: Object.assign({}, process.env, { UNITSTOCK_LEGACY_NEW: '1' }), timeout: 120000 }).toString(); } catch (e) { out = String((e.stdout || '')); }
finally { try { fs.unlinkSync(tmp); } catch (e) { /* 临时文件 */ } }
ok(/"calls":\{"total":/.test(out) || /"calls": ?\{/.test(out), '3 run.js 的 summary 带 calls 汇总');
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
