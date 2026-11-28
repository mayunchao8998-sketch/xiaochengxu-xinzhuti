// d25 · 每个页面都真加载一遍，再把 onLoad / onShow 跑一遍
//
// 为什么要有这个（2026-08-30 血案）：
//   改角色判定时把 `const { getRole } = require(...)` 换成了 `const { isPurchase } = ...`，
//   函数体里却还在调 `getRole()`。四个页面全中。
//   `node --check` 只查语法，这种**运行时才炸**；九道闸门查的是 wxml/wxss/绑定方法，也不碰它。
//   结果：建龙厂库存整页白（崩在 onLoad，后面 build()/pull() 一行没跑），
//   定价单导入和销项票导入的 canWrite 永远 false，业务经理走完全程被自己的前端拦住。
//
// 这个演练干的事很笨但很管用：把每个页面当模块真跑一遍，再喊一次 onLoad/onShow。
// 只要有哪个标识符没定义、哪个 require 解构漏了名字，这里当场 ReferenceError。
//
// 注意它验不到什么：wxml 渲染、真机 API 行为、异步回调里的错（云调用被桩成空数据，
// .then 里的分支多半不会走到）。它只保证「页面能被打开、初始化那几行不炸」。
const fs = require('fs'), path = require('path');
const { mkPage, ROOT } = require('./mpload');

let FAIL = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) FAIL++; };

// 云调用一律喂空，页面自己该有兜底；喂 reject 的话测的就是错误分支了，不是这个演练的事
const handlers = {
  call: async () => ({}),
  loadPriced: async () => ({ orders: [], prices: [] })
};

const app = JSON.parse(fs.readFileSync(path.join(ROOT, 'app.json'), 'utf8'));
const pages = require('./apppages.js')(app);   // 含分包（09-28）

(async () => {
  console.log('\n【d25】每个页面真加载一遍　共 ' + pages.length + ' 页');

  for (const p of pages) {
    const rel = p + '.js';
    if (!fs.existsSync(path.join(ROOT, rel))) { ok(false, p + '：文件不存在'); continue; }
    let inst = null;
    try {
      inst = mkPage(rel, handlers);
    } catch (e) {
      ok(false, p + ' 模块加载就炸了：' + e.message);
      continue;
    }
    if (!inst || typeof inst.setData !== 'function') {
      ok(false, p + '：没拿到 Page 实例');
      continue;
    }
    // onLoad / onShow 里最容易藏这类错——权限判定、取本地角色、首屏取数都在这儿
    let bad = '';
    for (const hook of ['onLoad', 'onShow']) {
      if (typeof inst[hook] !== 'function') continue;
      try {
        const r = inst[hook].call(inst, {});
        if (r && typeof r.then === 'function') await r.catch(e => { bad = hook + ' 异步：' + e.message; });
      } catch (e) {
        // 桩没实现的 wx API 不算数（那是演练台的短板，不是页面的错）
        if (/is not a function/.test(e.message) && /wx\./.test(String(e.stack || ''))) continue;
        bad = hook + '：' + e.message;
        break;
      }
    }
    ok(!bad, p + (bad ? '　' + bad : ''));
  }

  console.log(FAIL ? '\nd25 不通过：' + FAIL + ' 页' : '\nd25 通过：' + pages.length + ' 页全部能打开');
  process.exit(FAIL ? 1 : 0);
})();
