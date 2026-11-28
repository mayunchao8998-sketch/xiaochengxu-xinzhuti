// d6909 · 问909：指导价页存完当天的价，回看板仍显示「今日未更新 · 显示昨天的价」。
// 按真实时序跑真 utils/api.js（缓存、在途共用、写后清缓存、待办脏标记）＋真看板页：
//   ① 看板先开过一次（昨天的价、未更新） ② 切到指导价页存今天的价（真 savePrices 写动作） ③ 回看板（onShow）。
// 断言：③ 一回来就是新日期新价、不显示未更新。另含两个时序：存价时看板有一次旧请求在途；进看板后快照与缓存窗口内。
const path = require('path');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const { mkPage } = require('./mpload');
const H = require('../miniprogram/utils/holiday.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const bj = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const today = bj();
const w0 = H.isWorkday(today) === false ? H.prevWorkday(today) : today;
const w1 = H.prevWorkday((() => { const d = new Date(w0 + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); })());
const W = globalThis.wx;

async function scene(tag, opt) {
  console.log('\n【' + tag + '】');
  let store = {};
  W.getStorageSync = k => (k === 'user_role' ? 'boss' : store[k]);
  W.setStorageSync = (k, v) => { store[k] = v; };
  W.setStorage = o => { store[o.key] = o.data; };
  W.removeStorageSync = k => { delete store[k]; };
  W.pageScrollTo = () => {};
  W.getSystemInfoSync = () => ({ windowWidth: 375, statusBarHeight: 20 });
  W.createSelectorQuery = () => ({ select: () => ({ boundingClientRect: () => ({ exec: cb => cb([null]) }), fields: () => ({ exec: cb => cb([null]) }) }) });
  // 服务端：prices 集合一天一条整记录
  const prices = [{ _id: 'p1', date: w1, spread: 30, items: [{ category: '螺纹钢', diameter: 12, mill: 3215 }] }];
  let bootDelay = 0, bootHold = null;
  W.cloud.callFunction = async ({ name, data }) => {
    const a = data.action;
    if (a === 'qBoot') {
      const snap = JSON.parse(JSON.stringify(prices));   // 请求到服务端那一刻的库
      if (bootHold) await bootHold;
      return { result: { ok: true, data: { orders: [], prices: snap } } };
    }
    if (a === 'savePrices') { prices.push({ _id: 'p2', date: data.date, spread: 30, items: [{ category: '螺纹钢', diameter: 12, mill: 3205 }] }); return { result: { ok: true, data: { date: data.date, count: 1, dates: [data.date] } } }; }
    return { result: { ok: true, data: [] } };
  };
  delete require.cache[require.resolve('../miniprogram/utils/api.js')];
  const api = require('../miniprogram/utils/api.js');
  const board = mkPage('pages/stock/index.js', { call: api.call, alert: () => {}, askNotice: async () => true });
  globalThis.getApp().globalData.todoDirtyAt = 0;
  board.onLoad && board.onLoad({}); board.onShow(); await sleep(60);
  const r12 = () => ((board.data.dp && board.data.dp.rows) || []).find(x => x.dia === 12) || {};
  ok(board.data.dp && board.data.dp.stale === true && r12().base === '3,215', '① 先开看板：昨天的价、未更新（Φ12 ' + r12().base + '）');
  board.onHide();
  if (opt.inflight) { let rel; bootHold = new Promise(r => { rel = r; }); board.__rel = rel; api.dropCache(); board.load(() => {}); await sleep(20); board.onHide(); }   // 轮询刚发出的重取（存价前的库）还在路上
  await sleep(5);
  await api.call('savePrices', { date: w0, spread: 30, list: [], reqId: 'r' + 'a'.repeat(32) });   // ② 指导价页保存
  if (opt.inflight) { bootHold = null; board.__rel(); await sleep(20); }
  board.onShow(); await sleep(80);   // ③ 回看板
  console.log('    回看板后：' + JSON.stringify({ stale: board.data.dp && board.data.dp.stale, dateText: board.data.dp && board.data.dp.dateText, 'Φ12': r12().base }));
  ok(board.data.dp && board.data.dp.stale === false && r12().base === '3,205', '③ 回看板当场：新一期、Φ12 = 3,205、不显示未更新');
}
// C：api.js 缓存层——存价时在路上的读（qPrices 缓存 5 分钟、qBoot 12 秒），回来不许落缓存，存价后再读必须是新库
async function sceneC() {
  console.log('\n【C 缓存层：写之前发出的读，回来不落缓存】');
  const prices = [{ date: w1, items: [{ mill: 3215 }] }];
  let hold = null;
  W.cloud.callFunction = async ({ data }) => {
    const a = data.action;
    if (a === 'qPrices' || a === 'qBoot') { const snap = JSON.parse(JSON.stringify(prices)); if (hold) await hold; return { result: { ok: true, data: snap } }; }
    if (a === 'savePrices') { prices.push({ date: w0, items: [{ mill: 3205 }] }); return { result: { ok: true, data: {} } }; }
    return { result: { ok: true, data: [] } };
  };
  delete require.cache[require.resolve('../miniprogram/utils/api.js')];
  const api = require('../miniprogram/utils/api.js');
  for (const act of ['qPrices', 'qBoot']) {
    prices.length = 1;
    let rel; hold = new Promise(r => { rel = r; });
    const old = api.call(act, { k: act });
    await sleep(5);
    await api.call('savePrices', { date: w0, reqId: 'r' + 'b'.repeat(32) });
    hold = null; rel(); await old;
    const again = await api.call(act, { k: act });
    ok(again.length === 2, act + '：存价后再读拿到新库（' + again.length + ' 期），不是写之前那份的缓存');
  }
}
// D：轮询（live.start）调 reload({silent:true})，看板 load 的参数是 done 回调；传对象不许被当函数调用（渲染后抛 TypeError 被吞、还会走进失败分支）
async function sceneD() {
  console.log('\n【D 轮询带 {silent:true} 调 load：不抛错、不进失败分支】');
  W.cloud.callFunction = async ({ data }) => ({ result: { ok: true, data: data.action === 'qBoot' ? { orders: [], prices: [{ _id: 'p', date: w0, items: [{ category: '螺纹钢', diameter: 12, mill: 3205 }] }] } : [] } });
  delete require.cache[require.resolve('../miniprogram/utils/api.js')];
  const api = require('../miniprogram/utils/api.js');
  W.getStorageSync = k => (k === 'user_role' ? 'boss' : ''); W.setStorage = () => {};
  const board = mkPage('pages/stock/index.js', { call: api.call, alert: () => {}, askNotice: async () => true });
  board.onLoad && board.onLoad({}); board.onShow(); await sleep(60);
  const errs = []; const oe = console.error; console.error = function () { errs.push(String(arguments[0])); };
  const un = []; const h = e => un.push(String(e)); process.on('unhandledRejection', h);
  board.load({ silent: true }); await sleep(80);
  console.error = oe; process.removeListener('unhandledRejection', h);
  ok(errs.length === 0 && un.length === 0, '轮询式调用 load({silent:true})：无「看板读取失败」、无未捕获拒绝（' + errs.concat(un).join('|').slice(0, 80) + '）');
  let called = 0; board.load(() => { called++; }); await sleep(80);
  ok(called === 1, '传回调照旧：完成回调恰好调一次（' + called + '）');
}
(async () => {
  console.log('\n【d6909】存价后回看板');
  await scene('A 普通：存价后回看板', {});
  await scene('B 存价时看板有一次旧请求在途', { inflight: true });
  await sceneC();
  await sceneD();
  console.log(bad ? '\n❌ d6909 有 ' + bad + ' 处不对' : '\n✅ d6909 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
