// -*- coding: utf-8 -*-
// d7965 · 问1120：运维退出后再也登不上去——退出后进注册页，后台轮询回来的「已退出登录」不再把人踢回落地页；
//   退出后底栏不再轮询 qTodo／notice.unread；登录成功后一切恢复。真跑 utils/api.js、utils/user.js、custom-tab-bar（stub wx）。
//   反证：MUT=1 api 闸不认落地／注册页；MUT=2 底栏 loadTodo 不看退出；MUT=3 底栏 _sendTodo 不看退出；MUT=4 退出不置位；MUT=5 登录不清位
'use strict';
const fs = require('fs'), path = require('path'), Module = require('module');
const MP = path.join(__dirname, '..', 'miniprogram'), MUT = Number(process.env.MUT || 0);
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('  ❌ ' + m); } else console.log('  ✓ ' + m); };
const need = (s, a, b) => { if (s.indexOf(a) < 0) { console.log('撤修锚点没找到：' + a.slice(0, 50)); process.exit(2); } return s.replace(a, b); };
// 以改写后的源码加载 miniprogram 下的模块（MUT 只改内存，不碰文件）
const MUTS = {
  'utils/api.js': s => MUT === 1 ? need(s, "!onAuthPage() && ", '') : s,
  'utils/user.js': s => MUT === 4 ? need(s, "      outLocal = true;\n", '') : MUT === 5 ? need(s, "      outLocal = false;\n", '') : s,
  'custom-tab-bar/index.js': s => MUT === 2 ? need(s, "    loadTodo(force) {\n      if (require('../utils/user.js').loggedOutLocal()) return;", "    loadTodo(force) {\n      if (false) return;") : MUT === 3 ? need(s, "    _sendTodo(role, who, fresh) {\n      if (require('../utils/user.js').loggedOutLocal()) return;", "    _sendTodo(role, who, fresh) {\n      if (false) return;") : s
};
const cacheM = {};
function loadMod(rel) {
  if (cacheM[rel]) return cacheM[rel].exports;
  const f = path.join(MP, rel); let src = fs.readFileSync(f, 'utf8'); if (MUTS[rel]) src = MUTS[rel](src);
  const m = new Module(f, null); m.filename = f; m.paths = Module._nodeModulePaths(path.dirname(f)); cacheM[rel] = m;
  const origReq = m.require.bind(m);
  m.require = function (p) { if (p.startsWith('.')) { const t = path.relative(MP, path.resolve(path.dirname(f), p)); const t2 = /\.js$/.test(t) ? t : t + (fs.existsSync(path.join(MP, t + '.js')) ? '.js' : '/index.js'); return loadMod(t2); } return origReq(p); };
  m._compile(src, f); return m.exports;
}
// ── wx 桩
const calls = [], relaunch = []; let page = 'pages/mine/index', serverOut = false;
global.getApp = () => ({ globalData: {} });
global.getCurrentPages = () => [{ route: page }];
global.wx = {
  cloud: { callFunction: o => { calls.push(o.data.action);
    if (o.data.action === 'logout') { serverOut = true; return Promise.resolve({ result: { ok: true } }); }
    if (o.data.action === 'login') { serverOut = false; return Promise.resolve({ result: { ok: true, data: { user: { _id: 'u1', role: 'admin', status: 'active', loggedOut: false } } } }); }
    if (serverOut) return Promise.resolve({ result: { ok: false, msg: '已退出登录，请重新登录' } });
    return Promise.resolve({ result: { ok: true, data: { total: 0, mine: [] } } }); } },
  reLaunch: o => relaunch.push(o.url), navigateTo() {}, getStorageSync() { return ''; }, setStorageSync() {}, removeStorageSync() {}, getSystemInfoSync() { return { windowWidth: 375 }; },
  showModal() {}, showLoading() {}, hideLoading() {}, showToast() {}, getStorage() {}, onAppShow() {}, getAccountInfoSync: () => ({ miniProgram: { envVersion: 'release' } }), nextTick: f => f && f()
};
const flush = () => new Promise(r => setTimeout(r, 30));
(async () => {
  console.log('\n【d7965】问1120 退出后重新登录' + (MUT ? '（反证 M' + MUT + '）' : ''));
  const api = loadMod('utils/api.js'), user = loadMod('utils/user.js');
  // 运维已在线：先登录一次
  await user.login(); ok(user.loggedOutLocal() === false, '登录后本机不是退出态');
  // ① 退出
  await user.logout(); ok(user.loggedOutLocal() === true, '退出成功后本机是退出态');
  // ② 退出后：全局闸——人在注册页，后台轮询回来「已退出」不许踢回落地页
  for (const pg of ['pages/register/index', 'pages/browse/index']) {
    relaunch.length = 0; page = pg;
    await api.call('qTodo', {}).catch(() => {}); await flush();
    ok(relaunch.length === 0, '人在 ' + pg + '：已退出的回包不再 reLaunch 落地页　实际：' + JSON.stringify(relaunch));
  }
  // ③ 退出后别的页（比如还留着的业务页）收到「已退出」仍照旧回落地页（只放过登录入口页）
  relaunch.length = 0; page = 'pages/mine/index'; await api.call('qTodo', {}).catch(() => {}); await flush();
  // 过了 3 秒节流的话才跳；这里只验证不是「入口页专属豁免之外也被吞掉」——用新模块实例避免节流
  ok(relaunch.length === 1 && relaunch[0] === '/pages/browse/index', '在业务页收到「已退出」仍回落地页　实际：' + JSON.stringify(relaunch));
  // ④ 退出后底栏不轮询
  const tb = (() => { let def = null; global.Component = d => { def = d; }; loadMod('custom-tab-bar/index.js'); return def; })();
  const inst = Object.assign({ data: Object.assign({}, tb.data), setData(o) { Object.assign(this.data, o); } }, tb.methods);
  calls.length = 0; inst.loadTodo(true); inst.loadTodo(); inst._sendTodo('admin', 'u1', true); await flush();
  ok(calls.filter(a => a === 'qTodo' || a === 'qNoticeUnread' || /notice/i.test(a)).length === 0, '退出后底栏不发 qTodo／通知未读　实际请求：' + JSON.stringify(calls));
  // ④b loadTodo 本身也要先看退出态：延后发送的那一支一次都不该排上
  let sent = 0; inst._sendTodo = () => { sent++; }; inst.loadTodo(true); inst.loadTodo(); await new Promise(r => setTimeout(r, 300));
  ok(sent === 0, '退出后 loadTodo 不再排后续发送　实际排了：' + sent + ' 次');
  // ⑤ 登录成功后：退出态清掉，页面可以正常取数、不再被踢
  page = 'pages/register/index'; await user.login(); await flush();
  ok(user.loggedOutLocal() === false, '登录成功后退出态清掉');
  relaunch.length = 0; await api.call('qTodo', {}).catch(() => {}); await flush();
  ok(relaunch.length === 0 && serverOut === false, '登录后继续留在注册页流程、不被踢　实际：' + JSON.stringify(relaunch));
  console.log(bad ? `❌ d7965 有 ${bad} 处不对（共 ${n} 项）` : `✅ d7965 全部通过：${n} 项`);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('演练自身出错：' + (e && e.stack || e)); process.exit(3); });
