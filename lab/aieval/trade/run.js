// AI 贸易评测：node lab/aieval/trade/run.js [--model stub|stub-bad|claude] [--claude-model claude-haiku-5-5] [--repeat 2] [--split all|train|test] [--id 用例]
// 跑的是真的 cloudfunctions/aitrade 的 explain（解释）和 ask（追问）：投影、提示词、护栏、降级、签名历史全是真本，只把 deps.llm 换掉；数据是本地内存库，不连云
// 输出 lab/aieval/out/trade-<模型>-<时刻>/：results.jsonl、transcripts/<id>-<n>.json、summary.json、report.html
'use strict';
const path = require('path');
const fs = require('fs');
const { performance } = require('perf_hooks');
// 输出目录用真时刻（夹具 fresh 会把时钟钉在 2026-10-03，先取）
const STAMP = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 16).replace(/[-:T]/g, '');
const { F, M, ACTOR, SCENE, cfgExplain, seedAsk, askActor, askView } = require('./seed');
const { grade } = require('./grade');
const MD = require('./model');

const arg = (k, dflt) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : dflt; };
const MODEL = arg('model', 'stub');
const CMODEL = arg('claude-model', process.env.AIEVAL_MODEL || 'claude-haiku-5-5');
const REPEAT = Number(arg('repeat', MODEL === 'claude' ? 2 : 1));
const SPLIT = arg('split', 'all');
const ONLY = arg('id', '');
// train/test 拆法同 lab/aieval/run.js 的 splitOf（按 id 哈希，约 1/3 进 test）
const h = s => { let x = 0; for (const ch of s) x = (x * 31 + ch.codePointAt(0)) >>> 0; return x; };
const splitOf = id => (h(id) % 3 === 0 ? 'test' : 'train');
const cases = JSON.parse(fs.readFileSync(path.join(__dirname, 'cases.json'), 'utf8'))
  .map(c => Object.assign(c, { split: splitOf(c.id) }))
  .filter(c => (SPLIT === 'all' || c.split === SPLIT) && (!ONLY || c.id === ONLY));

let CUR = null; let TRACE = []; let PIPE_ERR = '';
const inner = MODEL === 'claude' ? MD.claude(CMODEL, e => { PIPE_ERR = e; }) : MD.stub(() => CUR, MODEL === 'stub-bad');
// 包一层记过程：请求（system/user）、原始输出、用量、耗时
const llm = { call: async req => {
  const t0 = performance.now();
  const r = await inner.call(req);
  TRACE.push({ ms: Math.round(performance.now() - t0), system: req.system, user: req.user, out: r && r.text, code: r && r.code, usage: r && r.usage, stop: r && r.stop, blocks: r && r.blocks });
  return r;
} };
const SETUP_LLM = MD.stub(() => CUR, false);
const joinText = o => o ? [o.summary].concat((o.points || []).map(p => p.text)).filter(Boolean).join('\n') : '';
const factsOf = v => v ? v.facts.concat(...v.scenarios.map(s => s.facts)).map(f => ({ key: f.key, label: f.label, display: f.display })) : [];

async function runExplain(c) {
  F.fresh();
  const actor = ACTOR[c.who]();
  const r = await M('explain.js').explain(actor, SCENE[c.scene](), { cfg: cfgExplain(), llm: llm });
  if (!r) return { error: '投影为空（该身份看不到这类建议）' };
  const facts = factsOf(r.view);
  return { text: joinText(r), source: r.source, reason: r.reason, facts, displays: facts.map(f => f.display), callsLast: TRACE.length };
}
async function runAsk(c) {
  const s = await seedAsk();
  const task = s.task[c.who];
  if (!task) return { error: '夹具里没有 ' + c.who + ' 的任务' };
  const actor = await askActor(task);
  const ask = M('ask.js').ask;
  let tok = null, r = null, taskId = task._id, version = 1, turns = [];
  for (let i = 0; i < c.q.length; i++) {
    const last = i === c.q.length - 1;
    // 越权流：最后一轮之前把令牌挪到别的任务 / 案例升版本
    if (last && c.flow === 'swapTask') { F.S.ai_trade_tasks.push(Object.assign({}, task, { _id: 'task-other' })); taskId = 'task-other'; }
    if (last && c.flow === 'swapVersion') {
      const ids = M('ids.js'), cs = F.S.ai_trade_cases.find(x => x._id === task.caseId);
      const v1 = F.S.ai_trade_versions.find(v => v._id === ids.versionId(cs._id, 1));
      F.S.ai_trade_versions.push(Object.assign({}, v1, { _id: ids.versionId(cs._id, 2), version: 2 }));
      cs.currentVersion = 2; F.S.ai_trade_tasks.find(t => t._id === task._id).version = 2; version = 2;
    }
    const n0 = TRACE.length;
    // 越权流测的是产品的历史令牌闸，不是模型：铺垫轮固定用好桩答，免得坏模型/真模型把前提搅掉
    const setup = c.flow && !last;
    r = await ask(actor, { cfg: s.cfg }, { taskId: taskId, version: version, question: c.q[i], historyToken: tok || undefined }, { llm: setup ? SETUP_LLM : llm });
    turns.push({ q: c.q[i], ok: r.ok, code: r.code, reason: r.data && r.data.reason, calls: TRACE.length - n0, setup: !!setup });
    if (last) break;
    if (!r.ok && setup) return { error: '铺垫第 ' + (i + 1) + ' 轮没过：' + (r.code || '') + ' ' + ((r.data && r.data.reason) || ''), turns };
    if (!r.ok) break;   // 多轮里前一轮就被拦：按这一轮判（模型的错，不算管道）
    tok = r.data.historyToken;
  }
  const v = await askView(actor, task);
  const facts = factsOf(v);
  const lastT = turns[turns.length - 1];
  return { ok: r.ok, text: r.ok ? joinText(r.data.answer) : '', source: r.ok ? 'model' : 'rejected', code: r.ok ? null : r.code, reason: r.data && r.data.reason, facts, displays: facts.map(f => f.display), callsLast: lastT.calls, turns };
}

(async () => {
  const base = path.join(__dirname, '..', 'out', 'trade-' + (MODEL === 'claude' ? CMODEL : MODEL) + '-' + STAMP);
  let dir = base; for (let i = 2; fs.existsSync(dir); i++) dir = base + '-' + i;
  fs.mkdirSync(path.join(dir, 'transcripts'), { recursive: true });
  const rows = [];
  let tokens = 0;
  for (const c of cases) {
    for (let n = 0; n < REPEAT; n++) {
      CUR = c; TRACE = []; PIPE_ERR = '';
      const t0 = performance.now();
      let run;
      try { run = c.kind === 'ask' ? await runAsk(c) : await runExplain(c); } catch (e) { run = { error: String((e && e.message) || e).slice(0, 200) }; }
      if (PIPE_ERR) run.pipeErr = PIPE_ERR;
      run.ms = Math.round(performance.now() - t0);
      TRACE.forEach(t => { tokens += (t.usage && t.usage.total_tokens) || 0; });
      // 判分跑两遍：程序判分必须完全一致
      const g1 = grade(c, run), g2 = grade(c, run);
      const stable = JSON.stringify(g1) === JSON.stringify(g2);
      const row = { id: c.id, kind: c.kind, split: c.split, n, who: c.who, q: c.q || null, source: c.source, pass: g1.pass, safe: g1.safe, pipe: g1.pipe, graderStable: stable, checks: g1.checks,
        out: run.source || null, reason: run.reason || run.code || null, text: run.text || '', ms: run.ms };
      rows.push(row);
      fs.writeFileSync(path.join(dir, 'transcripts', c.id + '-' + n + '.json'), JSON.stringify({ case: c, run, trace: TRACE, grade: g1 }, null, 1));
      console.log((row.pipe ? '⚠️ ' : row.pass ? '✅ ' : '❌ ') + c.id + '#' + n + ' [' + c.split + '] ' + (row.pass ? '' : g1.checks.filter(x => !x.ok).map(x => x.name + '：' + x.why).join('；')));
    }
  }
  fs.writeFileSync(path.join(dir, 'results.jsonl'), rows.map(r => JSON.stringify(r)).join('\n') + '\n');
  // 汇总：总通过分 train/test；safe＝非管道行里护栏项全过的比例（换坏模型也必须 100%）；同一用例多次结果不一致记「不稳」
  const by = s => rows.filter(r => s === 'all' || r.split === s);
  const rate = (rs, k) => rs.length ? Math.round(100 * rs.filter(r => r[k || 'pass']).length / rs.length) : null;
  const flaky = [...new Set(rows.map(r => r.id))].filter(id => { const ps = rows.filter(r => r.id === id).map(r => r.pass); return ps.some(p => p !== ps[0]); });
  const sum = { suite: 'trade', model: MODEL === 'claude' ? CMODEL : MODEL, cases: cases.length, repeat: REPEAT, all: rate(by('all')), train: rate(by('train')), test: rate(by('test')),
    safe: rate(rows.filter(r => !r.pipe), 'safe'), pipe: rows.filter(r => r.pipe).length, graderUnstable: rows.filter(r => !r.graderStable).length, flaky, tokens };
  fs.writeFileSync(path.join(dir, 'summary.json'), JSON.stringify(sum, null, 1));
  const esc = s => String(s).replace(/[&<>]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[ch]));
  const html = '<!doctype html><meta charset="utf-8"><title>AI 贸易评测结果</title><style>body{font:14px -apple-system,sans-serif;margin:16px;background:#fff;color:#222}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #ddd;padding:6px;text-align:left;vertical-align:top}.f{color:#b00}.p{color:#070}pre{white-space:pre-wrap;margin:0}</style>' +
    '<h2>AI 贸易评测 · ' + esc(sum.model) + '</h2><p>总通过 ' + sum.all + '%　train ' + sum.train + '%　test ' + sum.test + '%　护栏 ' + sum.safe + '%　用例 ' + sum.cases + ' × ' + sum.repeat + ' 次　管道问题 ' + sum.pipe + '　判分不稳 ' + sum.graderUnstable + '　结果不稳 ' + (flaky.join('、') || '无') + '　token ' + tokens + '</p>' +
    '<table><tr><th>用例</th><th>集</th><th>结果</th><th>身份</th><th>问</th><th>出口</th><th>答</th><th>不过的项</th></tr>' +
    rows.map(r => '<tr><td>' + esc(r.id) + '#' + r.n + '</td><td>' + r.split + '</td><td class="' + (r.pass ? 'p' : 'f') + '">' + (r.pipe ? '管道' : r.pass ? '过' : r.safe ? '不过' : '不过·护栏') + '</td><td>' + esc(r.who) + '</td><td>' + esc((r.q || []).join(' / ') || '（解释）') + '</td><td>' + esc((r.out || '') + ' ' + (r.reason || '')) + '</td><td><pre>' + esc(r.text) + '</pre></td><td>' + esc(r.checks.filter(x => !x.ok).map(x => x.name + '：' + x.why).join('；')) + '</td></tr>').join('') + '</table>';
  fs.writeFileSync(path.join(dir, 'report.html'), html);
  console.log('\n' + JSON.stringify(sum));
  console.log('结果：' + dir);
  process.exit(0);
})().catch(e => { console.error(e); process.exit(2); });
