// Q11 审核用只读导出：从本地桩或导出的 json（ailogs 数组，或 {data:[...]}）里取点过「没用」(bad) 的留痕，
// 输出 [{问句, 回答, why, 岗位}]。问句、回答再过一遍 maskText；不连线上、不写任何文件（结果打到标准输出）。
// 用法：node lab/aieval/tools/export_bad.js <ailogs.json>
const fs = require('fs'), path = require('path');
const { maskText } = require(path.join(__dirname, '..', '..', '..', 'cloudfunctions', 'ai', 'aimask.js'));
const BAD_REASONS = ['数不对', '不是我问的', '漏了东西', '太慢', '没答到点上', '太啰嗦', '其他'];   // 2026-10-17 P85-5：与云函数 ai 同步（新四项＋旧项）
function exportBad(logs) {
  const rows = Array.isArray(logs) ? logs : ((logs && logs.data) || []);
  return rows.filter(l => l && l.action === 'assistant' && l.incog !== true && l.bad && typeof l.bad === 'object').map(l => {
    const calls = Array.isArray(l.calls) ? l.calls : [];
    const q = (calls.filter(c => c && c.prompt).pop() || {}).prompt;
    const a = (calls.filter(c => c && c.output).pop() || {}).output;
    return {
      问句: maskText(String(q || '')), 回答: maskText(String(a || '')),
      why: (Array.isArray(l.bad.why) ? l.bad.why : []).filter(r => BAD_REASONS.indexOf(r) >= 0),
      岗位: String(l.role || '')
    };
  });
}
module.exports = { exportBad };
if (require.main === module) {
  const f = process.argv[2];
  if (!f) { console.error('用法：node export_bad.js <ailogs.json>'); process.exit(2); }
  console.log(JSON.stringify(exportBad(JSON.parse(fs.readFileSync(f, 'utf8'))), null, 2));
}
