// 结果判分 + 过程判分合一。过程判分只在 c.process !== false 时算（个别用例的桩不走工具时跳过）
const { grade } = process.env.AIEVAL_OLDGRADE === '1' ? require('./grade_v1') : require('./grade');   // AIEVAL_OLDGRADE=1 仅供撤修反证：换回旧判分器
const { processGrade } = require('./process'); const { optGrade } = require('./grade_opt');
function judge(c, run) {
  const g = grade(c, run);
  if (g.pipe || c.process === false) return g;
  if (process.env.AIEVAL_OLDGRADE === '1') return g;
  const p = processGrade(c, run); const o = optGrade(c, run);   // o：10-16 AI 优化新增的程序判分（提示词/工具说明在位、不迎合、先问、出处、无工具名…）
  const checks = g.checks.concat(p.checks, o.checks);
  return { pass: checks.every(x => x.ok), pipe: false, checks };
}
module.exports = { judge };
