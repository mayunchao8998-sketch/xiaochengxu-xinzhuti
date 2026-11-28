// C2 槽内模块 · pg-approve（2026-09-24 C2 批；审核同意本岗保留原页、别岗挂模块）。
// 逻辑是 pages/planapprove/logic.js、模板和样式就在本目录（问1009 壳化：唯一真本，手改；页签页只是壳）
const pagecomp = require('../../utils/pagecomp.js');
Component(pagecomp(require('../../pages/planapprove/logic.js')(), '/pages/planapprove/index'));
