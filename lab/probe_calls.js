// 观测工具：每个页面打开一次，到底发几次云函数调用
//
//     cd ~/Desktop/小程序-新主体/lab && node probe_calls.js
//
// 不改任何代码，只是把页面真本加载起来、把 call 换成计数器。
// 查「小程序卡」的时候先跑它：**一次云函数往返热实例要两三百毫秒、冷启动要一到三秒**，
// 首屏发几次直接决定了打开有多快。凭读代码猜请求数很容易猜错——
// 2026-08-30 我就猜错过一次（以为看板的指导价被拉了两遍，实测并没有，
// 因为两次调用的时序天然错开、第二次命中了 12 秒缓存）。**以实测为准。**
//
// 它数不到的：写操作（要真数据）、异步分支里才发的请求、真机网络耗时。
const { mkPage } = require('./mpload');

const PAGES = ['pages/stock/index', 'pages/list/index', 'pages/settle/index',
               'pages/inventory/index', 'pages/mine/index', 'pages/report/index',
               'pages/planexport/index', 'pages/detail/index'];

(async () => {
  console.log('\n各页面打开一次发几次云函数调用（越少越快）\n');
  for (const p of PAGES) {
    const seen = [];
    const handlers = { call: async (a) => { seen.push(a); return {}; }, loadPriced: null };
    let inst;
    try { inst = mkPage(p + '.js', handlers); }
    catch (e) { console.log((p + '                      ').slice(0, 24) + '加载失败 ' + e.message); continue; }
    try {
      if (inst.onLoad) { const a = inst.onLoad.call(inst, {}); if (a && a.then) await a.catch(function () {}); }
      if (inst.onShow) { const b = inst.onShow.call(inst, {}); if (b && b.then) await b.catch(function () {}); }
    } catch (e) { /* 桩没实现的 wx API，不影响计数 */ }
    // 页面里 .catch 分支会调 alert 之类桩没实现的 API，抛在微任务里收不住 —— 兜一下
    const guard = function () {};
    process.on('unhandledRejection', guard);
    await new Promise(r => setTimeout(r, 150));
    process.off('unhandledRejection', guard);
    const cnt = {};
    seen.forEach(a => { cnt[a] = (cnt[a] || 0) + 1; });
    const dup = Object.keys(cnt).filter(k => cnt[k] > 1);
    console.log((p + '                      ').slice(0, 24)
      + String(seen.length).padStart(2) + ' 次   '
      + Object.keys(cnt).map(k => k + (cnt[k] > 1 ? '×' + cnt[k] : '')).join(' ')
      + (dup.length ? '   << 有重复：' + dup.join('、') : ''));
  }
  console.log('\n注：0 次多半是这一页的取数在别的钩子里，不代表它不发请求。\n');
})();
