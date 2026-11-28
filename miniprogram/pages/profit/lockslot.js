// 2026-10-19 问088 L363：看不到某块数据时，该块位置显示锁形占位和能看的岗位名，不留空白（不写说明性文字，只用图标和岗位名）。
// 能看的岗位与各页的可见判据同源（inventory 的 seeMoney：公司领导、运维、物采、业务经理）；毛利与库存货值只有公司领导。
const WHO = {
  money: ['公司领导', '业务经理', '物采'],
  margin: ['公司领导'],
  stockValue: ['公司领导'],
  quote: ['业务经理', '公司领导']
};
function whoOf(field) { return (WHO[field] || WHO.money).slice(); }
module.exports = { whoOf, WHO };
