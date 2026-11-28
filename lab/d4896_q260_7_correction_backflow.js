// -*- coding: utf-8 -*-
// d4896 · 问260-7：被纠正（「不对，是 Φ18 的」）→ 带纠正内容改写成完整问句重答 → 这一轮进回流题库（ailogs.corr＋evalCand）。
// 反证：D4896_MUT=norewrite（不改写）／nolog（不进题库）／noincog（无痕也记）→ 红。末行「共 N 项，通过 M，失败 K」。
const MUT = process.env.D4896_MUT || '';
const Module = require('module');
if (MUT === 'norewrite') {
  const orig = Module.prototype._compile;
  Module.prototype._compile = function (c, f) {
    if (/carry219\.js$/.test(f)) c = c.replace('function correction(q, history) {', 'function correction(q, history) { return null;');
    return orig.call(this, c, f);
  };
}
const C = require('../cloudfunctions/ai/carry219.js');
const fs = require('fs');
if (MUT === 'noincog') {
  const rf = fs.readFileSync;
  fs.readFileSync = function (p, ...a) { const r = rf.call(this, p, ...a); return /ai[\/\\]index\.js$/.test(String(p)) && typeof r === 'string' ? r.replace('if (ctx.corr && !isIncog(action, e, me))', 'if (ctx.corr)') : r; };
}
if (MUT === 'nolog') {
  const rf = fs.readFileSync;
  fs.readFileSync = function (p, ...a) { const r = rf.call(this, p, ...a); return /ai[\/\\]index\.js$/.test(String(p)) && typeof r === 'string' ? r.replace("Object.assign(rec0, { corr: ctx.corr, evalCand: true })", 'void 0') : r; };
}
const { ai, as, seed, fake } = require('./d2050_common');
const S = require('./load').S;
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const H = [{ role: 'user', content: '上个月 Φ25 入库多少' }];
const q = (a, h) => { const r = C.correction(a, h || H); return r ? r.q : null; };
(async () => {
  ok(q('不对，是 Φ18 的') === '上个月 Φ18 入库多少', '①换规格：只换规格，时间和对象保留');
  ok(q('不是这个，我问的是本月') === '本月 Φ25 入库多少', '②换时间：替换原时间词');
  ok(q('错了，应该是太原仓') === '上个月 Φ25 入库多少，太原仓', '③补范围：接在原问后面');
  ok(q('不是，是去年') === '去年 Φ25 入库多少', '④「不是，是 X」也认');
  ok(q('不对') === null && q('不是吧') === null && q('不对吗') === null && q('你搞错了为什么') === null, '⑤只有「不对」没内容、疑问句、为什么 → 不改写（光说不对仍走 DOUBT 质疑重查）');
  ok(q('不对，是 Φ18 的', []) === null && q('不对，是 Φ18 的', [{ role: 'user', content: '不对，是 Φ20 的' }]) === null, '⑥没有上一问／上一问也是纠正 → 不改写');
  const run = async (uid, qq, extra) => {
    seed(() => {}); as(uid); const rec = {}; fake([{ call: 'getArrivals', args: {} }, { say: '好的。' }, { say: '好的。' }], rec);
    const r = await ai.main(Object.assign({ action: 'assistant', question: qq, history: H }, extra || {}));
    const msgs = (rec.last && rec.last.messages) || [];
    return { user: [].concat(msgs).reverse().find(m => m.role === 'user'), logs: (S.ailogs || []).slice() };
  };
  let x = await run('o-sA', '不对，是 Φ18 的');
  ok(x.user && /上个月 Φ18 入库多少/.test(String(x.user.content)), '⑦整链：模型看到的是改写后的完整问句');
  const row = x.logs.filter(l => l.action === 'assistant').pop();
  ok(row && row.evalCand === true && row.corr && row.corr.text === 'Φ18' && /Φ25/.test(row.corr.prev), '⑧回流题库：这一轮标 evalCand，记原问和纠正内容');
  x = await run('o-sA', '上个月 Φ18 入库多少');
  const r2 = x.logs.filter(l => l.action === 'assistant').pop();
  ok(r2 && !r2.corr && !r2.evalCand, '⑨普通提问不进题库');
  x = await run('o-sA', '不对，是 Φ18 的', { incognito: true });
  const r3 = x.logs.filter(l => l.action === 'assistant').pop();
  ok(!r3 || (!r3.corr && !r3.evalCand), '⑩无痕提问不记');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})();
