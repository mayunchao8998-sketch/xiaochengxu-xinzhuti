// 阈值集中在此，修改只需改这一处
module.exports = {
  FUND_LIMIT: 4800000,
  FUND_WARN: 0.85,       // 预付额度使用率预警线（同大表「资金与额度」B5）：到线即「接近红线，暂停新增采购」   // 预付额度默认值：累计打给建龙的预付货款 480 万元（云端 CONFIG 有值时以云端为准）
  STOP_LOSS: 0.03,       // 跌破进价 3% 触发止损提示
  MAX_HOLD_DAYS: 30,     // 单批持有超 30 天提示
  MAX_PHOTOS: 3,         // 每张单据最多上传张数
  // AI 助手欢迎区的半身像：放云存储、不进主包。上传 docs/assets/ai-halfbody.png 后把 fileID 填这里；空着就只显示文字
  AI_HALF_FILEID: ''
};
