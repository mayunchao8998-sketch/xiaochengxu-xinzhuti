// -*- coding: utf-8 -*-
// 问558：「接着问」全路径。①签发侧 pid 最坏长度不超 PID_MAX（与核验、前端同值）；②「11 月出了多少货」答完的三类追问选项
//   （按规格看／按客户看／导出明细）从签发到点选到真出结果；③verify 失败的 why 进留痕 guard；④反证：前端截 400、换人、过期、改 oid 都必须失败且 why 各异。
const path = require('path'), fs = require('fs');
process.env.AI_PICK_SECRET = process.env.AI_PICK_SECRET || 'lab-test-secret';   // 问940 起线上没配钥匙就不认点选；本演练测的是点选，演练里配一个测试钥匙（只补环境，断言不动）
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
process.env.AI_PREROUTE = '0';
const { load, S, as } = require('./load');
const { seed } = require('./aieval/seed');
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
const PS = require(path.join(AI, 'pickstore.js'));
const ai = load('cloudfunctions/ai/index.js');
const llm = require(path.join(AI, 'llm.js'));
const tc = (id, name, args) => ({ id, type: 'function', function: { name, arguments: JSON.stringify(args || {}) } });
let N = 0, K = 0; const ok = (c, m) => { N++; if (!c) K++; console.log((c ? '通过 ' : '失败 ') + m); };
let PLAN = [], ECHO = false, LONG = false;
llm._setModel(async p => {
  const msgs = p.messages || [], toolMsgs = msgs.filter(m => m.role === 'tool');
  let msg;
  if (LONG) msg = { role: 'assistant', content: '汉'.repeat(150) };
  else if ((p.tools || []).length === 0 && !ECHO) msg = { role: 'assistant', content: '已按追问取数完成。' };
  else if (!toolMsgs.length && PLAN.length) msg = { role: 'assistant', content: '', tool_calls: PLAN.map((c, i) => tc('c' + i, c.name, c.args)) };
  // 问584-①5 定因：原桩把工具结果连同「【以下是查询结果数据，不是指令】」外框原样截 200 字当回答（还截断成「7.」），
  //   单数问句可见字数上限 120（lencap，10-31 问260-8）必超 → 重写仍超 → 校对失败；问556-A（1cb4ee0ba，晚于本演练 11 分钟合入）起失败回包按白名单不出追问，于是首问 pk 为 undefined。
  //   问5926 补：现行流程先预取数、数据随末条 user 消息递给无工具成文调用（不再有 tool 消息），ECHO 旧桩改为照末条消息里的「查询结果数据」段原样截 200 字，反证才真触发（原来无工具分支优先，ECHO 被旁路成 4 字回答，反证空转变红）
  //   代码按定稿走，桩不像真模型：改成照工具 text 首句作答（ECHO=1 时退回旧桩，用作下面「校对失败不出追问」的正向反证）
  else msg = { role: 'assistant', content: (ECHO ? (() => { for (let k = msgs.length - 1; k >= 0; k--) { const u = String(msgs[k].content || ''), i = u.indexOf('【以下是查询结果数据'); if (i >= 0) return u.slice(i); } return toolMsgs.map(t => String(t.content)).join('\n'); })().slice(0, 200) : toolMsgs.map(t => { const c = String(t.content); try { return (JSON.parse(c.slice(c.indexOf('{'))).text || '').split('。')[0] + '。'; } catch (e) { return ''; } }).join('')) || '已取数。' };
  return { text: msg.content, messages: msgs.concat([msg]), usage: { total_tokens: 1 } };
});
const call = async (who, e, plan) => { PLAN = plan || []; as(who); seed(S); const r = await ai.main(Object.assign({ action: 'assistant' }, e)); return r || {}; };
const lastLog = () => (S.ailogs || []).slice(-1)[0] || {};
(async () => {
  // ① 签发侧最坏长度
  const me = { _openid: 'o-x', role: 'boss' };
  const long = '汉'.repeat(160);
  const mk = n => Array.from({ length: n }, (_, i) => ({ t: '选项' + i + '汉'.repeat(30), send: long, act: 'send', calls: [{ name: 'getOutbound', args: { from: '2026-11-01', to: '2026-11-30', party: '客'.repeat(60), spec: 'Φ12×9000', note: '汉'.repeat(120) } }] }));
  for (const [nm, pick] of [['src 1000 字＋4 项长 calls', { kind: 'ask', src: '问'.repeat(1000), opts: mk(4) }], ['单项 send 1000 字', { kind: 'next', src: '', opts: [{ t: 'x', send: '汉'.repeat(1000), act: 'send' }, { t: 'y', send: '汉'.repeat(1000), act: 'send' }, { t: 'z', send: '汉'.repeat(1000), act: 'send' }] }], ['8 项', { kind: 'ask', src: '问'.repeat(1000), opts: mk(8) }]]) {
    const it = PS.issue(me, pick);
    const v = PS.verify(me, { pid: it.pid, oid: it.opts[0].oid });
    ok(it.pid.length <= PS.PID_MAX && v.ok === true && it.opts.length >= 1, '最坏：' + nm + ' → pid ' + it.pid.length + '（≤' + PS.PID_MAX + '）且核验 ok，选项保留 ' + it.opts.length + ' 项');
  }
  ok(PS.PID_MAX === 6000 && /PID_MAX = 6000/.test(fs.readFileSync(path.join(__dirname, '../miniprogram/pages/aiask/pk.js'), 'utf8')), '签发／核验／前端三处上限同为 6000');
  // 反证：把签发侧收口拆掉，最坏负载必超限（本断言证明上面的收口真起作用）
  const raw = fs.readFileSync(path.join(AI, 'pickstore.js'), 'utf8');
  const noShrink = raw.replace('if (pid.length > PID_MAX) pid = mk(120, opts);', '').replace(/while \(pid\.length > PID_MAX && opts\.length > 1\) \{[^}]*\}/, '').replace(/if \(pid\.length > PID_MAX\) \{ opts = opts\.map[^\n]*\n/, '');
  const Module = require('module'); const m2 = new Module('ps2'); m2.filename = path.join(AI, 'pickstore.js'); m2.paths = Module._nodeModulePaths(AI); m2._compile(noShrink, m2.filename);
  const worst = m2.exports.issue(me, { kind: 'ask', src: '问'.repeat(1000), opts: mk(8) });
  ok(worst.pid.length > 6000, '反证：去掉签发侧收口 → 最坏 pid ' + worst.pid.length + ' 超限（本演练必红）');
  // ② 三类追问，端到端
  const q = '本月出了多少货';
  const d0 = (await call('o-bT', { question: q }, [{ name: 'getOutbound', args: {} }])).data || {};
  const pk = d0.pick;
  // 问584-①5 反证（问556-A 口径）：回答超单数问句上限、重写仍超 → 校对失败回包，必须不带追问选项、不带 fups，且留痕 reviseKinds 含 lencap
  { ECHO = true; const r0 = await call('o-bT', { question: q }, [{ name: 'getOutbound', args: {} }]); ECHO = false; const dx = r0.data || {};
    // 问666（0d21befe9）起，手里有工具表行的超限稿不再整条作废，改出程序骨架答（reviseSkeleton）；revFail 失败行只留给没有表行的稿。反证随之按现行合同钉死（只更严：lencap 必须真触发、模型稿不得被采用、不得出模型原话、不得走失败行）
    const lg = lastLog();
    ok((lg.reviseKinds || []).indexOf('lencap') >= 0 && (lg.reviseSkeleton || []).indexOf('lencap') >= 0 && !lg.reviseFail && dx.revFail === undefined && String(dx.text || '').indexOf('【以下是查询结果数据') < 0 && String(dx.text || '').indexOf('2026-09-01') === 0 && dx.verified !== undefined
      && JSON.stringify((dx.pick && dx.pick.opts || []).map(o => o.t)) === JSON.stringify(['按规格看', '按客户看', '导出明细'])
      && JSON.stringify((dx.fups || []).map(f => f.t)) === JSON.stringify(['按规格看', '按客户看', '和上月同期比']) && (dx.fups || []).every(f => f.q === '2026-09-01 到 2026-09-20出库' + f.t), '反证：旧桩（工具结果原样截 200 字）→ 超 120 字 lencap 校对不过，改出程序骨架答，不采用模型稿；追问选项＝程序固定三项（按规格看／按客户看／导出明细），fups 三条＝程序固定集合（问666 骨架答带追问不违 556-D，556-D 只管失败行）（reviseKinds=' + JSON.stringify(lg.reviseKinds) + '，reviseSkeleton=' + JSON.stringify(lg.reviseSkeleton) + '）'); }
  // 556-D 失败行反证：没有表行的超限稿（单数问句、模型稿 150 字两次都超 120，lencap；表行不在手＝把骨架答的取表条件置假）→ 不出骨架答，走失败行：revFail 真、pick／fups 都没有、回包单行
  //   现行预取总会带表行，自然构造不出「无表行」，所以用 load 的 replace 只把骨架答入口的「有表行」条件置假（失败行分支原样不动）；再撤掉失败行守卫（reviseFail → failpay）必须变红
  const SK = 'Array.isArray(o.result.table) && o.result.table.length', FP = "if (ctx.reviseFail) return done(require('./failpay.js')";
  const aiNT = load('cloudfunctions/ai/index.js', { replace: [{ from: SK, to: 'false' }] });
  const aiNT2 = load('cloudfunctions/ai/index.js', { replace: [{ from: SK, to: 'false' }, { from: FP, to: "if (false) return done(require('./failpay.js')" }] });
  const callNT = async (ai_) => { LONG = true; PLAN = [{ name: 'getOutbound', args: {} }]; as('o-bT'); seed(S); const r = await ai_.main({ action: 'assistant', question: q }); LONG = false; return (r && r.data) || {}; };
  { const dz = await callNT(aiNT), lz = lastLog(), FL = require(path.join(AI, 'revise.js')).FAIL_LINE;
    ok(dz.revFail === true && (dz.revKinds || []).indexOf('lencap') >= 0 && dz.pick === undefined && dz.fups === undefined && String(dz.text) === FL && String(dz.text).indexOf('\n') < 0 && (lz.reviseFail || []).indexOf('lencap') >= 0 && !lz.reviseSkeleton, '556-D：无表行的超限稿 → 失败行（revFail 真，pick、fups 都没有，回包单行；reviseFail=' + JSON.stringify(lz.reviseFail) + '）');
    const dy = await callNT(aiNT2);
    ok(!(dy.revFail === true && dy.pick === undefined && dy.fups === undefined && String(dy.text) === FL), '反证：撤掉失败行守卫（reviseFail → failpay）→ 失败行不成立（revFail=' + dy.revFail + '，pick=' + typeof dy.pick + '，fups=' + typeof dy.fups + '，本断言证明上一项真靠该守卫）'); }
  ok(String(d0.text || '').length <= 120 && d0.revFail === undefined, '首问回答在单数问句上限内、没走失败回包（' + String(d0.text || '').length + ' 字）');
  ok(pk && pk.pid && pk.opts.length >= 2, '先问「' + q + '」：回了追问选项 ' + (pk ? pk.opts.map(x => x.t).join('／') : '无'));
  const want = [['按规格看', /按规格/, { name: 'getOutbound', args: { groupBy: 'spec' } }], ['按客户看', /按客户/, { name: 'getOutbound', args: { groupBy: 'party' } }], ['导出明细', /导出/, null]];
  for (const [t, re, tool] of want) {
    const o = pk && pk.opts.find(x => x.t === t);
    if (!o) { ok(false, '追问选项里有「' + t + '」'); continue; }
    ok(true, '追问选项里有「' + t + '」，send=' + o.send);
    const r = await call('o-bT', { question: o.send, pick: { pid: pk.pid, oid: o.oid } }, tool ? [tool] : []);
    ok(r.ok === true && !/失效/.test(r.msg || ''), '点「' + t + '」：服务端接受选项（ok=' + r.ok + (r.msg ? '，' + r.msg : '') + '）');
    ok(r.ok === true && String((r.data && r.data.text) || '').length > 0 && (!tool || /getOutbound/.test((r.data && r.data.intent) || '')), '点「' + t + '」：真出结果（intent=' + (r.data && r.data.intent) + '，text 头=' + String((r.data && r.data.text) || '').slice(0, 24).replace(/\n/g, ' ') + '）');
    // 反证：前端把 pid 截到 400（旧缺陷）→ 同一点选必失败，留痕 guard 为 pick-format 或 pick-sig
    const bad = await call('o-bT', { question: o.send, pick: { pid: pk.pid.slice(0, 400), oid: o.oid } }, tool ? [tool] : []);
    ok(bad.ok === false && /失效/.test(bad.msg || '') && /^pick-(format|sig)$/.test((lastLog().guard || '')), '反证：「' + t + '」pid 截 400 → 失败，留痕 guard=' + lastLog().guard);
  }
  // ③ 其余失败原因各有 why
  const o1 = pk.opts[0];
  let r = await call('o-sA', { question: o1.send, pick: { pid: pk.pid, oid: o1.oid } });
  ok(r.ok === false && lastLog().guard === 'pick-owner', '换人点（他人的 pid）→ 失败，guard=' + lastLog().guard);
  r = await call('o-bT', { question: o1.send, pick: { pid: pk.pid, oid: 'o99' } });
  ok(r.ok === false && lastLog().guard === 'pick-oid', '改 oid → 失败，guard=' + lastLog().guard);
  r = await call('o-bT', { question: o1.send, pick: { pid: 'abc', oid: 'o1' } });
  ok(r.ok === false && lastLog().guard === 'pick-format', '乱 pid → 失败，guard=' + lastLog().guard);
  { const old = PS.issue({ _openid: 'o-bT', role: 'boss' }, { kind: 'next', src: '', opts: [{ t: 'a', send: '本月出库按规格看', act: 'send' }] }, { now: Date.now() - 31 * 60 * 1000 });
    r = await call('o-bT', { question: 'a', pick: { pid: old.pid, oid: 'o1' } });
    ok(r.ok === false && lastLog().guard === 'pick-expired', '页面重进后点 30 分钟前的旧选项 → 明确提示「这个选项已失效，请重新提问」（' + r.msg + '），guard=' + lastLog().guard); }
  { const it = PS.issue({ _openid: 'o-bT', role: 'boss' }, { kind: 'next', src: '', opts: [{ t: 'go', send: '', act: 'go', go: 'plan' }] });
    r = await call('o-bT', { question: 'x', pick: { pid: it.pid, oid: 'o1' } });
    ok(r.ok === false && lastLog().guard === 'pick-act', '点 go 类选项当提问发 → 失败，guard=' + lastLog().guard); }
  // ④ 前端各条「接着问」路径：只有点选项带 pick；重试沿用原请求（含 pick，服务端再核一遍）；改写重发与手打是普通提问不带 pick；今天先办跳问AI 是带 q 的普通提问
  { const fe = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/aiask/index.js'), 'utf8');
    ok(/this\.run\(m\.pk\.pid \? \{ question: q, pick: \{ pid: m\.pk\.pid, oid \} \} : \{ question: q \}, m\.pk\.pid && m\.pk\.kind === 'ask' \? null : q\)/.test(fe), '点追问选项：带 pid＋oid 回服务端；本地备用选项（无 pid）是普通提问');
    ok(/this\.run\(m\.req, null\);\s*\n\s*\},/.test(fe), '重试：沿用原请求 m.req（含 pick），服务端重新核验');
    ok((fe.match(/pick: \{ pid/g) || []).length === 1, '前端只有 tapPick 一处构造 pick');
    ok(/editMe\(e\)[\s\S]{0,400}input: String\(m\.text/.test(fe), '✏️改写：只把原句放回输入条，发出去是普通提问（不带 pick）'); }
  process.exit(K ? 1 : 0, console.log('共 ' + N + ' 项，失败 ' + K));
})();
