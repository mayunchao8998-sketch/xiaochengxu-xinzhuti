// 检查点①出图：闻喜库锁定车卡四态 / 「我的」用户卡 + 资料待审条 / detail 四块齐（含已解封待修正）
const f11 = require('./flow11.js'), f20 = require('./flow20.js'), d = require('./data.js');
const clone = o => JSON.parse(JSON.stringify(o));
const wx = (locked, retake) => { const c = clone(f11.wenxi['wxtask#b']); const t = c.data.list[0]; t.locked = locked; t.trucks[0].retake = retake; return c; };
const mine = clone(d.keeper.mine); mine.data.company = ''; mine.data.position = '库管';
const mineP = clone(mine); mineP.data.profReq = { text: '姓名 张三 → 张三丰' };
const dWorst = clone(f20.x['detail#b']); dWorst.data.unsealed = true; dWorst.data.sealed = true;
module.exports = { title: '检查点① 出图', intro: '<div class="x-intro"><h1>检查点① · 自主修改</h1></div>',
  rows: [
    ['闻喜库 · 锁定车卡', '申请重传四态（弹层不动）', 'wenxi', [['wxtask#r0', '已锁定 · 可申请'], ['wxtask#r1', '已申请 · 等库管'], ['wxtask#r2', '库管不同意'], ['wxtask#r3', '已解锁 · 要求重拍']]],
    ['我的 · 用户卡', '整卡可点 + 资料待审条', 'keeper', [['mine', '平时'], ['mine#p', '资料修改待审批']]],
    ['detail · 四块齐', '待审批 + 告警未知悉 + 已解封待修正 + 状态条', 'x', [['detail#w', '最坏']]],
  ],
  wenxi: { todo: 0, 'wxtask#r0': wx(true, null), 'wxtask#r1': wx(true, { status: 'pending' }), 'wxtask#r2': wx(true, { status: 'refused', note: '照片是清楚的，不用重拍' }), 'wxtask#r3': wx(false, { status: 'agreed', note: '车尾照片反光，车牌看不清' }) },
  keeper: { todo: 0, mine: mine, 'mine#p': mineP },
  x: { todo: 0, 'detail#w': dWorst },
};
