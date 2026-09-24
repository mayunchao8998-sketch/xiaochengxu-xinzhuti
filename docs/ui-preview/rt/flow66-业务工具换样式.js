// 「我的」用户卡：当前 vs 提案（设计 2026-09-23）。当前 = 真 pages/mine；提案 = 镜像里的 mineuser / myplanuser（mine / myplan 换上新卡）。
//   依赖镜像：把 miniprogram 镜像到别处、建 pages/mineuser、pages/myplanuser（片段见 docs/ui-preview/20260923-用户卡-提案片段.wxml）后再跑。
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '../../../miniprogram');
const D1 = require('./data.js'), D2 = require('./data2.js');
const R = require(path.join(MP, 'utils/role.js'));
const OU = require(path.join(MP, 'utils/orgunits.js'));
const src = fs.readFileSync(path.join(MP, 'pages/mine/index.js'), 'utf8');
const fsrc = src.match(/function roleFlags\(role, me\) \{[\s\S]*?\n\}\n/)[0];
const roleFlags = new Function('isPurchase', 'isSales', 'require', fsrc + '; return roleFlags;')(R.isPurchase, R.isSales, p => (/orgunits/.test(p) ? OU : (/permtable/.test(p) ? require(path.join(MP, 'utils/permtable.js')) : null)));
const base = Object.assign({}, D1.boss.mine.data, { tdMine: [], tdOthers: [], tdTotal: 0, tdLoad: false, tdErr: false, profReq: null,
  pHeroTons: '128.400', pHeroCars: 4, pHeroFund: '214.0', pErr: '', pFundErr: '', purchaseRecent: [], todo: 1, todoUser: 1, todoReq: 2, roles: [], setOpen: false, sealOpen: false, sealRows: [] });
function view(me, role, extra) {
  role = role || me.role;
  return Object.assign({}, base, { me, name: me.name, role, roleName: R.ROLE_NAME[role], isAdmin: me.role === 'admin',
    ustat: me.orgUnit || '', orgLine: me.orgUnit || '', maskPhone: me.phone || '', previewing: role !== me.role }, roleFlags(role, me), extra || {});
}
const P = (s, t, a) => ({ state: s, text: t, actText: a });
const ME = {
  bossTop: { name: '马芸超', role: 'boss', orgUnit: '公司领导', phone: '138****8998' },
  bossBr:  { name: '张晓东', role: 'boss', orgUnit: '电商分公司', phone: '139****2201' },
  keeper:  { name: '欧阳建国强', role: 'keeper', orgUnit: '仓储物流分公司', phone: '137****0615' },
  purNo:   { name: '王丽', role: 'purchase', orgUnit: '', phone: '135****7730' },
  salesLong: { name: '司马长风云', role: 'sales', orgUnit: '山西建投智慧物联科技有限公司', phone: '186****4410' },
  keeperRej: { name: '李建军', role: 'keeper', orgUnit: '', phone: '137****2222' },
  admin:   { name: '马芸超', role: 'admin', orgUnit: '', phone: '138****8998' },
};

const ME2 = {
  admin: { name: '马芸超', role: 'admin', orgUnit: '', phone: '138****8998' },
  bossTop: { name: '马芸超', role: 'boss', orgUnit: '公司领导', phone: '138****8998' },
  bossBr: { name: '张晓东', role: 'boss', orgUnit: '电商分公司', phone: '139****2201' },
  keeper: { name: '李建军', role: 'keeper', orgUnit: '仓储物流分公司', phone: '137****2222' },
  purchase: { name: '王丽', role: 'purchase', orgUnit: '资源供应部', phone: '135****7730' },
  sales: { name: '王磊', role: 'sales', orgUnit: '电商分公司', phone: '186****4410' },
};
const LB = { admin: '运维（10 个入口，最多）', bossTop: '公司领导', bossBr: '分公司领导', keeper: '库管', purchase: '物采', sales: '业务经理' };
const rows = [], cfg = { title: '「我的」业务工具 · 当前 vs 三个方案', intro: '<div class="x-intro"><h1>「我的」业务工具：当前 ｜ A 宫格 ｜ B 主次两级（推荐） ｜ C 两列小卡</h1><p>用户卡已换成 1.11 提案；待办区置空；红点为示例（注册 1、改单 2、我的申请 1）。</p></div>', rows };
for (const k of Object.keys(ME2)) {
  const key = 'y' + k, d = view(ME2[k]);
  cfg[key] = { todo: 0, mine: { nav: '我的', data: d }, mineA: { nav: '我的', data: d }, mineB: { nav: '我的', data: d }, mineC: { nav: '我的', data: d } };
  rows.push([LB[k], '当前 ｜ A ｜ B ｜ C', key, [['mine', '当前'], ['mineA', 'A 宫格'], ['mineB', 'B 主次两级（推荐）'], ['mineC', 'C 两列小卡']]]);
}
module.exports = cfg;
