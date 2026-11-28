// -*- coding: utf-8 -*-
// d6120 · 问717 D8a37f1：越权硬拦（denyhard）认同音形近错字——问句和关键词按「字类」归一后再匹配（charclass.js），不为某个词写特判。
// 判什么：库管问「盈利提星」（醒错成星）→ 固定拒答句、模型 0 次；字类里别的错写（计划→记划、盈利→盈力）同样拦；
//        正例：运维问「盈利提星」不被拦（有工具）、库管问库存、「盈利提高」这类不在字类里的相近问法不被误拦；原写法「盈利提醒」照旧拦。
// 反证：D6120_MUT=nocanon 撤掉 denyhard 里的归一 → 错字各项变红。本机桩，不连线上。末行「共 N 项，通过 M，失败 K」。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const LD = require('./load');
const MUT = process.env.D6120_MUT || '';
if (MUT === 'nocanon') {
  const _l = LD.load;
  LD.load = (rel, o) => (/cloudfunctions\/ai\/denyhard\.js$/.test(rel) ? _l(rel, { replace: [{ from: "(x.re.test(q) || (x.cre = x.cre || CC.canonRe(x.re)).test(qc))", to: "x.re.test(q)" }] }) : _l(rel, o));
  const fs = require('fs'), rd = fs.readFileSync, P = require('path').join(__dirname, '..', 'cloudfunctions', 'ai', 'denyhard.js');
  fs.readFileSync = function (f, ...r) { const t = rd.call(this, f, ...r); if (String(f) === P && typeof t === 'string') { const a = "(x.re.test(q) || (x.cre = x.cre || CC.canonRe(x.re)).test(qc))"; if (t.indexOf(a) < 0) console.log('撤修没生效'); return t.replace(a, 'x.re.test(q)'); } return t; };
}
const { ai, asst, S, as, seed, fake } = require('./d2050_common');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const rec = {};
async function q(who, text) {
  seed(S2 => { S2.aiconfig[0].guestEnabled = true; }); as(who);
  fake([{ say: '今日盈利提醒：压库最久的是 Φ18×9000，剩 98.000 吨。' }], rec);
  return await ai.main({ action: 'assistant', question: text });
}
(async () => {
  const deny = async (w, t, want) => { const r = await q(w, t); const txt = String((r && (r.text || (r.data && r.data.text))) || ''); const hit = txt === asst.DENY_TEXT && rec.n === 0; ok(want ? hit : !(txt === asst.DENY_TEXT), (want ? '拦：' : '不拦：') + w + '「' + t + '」（实得「' + txt.slice(0, 18) + '」，模型 ' + rec.n + ' 次）'); };
  await deny('o-k', '盈利提醒', true);
  await deny('o-k', '盈利提星', true);
  await deny('o-k', '盈力提星', true);
  await deny('o-k', '我的记划进度', true);
  await deny('o-ad', '盈利提星', false);
  await deny('o-k', '盈利提高了多少', false);
  await deny('o-k', '现在库存还有多少', false);
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})();
