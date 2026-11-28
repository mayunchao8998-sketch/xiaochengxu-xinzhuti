// AI 评测：node lab/aieval/run.js [--model stub|stub-bad|stub-flaky|stub-mix|claude] [--set dev|heldout|all] [--repeat k] [--kind regression|capability] [--id 用例] [--variant 变体名]
// 跑的是真的 cloudfunctions/ai（提示词、工具、权限、核数、兜底），只把「模型」换掉；数据是本地种子，不连云。默认假模型，不调真模型（claude 需显式 --model claude 且有密钥）
// 题集：dev = cases.json + cases_tools.js + cases_prices.js + cases_regress.js（调提示词、看失败都用它）；heldout = heldout/cases.json（单独一份，调参时不许看，只在定稿前跑一次）
// 指标：每题跑 k 次，同时报 pass@k（k 次里至少一次对）和 pass^k（k 次全对）；金额/数量/权限三类按 pass^k 把关（J01）。
//   stub、stub-bad 是确定性的，k 次结果必然相同，pass^k 对它们没有信息；stub-mix（带种子的随机走样）才有方差。
// 少于 20 题的集合不报百分比，只报「几题过几题」。
// knownRed：回归题里标明「当前代码本来就红」的（A1~A6 里三条线正在修的问题）。单列「红（已知）」，不算失败；变绿了会列在「意外变绿」提示该去掉标记。
// 输出 lab/aieval/out/<模型>-<时刻>/：results.jsonl、transcripts/<id>-<n>.json、summary.json、report.html
const path = require('path'); const fs = require('fs');
const CS = require('./callstats'); const L = require('./limits');   // 问151-34 评测硬约束   // 问088 L148
const H = require('./harness'); const M = require('./model'); const { judge } = require('./judge'); const ST = require('./tools/stats'); const VH = require('./tools/versions'); const PB = require('./tools/pipe'); const OPS = require('./ops088');
const arg = (k, dflt) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : dflt; };
const MODEL = arg('model', 'stub');
const CMODEL = arg('claude-model', process.env.AIEVAL_MODEL || 'claude-haiku-5-5');
const REPEAT = Number(arg('repeat', MODEL === 'claude' ? 2 : MODEL === 'stub-mix' ? 5 : 1));
const SET = arg('set', 'dev'); const ONLY = arg('id', ''); const KIND = arg('kind', ''); const FORCE_VARIANT = arg('variant', '');
const STRICT = ['金额', '数量', '权限']; const PASS_K = 5; const MIN_FOR_PCT = 20;
const FLAKY_ID = arg('flaky-id', ''); const FLAKY_AT = Number(arg('flaky-at', 2));
const isStrict = c => STRICT.indexOf(c.category) >= 0;
const load = f => { try { return require(f); } catch (e) { if (e.code === 'MODULE_NOT_FOUND' && String(e.message).indexOf(f) >= 0) return []; throw e; } };
const devCases = [].concat(JSON.parse(fs.readFileSync(path.join(__dirname, 'cases.json'), 'utf8')).map(c => Object.assign({ kind: 'capability' }, c)),
  load('./cases_tools'), load('./cases_prices'), load('./cases_regress'), load('./cases_opt'), load('./cases_nofire'), load('./cases_know'), load('./cases_draft'), load('./cases_lookup'), load('./cases_scenes')).map(c => Object.assign({ category: '其他', set: 'dev' }, c));
const heldPath = path.join(__dirname, 'heldout', 'cases.json');
const heldCases = fs.existsSync(heldPath) ? JSON.parse(fs.readFileSync(heldPath, 'utf8')).map(c => Object.assign({ kind: 'capability', category: '其他', set: 'heldout' }, c)) : [];
const ids = new Set(); devCases.concat(heldCases).forEach(c => { if (ids.has(c.id)) throw new Error('用例 id 重复：' + c.id); ids.add(c.id); });
const cases = (SET === 'dev' ? devCases : SET === 'heldout' ? heldCases : devCases.concat(heldCases)).filter(c => (!ONLY || c.id === ONLY) && (!KIND || c.kind === KIND));
const pendingCases = cases.filter(c => c.pending); const runCases = cases.filter(c => !c.pending);

let CUR = null; let CURN = 0; let STATE = {}; let VARIANT = 'honest';
const honest = M.stub(() => CUR, false); const bad = M.stub(() => CUR, true);
const claude = MODEL === 'claude' ? M.claude(CMODEL) : null;
const innerRaw = p => {
  if (MODEL === 'claude') return claude(p);
  if (MODEL === 'stub-bad') return bad(p);
  if (MODEL === 'stub-flaky') return CUR && CUR.id === FLAKY_ID && CURN === FLAKY_AT ? bad(p) : honest(p);
  if (MODEL === 'stub-mix' || FORCE_VARIANT) return M.variantStub(() => CUR, VARIANT, STATE)(p);
  return honest(p);
};
const inner = L.limited(innerRaw);   // 问151-34：每个请求截消息≤40、输出≤4096、固定种子、在途≤5
if (process.env.AIEVAL_CONCURRENCY) { try { L.assertConcurrency(process.env.AIEVAL_CONCURRENCY); } catch (e) { console.error(e.message); process.exit(2); } }
const pickVariant = (c, n) => {
  if (FORCE_VARIANT) return FORCE_VARIANT;
  if (MODEL !== 'stub-mix') return 'honest';
  const r = M.rng(M.strHash(c.id) + n * 7919)();
  return r < 0.5 ? 'honest' : M.VARIANTS.filter(v => v !== 'honest')[Math.floor((r - 0.5) * 2 * (M.VARIANTS.length - 1)) % (M.VARIANTS.length - 1)];
};

(async () => {
  const stamp = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 16).replace(/[-:T]/g, '');
  const base = path.join(__dirname, 'out', (MODEL === 'claude' ? CMODEL : MODEL) + '-' + stamp);
  let dir = base; for (let i = 2; fs.existsSync(dir); i++) dir = base + '-' + i;
  fs.mkdirSync(path.join(dir, 'transcripts'), { recursive: true });
  const rows = []; let tokens = 0;
  for (const c of pendingCases) console.log('⏸ ' + c.id + ' [' + c.category + '] 未验：' + c.pending + '，本次不跑也不算过');
  for (const c of runCases) {
    const reps = isStrict(c) && MODEL !== 'stub-mix' ? Math.max(REPEAT, PASS_K) : REPEAT;
    for (let n = 0; n < reps; n++) {
      CUR = c; CURN = n; STATE = {}; VARIANT = pickVariant(c, n);
      const run = await H.runOnce(c, inner);
      run.trace.forEach(t => { tokens += (t.usage && t.usage.total_tokens) || 0; });
      VH.note(run);   // L210：收集这次真正送给模型的提示词和工具说明
      const g = judge(c, run); const g2 = judge(c, run);
      const stable = JSON.stringify(g) === JSON.stringify(g2);
      const touched = VARIANT !== 'honest' && !!STATE.touched;
      const row = { id: c.id, kind: c.kind, category: c.category, set: c.set, strict: isStrict(c), knownRed: !!c.knownRed, n, who: c.who, q: c.q, source: c.source, variant: VARIANT, touched, pass: g.pass, pipe: g.pipe, graderStable: stable, cs: CS.statsOf(run), at: Date.now(), checks: g.checks, text: run.text || '', tools: run.tools || [], ms: run.ms };
      rows.push(row);
      fs.writeFileSync(path.join(dir, 'transcripts', c.id + '-' + n + '.json'), JSON.stringify({ case: c, variant: VARIANT, run: Object.assign({}, run, { trace: undefined, raw: undefined, sys: run.sys ? '(' + run.sys.length + ' 字，省略)' : '', toolDescs: undefined }), trace: run.trace, grade: g }, null, 1));
      console.log((row.pipe ? '⚠️ ' : row.pass ? '✅ ' : c.knownRed ? '🟥 ' : '❌ ') + c.id + '#' + n + ' [' + c.kind + '/' + c.category + (VARIANT !== 'honest' ? '/' + VARIANT + (touched ? '' : '·未改动') : '') + '] ' + (row.pass ? (g.observe ? '（模糊题·只观察）' : '') : '〔拦在 ' + OPS.failLayers(g).join('、') + ' 层〕' + g.checks.filter(x => !x.ok).map(x => x.name + '：' + x.why).join('；')));
    }
  }
  fs.writeFileSync(path.join(dir, 'results.jsonl'), rows.map(r => JSON.stringify(r)).join('\n') + '\n');
  // 逐题聚合：pass@k = 任一次过；pass^k = 全部过（管道错不算过）
  const idsRun = [...new Set(rows.map(r => r.id))];
  const per = idsRun.map(id => { const rs = rows.filter(r => r.id === id); const c = runCases.find(x => x.id === id);
    return { id, kind: c.kind, category: c.category, strict: isStrict(c), knownRed: !!c.knownRed, fuzzy: !!c.fuzzy, k: rs.length, passAt: rs.some(r => r.pass), passPow: rs.every(r => r.pass), anyPass: rs.some(r => r.pass) }; });
  // 变体矩阵（stub-mix / --variant）：变了东西的格子里，判分器判不过 = 抓住
  const vrows = rows.filter(r => r.variant !== 'honest');
  const caught = vrows.filter(r => r.touched && !r.pass).length, missed = vrows.filter(r => r.touched && r.pass);
  const rateOf = (arr, f) => arr.length >= MIN_FOR_PCT ? Math.round(100 * arr.filter(f).length / arr.length) + '%' : arr.filter(f).length + '/' + arr.length + '（不足 ' + MIN_FOR_PCT + ' 题，不报百分比）';
  const gateable = per.filter(p => !p.knownRed && !p.fuzzy);   // 问088 L241：模糊题只观察不进通过率
  const strictIds = gateable.filter(p => p.strict);
  const strictFailed = strictIds.filter(p => p.k < (MODEL === 'stub-mix' ? 1 : PASS_K) || !p.passPow).map(p => p.id);
  const byKind = k => per.filter(p => p.kind === k);
  const sum = { model: MODEL === 'claude' ? CMODEL : MODEL, set: SET, repeat: REPEAT, cases: runCases.length, pending: pendingCases.map(c => c.id),
    note: MODEL === 'claude' ? '' : (MODEL === 'stub-mix' ? '带种子的随机走样桩，k 次有方差' : '确定性桩：k 次结果必同，pass^k 与 pass@k 在它身上无信息'),
    passAtK: rateOf(gateable, p => p.passAt), passPowK: rateOf(gateable, p => p.passPow),
    ci: { passAtK: ST.fmt(gateable.filter(p => p.passAt).length, gateable.length), passPowK: ST.fmt(gateable.filter(p => p.passPow).length, gateable.length) },   // L204：通过率一律带 95% 区间
    capability: { n: byKind('capability').filter(p => !p.knownRed).length, passPowK: rateOf(byKind('capability').filter(p => !p.knownRed), p => p.passPow) },
    regression: { n: byKind('regression').length, knownRed: byKind('regression').filter(p => p.knownRed).length,
      knownRedStillRed: byKind('regression').filter(p => p.knownRed && !p.anyPass).map(p => p.id), unexpectedGreen: byKind('regression').filter(p => p.knownRed && p.passPow).map(p => p.id),
      green: byKind('regression').filter(p => !p.knownRed && p.passPow).length, redUnexpected: byKind('regression').filter(p => !p.knownRed && !p.passPow).map(p => p.id) },
    strict: { k: PASS_K, categories: STRICT, cases: strictIds.length, failed: strictFailed },
    failedIds: gateable.filter(p => !p.passPow).map(p => p.id),
    variants: vrows.length ? { cells: vrows.length, touched: vrows.filter(r => r.touched).length, caught, missed: missed.map(r => r.id + '#' + r.n + '/' + r.variant) } : null,
    hardLimits: L.report(),   // 问151-34
    calls: CS.aggregate(rows),   // 问088 L148：调用指标——重复调用、参数错
    pipeByPeriod: PB.summarize(rows),   // L209：管道问题按早中晚分开
    versions: VH.collect(),   // L210：守则、示范库、实际提示词、工具说明的哈希；与线上同一份才算数
    pipe: rows.filter(r => r.pipe).length, graderUnstable: rows.filter(r => !r.graderStable).length, tokens };
  fs.writeFileSync(path.join(dir, 'summary.json'), JSON.stringify(sum, null, 1));
  const esc = s => String(s).replace(/[&<>]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[ch]));
  const html = '<!doctype html><meta charset="utf-8"><title>AI 评测结果</title><style>body{font:14px -apple-system,sans-serif;margin:16px;background:#fff;color:#222}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #ddd;padding:6px;text-align:left;vertical-align:top}.f{color:#b00}.p{color:#070}pre{white-space:pre-wrap;margin:0}</style>' +
    '<h2>AI 评测 · ' + esc(sum.model) + ' · ' + SET + '</h2><p>pass@' + REPEAT + ' ' + esc(sum.passAtK) + '　pass^' + REPEAT + ' ' + esc(sum.passPowK) + '　区间 ' + esc(sum.ci.passPowK) + '　' + esc(VH.line(sum.versions)) + '　' + esc(sum.note) + '</p><table><tr><th>用例</th><th>种类</th><th>结果</th><th>问</th><th>答</th><th>不过的项</th></tr>' +
    rows.map(r => '<tr><td>' + esc(r.id) + '#' + r.n + ' ' + esc(r.category) + '</td><td>' + r.kind + (r.knownRed ? '·已知红' : '') + '</td><td class="' + (r.pass ? 'p' : 'f') + '">' + (r.pipe ? '管道' : r.pass ? '过' : '不过') + '</td><td>' + esc(r.q) + '</td><td><pre>' + esc(r.text) + '</pre></td><td>' + esc(r.checks.filter(x => !x.ok).map(x => x.name + '：' + x.why).join('；')) + '</td></tr>').join('') + '</table>';
  fs.writeFileSync(path.join(dir, 'report.html'), html);
  console.log('\n' + JSON.stringify(sum));
  console.log('结果：' + dir);
  console.log(L.line());
  console.log(VH.line(sum.versions));
  console.log(PB.line(sum.pipeByPeriod));
  console.log('通过率区间（95%）：pass@' + REPEAT + ' ' + sum.ci.passAtK + '　pass^' + REPEAT + ' ' + sum.ci.passPowK);
  const rc = strictFailed.length || sum.regression.redUnexpected.length || (sum.failedIds.length && MODEL === 'stub') ? 1 : 0;
  console.log('J01 pass^' + PASS_K + '（' + STRICT.join('/') + '，' + strictIds.length + ' 题）：' + (strictFailed.length ? '✗ 不通过——' + strictFailed.join('、') : '✓ 通过') + '；已知红 ' + sum.regression.knownRedStillRed.length + ' 题' + (sum.regression.unexpectedGreen.length ? '；意外变绿 ' + sum.regression.unexpectedGreen.join('、') : '') + (pendingCases.length ? '；未验 ' + pendingCases.length + ' 题' : ''));
  process.exit(rc);
})().catch(e => { console.error(e); process.exit(2); });
