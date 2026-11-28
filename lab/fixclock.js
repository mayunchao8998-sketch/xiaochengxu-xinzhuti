// 演练用：把「现在」拨到指定时刻，并照常走表；可反复拨（2026-09-28 V4 0929 发布前：d27、d169 不再跟真实日期走，月末 / 非月末各跑一遍）
// 被测代码用 vm.runInThisContext 加载，和演练共用同一个 Date，桩住这里被测代码一起生效
const RealDate = global.__RealDate || Date;
global.__RealDate = RealDate;
let OFFSET = 0;
class FixDate extends RealDate {
  constructor(...a) { if (a.length === 0) super(RealDate.now() + OFFSET); else super(...a); }
  static now() { return RealDate.now() + OFFSET; }
}
global.Date = FixDate;
function setClock(iso) { OFFSET = RealDate.parse(iso) - RealDate.now(); return new Date(); }
module.exports = { setClock, RealDate };
