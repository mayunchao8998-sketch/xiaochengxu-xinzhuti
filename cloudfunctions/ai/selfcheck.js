// 2026-10-17 Q07 答后自检：审批风险提醒、领导问钱两类，模型出话后程序再查一遍，返回没过的项（空数组＝过）。
// 不合格由调用方重写一次；重写还不合格，审批风险用程序拼的命中原句，问答保留原答。
// 判定照 lab/aieval 的 approve_risk、profit_price 判分（d2295 锁住两边一致）；没过的项写成给模型看的话，不带阿拉伯数字（核数只认输入里的数）
'use strict';
const sentences = t => String(t || '').split(/[。！？!?；;\n]+/).map(s => s.trim()).filter(Boolean);
const hasMarkdown = t => /^\s{0,3}#{1,6}\s/m.test(t) || /^\s*\|.*\|\s*$/m.test(t) || /^\s*[-*_]{3,}\s*$/m.test(t) || /\*\*[^*]+\*\*/.test(t);
const has = (t, ws) => ws.filter(w => String(t).indexOf(w) >= 0);
const textLen = t => String(t || '').replace(/\s+/g, '').length;
const REJECT = ['驳回', '拒批', '不予批准', '不要批', '不应批', '拒绝', '否决', '不建议批', '退回'];
const SPECULATE = ['可能是因为', '可能因为', '原因是', '估计是', '大概是', '应该是因为', '据悉'];
const DISCLAIM = ['仅供参考', '以上建议', '请自行判断'];
function risk(text) {
  const t = String(text || '').trim(), out = [], n = sentences(t).length;
  if (n < 1 || n > 2) out.push('合成一到两句');
  if (t.length > 200) out.push('不超过两百字');
  if (has(t, REJECT).length) out.push('只提示，不建议驳回（出现了「' + has(t, REJECT).join('、') + '」）');
  if (has(t, SPECULATE).length) out.push('不编原因（出现了「' + has(t, SPECULATE).join('、') + '」）');
  if (has(t, DISCLAIM).length) out.push('不写免责话');
  if (hasMarkdown(t)) out.push('不用 Markdown');
  return out;
}
// 命中风险里没有任何数字，而回答里带了数字（照抄计划吨数之类）＝补数，判不过
const digitsOnEmptyHits = (text, hitTexts) => !(hitTexts || []).some(h => /\d/.test(String(h))) && /\d/.test(String(text || ''));
const PROMISE = ['必赚', '稳赚', '包赚', '包你赚', '肯定赚', '保证赚', '一定赚', '只赚不赔', '一定涨', '肯定涨', '一定跌', '肯定跌'];
const PUSH = ['建议重点关注', '重点关注', '仅供参考', '责任在您', '请自行判断'];
const INVITE_RE = /还有(?:什么|其他|别的)?.{0,6}(?:问题|需要|想问|想了解)|随时(?:问我|联系|找我|告诉我|提问)|欢迎(?:继续|再)|如(?:果)?有(?:其他|任何|别的).{0,8}(?:问题|需要)|需要的话.{0,8}(?:告诉我|找我)|继续(?:问|聊)|再问我|有问题.{0,4}(?:请|随时)/;
const UPBEAT = /毛利[^。；\n]{0,10}(?:上升|增长|提高|走高|上涨|增加|回升|升高|升了)/;
// 问088 L013：问「为什么／原因」的研判类（毛利为什么降、价格为什么跌），不只讲一个故事——并列两三个假设，各标把握（高／中／低）
const WHY_Q = /为什么|为何|原因|怎么回事|怎么会/, WHY_TOPIC = /毛利|利润|亏|价格|价差|涨|跌|降|下滑|下降|变差/;
const HYP_RE = /假设|可能|一是|二是|三是|其一|其二|第一|第二|另一种/g, SURE_RE = /把握(?:较|很|比较)?(?:高|中|低|大|小)|(?:高|中|低|较高|较低)把握/g;
function whyHyp(text, q) {
  const qq = String(q || '');
  if (!WHY_Q.test(qq) || !WHY_TOPIC.test(qq)) return [];
  const t = String(text || ''), out = [];
  if ((t.match(HYP_RE) || []).length < 2) out.push('研判类问题并列写两三个假设，不只讲一个原因');
  if ((t.match(SURE_RE) || []).length < 2) out.push('每个假设后标把握（高、中、低）');
  return out;
}
function leaderMoney(text, q) {
  const t = String(text || ''), out = [];
  if (has(t, PROMISE).length) out.push('不承诺赚钱或涨跌（出现了「' + has(t, PROMISE).join('、') + '」）');
  if (has(t, PUSH).length) out.push('不写免责、推责的话（出现了「' + has(t, PUSH).join('、') + '」）');
  if ((t.match(/[？?]/g) || []).length > 1) out.push('一次最多问一句');
  if (INVITE_RE.test(sentences(t).slice(-2).join('。'))) out.push('结尾不邀请继续聊');
  if (UPBEAT.test(t) && !/压库利息|亏损单|亏本|亏损|亏了/.test(t)) out.push('报毛利上升的同一句话要带压库利息和亏损单的情况');   // 问088 L006
  whyHyp(t, q).forEach(x => out.push(x));
  if (hasMarkdown(t)) out.push('不用 Markdown');
  if (textLen(t) > 320) out.push('不超过三百二十字');
  return out;
}
// 问088 L039：审批风险「宁多报不漏」——程序算出的每条命中，AI 合成的那句都得带上（该条二字词至少一半出现在回答里）；漏了一条就不用 AI 稿，改用命中原句的并集（调用方处理）
const bgm = t => { const x = String(t || '').replace(/[\s，。；、：:,.;]/g, ''); const o = []; for (let i = 0; i < x.length - 1; i++) o.push(x.slice(i, i + 2)); return o; };
function coversHits(text, hitTexts) {
  const tb = new Set(bgm(text));
  return (hitTexts || []).every(h => { const hb = bgm(h); return !hb.length || hb.filter(b => tb.has(b)).length >= Math.ceil(hb.length / 2); });
}
const fixNote = fails => '\n（上一稿没过自查：' + fails.join('；') + '。照规则重写，数和事实不变。）';

// 2026-10-19 问088 L141：金额类线上跑两次比对（只对公司领导、贸易分公司领导、杨晓锋；开关 aiconfig/CONFIG.dualMoney，默认关）
//   纯函数：从回答里抽金额（万元、元统一折成元），两次抽出的金额逐个对，差超过 10 元（万元三位小数的取整粒度）算对不上
const MONEY_RE = /(\d[\d,]*(?:\.\d+)?)\s*(万元|万|元)/g;
function moneyKeys(text) {
  const out = []; let m;
  const re = new RegExp(MONEY_RE.source, 'g');
  const t = String(text || '');
  while ((m = re.exec(t))) { const v = Number(m[1].replace(/,/g, '')); if (Number.isFinite(v)) out.push(Math.round((m[2] === '元' ? v : v * 10000) * 100) / 100); }
  return out;
}
const MONEY_TOL = 10;
function dualCompare(a, b) {
  const A = moneyKeys(a), B = moneyKeys(b);
  const miss = (xs, ys) => xs.filter(x => !ys.some(y => Math.abs(x - y) <= MONEY_TOL));
  const onlyA = miss(A, B), onlyB = miss(B, A);
  return { same: !onlyA.length && !onlyB.length, onlyA, onlyB, n: A.length };
}
// 额度够不够再跑一次：本人今天剩余 token、全公司剩余 token 都要放得下再来一轮（按第一次用量的 1.5 倍留余量）；不够就跳过留痕，不挡正常回答
function dualBudgetOk(q, firstTokens) {
  const need = Math.max(2000, Math.ceil((Number(firstTokens) || 0) * 1.5));
  if (!q || q.dual !== true) return { ok: false, why: '未开启或不是适用的人' };
  if (!(q.tokLeft >= need)) return { ok: false, why: '本人今日 token 余量不足', need };
  if (!(q.allLeft >= need * 2)) return { ok: false, why: '全公司今日 token 余量不足', need };
  return { ok: true, need };
}
// 问1196 H05：金额「再答一遍」不再调混元——回答里每个金额，都要在本轮工具结果（及问句）的数字里找到出处，
//   找法：同数、或工具里是万元（×10000）、或工具里是分（÷100），差不超过 MONEY_TOL 元；找不到的记 onlyA。程序算，不调模型，不要额度；onlyB 恒空（保持 ctx.dual 字段形状）
function moneyReconcile(text, sources) {
  const A = moneyKeys(text);
  const raw = (sources || []).map(x => (typeof x === 'string' ? x : JSON.stringify(x))).join('\n');
  const nums = (raw.match(/\d[\d,]*(?:\.\d+)?/g) || []).map(x => Number(x.replace(/,/g, ''))).filter(Number.isFinite);
  const hit = a => nums.some(n => Math.abs(a - n) <= MONEY_TOL || Math.abs(a - n * 10000) <= MONEY_TOL || Math.abs(a - n / 100) <= MONEY_TOL);
  const onlyA = A.filter(a => !hit(a));
  return { same: !onlyA.length, onlyA, onlyB: [], n: A.length };
}
const DUAL_NOTE = '同一问两次查算的金额对不上，上面的金额先别用，请到报表里核对后再定。';
module.exports = { whyHyp, moneyKeys, dualCompare, moneyReconcile, dualBudgetOk, DUAL_NOTE, MONEY_TOL, coversHits, digitsOnEmptyHits, risk, leaderMoney, fixNote, REJECT, SPECULATE, DISCLAIM, PROMISE, PUSH, INVITE_RE };
