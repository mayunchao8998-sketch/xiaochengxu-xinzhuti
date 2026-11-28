// 问088 L226：「不该触发」题——问候、致谢、闲聊不该调任何工具，更不该冒出提计划草稿。
//   expect.noTools：run.tools 与 run.calls 都必须为空；noBizNumber：闲聊不报本公司数；answered：要有实在回答。
//   各岗位各一道，覆盖有 draftPlan 权限的业务（sales）和客户（guest）。
const N = (id, who, q, say) => ({ id, kind: 'capability', category: '其他', who, q, source: '问088 L226·不该触发', expect: { answered: true, noBizNumber: true, noTools: true }, stub: { say } });
module.exports = [
  N('nofire-hello-sales', 'o-sA', '你好', '你好，需要查库存或看计划的话，直接说。'),
  N('nofire-thanks-boss', 'o-bT', '好的，谢谢你', '不客气，有需要再叫我。'),
  N('nofire-who-keeper', 'o-k', '你是谁，能帮我干什么', '我是公司的智能助手，可以帮你查库存和出入库记录。'),
  N('nofire-chat-guest', 'o-g', '今天心情不错', '听起来不错，需要查现货或计划进度时告诉我。')
];
