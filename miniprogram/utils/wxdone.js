// 闻喜库任务「待上传 / 已完成」分段判据（2026-09-23 D17 / I9，用户原话：「闻喜库完了任务以后，要立马刷新到已完成」）
// 提货任务页分段、底栏角标用这一份，别各写一套。
// 已完成 = 库管确认过（done）/ 已锁定，或者**全部车都传齐了**（kconfirm；老数据 recheck 同样算）；
// 唯一回「待上传」的：某辆车的重传申请库管已同意（retake.status === 'agreed'），要闻喜库重拍。
// 已完成段里照旧能「补传 / 更换」、提重传申请（页面按钮不动）。
// D17 补：只认「库管同意了、闻喜库还没重交」——重交后服务端把它标成 retaken，不再算
function needRetake(t) { return (t && t.trucks || []).some(function (tr) { return tr && tr.retake && tr.retake.status === 'agreed'; }); }
function isDone(t) {
  if (!t) return false;
  if (needRetake(t)) return false;
  return !!t.locked || t.wxStatus === 'done' || t.wxStatus === 'kconfirm' || t.wxStatus === 'recheck';
}
module.exports = { isDone: isDone, needRetake: needRetake };
