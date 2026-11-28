// 外部数据（仓库外的真样本）位置，2026-10-02 审核：可用环境变量改，默认是现在的位置；缺了就明说「缺外部数据：路径」并报红，不静默跳过。
//   KU        厂边库根目录（默认：仓库上一级的「厂边库」）
//   SFC_TPL   收发存报表原件（d81；没有就用 lab/_ref 冻结副本，那份在仓库里）
//   D81_SNAP  线上快照 JSON（d81 真数据核对：orders、prices；默认 厂边库/_上线备份/live_now.json）
const fs = require('fs'), path = require('path');
// 2026-10-23 u1023-misc：仓库不在「桌面/小程序-新主体」旁边时（克隆、工作树），默认位置找不到就退到「~/Desktop/厂边库」（只读，演练不写）；都没有仍用原默认位置，缺了照旧明说
const KU_DEFAULT = path.resolve(__dirname, '..', '..', '厂边库');
const KU_HOME = path.join(process.env.HOME || '', 'Desktop', '厂边库');
const KU = process.env.KU || (fs.existsSync(KU_DEFAULT) || !fs.existsSync(KU_HOME) ? KU_DEFAULT : KU_HOME);
function need(p) {
  if (fs.existsSync(p)) return p;
  console.log('  ❌ 缺外部数据：' + p);
  process.exit(1);
}
// 问1024 d1760 裁定：缺样本一律 rc=1（need 报红），不跳过；样本用 KU 指到 wint 现有位置，或退到 ~/Desktop/厂边库（只读）
module.exports = { KU, need };
