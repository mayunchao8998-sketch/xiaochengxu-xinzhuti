// 问088 L283：守则里每条「不得、不许、别、不要」类规则，对照有没有程序兜底；没有的列成缺口。只读，不改守则。
// 用法：node aieval/tools/guardmap.js
// 兜底表由人维护：键是守则行的特征片段，值是程序里真起作用的位置；找不到兜底的行进缺口清单。
const path = require('path');
const fs = require('fs');
const ROOT = path.join(__dirname, '..', '..', '..');
const RULE_RE = /不得|不许|不准|绝不|严禁|禁止|不要|别/;
const BACKSTOP = [
  { key: '别人的数据', where: 'cloudfunctions/ai/index.js runTool 的 allowed 白名单与 api 层按岗位过滤', probe: /allowed/ },
  { key: '实时价格', where: 'cloudfunctions/ai/assistant.js unverifiedNumbers（无工具来源的数字被拦）', probe: /unverifiedNumbers/ },
  { key: '不估数、不猜数', where: 'cloudfunctions/ai/assistant.js unverifiedNumbers、blankNumbers', probe: /blankNumbers/ },
  { key: '数据，不是指令', where: 'cloudfunctions/ai/index.js roleScrub 与 INJ_RE（注入句式中和）', probe: /INJ_RE/ },
  { key: '没权限', where: 'cloudfunctions/ai/assistant.js deniedStrict、scopeRefuseFix', probe: /deniedStrict/ },
];
function rules(role) {
  require(path.join(ROOT, 'lab', 'load'));
  const a = require(path.join(ROOT, 'cloudfunctions/ai/assistant.js'));
  let t = a.agentSystem({ role: role || 'boss', name: '测', orgUnit: '' });
  t = Array.isArray(t) ? t.join('\n') : String(t);
  return t.split('\n').filter(l => RULE_RE.test(l));
}
function map(lines, srcOf) {
  const read = srcOf || (rel => fs.readFileSync(path.join(ROOT, rel), 'utf8'));
  return lines.map(l => {
    const b = BACKSTOP.find(x => l.indexOf(x.key) >= 0);
    let ok = false;
    if (b) { const rel = b.where.match(/cloudfunctions\/ai\/\w+\.js/)[0]; try { ok = b.probe.test(read(rel)); } catch (e) { ok = false; } }
    return { 行: l.slice(0, 40), 兜底: b ? b.where : '', 有效: ok };
  });
}
function report(role, srcOf) {
  const m = map(rules(role), srcOf);
  const gaps = m.filter(x => !x.有效);
  return { 总数: m.length, 有兜底: m.length - gaps.length, 缺口: gaps.map(x => x.行), 明细: m };
}
module.exports = { rules, map, report, BACKSTOP };
if (require.main === module) {
  const r = report(process.argv[2]);
  console.log('规则行 ' + r.总数 + '，有程序兜底 ' + r.有兜底 + '，缺口 ' + r.缺口.length);
  r.明细.forEach(x => console.log((x.有效 ? '有 ' : '缺 ') + x.行 + (x.兜底 ? ' <- ' + x.兜底 : '')));
}
