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

const S3 = (a) => a.map(([k, v, u]) => ({ k, v, u }));
const PER = [
  ['公司领导', { name: '马芸超', role: 'boss', orgUnit: '公司领导', phone: '138****8998' }, { stats: S3([['本月审批（张）', 12, ''], ['出库（吨）', '1,286.400', ''], ['入库（吨）', '1,402.100', '']]) }],
  ['分公司领导（出库标本单位、入库标全公司）', { name: '张晓东', role: 'boss', orgUnit: '电商分公司', phone: '139****2201' }, { stats: S3([['本月审批（张）', 5, ''], ['本单位出库（吨）', '412.600', ''], ['全公司入库（吨）', '1,402.100', '']]) }],
  ['验证 · 最坏值（公司领导）', { name: '马芸超', role: 'boss', orgUnit: '公司领导', phone: '138****8998' }, { stats: S3([['本月审批（张）', 1234, ''], ['出库（吨）', '12,345.678', ''], ['入库（吨）', '12,345.678', '']]) }],
  ['验证 · 最坏值（分公司领导，最长单位名）', { name: '司马长风云', role: 'boss', orgUnit: '山西建投智慧物联科技有限公司', phone: '139****2201' }, { stats: S3([['本月审批（张）', 1234, ''], ['本单位出库（吨）', '12,345.678', ''], ['全公司入库（吨）', '12,345.678', '']]) }],
  ['库管 · 被驳回', { name: '李建军', role: 'keeper', orgUnit: '', phone: '137****2222' }, { profReq: P('rejected', '没通过：请选你实际所在的分公司，不要选总部', '重新填 ›'), stats: S3([['核实到货（车）', 18, ''], ['出库确认（车）', 26, ''], ['上传盖章单（张）', 24, '']]) }],
  ['物采 · 缺所属单位', { name: '王丽', role: 'purchase', orgUnit: '', phone: '135****7730' }, { profReq: P('none', '还没选所属单位，选好后领导批一下', '去补全 ›'), stats: S3([['本月入库（吨）', '128.400', ''], ['入库车数（车）', 4, ''], ['可用额度（万元）', '214.000', '']]) }],
  ['业务经理 · 最长单位 + 等审批', { name: '司马长风云', role: 'sales', orgUnit: '山西建投智慧物联科技有限公司', phone: '186****4410' }, { profReq: P('pending', '资料补全等领导批：所属单位 山西建投智慧物联科技有限公司', '撤回'), stats: S3([['本月开单（张）', 8, ''], ['出库（吨）', '412.600', ''], ['本月结算（张）', 6, '']]) }],
  ['运维 · 10 个入口', { name: '马芸超', role: 'admin', orgUnit: '', phone: '138****8998' }, { stats: S3([['本月新开通（人）', 4, ''], ['处理改单（张）', 11, ''], ['本月活跃（人）', 23, '']]) }],
  ['运维 · 切成库管预览', { name: '马芸超', role: 'admin', orgUnit: '', phone: '138****8998' }, { roleName: '库管 · 预览中', stats: S3([['核实到货（车）', 18, ''], ['出库确认（车）', 26, ''], ['上传盖章单（张）', 24, '']]) }, 'keeper'],
];
const rows = [], cfg = { title: '「我的」定稿 · 工牌卡', intro: '<div class="x-intro"><h1>「我的」定稿：方向一 工牌卡（用户 09-23 选定）</h1><p>左 = 当前真代码，右 = 定稿。「本月经手」数字为示意（需新取数）；领导不放利润。</p></div>', rows };
PER.forEach(([label, me, ex, role], i) => {
  const d = Object.assign(view(me, role), { isPurchaseView: false }, ex);
  d.stTight = (d.stats || []).some(x => String(x.v).length >= 8);
  const key = 'f' + i;
  cfg[key] = { todo: 0, mine: { nav: '我的', data: view(me, role, { profReq: ex.profReq ? { text: ex.profReq.text, actText: ex.profReq.actText } : null }) }, mineD1: { nav: '我的', data: d } };
  rows.push([label, '左 当前 ｜ 右 定稿', key, [['mine', '当前 · ' + label], ['mineD1', '定稿 · ' + label]]]);
});
const mp = D2.guest.myplan.data;
[['客户 · 主账号，1 人申请加入', { name: '张三', company: '山西立昂钢铁有限公司', phone: '138****5678' }, { company: '山西立昂钢铁有限公司', isOwner: true, count: 3, pendingCount: 1 }],
 ['客户 · 员工，公司名很长', { name: '李四', company: '运城市盐湖区中铁建设物资供应链管理有限公司', phone: '139****0001' }, { company: '运城市盐湖区中铁建设物资供应链管理有限公司', isOwner: false, count: 3, pendingCount: 0 }]
].forEach(([label, g, co], i) => {
  const key = 'c' + i;
  cfg[key] = { todo: 0, myplan: { nav: '我的计划', data: Object.assign({}, mp, { co }) },
    myplanD1: { nav: '我的计划', data: Object.assign({}, mp, { co, name: g.name, roleName: co.isOwner ? '主账号' : '员工', orgLine: g.company, maskPhone: g.phone }) } };
  rows.push([label, '左 当前 ｜ 右 定稿（我的计划页顶）', key, [['myplan', '当前 · ' + label], ['myplanD1', '定稿 · ' + label]]]);
});
module.exports = cfg;
