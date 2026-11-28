// d2016 · 2026-10-16 审查补口 A、B：问 AI 欢迎区三条提醒线合一组「今天的 3 条」＋ onShow 按岗位挡掉白发的请求
// A：闻喜库 onShow 什么都不发；没权限的岗位（访客／库管／业务经理）不发 qRemindTrend、不发 tradeWatchList（库管有 tradeWatchList 权限，所以可发）
// B：G10～G14（api）、G15～G20（ai）、G22～G29（趋势）合计最多 3 条，n/3 按三线总数；排序与推送生产者 remind_scan 同口径；溢出进「另 N 条在周报」
// REVERT=gate（onShow 不挡）／REVERT=deck（不合并、各线各取）：改坏载入，必须有红。
// REVERT=mag（api／趋势线 mag 读回 0）：B10 必须红。
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const tick = () => new Promise(r => setImmediate(r));
const MP = path.join(__dirname, '..', 'miniprogram'), real = n => require(path.join(MP, 'utils', n));
const REV = process.env.REVERT;
function make(role, feed) {
  let p; const store = {}, calls = [];
  let src = fs.readFileSync(path.join(MP, 'pages/aiask/index.js'), 'utf8');
  if (REV === 'gate') src = src.replace("if (r === 'wenxi') return;", '').replace("if (r === 'boss' || r === 'keeper' || r === 'purchase' || r === 'admin') this.loadWnote();", 'this.loadWnote();').replace("if (r === 'boss' || r === 'admin') this.rtCards();", 'this.rtCards();');
  if (REV === 'deck') src = src.replace('shown: sorted.slice(0, MAX)', 'shown: sorted');
  const RDm = () => { let s = fs.readFileSync(path.join(MP, 'pages/aiask/remindDeck.js'), 'utf8'); if (REV === 'deck') s = s.replace('shown: sorted.slice(0, MAX)', 'shown: sorted').replace('Math.max(0, sorted.length - MAX)', '0'); if (REV === 'mag') s = s.split('Number.isFinite(x.mag) ? x.mag : 0').join('0'); const m = { exports: {} }; new Function('module', 'exports', s)(m, m.exports); return m.exports; };
  const ctx = { Page: o => p = o, console, setTimeout, clearTimeout, setInterval, clearInterval,
    wx: { getDeviceInfo: () => ({ platform: 'ios', benchmarkLevel: 50 }), getWindowInfo: () => ({ windowHeight: 800 }), getSystemInfoSync: () => ({}),
      getStorageSync: k => store[k], setStorageSync: (k, v) => { store[k] = v; }, setClipboardData() {}, showToast() {}, pageScrollTo() {}, getAccessibilitySetting: () => ({}) },
    require: n => n.endsWith('/x793_keep.js') ? require('../miniprogram/pages/aiask/x793_keep.js') : n.endsWith('/lite.js') ? require('./litestub')({ platform: 'ios', benchmarkLevel: 50 })
      : n.endsWith('/ai.js') ? { config: () => Promise.resolve({ on: true, leftCalls: 9 }),
          askFull: (k) => { calls.push(k);
            if (k === 'quickList') return Promise.resolve({ ok: true, data: { quicks: [{ key: 'a', label: 'A', ask: 'A' }], suggest: [] } });
            if (k === 'qRemind') return Promise.resolve({ ok: true, data: feed.rem });
            if (k === 'qRemindTrend') return Promise.resolve({ ok: true, data: { proactive: { cards: feed.rt } } });
            return Promise.resolve({ ok: true, data: { job: null } }); } }
      : n.endsWith('/api.js') ? { call: (k) => { calls.push('api:' + k); return Promise.resolve({ data: feed.rm }); }, modal() {} }
      : n.endsWith('/aiTrade.js') ? { read: (k) => { calls.push('trade:' + k); return Promise.resolve({ ok: true, data: { notes: [] } }); } }
      : n.endsWith('/user.js') ? { fetchMe: () => { calls.push('fetchMe'); return Promise.resolve({}); } }
      : n.endsWith('/role.js') ? { getRole: () => role }
      : n.endsWith('/draft.js') ? { aiKey: () => 'k1' }
      : n.endsWith('/remindDeck.js') ? RDm()
      : n.endsWith('/aiText.js') ? require(path.join(MP, 'pages', 'aiask', 'aiText.js')) : n.endsWith('/micguard.js') ? { watchPrivacy() {}, ensure: d => d && d(), goSetting() {}, toast() {}, HINT_HOLD: '按住说话' } : n.endsWith('/x088_carry.js') ? require(path.join(__dirname, '..', 'miniprogram', 'pages', 'aiask', 'x088_carry.js')) : /^\.\/(aicomp|x088_cp|x088a_input|x088b_\w+|x088c_\w+)\.js$/.test(n) ? require(path.join(MP, 'pages', 'aiask', n.slice(2))) : {} };   // 问092-22 fb：页面直接用这两个纯函数模块，桩给 {} 会让载入掉进 catch，改给真模块，断言不动
  vm.runInNewContext(src, ctx);
  p.data = JSON.parse(JSON.stringify(p.data)); p.setData = (o, cb) => { Object.keys(o).forEach(k => { if (/[\[.]/.test(k)) return; p.data[k] = o[k]; }); cb && cb(); };
  const ol = p.onLoad; p.onLoad = function () { const r = ol.apply(this, arguments); this.onReady && this.onReady(); return r; };   // 问1097：提醒条等首屏渲染完（onReady）才取，驱动里补上这一拍
  return { p, calls };
}
const g = (id, spec, o) => Object.assign({ id, spec, title: id + ' ' + spec, grid: [{ label: '合计', v: id + spec }], source: 's', advice: '看' }, o);
const rtc = (id, t) => ({ id, key: id + t, title: t, cells: [{ k: '甲', v: t }], source: '周报', action: '去看' });
(async () => {
  console.log('\n【d2016】问 AI 欢迎区：三线合一组 + onShow 按岗位挡');
  // —— A：onShow 请求 ——
  const feed0 = { rem: { items: [] }, rm: { items: [] }, rt: [] };
  const sent = async role => { const h = make(role, feed0); h.p.onLoad(); await tick(); await tick(); h.calls.length = 0; h.p.onShow(); await tick(); await tick(); return h.calls.slice(); };
  const w = await sent('wenxi');
  ok(w.length === 0, 'A1 闻喜库 onShow 什么请求都不发：' + JSON.stringify(w));
  const has = (a, k) => a.indexOf(k) >= 0;
  for (const r of ['guest', 'sales']) { const c = await sent(r); ok(!has(c, 'qRemindTrend') && !has(c, 'trade:tradeWatchList') && !has(c, 'aiJobGet'), 'A2 ' + r + ' 不发 qRemindTrend／tradeWatchList／aiJobGet：' + JSON.stringify(c)); }
  { const c = await sent('keeper'); ok(!has(c, 'qRemindTrend') && has(c, 'trade:tradeWatchList'), 'A3 库管：不发 qRemindTrend，tradeWatchList 照发（服务端名单含库管）：' + JSON.stringify(c)); }
  { const c = await sent('purchase'); ok(!has(c, 'qRemindTrend') && has(c, 'trade:tradeWatchList'), 'A4 采购：不发 qRemindTrend，发 tradeWatchList'); }
  for (const r of ['boss', 'admin']) { const c = await sent(r); ok(has(c, 'qRemindTrend') && has(c, 'trade:tradeWatchList') && has(c, 'aiJobGet'), 'A5 ' + r + ' 三个都发'); }
  // —— B：合并 ——
  const rem = { items: [g('G15', 'A', { totalFen: -900 }), g('G16', 'B', { excessFen: 500 }), g('G20', 'C', { missFen: 700 }), g('G19', 'D', { overpayFen: 100 })], slow: [g('G17', 'E', { idleDays: 40 })] };
  const rm = { items: [g('G12', 'X'), g('G10', 'Y')], more: 2 };
  const rt = [rtc('G23', 'T1'), rtc('G24', 'T2')];
  const h = make('boss', { rem, rm, rt }); h.p.onLoad(); h.p.onShow(); await tick(); await tick(); await tick();
  const d = h.p.data.deck;
  ok(d.length === 3, 'B1 三线合计 7 条（G15～G20 线先按推送口径截 3），只出 3 条（实 ' + d.length + '）');
  ok(h.p.data.deckN === 3, 'B2 n/3 的 n 按三线合计');
  // 与 remind_scan 的口径：先每人 plan 按 mag（G15 900、G20 700、G16 500、G17 40…）截 3，再与 api(mag0)、趋势(mag0) 拼，按 mag 稳定排取 3
  ok(d.map(x => x.k + ':' + (x.card ? x.card.id : x.items[0].id)).join() === 'rem:G15,rem:G20,rem:G16', 'B3 取到的是 mag 最大的三条、顺序同推送：' + d.map(x => x.k + ':' + (x.card ? x.card.id : x.items[0].id)).join());
  ok(h.p.data.rmMore === 2 + (3 + 2 + 2 - 3), 'B4 溢出＝api 自带 more 2 ＋ 被挤出 4 条（实 ' + h.p.data.rmMore + '）');
  ok(d.map(x => x.no).join() === '1,2,3', 'B5 名次 1、2、3');
  // 只有 api 与趋势线：按拼接顺序（api 在前）
  const h2 = make('boss', { rem: { items: [] }, rm: { items: [g('G12', 'X'), g('G10', 'Y')], more: 0 }, rt }); h2.p.onLoad(); h2.p.onShow(); await tick(); await tick(); await tick();
  ok(h2.p.data.deck.map(x => x.k).join() === 'rm,rm,rt' && h2.p.data.rmMore === 1, 'B6 api 两条＋趋势两条共 4 条，取前 3（api 在前），另 1 条（实 ' + h2.p.data.deck.map(x => x.k).join() + ' ' + h2.p.data.rmMore + '）');
  // 同内容只留一条
  const h3 = make('boss', { rem: { items: [] }, rm: { items: [g('G12', 'X')], more: 0 }, rt: [g('G12', 'X')] }); h3.p.onLoad(); h3.p.onShow(); await tick(); await tick(); await tick();
  ok(h3.p.data.deck.length === 1, 'B7 同内容只留先到的一条');
  // 业务经理只看 G15～G20 线；不出 slow、不出 G18 被去（老板运维才去 G18）
  const h4 = make('sales', { rem: { items: [g('G18', 'Q', { lessFen: 10 })], slow: [g('G17', 'S', { idleDays: 9 })] }, rm: { items: [] }, rt: [] }); h4.p.onLoad(); h4.p.onShow(); await tick(); await tick(); await tick();
  ok(h4.p.data.deck.length === 1 && h4.p.data.deck[0].card.id === 'G18', 'B8 业务经理：G18 在、慢销不在（与 plan 同）');
  // 排序权重：三线都超额时按卡片金额取前 3；大额 G10 排在 G15 之前、小额 G14 与 G25（无金额）靠后
  const remO = { items: [g('G15', 'A', { totalFen: -900 }), g('G16', 'B', { excessFen: 500 }), g('G20', 'C', { missFen: 700 })], slow: [] };
  const rmO = { items: [g('G10', 'Y', { mag: 5000000 }), g('G14', 'Z', { mag: 10 })], more: 0 };
  const rtO = [rtc('G23', 'T1'), rtc('G25', 'T2')]; rtO[0].mag = 90000; rtO[1].mag = 0;
  const hO = make('boss', { rem: remO, rm: rmO, rt: rtO }); hO.p.onLoad(); hO.p.onShow(); await tick(); await tick(); await tick();
  const ids = hO.p.data.deck.map(x => x.card ? x.card.id : x.items ? x.items[0].id : x.card && x.card.id).join();
  ok(ids === 'G10,G23,G15', 'B10 三线都超额：按金额取前 3＝G10(500万)、G23(9万)、G15(900)，G14、G25 挤出（实 ' + ids + '）');
  const src = f => fs.readFileSync(f, 'utf8'), MAGX = 'Number.isFinite(x.mag) ? x.mag : 0';
  ok(src(path.join(MP, 'pages/aiask/remindDeck.js')).split(MAGX).length === 3 && src(path.join(__dirname, '..', 'cloudfunctions/aitrade/remind_scan.js')).indexOf(MAGX) > 0, 'B11 前端 api 线／趋势线与 remind_scan.apiItems 读 mag 的代码逐字同口径');
  // 口径对拍：MAG／keyOf／contentOf 与 remind_scan 逐字相同
  const norm = (f, n) => (fs.readFileSync(f, 'utf8').match(new RegExp('^const ' + n + ' = .*$', 'm')) || [''])[0].replace(/\s+/g, '');
  const A = path.join(MP, 'pages/aiask/remindDeck.js'), B = path.join(__dirname, '..', 'cloudfunctions/aitrade/remind_scan.js');
  for (const n of ['MAG', 'keyOf', 'cellsOf', 'contentOf']) ok(norm(A, n) && norm(A, n) === norm(B, n), 'B9 ' + n + ' 与 remind_scan 逐字同口径');
  console.log(bad ? '\n❌ d2016：' + bad + ' 红' : '\n✅ d2016：全绿'); process.exit(bad ? 1 : 0);
})();
