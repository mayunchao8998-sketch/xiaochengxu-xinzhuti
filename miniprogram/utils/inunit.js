// 问1015／问1027：入库「单位」叫法与选项形态，全项目一份。
// 显示名统一：贸易分公司／物贸本部／集采分公司；外部寄存方用外部全称（不画分段，仍走半屏单选）。
const BU = require('./bookunits.js');

function unitLabel(o) {
  if (!o) return '';
  if (o.ext) return String(o.name || '');
  if (o.kind === 'self' || !o.name) return '贸易分公司';
  return BU.DISPLAY[o.name] || String(o.name);
}
// 返回 { mode: 'none'｜'text'｜'seg'｜'sheet', items: [{ i, label }] }
//   none：没有可选项；text：只有一个内部单位，只显示文字；seg：2～3 个内部单位，整行分段按钮；sheet：含外部寄存方或多于 3 项，沿用半屏单选
function unitPlan(owners) {
  const list = Array.isArray(owners) ? owners : [];
  const items = list.map((o, i) => ({ i: i, label: unitLabel(o) }));
  if (!list.length) return { mode: 'none', items: items };
  if (list.some(o => o && o.ext) || list.length > 3) return { mode: 'sheet', items: items };
  if (list.length === 1) return { mode: list[0].kind === 'self' || !list[0].name ? 'none' : 'text', items: items };
  return { mode: 'seg', items: items };
}
// 订单上的 stockOwner（空＝自营）→ 界面单位名
function ownerName(stockOwner) { const u = String(stockOwner || ''); return u ? (BU.DISPLAY[u] || u) : '贸易分公司'; }
module.exports = { unitLabel, unitPlan, ownerName };
