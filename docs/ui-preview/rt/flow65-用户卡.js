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
const rows = [], cfg = { title: '「我的」用户卡 · 当前 vs 提案', intro: '<div class="x-intro"><h1>「我的」用户卡：左 = 当前真代码，右 = 提案</h1><p>彩边与卡片底色保持原样（用户定）；只改卡上放什么。待办区置空。</p></div>', rows };
function add(key, label, me, prop, role, extraNow) {
  cfg[key] = { todo: 0,
    mine: { nav: '我的', data: view(me, role, Object.assign({}, extraNow || {}, prop && prop.profReq ? { profReq: { text: prop.profReq.text, actText: prop.profReq.actText } } : {})) },
    mineuser: { nav: '我的', data: view(me, role, prop || {}) } };
  rows.push([label, '左 当前 ｜ 右 提案', key, [['mine', '当前'], ['mineuser', '提案']]]);
}
add('a1', '公司领导', ME.bossTop);
add('a2', '分公司领导', ME.bossBr);
add('a3', '库管 · 名字 5 字', ME.keeper);
add('a4', '物采 · 缺所属单位（①没补）', ME.purNo, { profReq: P('none', '还没选所属单位，选好后领导批一下', '去补全 ›') });
add('a5', '业务经理 · 单位名最长 + 等审批（②）', ME.salesLong, { profReq: P('pending', '资料补全等领导批：所属单位 山西建投智慧物联科技有限公司', '撤回') });
add('a6', '库管 · 被驳回（③）', ME.keeperRej, { profReq: P('rejected', '没通过：请选你实际所在的分公司，不要选总部', '重新填 ›') });
add('a7', '运维（本人视角）', ME.admin);
add('a8', '运维 · 切成库管预览', ME.admin, null, 'keeper');
// 客户：没有「我的」页，身份卡在「我的计划」页顶
const mp = D2.guest.myplan.data;
function g(key, label, gd, co, prop) {
  cfg[key] = { todo: 0,
    myplan: { nav: '我的计划', data: Object.assign({}, mp, { co }) },
    myplanuser: { nav: '我的计划', data: Object.assign({}, mp, { co, name: gd.name, roleName: co && co.company ? (co.isOwner ? '主账号' : '员工') : '客户', orgLine: gd.company, maskPhone: gd.phone }, prop || {}) } };
  rows.push([label, '左 当前（1.4 公司卡） ｜ 右 提案', key, [['myplan', '当前'], ['myplanuser', '提案']]]);
}
cfg.rows.length; 
g('g1', '客户 · 主账号，1 人申请加入', { name: '张三', company: '山西立昂钢铁有限公司', phone: '138****5678' }, { company: '山西立昂钢铁有限公司', isOwner: true, count: 3, pendingCount: 1 });
g('g2', '客户 · 员工', { name: '李四', company: '山西立昂钢铁有限公司', phone: '139****0001' }, { company: '山西立昂钢铁有限公司', isOwner: false, count: 3, pendingCount: 0 });
g('g3', '客户 · 公司名很长', { name: '赵六', company: '运城市盐湖区中铁建设物资供应链管理有限公司', phone: '137****2222' }, { company: '运城市盐湖区中铁建设物资供应链管理有限公司', isOwner: true, count: 1, pendingCount: 0 });
g('g4', '客户 · 缺公司名（①没补）', { name: '孙七', company: '', phone: '135****1111' }, null, { profReq: P('none', '还没填公司全称，批之前不能提计划', '去补全 ›') });
// 客户的 guest 页签表 key
for (const k of ['g1','g2','g3','g4']) {}
module.exports = cfg;
