// d3802 · 问147-3 「《价差口径》怎么算」不再被当成取某规格采购价：
//   admin/boss 得 policy.js P04 原文；sales（不在 P04 roles）不得 P04；「Φ12 采购价多少」仍走 n-purchase；无规格兜底同样判岗。
// 每条配反证（去掉直答／去掉判岗应红）。末行「共 N 项，通过 M，失败 K」
'use strict';
const path = require('path'), fs = require('fs');
const FNP = path.join(__dirname, '..', 'cloudfunctions', 'ai', 'finnum.js');
const P04 = '价差 103 ＝ 93 到太原运费 ＋ 10 让价；指导价 − 103 就是采购价。';
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const specOf = s => (/Φ12/.test(s) ? 'Φ12' : '');
const ALLOWED = ['getPurchasePrice', 'getPrices', 'getStock'];
const Q = '《价差口径》怎么算';
async function suite(F, label) {
  const out = [], put = (c, m) => out.push([!!c, label + m]);
  for (const role of ['admin', 'boss']) {
    const f = F.fastMatch(Q, ALLOWED, false, specOf, role);
    put(f && f.id === 'n-policy' && f.tool === 'getPurchasePrice', role + ' 问口径＝直答命中（不进模型）');
    const r = f ? await F.answer({ role }, 'fnPurchase', f.args, '2026-10-26', {}, {}) : null;
    put(r && r.text === P04 && !/请说清是哪个规格/.test(r.text), role + ' 得 P04 原文、不出「请说清是哪个规格」');
    const r2 = await F.answer({ role }, 'fnPurchase', {}, '2026-10-26', { askQ: Q }, {});
    put(r2 && r2.text === P04, role + ' 模型调采购价工具无规格＋问口径＝同样 P04');
  }
  const fs1 = F.fastMatch(Q, ALLOWED, false, specOf, 'sales');
  put(!fs1 || fs1.id !== 'n-policy', 'sales 问同句不走直答');
  const r3 = await F.answer({ role: 'sales' }, 'fnPurchase', {}, '2026-10-26', { askQ: Q }, {});
  put(r3 && r3.text.indexOf('93 到太原运费') < 0, 'sales 无规格兜底也不得 P04 文本');
  const rp = F.fastMatch('Φ12 采购价多少', ALLOWED, false, specOf, 'admin');
  put(rp && rp.id === 'n-purchase' && rp.args.spec === 'Φ12', '「Φ12 采购价多少」仍走 n-purchase');
  return out;
}
(async () => {
  const src = fs.readFileSync(FNP, 'utf8');
  (await suite(require(FNP), '')).forEach(([c, m]) => ok(c, m));
  // 反证：去掉直答与兜底（改副本，不动正本）
  const tmp = path.join(path.dirname(FNP), '__d3802_mut.js');
  const mutate = (a, b) => { const s2 = src.replace(a, b); if (s2 === src) { ok(false, '反证锚点失配：' + a.slice(0, 30)); return null; } fs.writeFileSync(tmp, s2); delete require.cache[tmp]; return require(tmp); };
  try {
    let F = mutate("const isSpreadAsk = q => {", "const isSpreadAsk = q => { return false; ");
    if (F) ok((await suite(F, '')).some(([c]) => !c), '反证：去掉口径判定（直答与兜底失效）应红');
    F = mutate("return hit ? { text: hit.text, table: [] } : null;", "return me && isSpreadAsk(q) ? { text: '价差 103 ＝ 93 到太原运费 ＋ 10 让价；指导价 − 103 就是采购价。', table: [] } : null;");
    if (F) { let red = false; try { red = (await suite(F, '')).some(([c]) => !c); } catch (e) { red = true; } ok(red, '反证：去掉判岗（所有岗位都给）应红'); }
  } finally { try { fs.unlinkSync(tmp); } catch (e) { /* 无副本 */ } }
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})();
