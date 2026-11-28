// 评测运行器：每个功能的 run.js 只需要给出 {name, build(c), grade(c,text), drift()}，其余都在这里。
//   node <功能>/run.js --model stub|stub-bad|claude [--split dev|heldout|all] [--id 用例号] [--claude-model 模型号] [--verbose]
// stub      用每条用例自带的正确输出，必须全过（验管道和判分器不误杀）
// stub-bad  用每条用例自带的若干种错误输出，必须每一种都被判错（反证判分器没有放水）
// claude    真模型。密钥只从环境变量 ANTHROPIC_API_KEY 读，不打印、不落盘；结果里只留判分和模型输出，不留请求头
// 可选钩子（只追加）：surface.post(text) 只对真模型（claude/hunyuan）在判分前调用，用于答后格式化；stub/stub-bad 不经过。build() 返回里带 shots 则记入结果行。
// 留出集规则：dev 用来改提示词、看失败；heldout 只在定稿后跑一次看数，不拿它调提示词。
'use strict';
const fs = require('fs');
const path = require('path');
const M = require('./model');
const PK = require('../../passk');
const OUT = path.join(__dirname, '..', '..', 'out', 'surfaces');

function parseArgs(argv) {
  const a = { model: 'stub', split: 'all', id: '', effort: '', claudeModel: process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5', verbose: false, passk: 0 };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    if (k === '--model') a.model = argv[++i];
    else if (k === '--split') a.split = argv[++i];
    else if (k === '--id') a.id = argv[++i];
    else if (k === '--claude-model') a.claudeModel = argv[++i];
    else if (k === '--effort') a.effort = argv[++i];
    else if (k === '--verbose') a.verbose = true;
    else if (k === '--passk') a.passk = Number(argv[++i]) || 0;   // 问052：金额／数量／权限题连跑 N 次，全对才算过；默认 0＝关
  }
  return a;
}
function loadCases(dir) {
  const dev = JSON.parse(fs.readFileSync(path.join(dir, 'cases.dev.json'), 'utf8'));
  const held = JSON.parse(fs.readFileSync(path.join(dir, 'cases.heldout.json'), 'utf8'));
  return { dev: dev.map(c => Object.assign({ split: 'dev' }, c)), heldout: held.map(c => Object.assign({ split: 'heldout' }, c)) };
}
// 用例本身的体检：缺项、重号、dev 与 heldout 串号都算错
function lint(all, minEach) {
  const errs = [], seen = new Set();
  all.forEach(c => {
    if (!c.id) errs.push('缺 id');
    if (seen.has(c.id)) errs.push('重号 ' + c.id);
    seen.add(c.id);
    if (!c.judges || String(c.judges).length < 4) errs.push(c.id + ' 没写判什么(judges)');
    if (c.input === undefined) errs.push(c.id + ' 没有 input');
    if (!c.stub || c.stub.good === undefined) errs.push(c.id + ' 没有 stub.good');
    if (!c.stub || !c.stub.bad || (Array.isArray(c.stub.bad) && !c.stub.bad.length)) errs.push(c.id + ' 没有 stub.bad');
  });
  const nd = all.filter(c => c.split === 'dev').length, nh = all.filter(c => c.split === 'heldout').length;
  if (nd < minEach || nh < 1) errs.push('用例数不足：dev ' + nd + ' heldout ' + nh);
  return errs;
}
async function main(surface, dir) {
  const a = parseArgs(process.argv.slice(2));
  if (['stub', 'stub-bad', 'claude', 'hunyuan'].indexOf(a.model) < 0) { console.error('--model 只能是 stub / stub-bad / claude / hunyuan'); process.exit(2); }
  const cs = loadCases(dir);
  let all = cs.dev.concat(cs.heldout);
  const lintErrs = lint(all, surface.minDev || 3);
  const drift = (surface.drift ? surface.drift() : []).filter(x => !x.ok);
  console.log('== ' + surface.name + ' · ' + a.model + (a.model === 'claude' ? ' (' + a.claudeModel + ')' : '') + (a.effort ? ' · effort ' + a.effort : '') + ' · dev ' + cs.dev.length + ' / heldout ' + cs.heldout.length + ' ==');
  if (lintErrs.length) { console.log('用例体检不通过：\n  ' + lintErrs.join('\n  ')); process.exit(1); }
  if (drift.length) console.log('提示词漂移告警（评测里复制的提示词与线上不一致）：\n  ' + drift.map(x => x.name + '：' + x.why).join('\n  '));
  if (a.split !== 'all') all = all.filter(c => c.split === a.split);
  if (a.id) { const ids = String(a.id).split(','); all = all.filter(c => ids.indexOf(c.id) >= 0); }   // 10-17 审核：--id 可逗号连写，只考错题
  if (!all.length) { console.error('过滤后 0 题：--split ' + a.split + (a.id ? ' --id ' + a.id : '') + ' 没有对上任何用例（本面不认这个 split 或 id），不许报全过'); process.exit(2); }   // 问155-03（10-28）：style 不认 train6 时曾 0 题报「stub 全过」
  let call = null;
  if (a.effort && ['low', 'medium', 'high'].indexOf(a.effort) < 0) { console.error('--effort 只能是 low / medium / high'); process.exit(2); }
  if (a.model === 'claude' || a.model === 'hunyuan') { try { call = a.model === 'hunyuan' ? M.hunyuan() : M.claude(a.claudeModel); } catch (e) { console.error(String(e.message)); process.exit(2); } }
  const rows = [];
  let leak = 0;   // stub-bad：被放过的错误输出个数
  for (const c of all) {
    let outs;
    let meta = null;
    let raw = null;   // 真模型：答后格式化（surface.post）之前的原文
    if (a.model === 'stub') outs = M.goods(c);
    else if (a.model === 'stub-bad') outs = M.bads(c);
    else { const rq = surface.build(c); if (a.effort) rq.effort = a.effort; const r = await call(rq); raw = r.error ? null : r.text; outs = [r.error || typeof surface.post !== 'function' ? raw : surface.post(raw)]; meta = { stop: r.stop, tokens: r.tokens, shots: rq.shots }; if (r.error) rows.push({ id: c.id, split: c.split, error: r.error }); }
      if (a.passk > 1 && PK.isStrictCase(c)) {   // 问052 pass^k：第 2～N 次，每次一行 id@rK
        for (let i = 2; i <= a.passk; i++) { const r2 = await call(surface.build(c)); const t2 = r2.error ? null : (typeof surface.post !== 'function' ? r2.text : surface.post(r2.text)); if (r2.error) { rows.push({ id: c.id + '@r' + i, split: c.split, error: r2.error }); continue; } const g2 = surface.grade(c, t2); rows.push({ id: c.id + '@r' + i, split: c.split, judges: c.judges, pass: g2.pass, fails: g2.checks.filter(x => !x.ok).map(x => x.name + (x.why ? '：' + x.why : '')), output: String(t2).slice(0, 1500) }); }
      }
    outs.forEach((t, k) => {
      if (t === null) return;
      const g = surface.grade(c, t);
      const row = { id: c.id + (a.model === 'stub-bad' ? '#' + (k + 1) : ''), split: c.split, judges: c.judges, pass: g.pass, fails: g.checks.filter(x => !x.ok).map(x => x.name + (x.why ? '：' + x.why : '')) };
      if (a.model === 'claude' || a.model === 'hunyuan') row.output = String(t).slice(0, 1500);
      if (meta) { row.stop = meta.stop; row.tokens = meta.tokens; if (meta.shots !== undefined) row.shots = meta.shots; if (raw !== null && raw !== t) row.raw_output = String(raw).slice(0, 1500); }
      rows.push(row);
      if (a.model === 'stub-bad' && g.pass) leak++;
    });
  }
  const scored = rows.filter(r => !r.error);
  const line = r => (a.model === 'stub-bad' ? (r.pass ? 'LEAK ' : 'ok   ') : (r.pass ? 'PASS ' : 'FAIL ')) + r.split.padEnd(8) + r.id + (r.fails.length && (a.verbose || a.model !== 'stub-bad' && !r.pass) ? '  ← ' + r.fails.join('；') : '');
  scored.forEach(r => { if (a.verbose || (a.model === 'stub-bad' ? r.pass : !r.pass)) console.log(line(r)); });
  rows.filter(r => r.error).forEach(r => console.log('ERR  ' + r.split.padEnd(8) + r.id + '  ' + r.error));
  const by = sp => scored.filter(r => r.split === sp);
  const rate = sp => { const x = by(sp); return x.length ? x.filter(r => r.pass).length + '/' + x.length : '-'; };
  let verdict;
  if (a.model === 'stub-bad') {
    verdict = leak === 0 ? '反证成立：' + scored.length + ' 个错误输出全部被判错' : '反证失败：' + leak + ' 个错误输出被放过（见上面 LEAK）';
    console.log('dev ' + by('dev').length + ' 个错误输出、heldout ' + by('heldout').length + ' 个错误输出；' + verdict);
  } else {
    console.log('通过率  dev ' + rate('dev') + '  heldout ' + rate('heldout'));
    verdict = a.model === 'stub' ? (scored.every(r => r.pass) ? 'stub 全过' : 'stub 有失败（判分器或用例有误）') : '真模型结果见上';
    console.log(verdict);
  }
  if (a.passk > 1) { const pk = PK.summarize(scored, a.passk); console.log(pk.line); if (!pk.ok) process.exitCode = 1; }
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, surface.name + '-' + a.model + (a.effort ? '-' + a.effort : '') + '.json'), JSON.stringify({ surface: surface.name, model: a.model, claudeModel: a.model === 'claude' ? a.claudeModel : undefined, at: new Date().toISOString(), rate: { dev: rate('dev'), heldout: rate('heldout') }, rows }, null, 1));
  const bad = a.model === 'stub-bad' ? leak > 0 : (a.model === 'stub' ? !scored.every(r => r.pass) : false);
  process.exit(bad || process.exitCode || drift.length && a.model !== 'claude' && a.model !== 'hunyuan' ? 1 : 0);
}
module.exports = { main };
