// d179 · 待办 5.3 以车为主线（2026-09-23，规格-车辆时间线与输车号带出）：按车号取趟次按角色范围、不露看不到的条数、
// 计划 vs 实发件数、只数趟数不写吨数合计；输车号带出只取自己看得到的；车辆页跳转规矩；详情半屏和 AI 回答的入口。
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };
const R = p => fs.readFileSync(path.join(__dirname, '..', 'miniprogram', p), 'utf8');
const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);

(async () => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'u-k', _openid: 'o-k', name: '姚旭升', role: 'keeper', status: 'active', phoneVerified: true },
    { _id: 'u-s', _openid: 'o-s', name: '杨晓锋', role: 'sales', status: 'active', phoneVerified: true },
    { _id: 'u-bE', _openid: 'o-bE', name: '电商领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '电商分公司' },
    { _id: 'u-w', _openid: 'o-w', name: '承岳库房', role: 'wenxi', status: 'active', phoneVerified: true },
    { _id: 'u-g', _openid: 'o-g', name: '张客户', role: 'guest', status: 'active', phoneVerified: true, company: '山西立昂钢铁有限公司', companyKey: '山西立昂钢铁有限公司' },
    { _id: 'u-g2', _openid: 'o-g2', name: '李别家', role: 'guest', status: 'active', phoneVerified: true, company: '运城别家建材有限公司', companyKey: '运城别家建材有限公司' }
  ];
  S.plans = [{ _id: 'pA', _openid: 'o-g', status: 'approved', exported: true }, { _id: 'pB', _openid: 'o-g2', status: 'approved', exported: true }];
  const T = '晋LA0446';
  S.orders = [
    { _id: 'o1', code: 'SJTH-1', mode: 'out', date: today, truck: T, planId: 'pA', party: '山西立昂钢铁有限公司', customerName: '山西立昂钢铁有限公司', orgUnit: '电商分公司', salesOpenid: 'o-s',
      projectAddress: '山西省运城市闻喜县东镇', driver: '袁艳', driverPhone: '13850000011', voided: false, exported: true, wxStatus: 'kconfirm',
      items: [{ spec: 'Φ20×9000', pieces: 58, planPieces: 60, weight: 38.42, truck: T }, { spec: 'Φ22×9000', pieces: 40, planPieces: 40, weight: 20, truck: T }],
      wenxiBills: [{ truck: T, head: ['cloud://h'], tail: ['cloud://t'], stamp: ['cloud://s'], rows: [{ spec: 'Φ20×9000', pieces: 58 }, { spec: 'Φ22×9000', pieces: 40 }] }], logs: [] },
    { _id: 'o2', code: 'SJTH-2', mode: 'out', date: today, truck: T, planId: 'pB', party: '运城别家建材有限公司', customerName: '运城别家建材有限公司', orgUnit: '天津分公司', salesOpenid: 'o-s9',
      driver: '王别人', driverPhone: '13900000000', voided: false, exported: false, items: [{ spec: 'Φ16×9000', pieces: 10, weight: 25.6, truck: T }], logs: [] },
    { _id: 'o3', code: 'RK-1', mode: 'in', date: today, truck: T, party: '山西建龙实业', voided: false, items: [{ spec: 'Φ14×9000', pieces: 60, weight: 156, truck: T }], logs: [] }
  ];
  S.customer_stock_jobs = []; S.oplogs = []; S.requests = [];
  console.log('\n【d179】车辆时间线 / 输车号带出');

  console.log('\n① 趟次按范围');
  let r = await call('o-k', { action: 'qVehicle', truck: '晋LA 0446' });
  ok(r.ok && r.data.n === 3 && r.data.nIn === 1 && r.data.nOut === 2, '库管：3 趟（入 1 出 2）');
  ok(!('weight' in r.data) && !JSON.stringify(Object.keys(r.data)).match(/total|sum/i), '统计只数趟数，不给吨数合计');
  const t1 = r.data.trips.find(t => t.id === 'o1');
  ok(t1.rows[0].plan === 60 && t1.rows[0].act === 58 && t1.rows[0].diff === -2 && t1.rows[1].diff === 0, '计划 vs 实发：Φ20 计划 60 实发 58（−2）、Φ22 相等');
  ok(t1.photos.length === 3 && t1.party === '山西立昂钢铁有限公司' && t1.state, '这辆车的车头 / 车尾 / 盖章单，客户只写公司名，带统一状态名');
  const t2 = r.data.trips.find(t => t.id === 'o2');
  ok(t2.rows[0].act === null, '还没实发：只给计划件数（不写「实发 0」）');
  r = await call('o-bE', { action: 'qVehicle', truck: T });
  ok(r.ok && r.data.n === 1 && r.data.trips[0].id === 'o1' && r.data.inHidden === true, '电商分公司领导：只本单位的出库 1 趟，入库段写「由公司统一管理」');
  ok(!/SJTH-2|RK-1|别家/.test(JSON.stringify(r.data)), '看不到的趟一点不露（不写「还有 N 趟」）');
  r = await call('o-s', { action: 'qVehicle', truck: T });
  ok(r.ok && r.data.n === 1 && r.data.trips[0].id === 'o1', '业务经理：只自己名下的');
  r = await call('o-g', { action: 'qVehicle', truck: T });
  ok(r.ok && r.data.n === 1 && r.data.trips[0].id === 'o1' && !/王别人|别家/.test(JSON.stringify(r.data)), '客户：只本公司的那趟，看不到这车给别家拉的');
  r = await call('o-w', { action: 'qVehicle', truck: T });
  ok(!r.ok, '闻喜库：不给');

  console.log('\n② 输车号带出');
  r = await call('o-g2', { action: 'qTruckHint', truck: T });
  ok(r.ok && r.data && r.data.driver === '王别人', '别家客户：只带出他自己那趟的司机（王别人）');
  r = await call('o-g', { action: 'qTruckHint', truck: T });
  // 2026-09-24 §四 选 B（审核定，替代口径审查 4）：客户带出司机名和常拉规格，电话只给打码号、不下发全号（phoneFill 空），提交时服务端代填
  ok(r.ok && r.data.driver === '袁艳' && r.data.phoneFill === '' && /\*/.test(r.data.phone || '') && r.data.specs.indexOf('Φ20×9000') >= 0, '客户甲：带出自己那趟的袁艳、常拉规格；电话打码、不下发全号');
  r = await call('o-k', { action: 'qTruckHint', truck: '晋A00000' });
  ok(r.ok && r.data === null, '没有这辆车的记录：不出这一行');
  const TH = require(path.join(__dirname, '..', 'miniprogram', 'utils', 'truckhint.js'));
  ok(TH.isFull('晋LA 0446') && !TH.isFull('晋LA04') && TH.place('山西省运城市闻喜县东镇') === '运城', '车牌输完整才查；「上次去向」写到市（运城）');
  const sh = TH.shape({ driver: '袁艳', phone: '138 5000 0011', phoneFill: '13850000011', date: '2026-09-18', dest: '山西省运城市闻喜县', specs: ['Φ20×9000', 'Φ22×9000'] });
  ok(sh.line1 === '上次：袁艳 · 138 5000 0011 · 09-18 去运城' && sh.line2 === '常拉 Φ20×9000、Φ22×9000' && sh.phone === '13850000011', '建议行文字同规格');
  const pg = mkPage('pages/custstock/index.js', { call: async () => ({}), alert() {} });
  pg.setData({ truckHint: sh, driver: '', driverPhone: '' });
  pg.useTruckHint();
  ok(pg.data.driver === '袁艳' && pg.data.driverPhone === '13850000011' && !pg.data.truckHint, '点「带入」才填司机和电话（常拉规格不带入）');
  // 2026-09-23 返修 B2 追加：「带入」改 touchstart 选中（preflight【四十】）
  ok(/bindtouchstart="useTruckHint">带入/.test(R('pages/custstock/index.wxml')) && /useTruckHint/.test(R('pages/add/index.wxml')) && /useTruckHint/.test(R('pages/plan/index.wxml')) && /useLockHint/.test(R('pages/planexport/index.wxml')),
     '四个有车牌的表单都有建议行（存货、入库登记、计划、锁价补司机）');

  console.log('\n③ 车辆页跳转规矩 / 入口');
  const navs = [], backs = [];
  global.wx.navigateBack = () => backs.push(1);
  global.wx.navigateTo = o => navs.push(['to', o.url]); global.wx.redirectTo = o => navs.push(['re', o.url]);
  const vp = mkPage('pages/vehicle/index.js', { call: async (a, d) => { as('o-k'); const x = await api.main(Object.assign({ action: a }, d)); return x.data; }, alert() {} });
  global.getCurrentPages = () => [1, 2, 3];
  vp.onLoad({ truck: encodeURIComponent(T), fromId: 'o1' }); await new Promise(r2 => setTimeout(r2, 30));
  const i1 = vp.data.shown.findIndex(t => t.id === 'o1'), i3 = vp.data.shown.findIndex(t => t.id === 'o3');
  vp.openTrip({ currentTarget: { dataset: { i: i1 } } });
  ok(backs.length === 1 && navs.length === 0, '点的正是来源那一笔：navigateBack，不重复开');
  vp.openTrip({ currentTarget: { dataset: { i: i3 } } });
  ok(navs[0][0] === 'to' && navs[0][1] === '/pages/detail/index?id=o3', '点别的一笔：navigateTo 那笔详情');
  global.getCurrentPages = () => [1, 2, 3, 4, 5, 6, 7, 8];
  vp.openTrip({ currentTarget: { dataset: { i: i3 } } });
  ok(navs[1][0] === 're', '页面栈 ≥ 8 层：改用 redirectTo');
  vp.pickSeg({ currentTarget: { dataset: { s: 'in' } } });
  ok(vp.data.shown.length === 1 && vp.data.shown[0].id === 'o3', '分段「入库」');
  ok(/这辆车的全部记录<\/text>/.test(R('pages/detail/index.wxml')) && /pages\/vehicle\/index\?truck=/.test(R('pages/detail/index.js')), '详情页车辆半屏最后一行「这辆车的全部记录 ›」（返修 Q5 欠账补上）');
  ok(/"pages\/vehicle\/index"/.test(R('app.json')) && /用途：/.test(R('pages/vehicle/index.js')) && /下一节点：/.test(R('pages/vehicle/index.js')), '新页注册、页头六项注释');
  const AI = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions', 'ai', 'index.js'), 'utf8');
  ok(/text: '查看这辆车 ' \+ p, url: '\/pages\/vehicle\/index\?truck='/.test(AI) && /bindtap="openLink"/.test(R('pages/aiask/index.wxml')), 'AI 问到车号：回答下面给「查看这辆车 ›」');
  ok(!/磅单/.test(R('pages/vehicle/index.wxml').replace(/<!--[\s\S]*?-->/g, '')), '车辆页不出磅单（09-19 用户定）');

  console.log(bad ? ('\n❌ d179 有 ' + bad + ' 处不对') : '\n✅ d179 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
