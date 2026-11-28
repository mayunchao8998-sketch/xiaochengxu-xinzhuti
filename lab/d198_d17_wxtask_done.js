// d198 · 2026-09-23 D17 / I9（用户直接下令）：「闻喜库完了任务以后，要立马刷新到已完成」
// 截图：SJTH-202609-032 已 1/1 车传齐（与计划一致），却还在「待上传」、角标 3。
// ① 分段判据（utils/wxdone.js）：全部车传齐（kconfirm；老数据 recheck）→ 已完成；库管同意某车重拍 → 回待上传；pending → 待上传；done / locked → 已完成
// ② 提货任务页真本：闻喜库上传最后一车 → 当场静默重取 → 这一单从「待上传」挪到「已完成」，待上传计数跟着少（出库单、客户存货两种任务）
// ③ 底栏角标：闻喜库那一支原来排在「wenxi 直接 return」后面永远跑不到——现在按同一判据数
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const { mkPage } = require('./mpload');
const api = load('cloudfunctions/api/index.js');
const W = require('../miniprogram/utils/wxdone.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const flush = () => new Promise(r => setTimeout(r, 40));
const FILES = { bill: ['cloud://b'], stamp: ['cloud://s'], head: ['cloud://h'], tail: ['cloud://t'] };

(async () => {
  console.log('\n【d198】D17 闻喜库传齐立刻到「已完成」');
  console.log('\n① 判据');
  ok(W.isDone({ wxStatus: 'kconfirm', trucks: [{ done: true }] }), '全部车传齐（kconfirm）→ 已完成');
  ok(W.isDone({ wxStatus: 'recheck', trucks: [{ done: true }] }), '老数据 recheck → 已完成');
  ok(!W.isDone({ wxStatus: 'kconfirm', trucks: [{ done: true, retake: { status: 'agreed' } }] }), '库管同意这车重拍 → 回待上传');
  ok(W.isDone({ wxStatus: 'kconfirm', trucks: [{ done: true, retake: { status: 'pending' } }] }), '重传申请还在等库管（没同意）→ 仍算已完成');
  ok(!W.isDone({ wxStatus: 'pending', trucks: [{ done: false }] }) && W.isDone({ wxStatus: 'done' }) && W.isDone({ wxStatus: 'pending', locked: true }), 'pending 待上传；done / locked 已完成');

  console.log('\n② 页面真本：客户存货任务传完最后一车');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [{ _id: 'u-w', _openid: 'o-w', name: '承岳库房', role: 'wenxi', status: 'active', phoneVerified: true }];
  S.orders = []; S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.customer_stock_ledger = [];
  S.customer_stock_jobs = [{ _id: 'x1', code: 'KC-X1', direction: 'in', status: 'wenxi_pending', currentRole: 'wenxi', customerOpenid: 'o-g', company: '立昂',
    truck: '晋A1', rows: [{ spec: 'Φ16×9000', pieces: 5, weight: 10 }], exported: true, exportTime: new Date(), logs: [], createTime: new Date() }];
  const H = { call: async (a, d) => { as('o-w'); const r = await api.main(Object.assign({ action: a }, d || {})); if (!r.ok) throw new Error(r.msg); return r.data; },
    askNotice: async () => true, alert: () => {} };
  const pg = mkPage('pages/wxtask/index.js', H);
  let tbCalls = 0;
  pg.getTabBar = () => ({ loadTodo: () => { tbCalls++; }, refresh() {} });
  pg.onLoad && pg.onLoad({}); await new Promise(r => pg.load(r));
  ok(pg.data.pending.length === 1 && pg.data.done.length === 0, '上传前：在「待上传」（1）');
  pg.setData({ cur: { oid: 'cs_x1', truck: '晋A1', code: 'KC-X1', files: FILES, rows: [{ spec: 'Φ16×9000', actText: '5' }] } });
  pg.selectComponent = () => null;
  pg.submit(); await flush(); await flush(); await flush();
  ok(pg.data.pending.length === 0 && pg.data.done.length === 1 && pg.data.done[0].code === 'KC-X1', '★ 传完当场：挪到「已完成」，「待上传」计数 0（不等库管确认）');
  // 2026-09-23 审核返修：D17 只许改分段判定——wxtask 里多出的 tb.loadTodo(true) 撤掉，角标改由 api 调用层在写成功时叫底栏重数（见 ④）
  const WX0 = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/wxtask/index.js'), 'utf8');
  ok(!/loadTodo/.test(WX0), '闻喜库提货任务页里没有叫底栏的代码（冻结页只改分段判定）');

  console.log('\n③ 闻喜库角标：底栏整条不渲染（只有一个页签），todoWx 死代码删掉，以页面「待上传 N」为准（2026-09-24 第四批 4-1）');
  const TB = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/custom-tab-bar/index.js'), 'utf8');
  const head = TB.slice(TB.indexOf('loadTodo(force) {'), TB.indexOf("if (role === 'guest')"));
  const TBW = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/custom-tab-bar/index.wxml'), 'utf8');
  ok(!/todoWx/.test(TB.replace(/\/\/[^\n]*/g, '')) && !/todoWx/.test(TBW) && !/qWenxiTasks/.test(TB), '底栏里没有闻喜库角标代码（todoWx / qWenxiTasks 都没了）');
  ok(/\{\{pending\.length\}\}|待上传/.test(fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/wxtask/index.wxml'), 'utf8')), '闻喜库看「待上传 N」在提货任务页上（页面原有，不动）');
  const WX = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/wxtask/index.js'), 'utf8');
  ok(/const isDone = require\('\.\.\/\.\.\/utils\/wxdone\.js'\)\.isDone;/.test(WX), '提货任务页分段用同一份判据');

  console.log('\n⑤ D17 补：重拍一整圈（同意 → 待上传；重交 → 已完成；库管确认 → 已完成）');
  {
    S.users.push({ _id: 'u-k', _openid: 'o-k', name: '张库管', role: 'keeper', status: 'active', phoneVerified: true });
    S.orders = [{ _id: 'O1', mode: 'out', voided: false, exported: true, wbRequired: true, wbConfirmed: true, wbConfirmBy: '张库管', wxStatus: 'done',
      date: '2026-09-12', code: 'SJTH-202609-050', party: '西安五创', truck: '晋M12345', totalWeight: 20, totalPieces: 10,
      items: [{ spec: 'Φ12×9000', weight: 20, pieces: 10, truck: '晋M12345', salePrice: 3300 }],
      wenxiBills: [{ truck: '晋M12345', bill: ['a'], stamp: ['b'], head: ['c'], tail: ['d'], by: '承岳库房', at: new Date() }], logs: [] }];
    S.customer_stock_jobs = [];
    const seg = async () => { await new Promise(r => pg.load(r)); return pg.data.done.some(x => x.code === 'SJTH-202609-050') ? '已完成' : (pg.data.pending.some(x => x.code === 'SJTH-202609-050') ? '待上传' : '—'); };
    ok(await seg() === '已完成', '库管确认过：已完成');
    as('o-w'); await api.main({ action: 'applyRetake', id: 'O1', truck: '晋M12345', reason: '拍错车了' });
    ok(await seg() === '已完成', '闻喜库提了重传申请、库管还没批：仍在已完成');
    as('o-k'); await api.main({ action: 'reviewRetake', id: 'O1', truck: '晋M12345', agree: true, note: '车尾重拍' });
    ok(await seg() === '待上传', '★ 库管同意重拍：回「待上传」');
    as('o-w'); let rr = await api.main(Object.assign({ action: 'uploadWenxiBill', id: 'O1', truck: '晋M12345', pieces: [{ spec: 'Φ12×9000', pieces: 10 }] }, FILES));
    ok(rr.ok && (S.orders[0].retakes || []).some(x => x.status === 'retaken'), '重交成功：那条重传标成 retaken' + (rr.ok ? '' : '：' + rr.msg));
    ok(await seg() === '已完成', '★ 重交之后：回「已完成」（原来 agreed 一直挂着，永远卡在待上传）');
    as('o-k'); rr = await api.main({ action: 'keeperConfirmBill', id: 'O1' });
    ok(await seg() === '已完成', '库管再确认：已完成');
  }

  console.log('\n⑦ 审核返修：重交之后（retaken）「申请重传」入口回来；车号必须是这张单上的、一次只批一辆');
  {
    const o = S.orders[0];
    const tk = () => ((pg.data.done.concat(pg.data.pending).find(x => x.code === 'SJTH-202609-050') || {}).trucks || [])[0] || {};
    await new Promise(r => pg.load(r));
    ok((o.retakes || []).some(x => x.status === 'retaken') && tk().retake === null, '★ retaken 的那条下发 null → 卡上「申请重传 ›」重新出来（' + JSON.stringify(tk().retake) + '）');
    as('o-w'); let r = await api.main({ action: 'applyRetake', id: 'O1', truck: '晋Z99999', reason: '随便一辆' });
    ok(!r.ok && r.msg === '车号不在这张单上', '★ 单上没有的车：拦（' + r.msg + '）');
    r = await api.main({ action: 'applyRetake', id: 'O1', truck: ' 晋m12345 ', reason: '车头糊了' });
    ok(r.ok && o.retakes.some(x => x.truck === '晋M12345' && x.status === 'pending'), '车号写法不同（空格 / 小写）：归一成单上那辆，照收' + (r.ok ? '' : '：' + r.msg));
    o.retakes.push({ truck: '晋M88888', status: 'pending', reason: '旧数据挂的第二条' });
    as('o-k'); r = await api.main({ action: 'reviewRetake', id: 'O1', agree: false, note: '不行不行' });
    ok(!r.ok && r.msg === '缺少车号', '★ 不同意也得指明哪辆（' + r.msg + '）');
    r = await api.main({ action: 'reviewRetake', id: 'O1', truck: '晋M12345', agree: true, note: '车头重拍' });
    ok(r.ok && o.retakes.find(x => x.truck === '晋M88888').status === 'pending', '★ 批一辆只动那一辆，别的申请还挂着（不一把批掉）');
    r = await api.main({ action: 'reviewRetake', id: 'O1', truck: '晋M12345', agree: true, note: '再批一次' });
    ok(!r.ok && r.msg === '这辆车没有待处理的重传申请', '这辆已经处理过：不重复批（' + r.msg + '）');
    o.wbConfirmed = true;
    r = await api.main({ action: 'reviewRetake', id: 'O1', agree: true, note: '' });
    ok(r.ok && o.wbConfirmed === false && o.retakes.find(x => x.truck === '晋M88888').status === 'pending', '出库单上库管自己点「撤销确认」（不带车号）：只解锁，不批任何申请');
    const PE = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/planexport/index.js'), 'utf8');
    ok(/const \{ id, truck \} = e\.currentTarget\.dataset;[\s\S]{0,900}truck \? \{ id: id, truck: truck, agree: true/.test(PE), '库管页「闻喜库申请重传」那一行点撤销确认：带车号');
  }

  console.log('\n⑥ Codex 补：网络结果未明不提前移段');
  {
    S.customer_stock_jobs = [{ _id: 'x2', code: 'KC-X2', direction: 'in', status: 'wenxi_pending', currentRole: 'wenxi', customerOpenid: 'o-g', company: '立昂',
      truck: '晋A2', rows: [{ spec: 'Φ16×9000', pieces: 5, weight: 10 }], exported: true, exportTime: new Date(), logs: [], createTime: new Date() }];
    const pg2 = mkPage('pages/wxtask/index.js', { call: async (a, d) => { if (a === 'uploadWenxiBill') throw new Error('网络超时'); as('o-w'); const r = await api.main(Object.assign({ action: a }, d || {})); if (!r.ok) throw new Error(r.msg); return r.data; },
      askNotice: async () => true, alert: () => {} });
    pg2.getTabBar = () => null; pg2.selectComponent = () => null;
    await new Promise(r => pg2.load(r));
    pg2.setData({ cur: { oid: 'cs_x2', truck: '晋A2', code: 'KC-X2', files: FILES, rows: [{ spec: 'Φ16×9000', actText: '5' }] } });
    pg2.submit(); await flush(); await flush();
    ok(pg2.data.pending.some(x => x.code === 'KC-X2') && !pg2.data.done.some(x => x.code === 'KC-X2'), '★ 上传没收到服务端成功回复：留在「待上传」，不提前挪到已完成');
  }

  console.log('\n④ 全站：办完一步，底栏红点不等节流');
  {
    global.wx.setStorageSync('user_role', 'keeper');
    let n = 0;
    const tb = mkPage('custom-tab-bar/index.js', { call: async (a) => { if (a === 'qTodo') n++; return { total: 2, mine: [] }; } });
    const M = tb.methods || {};
    tb.loadTodo = M.loadTodo; tb._sendTodo = M._sendTodo; tb.setData = tb.setData.bind(tb);   // 审核 10-19：问084-⑪ 把发请求拆进 _sendTodo（等首屏 qBoot 后再发），一并挂上
    tb.loadTodo(); await flush();
    tb.loadTodo(); await flush();
    ok(n === 1, '节流照旧：30 秒内再刷不重取（' + n + ' 次）');
    getApp().globalData.todoDirtyAt = Date.now() + 1;   // api.js 写成功时记的那一笔
    tb.loadTodo(); await flush();
    ok(n === 2, '★ 有写操作之后：当场重取待办数，不等节流（' + n + ' 次）');
    const AJ = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/utils/api.js'), 'utf8');
    ok(/getApp\(\)\.globalData\.todoDirtyAt = Date\.now\(\)/.test(AJ), 'api.js：任何写成功都记「待办脏了」');
    // 2026-09-23 审核返修（用户原话「立马刷新」）：写成功当场叫当前页底栏重数——真页签页 getTabBar()、假页签页 #tabbar
    const API = require('../miniprogram/utils/api.js');
    const oldCF = global.wx.cloud.callFunction, oldGCP = global.getCurrentPages;
    global.wx.cloud.callFunction = async () => ({ result: { ok: true, data: {} } });
    let forced = [];
    global.getCurrentPages = () => [{ getTabBar: () => ({ loadTodo: f => forced.push('tabbar:' + f) }) }];
    await API.call('uploadWenxiBill', { id: 'x' }); await flush();
    ok(forced.join() === 'tabbar:true', '★ 写成功（闻喜库上传）：当场叫底栏 loadTodo(true)（' + forced.join() + '）');
    forced = [];
    await API.call('qWenxiTasks', {}); await flush();
    ok(!forced.length, '读不叫');
    global.getCurrentPages = () => [{ selectComponent: s => s === '#tabbar' ? { loadTodo: f => forced.push('#tabbar:' + f) } : null }];
    await API.call('reviewPlan', { id: 'y' }); await flush();
    ok(forced.join() === '#tabbar:true', '假页签页（挂 #tabbar）也叫到（' + forced.join() + '）');
    global.getCurrentPages = () => []; forced = [];
    await API.call('reviewPlan', { id: 'z' }).then(() => ok(true, '没有页面（冷启动中）不报错'), e => ok(false, '没有页面时报错：' + e.message));
    global.wx.cloud.callFunction = oldCF; global.getCurrentPages = oldGCP;
  }

  console.log(bad ? ('\n❌ d198 有 ' + bad + ' 处不对') : '\n✅ d198 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
