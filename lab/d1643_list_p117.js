// d1643 · F1 路 4（P117）：流水页分组标签「10-03」；规格「Φ16 × 12m」；车牌全牌照旧；月份行「按日导单／导出 Excel」保留（问285-02 并成一个「导出」入口）
//   2026-10-10 审核改裁（审核代定 53）：用户通过的定稿 逐页规格-20261002/04 明写月份行右侧这两个钮、「按日导单入口本身不隐藏」；
//   P117 那帧只画「最近录入」，不是去钮的出处；台账 Excel 只能从这里进（按日导单浮层），去掉就丢了导出入口 → 两个钮必须在
const F = require('./_f1x');
const fs = require('fs'), path = require('path');
const J = 'miniprogram/pages/list/index.js', W = 'miniprogram/pages/list/index.wxml';
function fns(js) {
  const g = n => (js.match(new RegExp('function ' + n + '\\([^)]*\\) \\{[\\s\\S]*?\\n\\}')) || [''])[0];
  try { return new Function(g('dayLabel') + g('specLine') + 'return { dayLabel: dayLabel, specLine: typeof specLine === "function" ? specLine : null };')(); } catch (e) { return {}; }
}
const pred = m => {
  const f = fns(m[J]);
  let tag = false, sp = false;
  try { tag = f.dayLabel && f.dayLabel('2026-10-03') === '10-03' && f.dayLabel('2026-09-08') === '09-08'; } catch (e) {}
  try { sp = f.specLine && f.specLine('Φ16×12000') === 'Φ16 × 12m' && f.specLine('Φ25×9000') === 'Φ25 × 9m'; } catch (e) {}
  // 问285-02 改：两个并列文字钮合并成一个「导出」入口（exportMenu 里仍有按日导单、导出 Excel 两项）
  const hasRow = /class="sumex"/.test(m[W]) && /bindtap="exportMenu"/.test(m[W]) && !/class="exps"/.test(m[W]) && /exportMenu\(\) \{[\s\S]{0,400}?expOpen: true/.test(m[J]) && /expDoc\(\) \{[^\n]*openDocRange\(\)/.test(m[J]) && /expXls\(\) \{[^\n]*exportNow\(\)/.test(m[J]);
  const plate = /\{\{item\.plateTxt\}\}/.test(m[W]) && !/maskPlate|\*\*\*\*\*/.test(m[J] + m[W]);
  const flow = /specs: items\.map\(i => specLine\(i\.spec\)\)/.test(m[J]);
  return tag && sp && hasRow && plate && flow;
};
console.log('【d1643】流水页 P117');
F.three('分组标签／规格／月份行／车牌', [J, W], pred, {
  [J]: s => s.replace("return dateStr.slice(5, 10);", "return (parseInt(dateStr.slice(5, 7), 10)) + '月' + parseInt(dateStr.slice(8, 10), 10) + '日';"),
  [W]: s => s.replace(/<view class="sumex"[^>]*>(?:<text[^>]*><\/text>)?导出<\/view>/g, '')
});
// 定稿出处：04 规格月份行写了两个钮（审核代定 53）
const D = path.join(process.env.HOME, 'Desktop', fs.readdirSync(path.join(process.env.HOME, 'Desktop')).find(n => /-新主体$/.test(n)), 'docs/设计');
const spec04 = fs.readFileSync(path.join(D, '逐页规格-20261002/04-流水与台账页.md'), 'utf8');
F.ok(/右侧「按日导单」「导出 Excel」文字钮/.test(spec04) && /「按日导单」入口本身/.test(spec04), '定稿 04：月份行两个钮、按日导单入口不隐藏 → 保留');
F.ok(!/WEEKDAYS/.test(F.rd(J)), '周几常量已无引用（死码已清）');
F.done('d1643');
