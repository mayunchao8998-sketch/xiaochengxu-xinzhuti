// d881 · 2026-10-04 用户定（待用户统一定 10-04 第 2 条「行」）：分公司/科室领导不能导出财务对账表（finrecon），由公司领导或运维代导
//   s 服务端 export：分公司领导拒；公司领导、带 bookAll 的贸易分公司领导、运维照导；无 bookAll 的贸易分公司领导拒（问1081-27，问1025 口径）
//     越权反证：同一个人换单位（改到公司领导）即可导；换岗位（改成运维）即可导；换回分公司又拒
//   f 前端入口：流水页「导出销售结算单」弹单分公司领导没有「给财务」那项、点第 4 格也不发；提货页 / 详情页结算面板「财务对账单」按钮 wx:if 收起；
//     提货页已开单重导点「财务对账单」：分公司领导不发 finrecon，公司领导照发
//   变异（子进程改一刀）：M1 去掉服务端 finrecon 闸 → s1 红；M2 流水页不收那一项 → f1 红；M3 salebill 不拦 → f4 红
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), Module = require('module'), cp = require('child_process');
const MUT = process.env.D881_MUT ? JSON.parse(process.env.D881_MUT) : null;
if (MUT) {
  const orig = fs.readFileSync;
  fs.readFileSync = function (f, enc) {
    const s = orig.apply(fs, arguments);
    if (typeof f !== 'string' || !f.replace(/\\/g, '/').endsWith(MUT.file)) return s;
    const t = String(s);
    if (t.indexOf(MUT.from) < 0) { console.log('反证锚点没找到'); process.exit(3); }
    const u = t.split(MUT.from).join(MUT.to);
    return enc ? u : Buffer.from(u);
  };
}
const { stub, ROOT, S } = require('./load');
const { mkPage } = require('./mpload');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const EXP = path.join(ROOT, 'cloudfunctions/export/index.js');
function loadEx(file) {
  const m = new Module(file, null);
  m.filename = file;
  m.paths = Module._nodeModulePaths(path.dirname(file)).concat([path.join(__dirname, 'node_modules')]);
  const STUBS = { 'adm-zip': function () {}, jszip: {}, 'iconv-lite': { decode: x => String(x) } };
  const req = id => (id === 'wx-server-sdk' ? stub : Object.prototype.hasOwnProperty.call(STUBS, id) ? STUBS[id] : m.require(id));
  const src = fs.readFileSync(file, 'utf8');
  vm.runInThisContext(Module.wrap(src), { filename: file }).call(m.exports, m.exports, req, m, file, path.dirname(file));
  return m.exports;
}
const E = '集采分公司';
const U = (id, oid, role, x) => Object.assign({ _id: id, _openid: oid, name: 'FAKE_' + id, role, status: 'active', phoneVerified: true }, x || {});
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('be', 'o-FAKE_be', 'boss', { orgUnit: E }), U('bt', 'o-FAKE_bt', 'boss', { orgUnit: '公司领导' }), U('br', 'o-FAKE_br', 'boss', { orgUnit: '贸易分公司' }), U('ad', 'o-FAKE_ad', 'admin')];
  S.prices = [{ _id: 'p1', date: '2026-09-01', spread: 0, items: [{ diameter: 16, category: '螺纹钢', mill: 3500, price: 3500 }] }];
  S.orders = [
    { _id: 'IN1', mode: 'in', code: 'RK-1', date: '2026-09-09', party: 'FAKE_供应商', items: [{ spec: 'Φ16×9000', weight: 50, pieces: 5, costPrice: 3000, costAmount: 150000, settled: true }] },
    { _id: 'E1', mode: 'out', wxStatus: 'done', stockOwner: E, code: 'CK-E1', saleCode: 'XS-E1', date: '2026-09-10', orgUnit: E, party: 'FAKE_客户', customerName: 'FAKE_客户', salesOpenid: 'o-FAKE_s',
      payStatus: 'unpaid', saleSettled: true, saleSettleStatus: 'settled', items: [{ spec: 'Φ16×9000', weight: 3, pieces: 1, salePrice: 4000, saleAmount: 12000 }] }
  ];
}
const DENY = '无权限或不存在';

(async () => {
  console.log('s 服务端 export');
  const ex = loadEx(EXP);
  const call = async (oid, mut) => { seed(); if (mut) mut(); S.__uploads = []; stub.__setOpenid(oid); let r; try { r = await ex.main({ type: 'finrecon', orderId: 'E1' }); } catch (e) { r = { ok: false, msg: '抛错：' + e.message }; } return r; };
  const denied = r => r && r.ok === false && r.msg === DENY;
  const passed = r => r && !(r.ok === false && r.msg === DENY);
  let r = await call('o-FAKE_be');
  ok(denied(r), 's1 分公司领导导 finrecon → 拒（' + JSON.stringify(r).slice(0, 60) + '）');
  r = await call('o-FAKE_bt');
  ok(passed(r), 's2 公司领导照导（' + JSON.stringify(r).slice(0, 60) + '）');
  // 问1081-27（问1025 口径）：贸易分公司领导没有 bookAll 就不是公司领导档——集采的单一律拒（导出也拒，同一句 DENY）；带 bookAll 的（杨晓锋档）照导
  r = await call('o-FAKE_br');
  ok(denied(r), 's3 贸易分公司领导（无 bookAll）导集采的 finrecon → 拒，回包等于固定拒绝句（' + JSON.stringify(r).slice(0, 60) + '）');
  r = await call('o-FAKE_br', () => { S.users.find(u => u._id === 'br').bookAll = true; });
  ok(passed(r), 's3b 贸易分公司领导带 bookAll（杨晓锋档）照导（' + JSON.stringify(r).slice(0, 60) + '）');
  r = await call('o-FAKE_ad');
  ok(passed(r), 's4 运维照导（' + JSON.stringify(r).slice(0, 60) + '）');
  r = await call('o-FAKE_be', () => { S.users.find(u => u._id === 'be').orgUnit = '公司领导'; });
  ok(passed(r), 's5 换单位：同一人改到公司领导即可导');
  r = await call('o-FAKE_be', () => { S.users.find(u => u._id === 'be').role = 'admin'; });
  ok(passed(r), 's6 换岗位：同一人改成运维即可导');
  r = await call('o-FAKE_be', () => { S.users.find(u => u._id === 'be').orgUnit = '物资贸易总部'; });
  ok(denied(r), 's7 换到别的分公司仍拒');

  console.log('f 前端入口');
  const bossE = { role: 'boss', orgUnit: E, status: 'active', _openid: 'x' }, bossT = { role: 'boss', orgUnit: '公司领导', status: 'active', _openid: 'x' };
  const fnCalls = [];
  wx.cloud.callFunction = async o => { fnCalls.push(o); return { result: { ok: false, msg: 'stub' } }; };
  wx.cloud.downloadFile = async () => ({});
  const listSheet = async me => {
    let sheet = null;
    wx.showActionSheet = o => { sheet = o; };
    const pg = mkPage('pages/list/index.js', { call: async () => [], alert: () => {}, me: me });
    pg.data.sheet = { id: 'E1', isBuy: false, saleSettled: true };
    pg.exportSaleBill();
    return sheet;
  };
  let sh = await listSheet(bossE);
  ok(sh && sh.itemList.length === 3 && !sh.itemList.some(x => /财务/.test(x)), 'f1 流水页弹单：分公司领导只有三项、没有「给财务」：' + (sh && sh.itemList.join('、')));
  fnCalls.length = 0; if (sh) sh.success({ tapIndex: 3 }); await new Promise(r0 => setTimeout(r0, 5));
  ok(!fnCalls.some(c => c.data && c.data.type === 'finrecon'), 'f2 分公司领导点第 4 格不发 finrecon');
  sh = await listSheet(bossT);
  ok(sh && sh.itemList.length === 4 && /财务/.test(sh.itemList[3]), 'f3 公司领导弹单四项、第 4 项「给财务」');
  fnCalls.length = 0; if (sh) sh.success({ tapIndex: 3 }); await new Promise(r0 => setTimeout(r0, 5));
  ok(fnCalls.some(c => c.data && c.data.type === 'finrecon'), 'f3b 公司领导点第 4 格发 finrecon');
  // 提货页已开单重导：doSale 直接走 salebill.exportAs
  const peDo = async me => {
    const pg = mkPage('pages/planexport/index.js', { call: async () => [], alert: () => {}, me: me });
    const p = { _id: 'P1', orderId: 'E1', saleSettled: true, saleRows: [{ spec: 'Φ16×9000', planW: 3, planP: 4000 }] };
    pg.data.list = [p]; pg.data.doneList = [];
    pg.exportSale({ currentTarget: { dataset: { i: 0 } } });
    const finX = pg.data.finX;
    fnCalls.length = 0;
    await pg.doSale({ currentTarget: { dataset: { f: 'fin' } } });
    await new Promise(r0 => setTimeout(r0, 5));
    return { finX: finX, sent: fnCalls.some(c => c.data && c.data.type === 'finrecon') };
  };
  let x = await peDo(bossE);
  ok(x.finX === true, 'f4a 提货页结算面板：分公司领导 finX 收起「财务对账单」');
  ok(!x.sent, 'f4 提货页已开单重导点「财务对账单」：分公司领导不发 finrecon');
  x = await peDo(bossT);
  ok(x.finX === false && x.sent, 'f5 公司领导面板有按钮、重导照发 finrecon');
  // 详情页结算面板
  const dt = me => { const pg = mkPage('pages/detail/index.js', { call: async () => null, alert: () => {}, me: me }); pg.data.o = { wbDone: true }; pg._items = [{ spec: 'Φ16×9000', weight: 3, salePrice: 4000 }]; pg.openSale(); return pg.data.finX; };
  ok(dt(bossE) === true && dt(bossT) === false, 'f6 详情页结算面板：分公司领导 finX=true、公司领导 false');
  const rd = p => fs.readFileSync(path.join(ROOT, 'miniprogram', p), 'utf8');
  ok(/wx:if="\{\{!finX\}\}" data-f="fin"/.test(rd('pages/detail/index.wxml')) && /wx:if="\{\{!finX\}\}" data-f="fin"/.test(rd('pages/planexport/index.wxml')) && /wx:if="\{\{!finX\}\}" data-f="fin"/.test(rd('pages/pickup-tool/index.wxml')),
    'f7 详情页、提货页（含业务经理工具页）「财务对账单」按钮都挂 wx:if="{{!finX}}"');

  if (!MUT) {
    const muts = [
      ['M1 去掉服务端 finrecon 闸', { file: 'cloudfunctions/export/index.js', from: "if (type === 'finrecon' && _role === 'boss' && unitScopeOf(_u.data[0])) return { ok: false, msg: '无权限或不存在' };", to: '' }],
      ['M2 流水页不收那一项', { file: 'pages/list/index.js', from: "if (!unitBossX) items.push(", to: "items.push(" }],
      ['M3 salebill 不拦', { file: 'utils/salebill.js', from: 'if (ub) return Promise.resolve();', to: '' }]
    ];
    for (const [name, m] of muts) {
      const c = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D881_MUT: JSON.stringify(m) }), encoding: 'utf8' });
      const red = c.status !== 0 && c.status !== 3;
      ok(red, '变异 ' + name + ' → ' + (red ? '变红（' + ((c.stdout.match(/❌ [sf]\d+b?(?= )/g) || []).join(' ')) + '）' : '没变红 status=' + c.status + ' ' + c.stdout.slice(-200)));
    }
  }
  console.log(bad ? '❌ d881 有 ' + bad + ' 处不对（' + (n - bad) + ' 过）' : '✅ d881 全部通过（' + n + ' 条）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('💥', e && e.stack); process.exit(1); });
