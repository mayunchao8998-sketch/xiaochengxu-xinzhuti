// 演练用：把「现在」固定在月中的一个周三（北京 2026-09-23 10:00，可用环境变量 FIXED_NOW 改成别的 ISO 时刻），并照常走表。
// 2026-10-03 d174/d266/d266b 在月初头 7 天变红的根因：分公司/科室领导的本周窗口按 187 补二规则（unitSpan／ucPointOk）在月初吸附成上月整月，
// 演练却用真实日期造「今天」的单——演练要验的是月中常态，月初另有 d505 反证。
const RealDate = Date;
const OFFSET = RealDate.parse(process.env.FIXED_NOW || '2026-09-23T02:00:00Z') - RealDate.now();
class ShiftDate extends RealDate {
  constructor(...a) { if (a.length === 0) super(RealDate.now() + OFFSET); else super(...a); }
  static now() { return RealDate.now() + OFFSET; }
}
global.Date = ShiftDate;
module.exports = { OFFSET };
