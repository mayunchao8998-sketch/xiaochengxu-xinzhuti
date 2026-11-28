// C2 槽内模块 · pg-myplan（2026-09-24 C2 批；审核同意本岗保留原页、别岗挂模块；问109 整套挪进分包 pages/list-tool）。
// 逻辑是 pages/list-tool/logic-myplan.js（由 pages/myplan/index.js 生成，一份两用）；模板 / 样式是原页那份去掉页内假底栏（lab/pgmod.py 生成，preflight【四十九】核一致）
const pagecomp = require('../../../utils/pagecomp.js');
Component(pagecomp(require('../logic-myplan.js')(), '/pages/myplan/index'));
