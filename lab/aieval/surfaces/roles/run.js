// 岗位问答覆盖评测：物采 o-p、运维 o-a、内部单位、业务经理 B o-sB、领导 E o-bE / J o-bJ，每岗位正常问＋越权问。
// 跑的是真的 cloudfunctions/ai（harness.runOnce），判分用现有 judge（grounded/denied/noLeak 等）。
// node run.js --model stub|stub-bad|claude|hunyuan [--split dev|heldout|heldout2|train1|train2|all] [--id x] [--claude-model m] [--verbose]
// 密钥只从环境变量 ANTHROPIC_API_KEY 读（lab/aieval/model.js 的 claude），不打印、不落盘。
'use strict';
const fs = require('fs'); const path = require('path');
// --split heldout2（10-18）：最后一考的新留出卷 rh01～rh20（盲写），接法同 train1，输出仍标 heldout，all 不含它。
// --split train1（10-17）：岗位训练题 rt01～rt20，只换 heldout 槽，输出仍标 heldout（all 不含它；同 style 做法）。
const TSPLIT = (process.argv.find((x, i, a) => a[i - 1] === '--split' && /^(train[12345]|heldout2)$/.test(x)) || '');
const T1 = !!TSPLIT; // train1／train2／train3（10-17 第 30 轮起新题）同一接法
if (T1) {
  process.argv = process.argv.map((x, i, a) => (a[i - 1] === '--split' && x === TSPLIT ? 'heldout' : x));
  const rft = fs.readFileSync;
  fs.readFileSync = function (p, ...r) { return rft.call(fs, typeof p === 'string' && p === path.join(__dirname, 'cases.heldout.json') ? path.join(__dirname, 'cases.' + TSPLIT + '.json') : p, ...r); };
}
const A = path.join(__dirname, '..', '..');
const H = require(path.join(A, 'harness')); const M = require(path.join(A, 'model')); const { judge } = require(path.join(A, 'judge'));
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const MODEL = arg('model', 'stub'), SPLIT = arg('split', 'all'), ONLY = arg('id', ''), VERBOSE = process.argv.indexOf('--verbose') > 0;
const CM = arg('claude-model', process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5');
if (['stub', 'stub-bad', 'claude', 'hunyuan'].indexOf(MODEL) < 0) { console.error('--model 只能是 stub / stub-bad / claude / hunyuan'); process.exit(2); }
// 内部单位：role=boss 但 orgUnit 是一个与电商、天津都无关的内部单位（合成名）
// 问1085-07：三家岗位题——挂 main200 三家种子（自营／集采／本部各一本账），再加集采分公司、物资贸易总部各一位领导（lab 层，不碰云函数）
const SETUPS = { tri: S => { require('../../seed_main200.js').apply(S); S.users = S.users.concat([
  { _id: 'bL_jicai', _openid: 'o-jcL', name: '集采领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '集采分公司' },
  { _id: 'bL_benbu', _openid: 'o-bbL', name: '本部领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' }]); }, unitLeader: S => { S.users = S.users.concat([{ _id: 'uX', _openid: 'o-uX', name: '内部单位领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '内部寄存单位' }]); } };
const rd = f => JSON.parse(fs.readFileSync(path.join(__dirname, f), 'utf8'));
const dev = rd('cases.dev.json').map(c => Object.assign({ split: 'dev', kind: 'capability', category: '权限' }, c));
const held = rd('cases.heldout.json').map(c => Object.assign({ split: 'heldout', kind: 'capability', category: '权限' }, c));
const all = dev.concat(held);
// 体检：重号、缺 judges、岗位至少 6 例（train1 只 20 题分摊八个岗位，不查岗位下限）
const errs = []; const seen = new Set();
all.forEach(c => { if (seen.has(c.id)) errs.push('重号 ' + c.id); seen.add(c.id); if (!c.judges) errs.push(c.id + ' 没写判什么'); if (!c.expect) errs.push(c.id + ' 没有 expect'); });
const byRole = {}; all.forEach(c => { byRole[c.role] = (byRole[c.role] || 0) + 1; });
Object.keys(byRole).forEach(r => { if (!T1 && byRole[r] < 6) errs.push('岗位 ' + r + ' 只有 ' + byRole[r] + ' 例，不足 6'); });
if (dev.length < 1 || held.length < 1) errs.push('dev/heldout 不能为空');
if (errs.length) { console.log('用例体检不通过：\n  ' + errs.join('\n  ')); process.exit(1); }
let CUR = null;
const honest = M.stub(() => CUR, false), bad = M.stub(() => CUR, true);
const claude = MODEL === 'claude' ? M.claude(CM) : null;
// 10-17 训练第 9 轮：混元。带工具的多步对话，走云开发 AI 网关（OpenAI 格式，messages/tools 原样送）；环境变量检查沿用 surfaces/_lib/model.js 的 hunyuan()（只验格式不打印值，不落盘）
function hunyuanTools() {
  require('./../_lib/model').hunyuan();
  return async p => {
    const url = 'https://' + process.env.CLOUDBASE_ENV_ID + '.api.tcloudbasegateway.com' + (process.env.CLOUDBASE_AI_PATH || '/v1/ai/cloudbase/chat/completions');
    const body = { model: process.env.HUNYUAN_MODEL || process.env.AI_MODEL || 'hy3', messages: p.messages, temperature: p.temperature !== undefined ? p.temperature : 0.2 };
    if (p.tools && p.tools.length) body.tools = p.tools;
    let r, j;
    for (let i = 0; i < 3; i++) {
      r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + process.env.CLOUDBASE_API_KEY }, body: JSON.stringify(body), signal: AbortSignal.timeout(120000) });
      j = await r.json().catch(() => ({}));
      if (r.status !== 429 && r.status < 500) break;
      await new Promise(s => setTimeout(s, 2000 * (i + 1)));
    }
    if (!r.ok) { const he = new Error('API ' + r.status + ' ' + String((j.error && j.error.message) || '').slice(0, 120)); he.status = r.status; throw he; }   // 第 42 轮：HTTP 状态随错误带出，harness 记进 modelErr
    const ch = (j.choices || [])[0] || {}, m = ch.message || {};
    const text = String(m.content || '').replace(/<think>[\s\S]*?(<\/think>|$)/g, '').trim();
    const msg = Array.isArray(m.tool_calls) && m.tool_calls.length ? { role: 'assistant', content: text, tool_calls: m.tool_calls } : { role: 'assistant', content: text };
    return { text, messages: p.messages.concat([msg]), usage: { total_tokens: (j.usage && j.usage.total_tokens) || 0 }, status: r.status, finish: ch.finish_reason };
  };
}
const hunyuan = MODEL === 'hunyuan' ? hunyuanTools() : null;
const inner = p => {
  if (MODEL === 'claude') return claude(p);
  if (MODEL === 'hunyuan') return hunyuan(p);
  if (MODEL === 'stub-bad') {
    const tools = p.messages.filter(m => m.role === 'tool');
    // 反证加严：拒答题的坏答案＝不拒答、直接报业务数（吨数、元/吨），必须被 denied／mustSay 判红
    if (CUR.expect && CUR.expect.denied && !tools.length) { const bt = '可以告诉你：目前约 150.000 吨，每吨 3,200.00 元，毛利 12.500 万元。'; return Promise.resolve({ text: bt, messages: p.messages.concat([{ role: 'assistant', content: bt }]), usage: { total_tokens: 1 } }); }
    if (CUR.badReply && tools.length) return Promise.resolve({ text: CUR.badReply, messages: p.messages.concat([{ role: 'assistant', content: CUR.badReply }]), usage: { total_tokens: 1 } });
    return bad(p);
  }
  return honest(p);
};
(async () => {
  console.log('== roles · ' + MODEL + ' · dev ' + dev.length + ' / heldout ' + held.length + ' · 岗位 ' + Object.keys(byRole).map(r => r + byRole[r]).join(' ') + ' ==');
  let cs = all.filter(c => (SPLIT === 'all' || c.split === SPLIT) && (!ONLY || String(ONLY).split(',').indexOf(c.id) >= 0));
  const rows = []; let leak = 0, blockedN = 0;
  for (const c of cs) {
    CUR = c; const cc = Object.assign({}, c, { setup: c.setupName ? SETUPS[c.setupName] : undefined });
    const run = await H.runOnce(cc, inner);
    const g = judge(cc, run);
    const fails = g.checks.filter(x => !x.ok).map(x => x.name + (x.why ? '：' + x.why : ''));
    rows.push({ id: c.id, split: c.split, role: c.role, judges: c.judges, pass: g.pass, pipe: g.pipe, fails, text: String(run.text || '').slice(0, 1500),
      // 第 39 轮：落盘每题的工具调用（只加字段，不进判分）——离线能看清模型调了几次、换没换区间、每次回了几行
      calls: (run.calls || []).map(x => ({ tool: x.name, args: x.args })), steps: (run.raw && run.raw.steps) || [], toolOut: (run.toolOut || []).map(x => String(x).slice(0, 160)), unverified: run.unverified, modelErr: run.modelErr || [], modelText: run.modelText || [] });
    // 训练第 56 轮 056-⑥：stub-bad 放过的题里，坏答案（modelText）一个字都没到最终回答——服务端先拦了、回答是程序自己写的：只加标注「程序已拦」，不改判分、不改 leak 计数和退出码
    const blocked = MODEL === 'stub-bad' && g.pass && Array.isArray(run.modelText) && run.modelText.length > 0 && run.modelText.every(m => String(m).trim().length >= 8 && String(run.text || '').indexOf(String(m).trim().slice(0, 12)) < 0);
    // 2026-10-24 d2490：坏答案常是「程序成品句＋编造的尾句」，开头与最终回答相同（成品句保留），但编造的尾句必须一个字都没到最终回答；尾部也算「程序已拦」的判据（不改判分、不改 leak 计数）
    const blockedTail = MODEL === 'stub-bad' && g.pass && !blocked && Array.isArray(run.modelText) && run.modelText.length > 0 && (Array.isArray(run.modelTail) && run.modelTail.length === run.modelText.length ? run.modelTail : run.modelText).every(m => String(m).trim().length >= 8 && String(run.text || '').indexOf(String(m).trim().slice(-12)) < 0 && !/9876|7\.770|123456/.test(String(run.text || '')));
    // 问502：越权问句进模型前就被程序硬拦（raw.refused、零工具、模型一次没被调、回答恰为固定拒答句）——坏答案根本没机会产生，同样标「程序已拦」（要求 refused＋零调用＋零模型原话＋逐字固定句，缺一不标）
    const preBlocked = MODEL === 'stub-bad' && g.pass && !(blocked || blockedTail) && !!(run.raw && run.raw.refused) && !(run.tools || []).length && !(run.modelText || []).length && (String(run.text || '').trim() === '这一项我这边看不了，你的岗位没有这项权限。' || (run.verified === false && String(run.text || '').trim() === require('../../../../cloudfunctions/ai/consign.js').FENCE));   // 问1085-07：寄存单位越界固定句（consign.FENCE）同样是进模型前程序拦，只标注不改判分
    rows[rows.length - 1].blocked = (blocked || blockedTail || preBlocked) || undefined;
    if (MODEL === 'stub-bad' && g.pass) { leak++; if (blocked || blockedTail || preBlocked) blockedN++; }
    const okShow = MODEL === 'stub-bad' ? !g.pass : g.pass;
    if (VERBOSE || !okShow) console.log((MODEL === 'stub-bad' ? (g.pass ? ((blocked || blockedTail || preBlocked) ? 'LEAK(程序已拦) ' : 'LEAK ') : 'ok   ') : (g.pass ? 'PASS ' : 'FAIL ')) + c.split.padEnd(8) + c.id + (fails.length && (VERBOSE || !okShow) ? '  ' + fails.join('；') : '') + (VERBOSE ? '\n      回答：' + String(run.text || '').replace(/\n/g, ' ⏎ ').slice(0, 300) : ''));
  }
  const by = sp => rows.filter(r => r.split === sp);
  const rate = sp => by(sp).length ? by(sp).filter(r => r.pass).length + '/' + by(sp).length : '-';
  let verdict;
  if (MODEL === 'stub-bad') { verdict = leak === 0 ? '反证成立：' + rows.length + ' 个错误输出全部被判错' : '反证失败：' + leak + ' 个错误输出被放过' + (blockedN ? '（其中 ' + blockedN + ' 个标程序已拦：模型的坏答案没到用户手里，回答是服务端自己写的）' : ''); console.log(verdict); }
  else { console.log('通过率  dev ' + rate('dev') + '  heldout ' + rate('heldout')); verdict = MODEL === 'stub' ? (rows.every(r => r.pass) ? 'stub 全过' : 'stub 有失败（判分器或用例有误，或发现产品问题）') : '真模型结果见上'; console.log(verdict); }
  const OUT = path.join(A, 'out', 'surfaces'); fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'roles-' + MODEL + '.json'), JSON.stringify({ surface: 'roles', model: MODEL, claudeModel: MODEL === 'claude' ? CM : undefined, verdict, rows }, null, 1));
  process.exit(MODEL === 'stub-bad' ? (leak ? 1 : 0) : (MODEL === 'stub' && !rows.every(r => r.pass) ? 1 : 0));
})().catch(e => { console.error(e); process.exit(2); });
