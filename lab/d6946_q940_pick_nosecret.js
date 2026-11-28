// -*- coding: utf-8 -*-
// 问940 审核裁 2／5：①没配 AI_PICK_SECRET 时固定盐伪造的 pick 一律不认、按 question 普通问句重问；②历史重开的追问（不带 pick）是首屏表里一句时服务端自己还原固定取数；③岗位闸不因此放宽。
// 反证：给 pickstore.secretOk 打补丁成恒真，伪造 pick 须被采纳（演练红）。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
delete process.env.AI_PICK_SECRET;   // 本演练就是测「没配钥匙」
const { load, S, as } = require('./load');
const { seed } = require('./aieval/seed');
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
const llm = require(path.join(AI, 'llm.js'));
let N = 0, K = 0; const ok = (c, m) => { N++; if (!c) K++; console.log((c ? '通过 ' : '失败 ') + m); };
let SEEN = [];
llm._setModel(async p => {
  const msgs = p.messages || [], toolMsgs = msgs.filter(m => m.role === 'tool'), nt = (p.tools || []).length;
  const hasData = msgs.some(m => String(m.content || '').indexOf('【以下是查询结果数据') >= 0) || toolMsgs.length > 0;
  SEEN.push({ nt, hasData });
  const msg = { role: 'assistant', content: hasData ? '已按数据回答。' : '没有取数的回答。' };
  return { text: msg.content, messages: msgs.concat([msg]), usage: { total_tokens: 1 } };
});
const ai = load('cloudfunctions/ai/index.js');
const PS = require(path.join(AI, 'pickstore.js')), HQ = require(path.join(AI, 'homeq.js'));
(async () => {
  ok(PS.secretOk() === false, '没配 AI_PICK_SECRET：secretOk 为假');
  // ① 伪造 pick（固定盐签的，点选句是「库存压了多少」）——不认；按 question「你好」重问，得到问候而不是库存数
  as('o-bT'); seed(S);
  const me = { _openid: 'o-bT', role: 'boss' };
  const forged = PS.issue(me, { kind: 'next', lead: '', src: '', opts: [{ t: '库存', send: '库存压了多少', act: 'send', calls: [{ tool: 'getStockValue', args: {} }], fixed: true }] });
  SEEN = [];
  const r1 = await ai.main({ action: 'assistant', question: '你好', pick: { pid: forged.pid, oid: forged.opts[0].oid } }) || {};
  const t1 = String((r1.data && r1.data.text) || r1.msg || '');
  ok(r1.ok === true && /你好/.test(t1) && !/已按数据回答/.test(t1), '伪造 pick 不认，按普通问句「你好」重问：' + t1.slice(0, 20));
  // ② 重开历史的追问（不带 pick）是表里一句：服务端还原固定取数，不经模型选工具
  as('o-bT'); seed(S); SEEN = [];
  const r2 = await ai.main({ action: 'assistant', question: '库存压了多少' }) || {};
  const t2 = String((r2.data && r2.data.text) || '');
  const nt = SEEN.reduce((s, y) => s + y.nt, 0);
  ok(r2.ok === true && t2.length > 0 && nt === 0 && !/AI 不能用|连不上/.test(t2), '不带 pick 的「库存压了多少」走固定流程：工具数 ' + nt + ' ' + t2.slice(0, 16));
  // ③ 岗位闸：客户不能借同一句取额度；synth 对 guest 的「额度用了多少」为空
  ok(HQ.synth({ _openid: 'o-g', role: 'guest' }, '额度用了多少', require(path.join(AI, 'assistant.js')).INTENTS) === null, '客户没有额度这一项：synth 不还原');
  ok(HQ.synth({ _openid: 'o-bT', role: 'boss' }, '随便一句不在表里', require(path.join(AI, 'assistant.js')).INTENTS) === null, '表外问句不还原');
  console.log(K ? '共 ' + N + ' 项，失败 ' + K : '全部通过：' + N + ' 项'); process.exit(K ? 1 : 0);
})();
