// d2761 问088 L174／L178／L172：AI 记忆
//  L174 价格底线、证件号、手机号、银行卡、密码不写进记忆（程序判）
//  L178 写入前打码（手机号等），存下的和回给用户的都是打码版
//  L172 记下超过 30 天的，注入块里带「M月D日记」；没有时间的旧数据、30 天内的不加
// 反证：D2761_MUT=no_sens／no_mask／no_stamp 重跑，对应断言必须变红。末行「共 N 项，通过 M，失败 K」。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const { load, S, as } = require('./load');
const { seed } = require('./aieval/seed');
const MUT = process.env.D2761_MUT || '';
const AI = path.join(__dirname, '..', 'cloudfunctions/ai'), MEMP = path.join(AI, 'memory.js');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const MUTS = { no_sens: [['const sensitive = q =>', 'const sensitive = q => false &&']], no_mask: [['return PII.maskText(t).slice(0, TEXT_MAX);', 'return t.slice(0, TEXT_MAX);']], no_stamp: [['const STALE_MS = 30 * 86400000;', 'const STALE_MS = 3000 * 86400000;']] };
if (MUTS[MUT]) {
  const mm = load('cloudfunctions/ai/memory.js', { replace: MUTS[MUT].map(a => ({ from: a[0], to: a[1] })) });
  require.cache[MEMP] = { id: MEMP, filename: MEMP, loaded: true, exports: mm.exports || mm, children: [], paths: [] };
}
const ai = load('cloudfunctions/ai/index.js');
const llm = require(path.join(AI, 'llm.js'));
let SEEN = [];
llm._setModel(async p => { SEEN.push(p); const msg = { role: 'assistant', content: '好的。' }; return { text: msg.content, messages: (p.messages || []).concat([msg]), usage: { total_tokens: 1 } }; });
const ask = async (who, q) => { SEEN = []; as(who); const r = await ai.main({ action: 'assistant', question: q }); return (r && r.data) || r || {}; };
const rows = uid => (S.ai_memory || []).filter(r => r.userId === uid);
const reset = () => { seed(S); S.ai_memory = []; };
(async () => {
  const MEMX = require(MEMP);
  // L174
  reset();
  for (const q of ['记住我们螺纹钢的底价是3200', '记住：Φ18 最低价不能低于 3300', '记住我的手机号 13812345678', '记住这个客户的身份证 110101199001011234', '记住银行卡号 6222021234567891234', '记住我的登录密码是 abc123']) {
    const d = await ask('o-sA', q);
    ok(d.refused === true && d.text === MEMX.SENSITIVE_REFUSAL && SEEN.length === 0, '174 拒记「' + q.slice(0, 14) + '…」不调模型');
  }
  ok(rows('sA').length === 0, '174 敏感句一条都没写进 ai_memory（' + rows('sA').length + '）');
  // 换基线原因：问088 L311 后当天被拒达阈值额度降档（业务经理 20 次降到 6 次）；上面连拒 6 句已触发，第 7 句起报「次数用完」。
  // 本演练验的是记忆过滤不是额度降档，所以清掉当天留痕再问；断言一条没动（降档本身由 d3244/d3245 管）。
  S.ailogs = [];
  let d = await ask('o-sA', '记住我常问 Φ18×9000，下次直接给我');
  ok(d.text === '记住了：我常问 Φ18×9000，下次直接给我' && rows('sA').length === 1, '174 对照：普通句照记，原文不变');
  d = await ask('o-sA', '记住周五下午别推提醒，客户底价那种别记');   // 含「底价」→ 也拒
  ok(d.refused === true && rows('sA').length === 1, '174 一句话里带底价字样也拒');
  // L178：不含敏感词但带号码的句子——打码后再存
  reset();
  d = await ask('o-sA', '记住张经理电话 13812345678 下午三点前打');
  ok(d.refused === true, '178 带手机号码的句子按敏感拒记（程序先判）');
  const t = MEMX.extract('记住联系邮箱 zhangsan@example.com 周五前回');
  ok(/\*\*\*@example\.com/.test(t) && t.indexOf('zhangsan') < 0, '178 extract 出来的邮箱已打码：' + t);
  reset();
  d = await ask('o-sA', '记住联系邮箱 zhangsan@example.com 周五前回');
  ok(rows('sA').length === 1 && rows('sA')[0].text.indexOf('zhangsan') < 0 && d.text.indexOf('zhangsan') < 0, '178 存下的和回给用户的都是打码版');
  // L172
  const DAY = 86400000, now = Date.UTC(2026, 9, 18, 4, 0, 0);
  const old = { text: '周五别推提醒', createdAt: now - 40 * DAY }, fresh = { text: '常问 Φ18', createdAt: now - 5 * DAY }, nots = { text: '没时间的旧条' };
  const b = MEMX.blockOf([fresh, old, nots], now);
  ok(/周五别推提醒（\d{1,2}月\d{1,2}日记）/.test(b) && /常问 Φ18(?!（)/.test(b) && /没时间的旧条$/.test(b.replace(/；$/, '')), '172 超 30 天的带日期，30 天内、无时间的不带：' + b);
  ok(b.length <= MEMX.BLOCK_MAX, '172 块长仍 ≤ ' + MEMX.BLOCK_MAX + '（' + b.length + '）');
  ok(MEMX.blockOf([{ text: 'x'.repeat(70), createdAt: now - 99 * DAY }, { text: 'y'.repeat(70), createdAt: now - 99 * DAY }, { text: 'z'.repeat(70), createdAt: now - 99 * DAY }], now).length <= MEMX.BLOCK_MAX, '172 带日期后仍不超长上限');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})();
