// 演练用：把「现在」拨到上线封账线之后（北京 2026-09-20 10:00），并照常走表。
// 2026-09-17 封账线挪到北京 9-18 00:00 后，「当天结算、当天撤销」这类演练在真实今天（9-17）
// 会被锁死线正确拦下；它们要验的是上线后的撤销流程，所以统一在锁死线之后跑。
const RealDate = Date;
const CK = require('./clock_const');
const OFFSET = RealDate.parse(CK.UTC_NOW) - RealDate.now();
class ShiftDate extends RealDate {
  constructor(...a) { if (a.length === 0) super(RealDate.now() + OFFSET); else super(...a); }
  static now() { return RealDate.now() + OFFSET; }
}
global.Date = ShiftDate;
module.exports = { OFFSET };
