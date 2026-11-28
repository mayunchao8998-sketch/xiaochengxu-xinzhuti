// d3147 · 问088 L321：读接口网络层失败自动重发一次（600ms 后），只此一次；写操作、业务报错、没部署一律不自动重发。
// 反证：去掉重试、把重试放到写操作上，对应断言必须红。
const L = require('./lib_d313x');
const AP0 = 'miniprogram/utils/api.js';
L.mutate({
  noRetry: [AP0, "(e && e.kind === 'net') ?", "(false) ?"],
  retryWrite: [AP0, "if (!read) return go();\n  const gen0 = cacheGen;", "const gen0 = cacheGen; read = true;"],   // 问909 后「写操作直通」与重发之间多了缓存世代行：把写操作当读，就会走重发
});
require('./h83_common'); require('./mpload');
(async () => {
  let n = 0, plan = [];
  globalThis.wx.getAccountInfoSync = () => ({ miniProgram: {} });
  globalThis.wx.cloud = Object.assign({}, globalThis.wx.cloud, { callFunction: async () => {
    n++; const p = plan.shift();
    if (p === 'net') throw { errMsg: 'cloud.callFunction:fail request:fail timeout' };
    if (p === 'biz') return { result: { ok: false, msg: '没有权限' } };
    return { result: { ok: true, data: { v: n } } };
  } });
  const AP = require('../miniprogram/utils/api.js');
  const t0 = Date.now();
  plan = ['net', 'okay']; n = 0;
  const r1 = await AP.call('qPlanDoc', { id: 'r1' });
  L.ok(n === 2 && r1 && r1.v === 2, '1 读接口第一次断网、第二次成功：共 2 次，页面拿到结果（' + n + '）');
  L.ok(Date.now() - t0 >= 500, '2 重发前隔了约 600ms，不是立刻连打');
  plan = ['net', 'net', 'okay']; n = 0; let e2 = null;
  await AP.call('qPlanDoc', { id: 'r2' }).catch(x => { e2 = x; });
  L.ok(n === 2 && e2 && e2.kind === 'net', '3 连断两次：只重发一次，之后照旧报「网络不太好」（' + n + '）');
  plan = ['biz', 'okay']; n = 0; let e3 = null;
  await AP.call('qPlanDoc', { id: 'r3' }).catch(x => { e3 = x; });
  L.ok(n === 1 && e3 && /没有权限/.test(e3.message), '4 业务报错不重发（' + n + '）');
  plan = ['net', 'okay']; n = 0; let e4 = null;
  await AP.call('createOrder', { a: 1 }, { reqId: 'rq-3147' }).catch(x => { e4 = x; });
  L.ok(n === 1 && e4, '5 写操作断网：不自动重发，仍按结果未明处理（' + n + '）');
  L.done(__filename, { noRetry: 1, retryWrite: 1 });
})();
