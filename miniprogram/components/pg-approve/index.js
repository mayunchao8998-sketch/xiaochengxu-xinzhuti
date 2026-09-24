// C2 槽内模块 · pg-approve（2026-09-24 C2 批；审核同意本岗保留原页、别岗挂模块）。
// 逻辑是 pages/planapprove/logic.js（由 index.js 生成，一份两用）；模板 / 样式是原页那份去掉页内假底栏（lab/pgmod.py 生成，preflight【四十九】核一致）
const pagecomp = require('../../utils/pagecomp.js');
Component(pagecomp(require('../../pages/planapprove/logic.js')(), '/pages/planapprove/index'));
