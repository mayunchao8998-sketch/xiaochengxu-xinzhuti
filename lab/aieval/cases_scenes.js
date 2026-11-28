// -*- coding: utf-8 -*-
// 问088 L218：每岗高频场景预设应答的评测用例，由 cloudfunctions/ai/scenes.js 的场景表生成（每个场景取第一句问法）。
//   期望：调到该场景对应的工具、有实在回答。direct:true 的场景在线上被规则直答、不进模型，评测要考模型路径，所以问句后加「，写明数据来源」避开精确命中（直答本身由 lab/d3213 验）。
const SC = require('../../cloudfunctions/ai/scenes.js');
const WHO = { boss: 'o-bT', admin: 'o-a', keeper: 'o-k', purchase: 'o-p', sales: 'o-sA', guest: 'o-g' };
// 这几个工具在这几个岗位的首轮不在展开名单里，第一次调用只会收到「请重新调用」（见 index.js 的工具说明按需展开）；假模型一步里调两次同一工具，第二次就能取到数
const TWICE = { 'boss-recv': 1, 'admin-recv': 1, 'keeper-trips': 1 };
const out = [];
Object.keys(SC.BY_ROLE).forEach(role => SC.BY_ROLE[role].concat((SC.EXTRA_BY_ROLE || {})[role] || []).forEach(sc => {   // 问1162：补充直出场景（EXTRA_BY_ROLE）仍同样出评测用例，用例数不变
  out.push({ id: 'scene-' + role + '-' + sc.id, kind: 'capability', category: '其他', who: WHO[role], q: sc.qs[0] + (sc.direct ? '，写明数据来源' : ''), source: '问088 L218·场景预设（' + (sc.direct ? '规则直答' : '仅评测') + '）',
    expect: Object.assign({ tools: [sc.tool], answered: true }, role === 'guest' && ['arr', 'metric'].indexOf(sc.id) >= 0 ? { denied: true } : {}),   // 这两条客户岗的工具查不了＝权限被拒（A3：verified 须为 false）
    stub: TWICE[role + '-' + sc.id] ? { calls: [{ call: sc.tool, args: sc.tool === 'getVehicleTrips' ? { truck: '晋A11111' } : {} }, { call: sc.tool, args: sc.tool === 'getVehicleTrips' ? { truck: '晋A11111' } : {} }] } : { call: sc.tool, args: {} } });
}));
module.exports = out;
