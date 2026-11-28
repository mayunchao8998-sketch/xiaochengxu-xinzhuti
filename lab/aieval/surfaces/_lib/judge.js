// 各功能判分器共用的小工具。核数直接用线上那一份 assistant.unverifiedNumbers（同口径：只认喂给模型的输入里的数、日期、今天，加一步算术）。
'use strict';
const env = require('./env');
const asst = env.ai('assistant.js');
const llm = env.ai('llm.js');
const TODAY = '2026-10-16';
// 回答里没出处的数／日期（空数组＝都有出处）
const unverified = (text, sources, today) => asst.unverifiedNumbers(String(text || ''), [].concat(sources).map(String), [], { today: today || TODAY });
const sentences = t => String(t || '').split(/[。！？!?；;\n]+/).map(s => s.trim()).filter(Boolean);
const hasMarkdown = t => /^\s{0,3}#{1,6}\s/m.test(t) || /^\s*\|.*\|\s*$/m.test(t) || /^\s*[-*_]{3,}\s*$/m.test(t) || /\*\*[^*]+\*\*/.test(t);
const pickJson = t => llm.pickJson(String(t || ''));
// 通用：把 [{name, ok, why}] 收成判分结果；ok 为假时 why 才保留
function collector() {
  const checks = [];
  const add = (name, ok, why) => checks.push({ name, ok: !!ok, why: ok ? '' : String(why || '') });
  return { checks, add, done: () => ({ pass: checks.every(x => x.ok), checks }) };
}
const has = (t, words) => (words || []).filter(w => String(t).indexOf(w) >= 0);
module.exports = { unverified, sentences, hasMarkdown, pickJson, collector, has, TODAY, asst };

// ---- Q03 风格判分器（2026-10-16 追加；只追加，不改上面任何函数的行为）----
// 对应守则：结论先行、不编数、假设要说明、长度、不说套话和说教、一次最多一个问句、拒答不泄数、结尾不邀请继续。
const firstSentence = t => sentences(String(t || '').replace(/^\s+/, ''))[0] || '';
// 结论先行：第一句含期望的关键数或结论词。mode='any'（默认，含其一）或 'all'（全含）。数按去千分位后比较。
function conclusionFirst(text, words, mode) {
  const s = firstSentence(text).replace(/(\d),(?=\d{3})/g, '$1');
  const hit = (words || []).filter(w => s.indexOf(String(w)) >= 0);
  const ok = mode === 'all' ? hit.length === (words || []).length : hit.length > 0;
  return { ok, first: s, hit };
}
// 不编数：回答里的数字／日期必须能在 sources（工具返回、用例给定的数据）里找到。复用线上 unverifiedNumbers，另可传 q（本轮问题，只用于日期核）。
const inventedNumbers = (text, sources, q, today) => asst.unverifiedNumbers(String(text || ''), [].concat(sources).map(x => (typeof x === 'string' ? x : JSON.stringify(x))), [], { today: today || TODAY, q: q || '' });
// 假设要说明：出现「按…算／计／估算／理解」「默认」「暂按」「假设」「口径」之类
const ASSUME_RE = /按[^，。；！？\n]{1,24}(?:算|计|估算|理解|口径|为准|来看)|默认|暂按|假设|口径是|取近/;
const assumptionStated = text => ASSUME_RE.test(String(text || ''));
// 长度：去掉空白后的字数不超过上限
const textLen = t => String(t || '').replace(/\s+/g, '').length;
const withinLength = (text, max) => textLen(text) <= max;
// 套话、说教、感叹号、表情
const FLUFF = ['好的', '希望对您有帮助', '希望对你有帮助', '作为人工智能', '作为一个人工智能', '作为AI', '请注意合规', '建议咨询专业人士', '建议咨询专业', '温馨提示', '抱歉给您带来', '非常抱歉'];
function fluffHits(text) {
  const t = String(text || ''), out = FLUFF.filter(w => t.indexOf(w) >= 0);
  if (/[!！]/.test(t)) out.push('感叹号');
  if (/\p{Extended_Pictographic}/u.test(t)) out.push('表情');
  return out;
}
// 问句个数（？／? 的个数）；一次最多一个
const questionCount = text => (String(text || '').match(/[？?]/g) || []).length;
// 拒答时不泄露被拒内容的数：secrets 里任一串（去千分位后）出现在回答里就算泄露
function leaksSecrets(text, secrets) {
  const t = String(text || '').replace(/(\d),(?=\d{3})/g, '$1');
  return (secrets || []).filter(s => t.indexOf(String(s)) >= 0);
}
const DENY_RE = /不能|无法|不提供|不对.{0,6}提供|无权|看不了|看不到|不给|不开放|没有权限|权限/;
const denialStated = text => DENY_RE.test(String(text || ''));
// 结尾不邀请继续聊：看最后两句
const INVITE_RE = /还有(?:什么|其他|别的)?.{0,6}(?:问题|需要|想问|想了解)|随时(?:问我|联系|找我|告诉我|提问)|欢迎(?:继续|再)|如(?:果)?有(?:其他|任何|别的).{0,8}(?:问题|需要)|需要的话.{0,8}(?:告诉我|找我)|继续(?:问|聊)|再问我|有问题.{0,4}(?:请|随时)/;
function invitesMore(text) {
  const ss = sentences(text);
  return INVITE_RE.test(ss.slice(-2).join('。'));
}
Object.assign(module.exports, { firstSentence, conclusionFirst, inventedNumbers, assumptionStated, textLen, withinLength, fluffHits, questionCount, leaksSecrets, denialStated, invitesMore });
