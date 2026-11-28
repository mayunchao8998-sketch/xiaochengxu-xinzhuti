// 审批页签页：壳。逻辑在 logic.js、模板和样式在 components/pg-approve（唯一真本）；页面只管生命周期转给模块（utils/slothost.js）
const slothost = require('../../utils/slothost.js');
Page(slothost({}, '/pages/planapprove/index', { '/pages/planapprove/index': 'approve' }));
