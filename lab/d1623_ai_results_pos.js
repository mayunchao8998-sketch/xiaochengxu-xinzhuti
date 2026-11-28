// d1623 · E13补 条4＋条5：列表页「执行结果」块位置照 22-AI贸易执行结果 预览（标题下、页签上）；十帧内容（数格数值、暖色待核、暂不可用、空、毛利缺金额写「—」）；aiask 用户气泡走页面真字段 who:'me'
// 跑法 node lab/d1623_ai_results_pos.js
const { frame } = require('./d1628_ai_t_results_dump.js');
const { pageHtml } = require('./e5b_expand.js');
const fs = require('fs'), path = require('path');
const fx = d => (d.rb === null ? Object.assign({}, d, { rb: {} }) : d);
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const txt = h => h.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, '|').replace(/\|+/g, '|');
(async () => {
  const H = {}; for (let n = 1; n <= 10; n++) { const i = await frame(n); H[n] = pageHtml('pages/aitrade/list', fx(i.data)); }
  const pos = h => [h.indexOf('class="ttl"'), h.indexOf('class="ex"'), h.indexOf('class="seg ')];
  for (const n of [1, 5]) { const [a, b, c] = pos(H[n]); ok(a >= 0 && a < b && b < c, '帧' + n + ' 位置：标题(' + a + ')＜执行结果(' + b + ')＜页签(' + c + ')'); }
  const t = n => txt(H[n]);
  ok(/任务数（个）\|4\|/.test(t(1)) && /数量合计（吨）\|186\.400\|/.test(t(1)) && /毛利合计（万元）\|\+2\.866\|/.test(t(1)) && /未知/.test(t(1)) && !/186\.400\|吨|2\.866\|万元|\|4\|个/.test(t(1)), '帧1 领导正常：任务数（个）4、数量合计（吨）186.400、毛利合计（万元）+2.866、回款阶段未知；单位进标签，数后不再跟单位（问233）');
  ok(/class="xv warm/.test(H[2]) && /12\.000/.test(t(2)), '帧2 领导部分：待核合计 12.000 转暖色');
  ok(!/class="xv warm/.test(H[1]), '帧1 待核为 0 不暖色');
  ok(/公司汇总\|暂不可用/.test(t(3)) && !/186\.400/.test(t(3)), '帧3 领导暂不可用：只写暂不可用，不出数');
  ok(/暂无执行结果/.test(t(4)), '帧4 领导空：暂无执行结果');
  ok(/40\.000/.test(t(5)) && /未出库数量/.test(t(5)) && !/待核/.test(t(5)) && /回款阶段/.test(t(5)) && !/万元|成本/.test(t(5)), '帧5 业务经理正常：数量／待核数量／回款阶段，无金额成本');
  ok(/class="expart"/.test(H[6]) && /8\.000/.test(t(6)), '帧6 部分：琥珀「部分」胶囊＋待核 8.000');
  ok((H[7].match(/class="exbad"/g) || []).length === 1, '帧7 单条暂不可用：仅一条');
  ok(/暂无执行结果/.test(t(8)), '帧8 空');
  ok(/class="expart"/.test(H[9]) && /class="exbad"/.test(H[9]), '帧9 lite：部分＋单条暂不可用同帧');
  ok(/毛利合计（万元）\|—\|/.test(t(10)), '帧10 毛利缺金额写「—」（标签带单位）');
  // aiask：对话态的用户气泡必须走页面真字段 who:'me'（E13 演练数据误用 role:'user'，渲成了 AI 气泡）
  const d = JSON.parse(fs.readFileSync(path.join(__dirname, 'render_out/ai_t/_data/p23n_aiask_chat.json'), 'utf8'));
  const h = pageHtml(d.page, d.data);
  ok(/class="me"/.test(h) && /<div class="bub"[^>]*>今日库存/.test(h), 'aiask 对话态：用户句出在 .me 气泡里');
  const w = JSON.parse(fs.readFileSync(path.join(__dirname, 'render_out/ai_t/_data/p23n_aiask_welcome.json'), 'utf8'));
  // 问942 起欢迎态快捷问题由 tkList 渲染（index.js 里 chips 同步生成 tkList），夹具快照只有 chips，这里照现行 index.js 补出 tkList
  const wd = Object.assign({}, w.data, { tkList: (w.data.chips || []).map((x, k) => Object.assign({}, x, { tkk: 't' + k })), tkI: 0, tkRows: 3 });
  ok(/本周经营/.test(txt(pageHtml(w.page, wd))) && /我是山晋国贸智能体/.test(txt(pageHtml(w.page, wd))) && /试着问问/.test(txt(pageHtml(w.page, wd))), 'aiask 欢迎态：试着问问＋三条快捷问题（问942 起走待问问题循环滚动 tkList）与标题');
  console.log(bad ? '❌ d1623 失败 ' + bad + ' 项' : '✅ d1623 全部通过'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('ERR', e && e.stack || e); process.exit(1); });
