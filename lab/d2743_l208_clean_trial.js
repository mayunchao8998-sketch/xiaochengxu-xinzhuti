// d2743 · 问088 L208：每个 trial 干净环境——上一题写的记忆、历史、缓存不带进下一题；同一题连跑两遍结果一样，与跑的先后无关。
// 反证：把 aieval/seed.js 里 seed() 开头清库的那行注释掉重跑，第 1、2 项红。末行「共 N 项，通过 M，失败 K」。
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const H = require('./aieval/harness'), M = require('./aieval/model'), fs = require('fs'), path = require('path');
const { S } = H;
let N = 0, M_ = 0, K = 0;
const ok = (c, m) => { N++; if (c) M_++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const all = [].concat(JSON.parse(fs.readFileSync(path.join(__dirname, 'aieval/cases.json'), 'utf8')), require('./aieval/cases_opt'));
const byId = {}; all.forEach(c => { byId[c.id] = c; });
let CUR = null; const honest = M.stub(() => CUR, false);
const run = async id => { CUR = byId[id]; return H.runOnce(CUR, honest); };
const cnt = k => (S[k] || []).length;
(async () => {
  const memCase = byId['opt-31-memory-save'], stock = byId['stock-all'];
  if (!memCase || !stock) { ok(false, '0 找不到用例 opt-31-memory-save / stock-all'); console.log('共 ' + N + ' 项，通过 ' + M_ + '，失败 ' + K); process.exit(1); }
  const r1 = await run('opt-31-memory-save');
  const memAfterWrite = cnt('ai_memory'), sessAfterWrite = cnt('ai_sessions');
  ok(memAfterWrite >= 1, '1 记忆题确实写了一条记忆（前提成立，下面才有意义）：ai_memory ' + memAfterWrite + ' 条');
  const r2 = await run('stock-all');
  ok(cnt('ai_memory') === 0, '2 下一题开始时记忆库已清空，不读上一题写的记忆（现 ' + cnt('ai_memory') + ' 条）');
  ok(cnt('ai_sessions') <= 1 && !JSON.stringify(S.ai_sessions || []).includes('记住我常问'), '3 历史会话里没有上一题的内容（sessions ' + cnt('ai_sessions') + ' 条）');
  const a = await run('stock-all'), b = await run('stock-all');
  ok(a.text === b.text && JSON.stringify(a.tools) === JSON.stringify(b.tools), '4 同一题连跑两遍，回答和工具调用完全一样（没有缓存把后一遍改了）');
  const c1 = await run('stock-all'); await run('opt-31-memory-save'); const c2 = await run('stock-all');
  ok(c1.text === c2.text, '5 中间插一道写记忆的题，前后两遍同一题仍一样（与先后顺序无关）');
  console.log('共 ' + N + ' 项，通过 ' + M_ + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})().catch(e => { console.log('失败 崩溃：' + (e && e.message)); console.log('共 1 项，通过 0，失败 1'); process.exit(1); });
