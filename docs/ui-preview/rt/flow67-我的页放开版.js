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

const PER = [
  ['库管 · 被驳回', { name: '李建军', role: 'keeper', orgUnit: '', phone: '137****2222' },
    { profReq: P('rejected', '没通过：请选你实际所在的分公司，不要选总部', '重新填 ›'),
      stats: [{ k: '本月核实到货', v: 18, u: '车' }, { k: '出库确认', v: 26, u: '车' }, { k: '上传盖章单', v: 24, u: '张' }],
      kpi: { title: '核实到货', v: 18, u: '车', pct: 62, sub: '上月同期 11 车', more: [{ k: '出库确认', v: 26, u: '车' }, { k: '上传盖章单', v: 24, u: '张' }] } }],
  ['业务经理 · 单位名最长 + 等审批', { name: '司马长风云', role: 'sales', orgUnit: '山西建投智慧物联科技有限公司', phone: '186****4410' },
    { profReq: P('pending', '资料补全等领导批：所属单位 山西建投智慧物联科技有限公司', '撤回'),
      stats: [{ k: '本月开单', v: 8, u: '张' }, { k: '出库', v: '412.600', u: '吨' }, { k: '本月结算', v: 6, u: '张' }],
      kpi: { title: '出库', v: '412.600', u: '吨', pct: 48, sub: '8 张提货单 · 上月同期 356.2 吨', more: [{ k: '本月结算', v: 6, u: '张' }, { k: '客户', v: 5, u: '家' }] } }],
  ['运维 · 10 个入口', { name: '马芸超', role: 'admin', orgUnit: '', phone: '138****8998' },
    { stats: [{ k: '本月新开通', v: 4, u: '人' }, { k: '处理改单', v: 11, u: '张' }, { k: '本月活跃', v: 23, u: '人' }],
      kpi: { title: '活跃账号', v: 23, u: '人', pct: 70, sub: '共 33 个在职账号', more: [{ k: '本月新开通', v: 4, u: '人' }, { k: '处理改单', v: 11, u: '张' }] } }],
];
const rows = [], cfg = { title: '「我的」放开版 · 三个方向', intro: '<div class="x-intro"><h1>「我的」整页 · 三个方向：一 工牌卡（推荐） ｜ 二 居中头像 ｜ 三 数字优先</h1><p>用户卡 + 本月经手（需新取数，数字为示意）+ 业务工具（1.12 推荐样式）。左一栏为当前真代码。</p></div>', rows };
PER.forEach(([label, me, ex], i) => {
  const d = Object.assign(view(me), { isPurchaseView: false }, ex);
  const key = 'z' + i;
  cfg[key] = { todo: 0, mine: { nav: '我的', data: view(me, null, { profReq: ex.profReq ? { text: ex.profReq.text, actText: ex.profReq.actText } : null }) },
    mineD1: { nav: '我的', data: d }, mineD2: { nav: '我的', data: d }, mineD3: { nav: '我的', data: d } };
  rows.push([label, '当前 ｜ 一 ｜ 二 ｜ 三', key, [['mine', '当前'], ['mineD1', '一 工牌卡（推荐）'], ['mineD2', '二 居中头像'], ['mineD3', '三 数字优先']]]);
});
module.exports = cfg;
