// d509 · 2026-10-03 V1-1（审核 A2 六条表「profit 前台刷新：没接 utils/live.js」）：出库定价页前台 30 秒静默重取
// 驱动页面真本（mkPage）＋ utils/live.js 真本，计时器换成手拨的假钟：
//   v1 有权看的岗位进页起一个 30 秒轮询；离开（onHide / onUnload）就停
//   v2 到点重取：单据变了页面跟着变；静默——整轮不铺载入页（不出现 loading:true，输入框不丢焦点）
//   v3 正在填报价 / 吨数（2 分钟内）这一轮让路、不取数；过了 2 分钟照常取；填的吨数不被冲掉
//   v4 静默重取失败照实报错（不留旧数冒充当前）；下一轮成功把报错清掉
//   v5 没权看的岗位（库管）不起轮询；身份还没回来就离开的，回来后也不起
const path = require('path');
const { mkPage } = require('./mpload');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

// 假钟：只接管 setInterval / setTimeout / Date.now；页面和 live.js 里的计时都走这里
let NOW = Date.parse('2026-10-03T02:00:00Z');
const IV = [], TO = [];
const realSI = global.setInterval, realCI = global.clearInterval, realST = global.setTimeout, realCT = global.clearTimeout, realNow = Date.now;
function fake() {
  global.setInterval = (fn, ms) => { const h = { fn, ms, dead: false, iv: true }; IV.push(h); return h; };
  global.clearInterval = h => { if (h && h.iv) h.dead = true; else realCI(h); };
  global.setTimeout = (fn, ms) => { if (ms >= 1000) { const h = { fn, ms, dead: false, to: true }; TO.push(h); return h; } return realST(fn, ms); };
  global.clearTimeout = h => { if (h && h.to) h.dead = true; else realCT(h); };
  Date.now = () => NOW;
}
function unfake() { global.setInterval = realSI; global.clearInterval = realCI; global.setTimeout = realST; global.clearTimeout = realCT; Date.now = realNow; }
const flush = () => new Promise(r => realST(r, 30));
const liveIv = () => IV.filter(h => !h.dead && h.ms === 30000);
async function tick() {   // 拨过 30 秒：轮询触发 → 1.2 秒防抖到点
  NOW += 30000;
  liveIv().forEach(h => h.fn());
  NOW += 1200;
  const due = TO.filter(h => !h.dead && h.ms === 1200); due.forEach(h => { h.dead = true; h.fn(); });
  await flush();
}

// 2026-10-04 用户定第 4 条期望值改（口径变化）：业务经理改看「在库吨数 / 指导价」（qQuoteStock，d883 专核），不再按单据算在库——轮询与静默重取改由公司领导驱动
const ME = { sales: { _id: 's', name: '李杰', role: 'sales' }, boss: { _id: 'b', name: 'FAKE_领导', role: 'boss', orgUnit: '公司领导' }, keeper: { _id: 'k', name: '库管', role: 'keeper' } };
let ORDERS, FAIL, CALLS;
function seed() {
  ORDERS = [{ _id: 'i1', mode: 'in', date: '2026-09-20', code: 'RK-1', items: [{ spec: 'Φ20×12000', weight: 10, price: 3000 }] }];
  FAIL = false; CALLS = 0;
}
const call = async (a) => {
  CALLS++;
  if (FAIL) throw new Error('网络断了');
  if (a === 'qOrders') return JSON.parse(JSON.stringify(ORDERS));
  if (a === 'qQuoteStock') {
    const tons = ORDERS.reduce((n, o) => n + (o.mode === 'in' ? 1 : -1) * o.items.reduce((s, x) => s + x.weight, 0), 0);
    return { asOf: '2026-10-03', rows: tons > 0 ? [{ spec: 'Φ20×12000', tons, guide: 3300 }] : [] };
  }
  if (a === 'qPrices') return [];
  return null;
};
function mk(role, opt) {
  globalThis.wx._store = { user_role: role };
  const me = ME[role];
  const fm = (opt && opt.fetchMe) || (async () => me);
  const pg = mkPage('pages/profit/index.js', { call, alert: () => {}, me: me, fetchMe: fm });
  const sd = pg.setData; pg._sets = [];
  pg.setData = function (o, cb) { pg._sets.push(Object.assign({}, o)); return sd.call(pg, o, cb); };
  return pg;
}
const bal = pg => pg._sales ? (pg.data.qrows || []).reduce((s, x) => s + Number(x.tons), 0) : (pg._stock || []).reduce((s, x) => s + x.bal, 0);
const loadingFlashes = pg => pg._sets.filter(o => o.loading === true).length;

(async () => {
  fake();
  console.log('\n【d509】出库定价页前台 30 秒静默重取');
  require('../miniprogram/utils/live.js');   // 先确认文件在

  console.log('\nv1 起停');
  seed();
  let pg = mk('boss');
  pg.onShow(); await flush();
  ok(liveIv().length === 1, '公司领导进页：起一个 30 秒轮询（' + liveIv().length + '）');
  ok(near(bal(pg), 10), '（前提）首屏在库 10 吨（' + bal(pg) + '）');
  pg.onShow(); await flush();
  ok(liveIv().length === 1, '再进一次前台不叠第二个（' + liveIv().length + '）');
  pg.onHide && pg.onHide();   // 旧页没有 onHide：反证时照样跑完、判红
  ok(liveIv().length === 0, '离开前台就停（' + liveIv().length + '）');
  const c0 = CALLS; await tick();
  ok(CALLS === c0, '停了以后到点不取数（多取 ' + (CALLS - c0) + ' 次）');

  console.log('\nv2 到点静默重取');
  seed(); IV.length = 0; TO.length = 0;
  pg = mk('boss'); pg.onShow(); await flush();
  pg._sets.length = 0;
  ORDERS.push({ _id: 'o1', mode: 'out', wxStatus: 'done', date: '2026-10-01', items: [{ spec: 'Φ20×12000', weight: 4 }] });
  await tick();
  ok(near(bal(pg), 6), '别人出了 4 吨：30 秒后页面在库跟着变 6（' + bal(pg) + '）');
  ok(loadingFlashes(pg) === 0 && pg.data.loading === false, '整轮没铺载入页（loading:true 出现 ' + loadingFlashes(pg) + ' 次）');

  console.log('\nv3 正在填让路');
  pg.onTons({ detail: { value: '3' } });
  ORDERS.push({ _id: 'o2', mode: 'out', wxStatus: 'done', date: '2026-10-02', items: [{ spec: 'Φ20×12000', weight: 1 }] });
  let c1 = CALLS; await tick();
  ok(CALLS === c1 && near(bal(pg), 6), '刚填完吨数 30 秒：这一轮不取（多取 ' + (CALLS - c1) + ' 次，在库 ' + bal(pg) + '）');
  NOW += 120000; c1 = CALLS; await tick();
  ok(CALLS > c1 && near(bal(pg), 5), '过了 2 分钟：照常取（在库 ' + bal(pg) + '）');
  ok(String(pg.data.tons) === '3' || Number(pg.data.tons) === 3, '填的吨数没被冲掉（' + pg.data.tons + '）');
  pg.onPrice({ detail: { value: '3300' } });
  c1 = CALLS; await tick();
  ok(CALLS === c1, '刚填完报价：这一轮也让路');
  NOW += 120000;

  console.log('\nv4 静默失败照实报、下一轮清');
  FAIL = true; await tick();
  ok(/没加载出来/.test(pg.data.error || '') && pg.data.hasStock === false, '静默重取失败：报错、不留旧数（' + pg.data.error + '）');
  FAIL = false; await tick();
  ok(pg.data.error === '' && pg.data.hasStock === true && near(bal(pg), 5), '下一轮成功：报错清掉、数回来（' + JSON.stringify(pg.data.error) + '，在库 ' + bal(pg) + '）');
  pg.onUnload && pg.onUnload();
  ok(liveIv().length === 0, '关页就停');

  console.log('\nv5 没权、提前离开');
  seed(); IV.length = 0;
  pg = mk('keeper'); pg.onShow(); await flush();
  ok(liveIv().length === 0 && CALLS === 0, '库管：不起轮询、不取数（轮询 ' + liveIv().length + '，取数 ' + CALLS + '）');
  seed(); IV.length = 0;
  let release; const gate = new Promise(r => { release = r; });
  pg = mk('boss', { fetchMe: () => gate.then(() => ME.boss) });
  pg.onShow(); pg.onHide && pg.onHide(); release(); await flush();
  ok(liveIv().length === 0, '身份还没回来就离开：回来后不起轮询（' + liveIv().length + '）');

  unfake();
  console.log(bad ? ('\n❌ d509 失败 ' + bad + '/' + n) : ('\n✅ d509 全过 ' + n + '/' + n));
  process.exit(bad ? 1 : 0);
})().catch(e => { unfake(); console.error(e); process.exit(2); });
function near(a, b) { return Math.abs(Number(a) - b) < 1e-6; }
