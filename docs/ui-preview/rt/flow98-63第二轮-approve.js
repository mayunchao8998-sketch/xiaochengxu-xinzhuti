// 6.3 第二轮（设计 09-24）：approve 在册人员「删除」按当前 permtable.userActOk 逐行算（和页面 approve/index.js:308 同一个判定）
const path = require('path'); const MP = path.join(__dirname, '../../../miniprogram');
const PT = require(path.join(MP, 'utils/permtable.js'));
const CUSTN = require(path.join(MP, 'utils/custname.js'));
const base = JSON.parse(JSON.stringify(require('./flow19.js').x['approve#long'].data));
const people = [
  { _id: 'u1', name: '李建军', role: 'keeper', roleName: '库管', orgUnit: '仓储物流分公司' },
  { _id: 'u2', name: '王磊', role: 'sales', roleName: '业务经理', orgUnit: '电商分公司' },
  { _id: 'u3', name: '张晓东', role: 'boss', roleName: '领导', orgUnit: '电商分公司' },
  { _id: 'u4', name: '赵刚', role: 'wenxi', roleName: '闻喜库', orgUnit: '' },
  { _id: 'u5', name: '刘芳', role: 'guest', roleName: '客户', orgUnit: '', company: '测试甲建设有限公司' }];
const view = (me, admin) => ({ nav: '人员与改单审批', back: true, scroll: 420, data: Object.assign({}, base, { boss: true, admin, tab: 'todo', reqs: [], users: [], pending: [],
  actives: people.map(u => Object.assign({}, u, { who: CUSTN.whoLabel(u.name, u.role, u.company, u.orgUnit), editable: true, canDel: PT.userActOk(me, 'removeUser', u) })) }) });
const cfg = { title: '6.3 第二轮 approve', rows: [], a: { todo: 0 } };
cfg.a['approve#top'] = view({ role: 'boss', orgUnit: '公司领导' }, false);
cfg.a['approve#br'] = view({ role: 'boss', orgUnit: '电商分公司' }, false);
cfg.a['approve#adm'] = view({ role: 'admin', orgUnit: '' }, true);
cfg.rows.push(['approve', '', 'a', [['approve#top', '公司领导'], ['approve#br', '分公司领导'], ['approve#adm', '运维']]]);
module.exports = cfg;
