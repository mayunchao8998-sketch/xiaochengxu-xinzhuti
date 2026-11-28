// d965 · 2026-10-05 甲-1 D08：出库单详情页给库管加「退回补充」（退给业务经理补资料）入口
// 定稿 docs/设计/五页预览-20261005/4-1-退给业务经理.png；服务端 returnOrderToSales（5c57412）已有，这里只核前端入口
// 10-05 补：「退闻喜库」分段（retake 开关关着回 manual 原话，开着照常退回重拍；开关只在本地桩里开）
// 真本 pages/detail + 真服务端：谁看得到、缺少选一项、说明必填、提交参数、退后挂「资料待补」、再退被拒、缺关键事实转标异常
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const { mkPage } = require('./mpload');
const ST12 = require('../miniprogram/utils/state12.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };
const flush = () => new Promise(res => setTimeout(res, 40));
const SP = 'Φ20×12', TR = 'FAKE_TRUCK_1';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: 'FAKE_人' + id, role, status: 'active', phoneVerified: true }, x || {});
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('bt', 'boss', { orgUnit: '公司领导' }), U('k', 'keeper'), U('w', 'wenxi'), U('s', 'sales', { orgUnit: '电商分公司' })];
  S.orders = [{ _id: 'O1', code: 'SJTH-T-965', mode: 'out', date: '2026-10-05', party: 'FAKE_客户甲', truck: TR, driver: 'FAKE_司机', driverPhone: '', exported: true, wbRequired: true, voided: false,
    salesOpenid: 'o-s', orgUnit: '电商分公司', items: [{ spec: SP, weight: 25.6, pieces: 64, truck: TR, salePrice: 3500 }], logs: [], rev: 1, createTime: new Date() }];
  ['plans', 'requests', 'customer_stock_jobs', 'counters', 'oplogs', 'reqResults', 'diff_cases'].forEach(c => { S[c] = []; });
}
const O = () => S.orders[0];
const toWx = async () => call('o-w', { action: 'uploadWenxiBill', id: 'O1', truck: TR, bill: ['b'], stamp: ['s'], head: ['h'], tail: ['t'], pieces: [{ spec: SP, pieces: 64 }] });
const flags = () => ST12.flags('order', O(), { role: 'keeper' }).map(f => f.label);
async function meOf(who) { as(who); return (await api.main({ action: 'me' })).data.user; }
async function open(who, role) {
  global.wx.setStorageSync('user_role', role);
  const sent = [], signs = [];
  const pg = mkPage('pages/detail/index.js', { me: await meOf(who), modal() {}, alert: (t, e) => ALERT(t, e),
    call: async (action, data) => { if (action === 'returnForMore') sent.push(JSON.parse(JSON.stringify(data))); as(who); const x = await api.main(Object.assign({ action }, data || {})); if (!x.ok) { const fe = new Error(x.msg); if (x.manual) { fe.manual = true; fe.act = x.act || ''; fe.manualId = x.id || ''; fe.manualBiz = x.biz || ''; } throw fe; } return x.data; } });   // 照真 api.call 带转人工出口
  pg.selectComponent = () => ({ play: t => signs.push(t) });
  pg._sent = sent; pg._signs = signs;
  pg.onLoad({ id: 'O1' }); pg.onShow(); await flush(); await flush();
  return pg;
}
const sfIdx = pg => (pg.data.moreList || []).findIndex(x => x.key === 'sfix');
let ALERT = () => {};
let pick = 1;   // showActionSheet 桩：点第几项
global.wx.showActionSheet = o => { if (o && o.success) o.success({ tapIndex: pick }); };

(async () => {
  console.log('\n【d965】甲-1 D08 库管「退回补充」入口');
  seed(); await toWx();

  console.log('\n① 谁看得到');
  let pk = await open('o-k', 'keeper');
  const i = sfIdx(pk);
  ok(i >= 0 && pk.data.moreList[i].label === '退回补充' && pk.data.moreBtn === '更多…', '库管看待库管确认的出库单：「更多」里有「退回补充」（' + (pk.data.moreList || []).map(x => x.label).join(' / ') + '）');
  for (const [who, role, t] of [['o-s', 'sales', '业务经理'], ['o-bt', 'boss', '领导']]) {
    const p = await open(who, role);
    ok(sfIdx(p) < 0 && !p.data.canBackSales, t + '：没有「退回补充」');
  }

  console.log('\n② 半屏：缺少选一项、说明必填');
  pk.tapMoreBtn(); pk.pickMore({ currentTarget: { dataset: { i: i } } });
  ok(pk.data.moreOpen && pk.data.moreKey === 'sfix' && !pk.data.sfField, '点「退回补充」：半屏里就地展开，缺少项为空');
  pk.onMoreWhy({ detail: { value: '司机电话没填' } });
  pk.submitMore(); await flush();
  ok(pk._sent.length === 0, '没选缺少哪项：不调服务端');
  pick = 1; pk.sfPick();
  ok(pk.data.sfField === 'driverPhone' && pk.data.sfFieldT === '司机电话', '「缺少 ›」选司机电话');
  pk.onMoreWhy({ detail: { value: '缺' } });
  pk.submitMore(); await flush();
  ok(pk._sent.length === 0, '说明不足两个字：不调服务端');
  const W = fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'pages', 'detail', 'index.wxml'), 'utf8');
  ok(/moreKey === 'sfix' && sfSeg === 'sales' && \(!sfField \|\| moreWhy\.length < 2\)/.test(W) && /moreKey === 'sfix' \? '退回'/.test(W) && /<text class="sfk">缺少<\/text>/.test(W), '按钮「退回」：没选缺少或说明不足两字时置灰');

  console.log('\n③ 提交');
  pk.onMoreWhy({ detail: { value: '司机电话没填' } });
  const rev0 = O().rev;
  pk.submitMore(); await flush(); await flush(); await flush();
  const s0 = pk._sent[0] || {};
  ok(s0.docKind === 'order' && s0.to === 'sales' && s0.id === 'O1' && s0.type === '资料缺失' && s0.note === '司机电话没填' && JSON.stringify(s0.fields) === '["driverPhone"]' && s0.seenRev === rev0 && rev0 > 0, '参数：order / sales / 资料缺失 / 说明 / 只这一项 / 所见版本（' + JSON.stringify(s0) + '）');
  ok(O().salesFix && O().salesFix.status === 'pending' && flags().indexOf('资料待补') >= 0 && !pk.data.moreOpen && pk._signs[0] === '已退回', '退回成功：挂「资料待补」、半屏收起、提示「已退回」');

  console.log('\n④ 已在等：再退被拒，错误留在半屏');
  pk = await open('o-k', 'keeper');
  pk.tapMoreBtn(); pk.pickMore({ currentTarget: { dataset: { i: sfIdx(pk) } } }); pick = 1; pk.sfPick(); pk.onMoreWhy({ detail: { value: '再退一次' } });
  pk.submitMore(); await flush(); await flush(); await flush();
  ok(pk.data.moreOpen && pk.data.moreErr === '这张单已经在等业务经理补资料', '服务端拒：半屏不收、照原话显示（' + pk.data.moreErr + '）');

  console.log('\n⑤ 缺关键事实（车号）：服务端转标异常');
  seed(); await toWx();
  pk = await open('o-k', 'keeper');
  pk.tapMoreBtn(); pk.pickMore({ currentTarget: { dataset: { i: sfIdx(pk) } } }); pick = 3; pk.sfPick(); pk.onMoreWhy({ detail: { value: '车号对不上' } });
  ok(pk.data.sfField === 'truck', '选车号');
  pk.submitMore(); await flush(); await flush(); await flush();
  ok(!O().salesFix && pk._signs[0] === '已标异常' && !pk.data.moreOpen, '提示「已标异常」，不挂资料待补（' + pk._signs.join() + '）');

  console.log('\n⑥ 分段：退闻喜库｜业务经理补资料（用户 10-05 定做）');
  const W2 = fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'pages', 'detail', 'index.wxml'), 'utf8');
  ok(/data-s="wenxi" bindtap="sfSegTap">退闻喜库<\/view><view [^>]*data-s="sales" bindtap="sfSegTap">业务经理补资料<\/view>/.test(W2), '分段顺序同定稿：退闻喜库｜业务经理补资料');
  seed(); await toWx();
  pk = await open('o-k', 'keeper');
  pk.tapMoreBtn(); pk.pickMore({ currentTarget: { dataset: { i: sfIdx(pk) } } });
  ok(pk.data.sfSeg === 'sales', '默认在「业务经理补资料」段（同定稿）');
  pk.sfSegTap({ currentTarget: { dataset: { s: 'wenxi' } } });
  ok(pk.data.sfSeg === 'wenxi' && pk.data.sfTypes.join() === '资料缺失,件数差异,重量异常,车辆不匹配,照片不清', '切到「退闻喜库」：问题类型五个（同服务端 C8_TYPES）');
  pk.onMoreWhy({ detail: { value: '照片看不清车号' } });
  pk.submitMore(); await flush();
  ok(pk._sent.length === 0, '没选问题类型：不调服务端');
  ok(/sfSeg === 'wenxi' && \(!sfType \|\| moreWhy\.length < 2 \|\| \(wbCars\.length > 1 && !sfTruck\)\)/.test(W2), '按钮：没选类型、说明不足两字、多车没选车时置灰');

  console.log('\n⑦ 退闻喜库　retake 开关关着（默认）：照重拍关闭弹原话＋转人工');
  const alerts = [];
  S.switches = [{ _id: 'writeOpen', retake: false, rev: 1 }];   // 上线默认就是关（文档不在）；演练桩默认全开，这里显式关 retake
  pk = await open('o-k', 'keeper');
  pk.tapMoreBtn(); pk.pickMore({ currentTarget: { dataset: { i: sfIdx(pk) } } });
  pk.sfSegTap({ currentTarget: { dataset: { s: 'wenxi' } } }); pk.sfPickType({ currentTarget: { dataset: { t: '照片不清' } } }); pk.onMoreWhy({ detail: { value: '照片看不清车号' } });
  ALERT = (t, e) => alerts.push({ t: t, e: e });
  pk.submitMore(); await flush(); await flush(); await flush();
  const w0 = pk._sent[0] || {};
  ok(w0.docKind === 'order' && w0.to === 'wenxi' && w0.id === 'O1' && w0.type === '照片不清' && w0.note === '照片看不清车号' && w0.truck === undefined && w0.fields === undefined, '参数：order / wenxi / 类型 / 说明，单车不带车号（' + JSON.stringify(w0) + '）');
  const a0 = alerts[0] || {};
  ok(a0.t === '没办成' && a0.e && a0.e.manual === true && a0.e.message === '重拍暂停办理，请联系库管' && a0.e.manualBiz === 'order' && a0.e.manualId === 'O1', 'manual 提示照原话「重拍暂停办理，请联系库管」，带出库单转人工出口（' + (a0.e && a0.e.message) + '）');
  ok(pk.data.moreOpen && !pk.data.moreErr && !(O().retakes || []).length, '半屏不收、不另写错误行，单子没动');

  console.log('\n⑧ 退闻喜库　开关开着（本地桩）：照常退回重拍');
  S.switches = [{ _id: 'writeOpen', retake: true, rev: 1 }];
  pk = await open('o-k', 'keeper');
  pk.tapMoreBtn(); pk.pickMore({ currentTarget: { dataset: { i: sfIdx(pk) } } });
  pk.sfSegTap({ currentTarget: { dataset: { s: 'wenxi' } } }); pk.sfPickType({ currentTarget: { dataset: { t: '件数差异' } } }); pk.onMoreWhy({ detail: { value: '件数和单子对不上' } });
  pk.submitMore(); await flush(); await flush(); await flush();
  const rt = (O().retakes || [])[0] || {};
  ok(rt.status === 'agreed' && rt.reason === '件数差异' && rt.truck === TR && !pk.data.moreOpen && pk._signs[0] === '已退回', '退回成功：这一车挂重拍、半屏收起、提示「已退回」');
  ok(!O().salesFix, '退闻喜库不挂「资料待补」');

  console.log('\n⑨ 多车：要先选车，车号带上');
  seed(); await toWx();
  pk = await open('o-k', 'keeper');
  pk.setData({ wbCars: [{ truck: TR }, { truck: 'FAKE_TRUCK_2' }] });
  pk.tapMoreBtn(); pk.pickMore({ currentTarget: { dataset: { i: sfIdx(pk) } } });
  pk.sfSegTap({ currentTarget: { dataset: { s: 'wenxi' } } }); pk.sfPickType({ currentTarget: { dataset: { t: '照片不清' } } }); pk.onMoreWhy({ detail: { value: '第二车照片糊' } });
  pk.submitMore(); await flush();
  ok(pk._sent.length === 0, '多车没选车：不调服务端');
  pk.sfPickTruck({ currentTarget: { dataset: { t: 'FAKE_TRUCK_2' } } });
  pk.submitMore(); await flush(); await flush();
  ok((pk._sent[0] || {}).truck === 'FAKE_TRUCK_2', '选了第二车：车号带上（' + JSON.stringify(pk._sent[0]) + '）');
  pk.sfSegTap({ currentTarget: { dataset: { s: 'sales' } } });
  ok(pk.data.sfSeg === 'sales', '切回业务经理补资料段');

  console.log(bad ? ('\n❌ d965 有 ' + bad + ' 处不对') : '\n✅ d965 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
