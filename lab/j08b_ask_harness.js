// J08b 演练共用：vm 里装真 pages/aiask/index.js，桩 ai.js/role.js 等；记下 askFull 调用（动作＋参数）。patch 用来撤修反证。
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const MP = path.join(__dirname, '..', 'miniprogram');
const tick = () => new Promise(r => setImmediate(r));
function make(role, patch) {
  let p; const store = {}, calls = [];
  let src = fs.readFileSync(path.join(MP, 'pages/aiask/index.js'), 'utf8');
  (patch || []).forEach(x => { if (src.indexOf(x[0]) < 0) throw new Error('撤修锚点没找到：' + x[0]); src = src.replace(x[0], x[1]); });
  const ctx = { Page: o => p = o, console, setTimeout, clearTimeout, setInterval, clearInterval,
    wx: { getDeviceInfo: () => ({ platform: 'ios', benchmarkLevel: 50 }), getWindowInfo: () => ({ windowHeight: 800 }), getSystemInfoSync: () => ({}),
      getStorageSync: k => store[k], setStorageSync: (k, v) => { store[k] = v; }, setClipboardData() {}, showToast() {}, pageScrollTo() {}, getAccessibilitySetting: () => ({}),
      // 2026-11-17 问1126-03：问871 的 micguard.watchPrivacy 在 onLoad 里用真 require 载入、读的是 Node 全局 wx；桩补 onNeedPrivacyAuthorization／showModal／openSetting（产品代码不为桩改）
      onNeedPrivacyAuthorization() {}, showModal() {}, openSetting() {} },
    require: n => n.endsWith('/lite.js') ? require('./litestub')({ platform: 'ios', benchmarkLevel: 50 })
      : n.endsWith('/ai.js') ? { config: () => Promise.resolve({ on: true, leftCalls: 9 }),
          askFull: (k, d) => { calls.push({ k, d }); if (k === 'quickList') return Promise.resolve({ ok: true, data: { quicks: [], suggest: [] } });
            if (k === 'assistant') return Promise.resolve({ ok: true, data: { text: '好。' } });
            return Promise.resolve({ ok: true, data: { job: null } }); } }
      : n.endsWith('/api.js') ? { call: () => Promise.resolve({ data: {} }), modal() {} }
      : n.endsWith('/aiTrade.js') ? { read: () => Promise.resolve({ ok: true, data: { notes: [] } }) }
      : n.endsWith('/user.js') ? { fetchMe: () => Promise.resolve({}) }
      : n.endsWith('/role.js') ? { getRole: () => role }
      : n.endsWith('/draft.js') ? { aiKey: () => 'k1' }
      : require(path.resolve(MP, 'pages/aiask', n)) };
  if (typeof global.wx === 'undefined') global.wx = ctx.wx;   // 问1126-03：真 require 的 micguard.js 读全局 wx
  vm.runInNewContext(src, ctx);
  p.data = JSON.parse(JSON.stringify(p.data)); p.setData = (o, cb) => { Object.keys(o).forEach(k => { if (/[\[.]/.test(k)) return; p.data[k] = o[k]; }); cb && cb(); };
  return { p, calls, sent: () => calls.filter(c => c.k === 'assistant').map(c => c.d) };
}
module.exports = { make, tick, MP };
