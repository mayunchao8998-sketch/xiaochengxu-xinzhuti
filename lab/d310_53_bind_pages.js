// d310 · 2026-09-26 本机代码：审核 5bq 第 53 条的两处页面（规格-53 §一路②）——注册页「已有账号，找运维绑定」+ 绑定码面板；运维在册人员「待认领」+「微信」
// 服务端行为由 d320（设计稿）盯；这里真开页面一次，核页面发的请求和显示
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const oid = t => ('o' + t + 'XXXXXXXXXXXXXXXXXXXXXXXXXXXXXX').slice(0, 28);
const ADM = oid('admin'), NEW = oid('newphone');
const wait = ms => new Promise(r => global.setTimeout(r, ms));
(async () => {
  console.log('\n【d310】53 绑定码页面');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [{ _id: 'adm', _openid: ADM, name: '马芸超', role: 'admin', status: 'active', phone: '13000000000', phoneVerified: true },
    { _id: 'm1', _openid: '', oldOpenid: 'old-m1', name: '周会计', role: 'keeper', status: 'active' }];
  ['orders', 'plans', 'requests', 'oplogs', 'counters', 'reqResults', 'switches'].forEach(c => { S[c] = []; });
  let CUR = NEW, nav = null; const modals = [];
  wx.cloud.callFunction = async o => { as(CUR); return { result: await api.main(o.data || {}) }; };
  wx.reLaunch = o => { nav = o.url; }; wx.switchTab = o => { nav = o.url; };
  wx.showModal = o => { modals.push(o); }; wx.showLoading = () => {}; wx.hideLoading = () => {}; wx.showToast = () => {};
  const RW = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/register/index.wxml'), 'utf8');
  ok(/wx:if="\{\{!role\}\}" bindtap="openBind">已有账号，找运维绑定</.test(RW) && /<sheet[^>]*show="\{\{bindOpen\}\}" title="绑定码"/.test(RW) && /10 分钟内有效/.test(RW), '53-p1 注册页陌生微信态有「已有账号，找运维绑定」，面板写「10 分钟内有效」');
  const pg = mkPage('pages/register/index.js', { call: async () => ({}) });
  pg.onShow(); await wait(40);
  pg.openBind(); await wait(40);
  const code = pg.data.bindCode;
  ok(pg.data.bindOpen && /^\d{6}$/.test(code) && !/周会计|keeper|m1/.test(JSON.stringify(pg.data.bindCode)), '★ 53-p2 点了拿到 6 位绑定码，面板上没有账号信息（' + code + '）');
  pg.bindDone(); await wait(60);
  ok(modals.some(m => /还没绑上，找运维/.test(m.title || '')) && !nav, '53-p3 还没绑就点「已绑好，进入」：「还没绑上，找运维」，不进系统');
  CUR = ADM; global.wx.setStorageSync('user_role', 'admin'); global.wx.setStorageSync('view_role', 'admin');
  const calls = []; modals.length = 0;
  const pa = mkPage('pages/approve/index.js', { call: async (a, d) => { calls.push([a, d]); as(ADM); const x = await api.main(Object.assign({ action: a }, d || {})); if (!x.ok) throw new Error(x.msg); return x.data; }, alert() {}, modal: o => modals.push(o) });
  pa.setData({ admin: true, boss: true });
  const act = (await (async () => { as(ADM); return api.main({ action: 'activeUsers' }); })()).data;
  const row = act.find(u => u._id === 'm1');
  ok(row && row.unclaimed === true && !/old-m1/.test(JSON.stringify(row)), '53-p4 在册人员 m1 标待认领、不下发 openid');
  pa.setData({ actives: [{ _id: 'm1', name: '周会计', role: 'keeper', roleName: '库管', who: '周会计', editable: true, unclaimed: true }] });
  let sheet = null; wx.showActionSheet = o => { sheet = o; };
  pa.wxOpen({ currentTarget: { dataset: { i: 0 } } });
  ok(sheet && sheet.itemList.join('/') === '绑定微信', '53-p5 待认领行点「微信」：只有「绑定微信」');
  sheet.success({ tapIndex: 0 });
  pa.onWxCode({ detail: { value: code } }); pa.wxPick({ currentTarget: { dataset: { t: '当面核对' } } });
  pa.wxSubmit();
  const w = modals.shift() || {};
  ok(/绑定后这台微信就是周会计，能看库管的全部数据/.test(w.content || '') && w.confirmText === '确认绑定', '53-p6 提交前弹后果警示（' + w.content + '）');
  w.success({ confirm: true }); await wait(60);
  ok(calls.some(c => c[0] === 'adminBindUser' && c[1].id === 'm1' && c[1].code === code && c[1].basis === '当面核对' && !c[1].rebind) && S.users.find(u => u._id === 'm1').uid === NEW, '★ 53-p7 确认后发 adminBindUser（码、核对方式），m1 绑到那台新微信');
  CUR = NEW; nav = null; modals.length = 0;
  pg.bindDone(); await wait(80);
  ok(!!nav, '53-p8 绑好以后本人点「已绑好，进入」：进系统（' + nav + '）');
  pa.setData({ actives: [{ _id: 'm1', name: '周会计', role: 'keeper', roleName: '库管', who: '周会计', editable: true, unclaimed: false }] });
  pa.wxOpen({ currentTarget: { dataset: { i: 0 } } });
  ok(sheet.itemList.join('/') === '换绑微信/解除绑定', '53-p9 已绑定行：「换绑微信」「解除绑定」');
  sheet.success({ tapIndex: 1 }); pa.onWxWhy({ detail: { value: '绑错人' } }); pa.wxSubmit();
  // 2026-09-26 审核 5dz ⑥ 53e：解除原因不预选，没选不提交；两种原因两种后果句（规格-53 §一原文）
  const none = modals.length;
  pa.wxPickKind({ currentTarget: { dataset: { k: 'unbind' } } }); pa.wxSubmit();
  const wu = modals.shift() || {};
  pa.wxPickKind({ currentTarget: { dataset: { k: 'wrong' } } }); pa.wxSubmit();
  const w2 = modals.shift() || {};
  ok(none === 0 && wu.content === '这台微信立刻登不上周会计，账号回到待认领；这个微信以后只能绑回本账号。' && w2.content === '这台微信立刻登不上周会计，账号回到待认领；这个微信永远不能再绑定。' && w2.confirmText === '确认解除',
    '★ 53-p10 / 53e-⑥ 解除：没选原因不提交；「本人不用了」「绑错人」各出各的后果句（' + none + '）');
  w2.success({ confirm: true }); await wait(60);
  ok(calls.some(c => c[0] === 'adminUnbindUser' && c[1].basis === '绑错人' && c[1].unbindKind === 'wrong') && !S.users.find(u => u._id === 'm1').uid, '53-p11 确认后解除，m1 回到待认领');
  // 2026-09-26 5bq 53：非运维直写 oplog 那支，操作人 openid 也打码（运维那支走分发层审计，d320 盯）
  const BOSS = oid('boss');
  S.users.push({ _id: 'bt', _openid: BOSS, name: '王领导', role: 'boss', orgUnit: '公司领导', status: 'active', phoneVerified: true });
  S.millstock = [{ _id: 'CONFIG', fundLimit: 1000000, fundBatches: [{ id: 'FB0', date: '2026-09-01', amount: 1000000, note: '', byName: 'x', at: new Date() }] }];
  as(BOSS); const fr = await api.main({ action: 'addFundBatch', date: '2026-09-25', amount: 100 });
  const lgB = (S.oplogs || []).filter(l => /调整预付额度/.test(l.act || ''));
  ok(fr.ok && lgB.length && lgB.every(l => l.openid && l.openid !== BOSS && /\*{4}/.test(l.openid)) && !JSON.stringify(S.oplogs).includes(BOSS), '★ 53-p12 领导记预付的操作日志：操作人 openid 打码，全文查不到（' + (lgB[0] || {}).openid + '）');

  console.log(bad ? '\n❌ d310 有 ' + bad + ' 处不对' : '\n✅ d310 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
