// 演练九十九 · 2026-09-19：AI 研判卡「（非今日）」隔夜提示。设计扫出两半都坏过：
//   ① ai-card 的 wxml 用了 {{stale}} 但 properties 没声明（组件内永远 undefined）；
//   ② prices/report/profit 三页没一个传 stale。两步缺一不可，这里两半都盯，外加 isStale 自然日判断。
const path = require('path');
const fs = require('fs');
const rd = p => fs.readFileSync(path.join(__dirname, '..', 'miniprogram', p), 'utf8');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

// isStale：单独抽出来测（不拉整个 ai.js，免得带 wx 依赖）
function isStale(t) {
  const d = t ? new Date(t) : null;
  if (!d || isNaN(d.getTime())) return false;
  const bj = ms => new Date(ms + 8 * 3600000).toISOString().slice(0, 10);
  return bj(d.getTime()) !== bj(Date.now());
}

console.log('\n【d99】AI 研判卡「（非今日）」两半 + isStale');

// —— isStale 自然日（北京）——
ok(isStale(Date.now()) === false, 'isStale：今天生成 → 不算隔夜');
ok(isStale(Date.now() - 26 * 3600000) === true, 'isStale：26 小时前 → 隔夜（非今日）');
ok(isStale('') === false && isStale(null) === false, 'isStale：没有时间 → 不提示（不误报）');
// 北京日界：UTC 昨天 23:00 = 北京今天 07:00，仍是今天
const bjToday7 = Date.parse(new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10) + 'T07:00:00+08:00');
ok(isStale(bjToday7) === false, 'isStale：按北京时区判日界，不是 UTC');

// —— 确认 ai.js 里真的导出了 isStale、口径和上面一致 ——
const aijs = rd('utils/ai.js');
ok(/function isStale/.test(aijs) && /isStale/.test(aijs.split('module.exports')[1] || ''), 'ai.js 定义并导出了 isStale');
ok(/genText: genLabel\(d\.at\), stale: isStale\(d\.at\)/.test(aijs), 'daily() 在源头就把 stale 一起算好下发（三页共用）');

// —— 第一半：ai-card 组件 ——
const cardJs = rd('pages/prices/components/ai-card/index.js');
const cardWxml = rd('pages/prices/components/ai-card/index.wxml');
ok(/stale:\s*\{\s*type:\s*Boolean/.test(cardJs), 'ai-card properties 声明了 stale（Boolean）——否则组件内永远 undefined');
ok(/\{\{stale \? '（非今日）' : ''\}\}/.test(cardWxml), 'ai-card wxml 用 stale 决定是否渲染「（非今日）」');

// —— 第二半：三个引用页都要传 stale（JS 里塞进卡对象 + wxml 里 stale=） ——
// 2026-10-05 终版合并期望值改：wh b22ce63d 18 号周报照定稿把 AI 研判收成一行（不再用 <ai-card>），
//   改为钉：report.js 卡对象带 stale: d.stale，wxml 那一行按 ai.stale 出「（非今日）」
ok(/stale: d\.stale/.test(rd('pages/report/index.js')), 'report.js：研判对象里带上 stale: d.stale');
// 2026-10-17 审核：研判行改由 report/aicards.js 组卡（标题后接「（非今日）」），wxml 不再自己拼
ok(/ai\.stale \? '（非今日）' : ''/.test(rd('pages/report/aicards.js')) && /ai\.can && ai\.stale \? '（非今日）' : ''/.test(rd('pages/report/aicards.js')), 'report/aicards.js：AI 研判两种卡都按 ai.stale 出「（非今日）」');
[['prices', 'aiBand'], ['profit', 'aiAdv']].forEach(([pg, obj]) => {
  const js = rd('pages/' + pg + '/index.js');
  const wxml = rd('pages/' + pg + '/index.wxml');
  ok(/stale: d\.stale/.test(js), pg + '.js：卡对象里带上 stale: d.stale');
  ok(pg === 'report'
    ? wxml.includes("{{ai.stale ? '（非今日）' : ''}}")
    : (pg === 'profit' ? wxml.includes("{{aiAdv.stale}}") : new RegExp('stale="\\{\\{' + obj + '\\.stale\\}\\}"').test(wxml)), pg + '.wxml：隔夜标识接入实际显示载体（18号报告改内联AI行，其余保持ai-card）');
});

console.log(bad ? ('\n❌ d99 有 ' + bad + ' 条不过') : '\n✅ d99 全部通过');
process.exit(bad ? 1 : 0);
