// 我的 → 业务工具 整合：当前 vs 整合后（设计 2026-09-23）
// ★ 依赖一个不在项目里的假页面 mineafter（= mine 换上 ../20260923-我的页业务工具-整合后片段.wxml）。
//   设计不改小程序代码，所以出图时把 miniprogram 镜像到 scratchpad、在镜像里建 pages/mineafter 再跑本配置。
//   代码落地后直接把 mineafter 换成 mine 复核即可。
const D1 = require('./data.js');
const base = Object.assign({}, D1.boss.mine.data, { tdMine: [], tdOthers: [], tdTotal: 0, tdLoad: false,
  profReq: null, ustat: '', todo: 1, todoUser: 1, todoReq: 2 });
const F = {
  admin:    { roleName: '运维', isAdmin: true,  isBoss: true,  bossOnly: false, canPrice: true,  canQuote: true,  canSettle: true,  canSaleBill: true,  canFund: true, canSfc: true,  canCustStock: true },
  boss:     { roleName: '领导', isAdmin: false, isBoss: true,  bossOnly: true,  canPrice: false, canQuote: false, canSettle: false, canSaleBill: false, canFund: true, canSfc: true,  canCustStock: true },
  keeper:   { roleName: '库管', isAdmin: false, isBoss: false, bossOnly: false, canPrice: false, canQuote: false, canSettle: false, canSaleBill: false, canFund: true, canSfc: true,  canCustStock: true },
  purchase: { roleName: '物采', isAdmin: false, isBoss: false, bossOnly: false, canPrice: true,  canQuote: false, canSettle: false, canSaleBill: false, canFund: true, canSfc: false, canCustStock: false },
  sales:    { roleName: '业务经理', isAdmin: false, isBoss: false, bossOnly: false, canPrice: false, canQuote: true, canSettle: true, canSaleBill: true, canFund: true, canSfc: false, canCustStock: false },
};
const S = { admin: 180, boss: 180, keeper: 180, purchase: 180, sales: 180 };
const mk = (r, sc) => ({ nav: '我的', scroll: sc, data: Object.assign({}, base, F[r]) });
const cfg = { title: '我的 · 业务工具整合', intro: '<div class="x-intro"><h1>我的 → 业务工具：当前（左）vs 整合后（右）</h1><p>待办区用空态以便看清工具区；红点数为示例。</p></div>', rows: [] };
for (const r of Object.keys(F)) {
  cfg.rows.push([F[r].roleName, '左：当前 ｜ 右：整合后', 'x' + r, [['mine', '当前'], ['mineafter', '整合后']]]);
  cfg['x' + r] = { todo: 0, mine: mk(r, S[r]), mineafter: mk(r, S[r]), 'mine#b': mk(r, 900), 'mineafter#b': mk(r, 900) };
  if (r === 'admin') cfg.rows[cfg.rows.length - 1][3].push(['mine#b', '当前 · 滑到底'], ['mineafter#b', '整合后 · 滑到底']);
}
module.exports = cfg;
