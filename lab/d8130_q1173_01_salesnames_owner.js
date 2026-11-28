// -*- coding: utf-8 -*-
// 问1173-01 d8130：问AI 帮提计划的业务经理名单带 owner（三家各一本账，问1102／1192）。
// 前端：loadSalesNames 从页面源码抠出来真跑——自营传 ''、集采／本部传单位名、客户账号不带；
// 服务端：qSalesNames 带 owner 才按账收窄（''＝自营账＝非集采非本部的人；集采分公司／物资贸易总部＝该单位的业务经理），不带 owner 行为不变；
//   集采、本部员工只碰本单位那本；贸易分公司员工点集采账→无权限；owner 非字符串／不认的单位名→无权限；客户带 owner 不理。
// 反证：不带 owner 必红（前端改回无参、服务端去掉收窄都红）、带别家 owner 不串（名单里找不到别家的人）。
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const OU = require('../cloudfunctions/ai/orgunits.js'), [CS, HQ] = OU.CONSIGN_UNITS;
const SRC = path.join(__dirname, '../miniprogram/pages/aiask/index.js');
const API_RE = /cloudfunctions[\\/]api[\\/]index\.js$/;
// 服务端变异：MUT=server 去掉收窄（过滤那一行改成不过滤）；MUT=front 前端改回无参
const _rd = fs.readFileSync;
if (process.env.MUT === 'server') fs.readFileSync = function (f) {
  const t = _rd.apply(fs, arguments); if (!API_RE.test(String(f))) return t;
  const A = "rows = rows.filter(function (u) { const un = String(u.orgUnit || ''); return want === '' ? !OU.isConsignUnit(un) : un === want; });";
  const x = String(t); if (x.indexOf(A) < 0) throw new Error('变异没命中'); return x.replace(A, '');
};
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };
const TR = '贸易分公司';
S.users = [
  { _id: 'bT', _openid: 'o-bT', name: '总经理', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  { _id: 's0', _openid: 'o-s0', name: '贸易甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: TR },
  { _id: 's1', _openid: 'o-s1', name: '无单位乙', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '' },
  { _id: 'sC', _openid: 'o-sC', name: '集采丙', role: 'sales', status: 'active', phoneVerified: true, orgUnit: CS },
  { _id: 'sC2', _openid: 'o-sC2', name: '集采丁', role: 'sales', status: 'active', phoneVerified: true, orgUnit: CS },
  { _id: 'sH', _openid: 'o-sH', name: '本部戊', role: 'sales', status: 'active', phoneVerified: true, orgUnit: HQ },
  { _id: 'sR', _openid: 'o-sR', name: '离职己', role: 'sales', status: 'retired', phoneVerified: true, orgUnit: CS },
  { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '' },
  { _id: 'g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: '演练客户公司', companyKey: '演练客户公司', orgUnit: TR }
];
const names = r => (r && r.ok && Array.isArray(r.data)) ? r.data.slice().sort().join() : '(无)' + (r && r.msg || '');
const S0 = '无单位乙,贸易甲', SC = '集采丁,集采丙', SH = '本部戊';
(async () => {
  console.log('服务端');
  let r = await call('o-s0', { action: 'qSalesNames' });
  ok(r.ok && r.data.length === 5, '不带 owner：行为不变，全部在职经理（' + names(r) + '）');   // 反证：去掉收窄后 MUT=server 下下面各项必红
  r = await call('o-s0', { action: 'qSalesNames', owner: '' }); ok(names(r) === S0, '贸易经理 owner=\'\'：只回自营账的人（' + names(r) + '）');
  r = await call('o-bT', { action: 'qSalesNames', owner: CS }); ok(names(r) === SC, '公司领导 owner=集采：只回集采的人，不串自营／本部（' + names(r) + '）');
  r = await call('o-bT', { action: 'qSalesNames', owner: HQ }); ok(names(r) === SH, '公司领导 owner=本部：只回本部的人（' + names(r) + '）');
  r = await call('o-a', { action: 'qSalesNames', owner: CS }); ok(names(r) === SC, '运维 owner=集采：只回集采的人（' + names(r) + '）');
  r = await call('o-a', { action: 'qSalesNames', owner: '', people: true });
  ok(r.ok && r.data && Array.isArray(r.data.people) && r.data.people.every(p => p.unit !== CS && p.unit !== HQ) && r.data.names.join() !== '' && r.data.names.indexOf('集采丙') < 0, '运维 people 也按账收窄（自营账里没有集采、本部的人）');
  r = await call('o-sC', { action: 'qSalesNames', owner: '' }); ok(names(r) === SC, '集采经理 owner 空：按本单位算，不回自营的人（' + names(r) + '）');
  r = await call('o-sC', { action: 'qSalesNames', owner: CS }); ok(names(r) === SC, '集采经理 owner=集采：本单位（' + names(r) + '）');
  r = await call('o-sC', { action: 'qSalesNames', owner: HQ }); ok(!r.ok, '集采经理点本部账：无权限（' + (r.msg || '') + '）');
  r = await call('o-sH', { action: 'qSalesNames', owner: CS }); ok(!r.ok, '本部经理点集采账：无权限（' + (r.msg || '') + '）');
  r = await call('o-s0', { action: 'qSalesNames', owner: CS }); ok(!r.ok, '贸易经理点集采账：无权限（别家的名单不串）（' + (r.msg || '') + '）');
  r = await call('o-s0', { action: 'qSalesNames', owner: HQ }); ok(r.ok && names(r) === SH, '贸易经理点本部账：照贸易两账口径放行，只回本部的人（' + names(r) + '）');
  for (const bad1 of [5, ['集采分公司'], { a: 1 }, '随便写的单位', '电商分公司']) { r = await call('o-bT', { action: 'qSalesNames', owner: bad1 }); ok(!r.ok, 'owner=' + JSON.stringify(bad1) + '：拒（' + (r.msg || '') + '）'); }
  r = await call('o-g', { action: 'qSalesNames', owner: CS }); ok(r.ok && names(r) === S0 && names(r).indexOf('集采') < 0, '客户带 owner：传的不认，按客户所属账本收窄（问1173：自营客户只见自营的人，不因硬传集采而串账）（' + names(r) + '）');
  console.log('前端');
  const src = fs.readFileSync(SRC, 'utf8');
  const run = (text, role, book) => {
    const m = /  loadSalesNames\(\) \{[\s\S]*?\n  \},\n/.exec(text); if (!m) throw new Error('没找到 loadSalesNames');
    const calls = [];
    const callF = (a, p) => { calls.push([a, p]); return Promise.resolve(['甲']); };
    const rq = id => id.indexOf('curbook') >= 0 ? { get: () => book } : require(path.join(__dirname, '../miniprogram/pages/aiask', id));
    const f = new Function('call', 'getRole', 'require', 'return {' + m[0].replace(/,\n$/, '') + '}')(callF, () => role, rq);
    f.loadSalesNames.call({ data: {}, setData() {} }); return calls[0];
  };
  let c = run(src, 'sales', 'self'); ok(c && c[0] === 'qSalesNames' && c[1] && c[1].owner === '', '自营账传 owner=\'\'（' + JSON.stringify(c) + '）');
  c = run(src, 'boss', CS); ok(c[1] && c[1].owner === CS, '集采账传集采分公司');
  c = run(src, 'boss', HQ); ok(c[1] && c[1].owner === HQ, '本部账传物资贸易总部');
  c = run(src, 'guest', CS); ok(c[1] === undefined, '客户不带 owner');
  const mut = (label, f) => { const m = f(src); if (m === src) throw new Error('变异没命中：' + label); let red = 0; try { const a = run(m, 'sales', 'self'), b = run(m, 'boss', CS); red = (a[1] && a[1].owner === '' ? 0 : 1) + (b[1] && b[1].owner === CS ? 0 : 1); } catch (e) { red = 9; } ok(red >= 1, '反证（前端）' + label + ' 必红：红 ' + red + ' 处'); };
  if (!process.env.MUT) {
    mut('改回无参', s => s.replace("call('qSalesNames', getRole() !== 'guest' ? { owner: bk === 'self' || !bk ? '' : bk } : undefined)", "call('qSalesNames')"));
    mut('自营不传空串', s => s.replace("bk === 'self' || !bk ? '' : bk", "bk"));
    for (const m of ['server']) {
      const x = require('child_process').spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { MUT: m }), encoding: 'utf8' });
      ok(x.status !== 0 && /❌/.test(x.stdout), '反证（服务端）去掉按账收窄必红（退出码 ' + x.status + '）');
    }
  }
  console.log('\n' + (bad ? '❌ d8130 有 ' + bad + ' 项不过' : '✅ d8130 全过') + '（' + n + ' 项）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('崩：' + (e && e.stack || e)); process.exit(2); });
