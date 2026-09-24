// d233c · F11 话术④ 动态核（设计预跑 #208 清单 42：另 3 个代表动作实跑，2026-09-24 代码）
// 办成了的那句带单号 + 下一岗位：提货开单、申请撤回（utils/planActs.js 真本 + api 桩）、库管确认（pages/planexport 真页 + mpload 桩）
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const flush = () => new Promise(r => setTimeout(r, 10));

(async () => {
  console.log('\n【d233c】F11 话术④ 动态核');
  global.wx = global.wx || {};
  global.getApp = global.getApp || (() => ({ globalData: {} }));
  const sent = [];
  const fakeApi = {
    call: async (a, d) => { sent.push(a); return {}; }, dropCache() {}, askNotice: async () => true,
    alert() {}, modal: o => { if (o && o.success) o.success({ confirm: true, content: '工地停工' }); },
    newReqId: async () => 'r' + '2'.repeat(32), submit: async (a, d) => { sent.push(a); return { ok: true, data: {} }; }
  };
  const Mod = require('module'); const orig = Mod._load;
  Mod._load = function (req, parent, isMain) {
    const pf = (parent && parent.filename) || '';
    if (/miniprogram\/utils\/(planActs|submitFlow)\.js$/.test(pf) && /^\.\/api(\.js)?$/.test(req)) return fakeApi;
    return orig.apply(this, arguments);
  };
  ['../miniprogram/utils/planActs.js', '../miniprogram/utils/submitFlow.js'].forEach(m => { try { delete require.cache[require.resolve(m)]; } catch (e) {} });
  const PA = require('../miniprogram/utils/planActs.js');
  Mod._load = orig;
  const said = [];
  const host = { isBusy: () => false, busy() {}, ok: t => said.push(t), reload() {} };
  PA.issuePickup({ _id: 'P1', schemeCode: 'JH-0924-01' }, host); await flush(); await flush();
  ok(sent.indexOf('issuePickup') >= 0 && said.some(t => t === '已出提货申请单 · JH-0924-01 · 等 库管'), '提货开单：「已出提货申请单 · JH-0924-01 · 等 库管」（' + said.join(' | ') + '）');
  said.length = 0;
  PA.applyWithdraw ? PA.applyWithdraw({ _id: 'P2', schemeCode: 'JH-0924-02' }, host) : (PA.withdraw || PA.applyPlanWithdraw)({ _id: 'P2', schemeCode: 'JH-0924-02' }, host);
  await flush(); await flush();
  ok(sent.indexOf('applyPlanWithdraw') >= 0 && said.some(t => t === '已申请撤回 · JH-0924-02 · 等 领导'), '申请撤回：「已申请撤回 · JH-0924-02 · 等 领导」（' + said.join(' | ') + '）');

  // 库管确认（planexport 真页）
  const pg = mkPage('pages/planexport/index.js', { call: async (a) => { sent.push(a); return {}; } });
  wx.showModal = o => { if (o && o.success) o.success({ confirm: true }); };
  wx.showLoading = () => {}; wx.hideLoading = () => {};
  const shown = [];
  pg.okSign = t => shown.push(t); pg.load = () => {};
  pg.setData({ busyId: '', list: [{ _id: 'O9', code: 'SJTH-202609-009' }] });
  pg.confirmBill({ currentTarget: { dataset: { id: 'O9' } } }); await flush(); await flush();
  ok(sent.indexOf('keeperConfirmBill') >= 0 && shown[0] === '已确认 · SJTH-202609-009 · 等 业务经理', '库管确认：「已确认 · SJTH-202609-009 · 等 业务经理」（' + shown.join(' | ') + '）');

  console.log(bad ? '\n❌ d233c 有 ' + bad + ' 处不对' : '\n✅ d233c 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
