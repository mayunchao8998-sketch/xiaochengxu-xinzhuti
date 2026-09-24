// 复核 1.6「我的 → 业务工具」整合（规格-我的页业务工具整合 M1–M8），渲的是**现在的真代码** pages/mine。
//   cd docs/ui-preview/rt && node render2.js ../20260923-复核-我的页整合.html ./flow62-复核-我的页整合.js
// 各入口开关不手填：从 miniprogram/pages/mine/index.js 里把 roleFlags() 原文抠出来，配真 utils/role.js、utils/orgunits.js 求值
// （= render() / pickRole() 现在调的那一份）。只读，不改小程序代码。
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '../../../miniprogram');
const D1 = require('./data.js');
const R = require(path.join(MP, 'utils/role.js'));
const OU = require(path.join(MP, 'utils/orgunits.js'));
const PT = require(path.join(MP, 'utils/permtable.js'));
const src = fs.readFileSync(path.join(MP, 'pages/mine/index.js'), 'utf8');
const fsrc = src.match(/function roleFlags\(role, me\) \{[\s\S]*?\n\}\n/)[0];
const roleFlags = new Function('isPurchase', 'isSales', 'require', fsrc + '; return roleFlags;')(
  R.isPurchase, R.isSales, p => (/orgunits/.test(p) ? OU : (/permtable/.test(p) ? PT : null)));   // 09-24：roleFlags 改按 permtable.entryOk（1.11），补上

const ME = {
  bossBr:   { name: '张晓东', role: 'boss', orgUnit: '电商分公司', position: '总经理' },
  bossTop:  { name: '马超', role: 'boss', orgUnit: '公司领导', position: '总经理' },
  keeper:   { name: '李建军', role: 'keeper', orgUnit: '仓储物流分公司', position: '库管' },
  purchase: { name: '王丽', role: 'purchase', orgUnit: '资源供应部', position: '物采' },
  sales:    { name: '王磊', role: 'sales', orgUnit: '电商分公司', position: '业务经理' },
  admin:    { name: '运维', role: 'admin', orgUnit: '', position: '' },
};
const base = Object.assign({}, D1.boss.mine.data, { tdMine: [], tdOthers: [], tdTotal: 0, tdLoad: false, tdErr: false,
  profReq: null, pHeroTons: '128.400', pHeroCars: 4, pHeroFund: '214.0', pErr: '', pFundErr: '', purchaseRecent: [], todo: 1, todoUser: 1, todoReq: 2, roles: [], setOpen: false, sealOpen: false, sealRows: [] });
// 照 render() 求值（role = 本机视角；isAdmin 按服务端岗位）
function view(me, role) {
  role = role || me.role;
  const admin = me.role === 'admin';
  return Object.assign({}, base, {
    me, name: me.name, role, roleName: R.ROLE_NAME[role], isAdmin: admin,
    ustat: me.orgUnit || ((me.position && me.position !== R.ROLE_NAME[role]) ? me.position : ''),
    roles: ['boss', 'keeper', 'purchase', 'sales', 'admin', 'guest', 'wenxi'].map(r => ({ key: r, name: R.ROLE_NAME[r], on: r === role,
      tabs: R.tabsOf(r).map(t => t.text).join(' · ') })),
  }, roleFlags(role, me));
}
const mk = (me, sc, extra, role) => ({ nav: '我的', scroll: sc, data: Object.assign(view(me, role), extra || {}) });
const tabRole = { bossBr: 'boss', bossTop: 'boss', keeper: 'keeper', purchase: 'purchase', sales: 'sales', admin: 'keeper' };
const LABEL = { bossBr: '分公司领导（电商分公司）', bossTop: '公司领导', keeper: '库管', purchase: '物采', sales: '业务经理', admin: '运维' };

const cfg = { title: '复核 · 我的页业务工具整合（真代码）',
  intro: '<div class="x-intro"><h1>复核 1.6：pages/mine 现状（真 wxml/wxss，开关由 index.js roleFlags() 原文求值）</h1><p>待办区置空以便看清工具区；红点为示例（todo 1 / 注册 1 / 改单 2）。</p></div>', rows: [] };
for (const k of Object.keys(ME)) {
  const key = 'x' + k;
  const frames = [['mine', '整页']];
  cfg[key] = { todo: 0, mine: mk(ME[k], 0) };
  if (k === 'admin') { cfg[key]['mine#b'] = mk(ME[k], 420); frames.push(['mine#b', '滑到底']); }
  if (k === 'admin') {
    cfg[key]['mine#set'] = Object.assign(mk(ME[k], 0, { setOpen: true }), { tabHide: true });
    cfg[key]['mine#set2'] = Object.assign(mk(ME[k], 0, { setOpen: true }), { tabHide: true, sheetScroll: 400 });
    cfg[key]['mine#pk'] = mk(ME[k], 0, null, 'keeper');
    cfg[key]['mine#pb'] = mk(ME[k], 0, null, 'boss');
    frames.push(['mine#set', '设置弹层（运维段）'], ['mine#set2', '设置弹层·滑下'], ['mine#pk', 'M8 切成库管后'], ['mine#pb', 'M8 切成领导后']);
  }
  cfg.rows.push([LABEL[k], JSON.stringify(roleFlags(ME[k].role, ME[k])), key, frames]);
}
module.exports = cfg;
