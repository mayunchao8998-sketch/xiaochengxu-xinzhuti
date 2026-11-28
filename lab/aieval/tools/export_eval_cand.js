// 2026-10-18 L005-4 评测候选导出：从本地桩或导出的 json（ailogs 数组，或 {data:[...]}）里取 evalCand===true 的留痕，
// 输出评测候选题 [{题面, 参考回答, why, 期望值吨, 岗位}]。只读、不连线上、不写文件；
// 只按白名单取字段：openid、_id、姓名、单位等身份字段一概不出；题面、参考回答再过一遍 maskText。
// L021-5 留痕带 fix（用户给的正确值）就当期望值带上。
// 用法：node lab/aieval/tools/export_eval_cand.js <ailogs.json>
const fs = require('fs'), path = require('path');
const { maskText } = require(path.join(__dirname, '..', '..', '..', 'cloudfunctions', 'ai', 'aimask.js'));
const BAD_REASONS = ['数不对', '不是我问的', '漏了东西', '太慢', '没答到点上', '太啰嗦', '其他'];
function exportEvalCand(logs) {
  const rows = Array.isArray(logs) ? logs : ((logs && logs.data) || []);
  return rows.filter(l => l && l.action === 'assistant' && l.incog !== true && l.evalCand === true).map(l => {
    const calls = Array.isArray(l.calls) ? l.calls : [];
    const q = (calls.filter(c => c && c.prompt).pop() || {}).prompt;
    const a = (calls.filter(c => c && c.output).pop() || {}).output;
    const b = l.bad && typeof l.bad === 'object' ? l.bad : {};
    const fx = l.fix !== undefined ? l.fix : b.fix;
    const o = {
      题面: maskText(String(q || '')), 参考回答: maskText(String(a || '')),
      why: (Array.isArray(b.why) ? b.why : []).filter(r => BAD_REASONS.indexOf(r) >= 0),
      岗位: String(l.role || '')
    };
    if (typeof fx === 'number' && isFinite(fx) && fx >= 0) o.期望值吨 = Number(fx.toFixed(3));
    return o;
  });
}
module.exports = { exportEvalCand };
if (require.main === module) {
  const f = process.argv[2];
  if (!f) { console.error('用法：node export_eval_cand.js <ailogs.json>'); process.exit(2); }
  console.log(JSON.stringify(exportEvalCand(JSON.parse(fs.readFileSync(f, 'utf8'))), null, 2));
}
