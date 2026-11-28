// -*- coding: utf-8 -*-
// d6955 问953 第 11 轮真调（11-11 12:36）分诊后的两处程序层修（轮2 无原话待诊、轮16 属口径待裁，见交回）：
//  ① 轮3「上个月呢」仍报本月数：上一问是点选送来的「2026-11-01 到 2026-11-11毛利按规格看」，折进「上个月」后显式日期区间还在，
//     两个时段并存、模型按日期报了本月 → carry219 换时段词时一并换掉显式日期区间（指代接句层）
//  ② 轮6「那客户呢」被反问「哪家客户」：只换看数维度的短追问没有接上一问 → carry219 新增维度追问（客户／规格／业务经理／业务员／仓库），
//     接上一条完整问句并把原来的「按…看」换成这一个（指代接句层）
//  ③ 轮9「13 天」与「13.5 天」同屏矛盾：getRunout 整天取整、研判块 toFixed(1) → judgex 的可撑天数统一按整天（输出格式层）
// 反证：D6955_MUT=range 撤掉日期区间剥离 → ①红；=axis 撤掉维度追问 → ②红；=days 恢复 toFixed(1) → ③红
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./load');
const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
const MUT = process.env.D6955_MUT || '';
function loadPatched(file) {
  let src = fs.readFileSync(path.join(AI, file), 'utf8');
  if (MUT === 'range' && file === 'carry219.js') src = src.replace("prev.replace(DATE_RANGE, '').replace(DATE_ISO, '').replace(TIME_G, '')", "prev.replace(TIME_G, '')");
  if (MUT === 'axis' && file === 'carry219.js') src = src.replace('if (ax && !per && !dbt) {', 'if (false) {');
  if (MUT === 'days' && file === 'judgex.js') src = src.replace('const days0 = x => String(Math.round(Number(x)));', 'const days0 = x => Number(x).toFixed(1);');
  const m = new module.constructor(path.join(AI, file), module); m.filename = path.join(AI, file); m.paths = module.paths.concat(require('module')._nodeModulePaths(AI));
  m._compile(src, path.join(AI, file)); return m.exports;
}
const C = loadPatched('carry219.js'), JX = loadPatched('judgex.js'), asst = require(path.join(AI, 'assistant.js'));
let N = 0, K = 0; const ok = (c, m) => { N++; if (!c) K++; console.log((c ? '  ✅ ' : '  ❌ ') + m); };
const hist = a => a.map((x, i) => ({ role: i % 2 ? 'assistant' : 'user', content: x }));
(async () => {
  // ① 日期区间
  const r1 = C.rewrite('上个月呢', hist(['本月毛利多少', '答', '2026-11-01 到 2026-11-11毛利按规格看', '答']));
  ok(/上个月/.test(r1) && !/\d{4}-\d{2}-\d{2}/.test(r1) && /毛利按规格看/.test(r1), '①a 点选区间句接「上个月呢」→ 区间去掉、留「毛利按规格看，上个月」：' + r1);
  const r1b = C.rewrite('上个月呢', hist(['2026-11-1至2026-11-11出库多少', '答']));
  ok(/上个月/.test(r1b) && !/2026/.test(r1b), '①b 另一种区间写法（至、月日不补零）同样去掉：' + r1b);
  const r1c = C.rewrite('上个月呢', hist(['本月出了多少货', '答']));
  ok(r1c === '出了多少货，上个月', '①c 没有显式日期的老路不变：' + r1c);
  // ② 维度追问
  const r2 = C.rewrite('那客户呢', hist(['本月出了多少货', '答']));
  ok(r2 === '本月出了多少货，按客户看', '②a 「那客户呢」接上一问：' + r2);
  const r2b = C.rewrite('按规格看', hist(['2026-11-01 到 2026-11-11出库按客户看', '答']));
  ok(r2b === '2026-11-01 到 2026-11-11出库，按规格看', '②b 换维度：原来的「按客户看」换掉，日期不动：' + r2b);
  const r2c = C.rewrite('再按客户看看', hist(['本月出了多少货', '答', '按规格看', '答']));
  ok(r2c === '本月出了多少货，按客户看', '②c 连着追问折进最近完整问句：' + r2c);
  ok(C.rewrite('那客户呢', []) === '那客户呢' && C.rewrite('那客户呢', hist(['客户', '答'])) === '那客户呢', '②d 没有上文／上文太短：不动');
  ok(C.rewrite('这单呢', hist(['本月出了多少货', '答'])) === '这单呢', '②e 别的追问不被误接');
  // ③ 可撑天数同屏一致
  const A = 'Φ18×9000';
  const orders = [{ _id: 'I1', code: 'I1', mode: 'in', date: '2026-10-01', items: [{ spec: A, weight: 200, costAmount: 600000, costPrice: 3000, settled: true }] },
    { _id: 'O1', code: 'O1', mode: 'out', wxStatus: 'done', date: '2026-11-08', items: [{ spec: A, weight: 102, saleAmount: 300000, salePrice: 2941 }] }];
  const env = { orders: async () => orders, prices: async () => [], plans: async () => [], priceDocs: async () => [] };
  const me = { role: 'boss', status: 'active', _openid: 'o-b', orgUnit: '公司领导' };
  const ro = await asst.answer(me, 'runout', { spec: A }, '2026-11-11', env);
  const dRo = (/约能撑 (\S+) 天/.exec(ro.text) || [])[1];
  const jx = await JX.build({ me, outs: [{ tool: 'getRunout', args: {}, result: { data: {}, table: ro.table } }], env, today: '2026-11-11' });
  const all = jx ? JSON.stringify(jx) : '';
  const dJx = (/约可撑 (\S+?) 天/.exec(all) || [])[1];
  ok(!!dRo && !!dJx && dRo === dJx, '③a 同屏两处可撑天数一致（getRunout ' + dRo + '／研判块 ' + dJx + '）');
  const cellDays = (jx && jx.cells || []).filter(c => /可撑（天）/.test(c.k)).map(c => String(c.v));
  ok(cellDays.length > 0 && cellDays.every(v => /^\d+$/.test(v)), '③b 数格里的可撑天数也是整天：' + cellDays.join('、'));
  console.log('共 ' + N + ' 项，通过 ' + (N - K) + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})().catch(e => { console.log('  ❌ 异常 ' + (e && e.stack || e)); process.exit(1); });
