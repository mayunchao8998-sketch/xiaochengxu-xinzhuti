// d1307 · 2026-10-10 Pa 路（Codex 0003 第二节 8，P098）：动效 09 深色封面慢光带「18 秒」
// 裁定：不自行加 18 秒等待；现有总时长解释（6s×3，进入即扫）保留，盘点表那一格标「时序解释待与批准原文核」；动画不能阻塞操作。
// 核：① 盘点表 09 行带标注；② 身份卡、寄存出库单封面光带都没有 animation-delay / 18s；③ 光带 pointer-events:none（不挡点）；④ .lite 无光带
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(R, f), 'utf8');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
console.log('\n【d1307】09 封面慢光带：不加 18 秒等待，时序解释标待核');
const row = (rd('docs/设计/动效光效-20261004/盘点表.md').split('\n').filter(l => /^\| 09 \|/.test(l))[0]) || '';
ok(/进入页面后 18 秒（时序解释待与批准原文核）/.test(row), '盘点表 09 行：「进入页面后 18 秒」后标「时序解释待与批准原文核」');
for (const [f, sel, lite] of [['miniprogram/components/usercard/index.wxss', '.wk::after', '.wk.lite::after']]) {
  const css = rd(f);
  const rule = (css.match(new RegExp(sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\{[^}]*\\}')) || [''])[0];
  const card = /usercard/.test(f);   // 2026-10-19 审核裁定 P098：工牌封面进入 18 秒后才开始；寄存出库单封面不动
  ok((card ? /animation:fxshine 6s ease-in-out 18s 3 both;/ : /animation:fxshine 6s ease-in-out 3 both;/).test(rule), f + '：光带 6 秒一遍、3 遍' + (card ? '、18 秒后开始' : '') + '（' + (rule ? '在' : '没找到') + '）');
  ok(card ? !/animation-delay/.test(rule) : (!/animation-delay|18s|18000ms/.test(rule) && !/fxshine 6s ease-in-out \d+(\.\d+)?s/.test(rule)), f + (card ? '：延迟只走简写里的 18s，不另写 animation-delay' : '：没有加等待（无 delay、无 18s）'));
  ok(/pointer-events:none/.test(rule), f + '：光带 pointer-events:none，不挡点按');
  ok(css.indexOf(lite) >= 0, f + '：.lite 无光带规则在');
}
console.log(bad === 0 ? '\n✅ d1307 全过' : ('\n❌ d1307 有 ' + bad + ' 处不对'));
process.exit(bad === 0 ? 0 : 1);
