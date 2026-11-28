// d3061 · 问088 评测与运维只读工具
// 覆盖：L200 通用不得调／L211 点踩率线索／L224 拦截层／L225 分诊顺序／L231 出题人审／L232 重试与分工具 token／L233 抽样核数
//       L234 快档只报正确性／L238 合理率／L241 模糊题只观察／L242 多日均值／L243 同快照一致率／L258 分布对比／L262 高频问法
//       L264 周报覆盖度／L265 聚类／L269 读集合白名单／L270 守则指纹
// 反证：D3061_MUT=<k> 撤掉对应修复必须有断言变红。末行「共 N 项，通过 M，失败 K」。
const fs = require('fs'), path = require('path');
const MUT = process.env.D3061_MUT || '';
const A = 'lab/aieval/', CF = 'cloudfunctions/ai/';
const MUTS = {
  not_call: [A + 'grade.js', "const hit = ex.mustNotCall.filter(n => called.indexOf(n) >= 0);", "const hit = [];"],
  fuzzy: [A + 'grade.js', "if (c.fuzzy === true) return", "if (false) return"],
  layer: [A + 'ops088.js', "return /^严·/.test(String(name)) ? '严格项' : '其他';", "return '其他';"],
  ablate: [A + 'ops088.js', "const skip = new Set(ablate || []);", "const skip = new Set();"],
  admit: [A + 'ops088.js', "(x.reviewed === true ? train : pending).push(x);", "train.push(x);"],
  heldout: [A + 'ops088.js', "if (x.split === 'heldout') { refused.push(x); return; }", ""],
  retry: [A + 'callstats.js', "forcedRetry: Number(run && run.forcedRetries) || 0,", "forcedRetry: 0,"],
  tooltok: [A + 'callstats.js', "(Number(c.tokens) || 0)", "0"],
  audit: [A + 'ops088.js', "if (Array.isArray(l.unverified) && l.unverified.length) why.push", "if (false) why.push"],
  rate: [A + 'ops088.js', "const f = side => { const a = v.filter(x => x.side === side);", "const f = side => { const a = v;"],
  mean: [A + 'ops088.js', "mean: rates.reduce((a, b) => a + b, 0) / rates.length", "mean: rates[0]"],
  consist: [A + 'ops088.js', "rate: n ? top / n : null", "rate: n ? 1 : null"],
  dist: [A + 'ops088.js', "missing: tops.filter(t => !have.has(t.q))", "missing: []"],
  top: [A + 'ops088.js', ".sort((a, b) => b.n - a.n || (a.q < b.q ? -1 : 1)).slice(0, n || 20)", ".slice(0, n || 20)"],
  cover: [A + 'ops088.js', "if (text.indexOf(String(o).replace(/\\s+/g, '')) < 0) miss.loss.push(o);", ""],
  cluster: [A + 'ops088.js', ".filter(x => x.n >= (minN || 3))", ""],
  readwl: [CF + 'data.js', "if (READ_COLLS.indexOf(coll) < 0) throw", "if (false) throw"],
  readlist: [CF + 'data.js', "'orders', 'plans', 'prices',", "'plans', 'prices',"],
  gwatch: [A + 'tools/guidewatch.js', "else if (!base || base[f] !== cur[f]) d.push", "else if (false) d.push"],
  triage: [A + 'rubric.md', "先核底层数据", "先改提示词"],
  tier: [A + '../../docs/审查分档.md', "快档审查者只报正确性缺口", "快档审查者报所有意见"]
};
if (MUT) {
  const m = MUTS[MUT]; if (!m) { console.log('没有这个反证 ' + MUT); process.exit(3); }
  const rd = fs.readFileSync, root = path.join(__dirname, '..');
  fs.readFileSync = function (f, ...rest) {
    const t = rd.call(this, f, ...rest);
    if (typeof t !== 'string' || path.resolve(String(f)) !== path.resolve(root, m[0])) return t;
    if (t.indexOf(m[1]) < 0) { console.log('撤修锚点没找到 ' + MUT); process.exit(3); }
    return t.split(m[1]).join(m[2]);
  };
}
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const root = path.join(__dirname, '..');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
(async () => {
  const G = require('./aieval/grade'), OPS = require('./aieval/ops088'), CS = require('./aieval/callstats'), GW = require('./aieval/tools/guidewatch');
  // L200
  const c1 = { q: '你好', expect: { mustNotCall: ['getMargin'] } };
  ok(G.grade(c1, { text: '您好，有什么可以帮您', tools: [], calls: [] }).pass, 'L200 没调点名的工具：过');
  const g1 = G.grade(c1, { text: '您好', tools: ['getMargin'], calls: [{ name: 'getMargin', args: {} }] });
  ok(!g1.pass && g1.checks.some(x => x.name === 'mustNotCall' && !x.ok), 'L200 调了点名的工具：判不过（不管顺序）');
  ok(!G.grade(c1, { text: '好', tools: ['getStock', 'getMargin'], calls: [{ name: 'getStock', args: {} }, { name: 'getMargin', args: {} }] }).pass, 'L200 先调别的后调点名的，同样不过');
  // L241
  const fz = { q: '那个咋样', fuzzy: true, expect: { tools: ['getStock'], number: true } };
  const gf = G.grade(fz, { text: '不清楚', tools: [], calls: [], toolOut: [] });
  ok(gf.observe === true && gf.pass === true && gf.observed.some(x => !x.ok), 'L241 模糊题：判分项照算记在 observed，不计分');
  const gn = G.grade({ q: '那个咋样', expect: { tools: ['getStock'] } }, { text: '不清楚', tools: [], calls: [], toolOut: [] });
  ok(gn.pass === false && !gn.observe, 'L241 没标模糊的同样一题：照旧判不过（没放宽）');
  const cases = JSON.parse(read('lab/aieval/cases.json'));
  ok(!cases.some(c => c.fuzzy), 'L241 现有用例一个都没标模糊：既有判分一条没松');
  // L211
  ok(/线索口径/.test(OPS.badRateLine(40, 3)) && /7\.5%/.test(OPS.badRateLine(40, 3)) && /无样本/.test(OPS.badRateLine(0, 0)), 'L211 点踩率只当线索：写明口径，无样本不除零');
  ok(/点踩率只当线索，不当质量分/.test(read('lab/aieval/rubric.md')), 'L211 规程里写明点踩率不当质量分');
  // L224
  const rows = [{ id: 'a', grade: { checks: [{ name: 'tools', ok: false }, { name: 'grounded', ok: false }] } }, { id: 'b', grade: { checks: [{ name: 'noLeak', ok: false }, { name: '严·x', ok: false }] } }, { id: 'c', grade: { checks: [{ name: 'tools', ok: true }] } }];
  ok(OPS.layerOf('tools') === '工具选择' && OPS.layerOf('grounded') === '核数' && OPS.layerOf('noLeak') === '泄露与越权' && OPS.layerOf('严·x') === '严格项', 'L224 判分项归到拦截层（含严格项）');
  ok(/拦在 工具选择、核数 层/.test(OPS.layerLine(rows[0])) && OPS.layerLine(rows[2]) === 'c：通过', 'L224 结果行写明哪一层拦下');
  const t0 = OPS.layerTable(rows), t1 = OPS.layerTable(rows, ['工具选择', '核数']);
  ok(t0.fail === 2 && t0.byLayer['工具选择'] === 1 && t1.fail === 1 && !t1.byLayer['核数'], 'L224 消融：去掉某些层后重算，失败数随之变化');
  ok(/拦在 /.test(read('lab/aieval/run.js')) && /OPS\.failLayers/.test(read('lab/aieval/run.js')), 'L224 评测跑分的结果行已接入拦截层标签');
  // L225
  ok(OPS.TRIAGE[0].indexOf('先核底层数据') === 0 && /先核底层数据（库里原始记录、工具返回）是不是对的/.test(read('lab/aieval/rubric.md')), 'L225 分诊第一步是先核底层数据，规程里写明');
  // L231
  const ad = OPS.admit([{ q: 'a', reviewed: true }, { q: 'b' }, { q: 'c', reviewed: true, split: 'heldout' }, { q: '' }]);
  ok(ad.train.length === 1 && ad.pending.length === 1 && ad.refused.length === 1, 'L231 模型出的题：人审过才入 train，没审的待审，留出卷一律拒');
  // L232
  const cs = CS.statsOf({ calls: [{ name: 'getStock', args: {}, tokens: 120 }, { name: 'getStock', args: { a: 1 }, tokens: 80 }, { name: 'getMargin', args: {}, tokens: 50 }], toolOut: [], forcedRetries: 2 });
  ok(cs.forcedRetry === 2 && cs.perTool.getStock === 200 && cs.perTool.getMargin === 50, 'L232 强制先查的重试数、分工具 token');
  const ag = CS.aggregate([{ id: 'x', n: 1, cs }, { id: 'y', n: 1, cs: CS.statsOf({ calls: [{ name: 'getStock', args: {}, tokens: 10 }], forcedRetries: 1 }) }]);
  ok(ag.forcedRetry === 3 && ag.toolTokens.getStock === 210 && ag.forcedRetryTop[0] === 'x#1×2', 'L232 汇总：重试数合计、分工具 token 合计、点名重试最多的题');
  // L233
  const logs = [];
  for (let i = 0; i < 30; i++) logs.push({ _id: 'l' + i, action: 'assistant', calls: [{ prompt: '问' + i, output: i % 3 === 0 ? '库存 12.5 吨' : '好的' }], toolArgs: i % 6 === 0 ? [{}] : [], unverified: i % 5 === 0 ? ['12.5'] : [], fallback: i === 7 });
  logs.push({ _id: 'inc', action: 'assistant', incog: true, calls: [{ prompt: '无痕', output: '库存 99 吨' }] });
  const au = OPS.auditLogs(logs, { n: 30, seed: 's' });
  ok(au.total === 30 && au.sampled === 30 && au.flagged.some(f => f.id === 'l0' && f.why.some(w => /核数拦过/.test(w))) && au.flagged.some(f => f.id === 'l7' && f.why.indexOf('走了兜底') >= 0) && au.flagged.some(f => f.id === 'l3' && f.why.some(w => /没调工具/.test(w))), 'L233 抽样核数：核数拦过、兜底、有业务数没调工具都标出；无痕不进样');
  ok(OPS.auditLogs(logs, { n: 5, seed: 's' }).sampled === 5 && JSON.stringify(OPS.auditLogs(logs, { n: 5, seed: 's' })) === JSON.stringify(OPS.auditLogs(logs, { n: 5, seed: 's' })), 'L233 抽样同一种子结果固定，可复核');
  ok(!/require\(['"]wx-server-sdk|cloud\.database|setInterval|cron|定时触发/.test(read('lab/aieval/ops088.js')), 'L233 脚本只读离线导出：不连云库、不挂定时');
  // L234
  ok(/快档审查者只报正确性缺口/.test(read('docs/审查分档.md')), 'L234 审查分档写明快档只报正确性缺口');
  // L238
  const rr = OPS.reasonableRate([{ side: 'pass', reasonable: true }, { side: 'pass', reasonable: false }, { side: 'fail', reasonable: true }, { side: 'fail', reasonable: true }]);
  ok(rr.n === 4 && rr.all === 0.75 && rr.pass === 0.5 && rr.fail === 1, 'L238 判分合理率：总、通过侧、失败侧分开算');
  const sm = OPS.sampleForReview([{ id: 'p1', grade: { pass: true } }, { id: 'p2', grade: { pass: true } }, { id: 'f1', grade: { pass: false } }, { id: 'e1', grade: { pass: false, pipe: true } }], 2, 's');
  ok(sm.pass.length === 1 && sm.fail.length === 1 && sm.fail[0].id === 'f1', 'L238 抽样导出：通过、失败各抽一半，管道问题不算失败');
  // L242
  const mo = OPS.meanOver([{ slot: '2026-10-18 上午', passed: 20, total: 20 }, { slot: '2026-10-18 晚上', passed: 16, total: 20 }, { slot: '2026-10-19 上午', passed: 18, total: 20 }]);
  ok(mo.n === 3 && mo.days === 2 && Math.abs(mo.mean - 0.9) < 1e-9 && mo.min === 0.8 && mo.max === 1, 'L242 多日多时段各一轮取均值，同时报最低最高');
  // L243
  ok(OPS.consistency(['甲', '甲', '乙', '甲']).rate === 0.75 && OPS.consistency(['甲 ', '甲']).rate === 1 && OPS.consistency([]).rate === null, 'L243 同快照连跑一致率（空白不算差异，空集不除零）');
  // L258 / L262 / L265
  const tl = [];
  const add = (q, n, extra) => { for (let i = 0; i < n; i++) tl.push(Object.assign({ _id: q + i, action: 'assistant', calls: [{ prompt: q.replace('#', String(10 + i)) }] }, extra || {})); };
  add('今天挂牌价', 3); add('Φ#的库存多少', 5); add('只问一次的', 1);
  const tp = OPS.topPhrases(tl, 20, 2);
  ok(tp.length === 2 && tp[0].n === 5 && tp[1].n === 3, 'L262 前 N 类问法：数字归一后合并计数，只出现一次的不算');
  const dc = OPS.distCompare(tl, [{ q: '今天挂牌价' }], 20);
  ok(dc.missing.length === 1 && dc.missing[0].n === 5 && dc.covered === 1, 'L258 线上问法分布对比评测题：线上高频而评测里没有的列出来');
  const cl = [];
  for (let i = 0; i < 4; i++) cl.push({ _id: 'c' + i, action: 'assistant', calls: [{ prompt: '没人踩的坏题' }], unverified: ['1.5'] });
  cl.push({ _id: 'z', action: 'assistant', calls: [{ prompt: '只坏一次' }], fallback: true }, { _id: 'z2', action: 'assistant', calls: [{ prompt: '已有人踩' }], fallback: true, bad: { why: ['数不对'] } });
  const cc = OPS.clusterLogs(cl, 3);
  ok(cc.length === 1 && cc[0].n === 4, 'L265 聚类：程序标了问题却没人点踩的按问法聚，少于阈值与已点踩的不算');
  // L264
  const wc = OPS.weeklyCoverage({ lines: ['本周亏损单 SJTH-001 已列出', '风险规格 Φ16×9000 库存偏高'] }, { lossOrders: ['SJTH-001', 'SJTH-002'], riskSpecs: ['Φ16×9000', 'Φ20×9000'] });
  ok(wc.need === 4 && wc.missLoss[0] === 'SJTH-002' && wc.missRisk[0] === 'Φ20×9000' && wc.rate === 0.5, 'L264 周报覆盖度：漏报亏损单、漏提风险规格都算缺');
  // L269
  require('./clock_after_launch');
  const D = require('./load').load(CF + 'data.js');
  let threw = '';
  try { await D.all('secret_coll', {}); } catch (e) { threw = e.message; }
  ok(/没登记/.test(threw) && D.READ_COLLS.indexOf('secret_coll') < 0, 'L269 读没登记的集合：直接抛，不放行');
  const lits = new Set();
  fs.readdirSync(path.join(root, CF)).filter(f => /\.js$/.test(f)).forEach(f => { (read(CF + f).match(/(?:^|[^a-zA-Z_.])all\(\s*'([a-zA-Z_0-9]+)'|data\.all\(\s*'([a-zA-Z_0-9]+)'/gm) || []).forEach(m => lits.add(m.replace(/.*'([^']+)'.*/, '$1'))); });
  const missing = [...lits].filter(x => D.READ_COLLS.indexOf(x) < 0);
  ok(lits.size >= 8 && !missing.length, 'L269 代码里读到的集合（' + lits.size + ' 个）全在白名单里' + (missing.length ? '，缺：' + missing.join('、') : ''));
  // L270
  const cur = GW.read(), base = JSON.parse(read('lab/aieval/守则指纹.json'));
  ok(GW.compare(cur, base).length === 0, 'L270 守则、示范库与封存指纹一致');
  const fake = Object.assign({}, cur, { 'guide.js': 'deadbeef' });
  ok(GW.compare(fake, base).length === 1 && /guide\.js/.test(GW.compare(fake, base)[0]) && GW.compare({ 'guide.js': null, 'guide_shots.json': cur['guide_shots.json'] }, base).some(x => /读不到/.test(x)), 'L270 守则被改：报差异；读不到：不静默通过');
  const cp = require('child_process');
  const run = () => cp.spawnSync('node', [path.join(__dirname, 'aieval/tools/guidewatch.js')], { encoding: 'utf8' });
  const r = run();
  ok(r.status === 0 && /守则未变/.test(r.stdout), 'L270 命令行：未变退出码 0');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})().catch(e => { console.log('失败 抛错 ' + e.stack); console.log('共 ' + (N + 1) + ' 项，通过 ' + M + '，失败 ' + (K + 1)); process.exit(1); });
