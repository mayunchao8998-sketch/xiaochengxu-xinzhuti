// 问085 甲路落地渲染：真页面数据 → 真 wxml/wxss 展开 → html。用法：node lab/render_f085a.js <输出目录>
const fs = require('fs'), path = require('path');
process.env.UNITSTOCK_LEGACY_NEW = '1';
const OUT = process.argv[2]; fs.mkdirSync(OUT, { recursive: true });
const log0 = console.log; console.log = () => {};
const { pageHtml } = require('./e5b_expand'); const { mkPage } = require('./mpload');
console.log = log0;
const me = { _openid: 'o-b', name: '李主管', role: 'boss', status: 'active', orgUnit: '公司领导' };
const mk = (r, extra) => mkPage(r + '.js', Object.assign({ me, call: async () => ({}), modal() {}, alert() {} }, extra || {}));
const wait = ms => new Promise(r => setTimeout(r, ms));
const W = (n, route, data) => fs.writeFileSync(path.join(OUT, n + '.html'), pageHtml(route, data, true));
(async () => {
  let p = mk('pages/notices/index'); await wait(50);
  Object.assign(p.data, { cnt: 'ok', unread: 3, todo: 2, ready: true, list: [
    { id: '1', title: '计划 P20261004-018 待你审批', at: '10-04 16:20', read: false, st: '待办', tone: '' },
    { id: '2', title: '申请 R20261004-003 待你审批', at: '10-04 11:05', read: false, st: '已办', tone: 'g' },
    { id: '3', title: '出库单 C20261003-0042 待核实', at: '10-03 09:12', read: false, st: '未知', tone: 'u' }] });
  W('notices', 'pages/notices/index', p.data);
  p = mk('pages/myplan/index', { me: { _openid: 'o-g', name: '王经理', role: 'guest', status: 'active', company: '太原鑫源贸易有限公司' } }); await wait(50);
  Object.assign(p.data, { meName: '王经理', co: { isOwner: true, company: '太原鑫源贸易有限公司', pendingCount: 2, count: 5 }, maskPhone: '138****5678', cardStats: [{ k: '在途计划 个', v: '3' }, { k: '累计提货 吨', v: '1,284.500' }] });
  W('myplan', 'pages/myplan/index', p.data);
  p = mk('pages/mine/index'); await wait(50);
  Object.assign(p.data, { canRecent: true }); W('mine', 'pages/mine/index', p.data);
  console.log('ok'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
