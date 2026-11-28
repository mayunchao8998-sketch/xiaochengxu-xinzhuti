// -*- coding: utf-8 -*-
// 问1226-08：日报、周报里的周分析、月分析（Claude／Muse 稿）按「三账本×角色」钉死——
//   ①受众键只有 boss／adm／unit／ap 四种，账键只有 main／self，没有集采、本部的键（集采、本部的人不走这份稿）；
//   ②audOf 路由：运维→adm，公司领导→boss，贸易分公司领导（带单位）→unit，看得全批不全→ap；业务经理、物采、库管、客户、闻喜库一律不给；
//   ③读稿 pick：存稿的账、受众、日期、kind 任一与读者不符不给；自营账的稿不给公司领导、全公司口径的稿不给贸易分公司领导；
//   ④写稿 vetItem：账键与受众不符退回。
// 反证：改 AUDS 的账、audOf 放行业务经理、pick 去掉账核对、vet 去掉账核对，都必须变红。
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
let bad = 0, total = 0;
const ok = (n, c) => { total++; if (!c) { bad++; console.log('  ❌', n); } else console.log('  ✅', n); };
const file = path.join(root, 'cloudfunctions/ai/dailybrief.js');
const src = fs.readFileSync(file, 'utf8');
const load = (muts) => {
  let code = src;
  (muts || []).forEach(m => { if (code.indexOf(m[0]) < 0) throw new Error('反证锚点不在：' + m[0]); code = code.split(m[0]).join(m[1]); });
  const mod = { exports: {} };
  new Function('require', 'module', 'exports', code)(p => require(p.startsWith('.') ? path.join(root, 'cloudfunctions/ai', p) : p), mod, mod.exports);
  return mod.exports;
};
const unv = () => [];
const mk = (aud, book, kind, text, day) => ({ day: day || '2026-11-23', aud, book, kind, by: 'claude', text, pool: '{}' });
const cases = (B, tag) => {
  const K = Object.keys(B.AUDS);
  ok(tag + '受众键恰为 boss／adm／unit／ap', K.slice().sort().join() === 'adm,ap,boss,unit');
  ok(tag + '账键只有 main／self，没有集采、本部', K.every(k => ['main', 'self'].indexOf(B.AUDS[k].book) >= 0) && !/集采|本部|物资贸易/.test(JSON.stringify(B.AUDS)));
  ok(tag + 'unit（贸易分公司领导）的账是 self，其余三种是 main', B.AUDS.unit.book === 'self' && ['boss', 'adm', 'ap'].every(k => B.AUDS[k].book === 'main'));
  ok(tag + 'audOf：运维→adm、公司领导→boss、带单位领导→unit、批不全→ap', B.audOf('admin', '', false) === 'adm' && B.audOf('boss', '', false) === 'boss' && B.audOf('boss', '贸易分公司', false) === 'unit' && B.audOf('boss', '', true) === 'ap');
  ['sales', 'purchase', 'keeper', 'customer', 'wenxi', 'guest', ''].forEach(r => ok(tag + 'audOf：' + (r || '空岗位') + ' 不给稿', B.audOf(r, '', false) === '' && B.audOf(r, '贸易分公司', false) === ''));
};
const reads = async (B, tag) => {
  const day = '2026-11-23';
  const dep = (doc) => ({ get: async () => doc, unverified: unv });
  const T = '本周先看库存，再看出库安排，数字照事实。';
  const good = mk('boss', 'main', 'week', T);
  const g1 = await B.pick(dep(good), day, 'boss', 'week');
  ok(tag + '账、受众、日期、kind 都对：给稿', !!g1 && g1.text === T);
  ok(tag + '自营账的稿（book self）不给公司领导', (await B.pick(dep(mk('boss', 'self', 'week', T)), day, 'boss', 'week')) === null);
  ok(tag + '全公司口径的稿（book main）不给贸易分公司领导', (await B.pick(dep(mk('unit', 'main', 'week', T)), day, 'unit', 'week')) === null);
  ok(tag + '别的受众的稿不给', (await B.pick(dep(mk('adm', 'main', 'week', T)), day, 'boss', 'week')) === null);
  ok(tag + '昨天的稿不给', (await B.pick(dep(mk('boss', 'main', 'week', T, '2026-11-22')), day, 'boss', 'week')) === null);
  ok(tag + 'kind 不符（月稿当周稿）不给', (await B.pick(dep(mk('boss', 'main', 'month', T)), day, 'boss', 'week')) === null);
};
const vets = (B, tag) => {
  const facts = {};
  const v = (aud, book) => B.vetItem({ aud, book, kind: 'week', text: '本周先看库存，再看出库安排。' }, facts, { today: '2026-11-23', unverified: unv });
  ok(tag + 'vet：公司领导稿写 self 账退回', v('boss', 'self').some(w => /账键与受众不符/.test(w)));
  ok(tag + 'vet：贸易分公司领导稿写 main 账退回', v('unit', 'main').some(w => /账键与受众不符/.test(w)));
  ok(tag + 'vet：账键与受众相符不因账退回', !v('boss', 'main').some(w => /账键与受众不符/.test(w)) && !v('unit', 'self').some(w => /账键与受众不符/.test(w)));
};
(async () => {
  const B = load();
  cases(B, ''); await reads(B, ''); vets(B, '');
  // 反证
  const flip = async (name, m, fn) => { let r = false; try { r = await fn(load([m])); } catch (e) { r = false; } ok('反证 ' + name + ' 后对应断言翻转', r === true); };
  await flip('unit 的账改成 main', ["unit: { book: 'self'", "unit: { book: 'main'"], async G => G.AUDS.unit.book !== 'self');
  await flip('audOf 放行业务经理', ["if (role !== 'boss') return '';", "if (role !== 'boss') return role === 'sales' ? 'boss' : '';"], async G => G.audOf('sales', '', false) !== '');
  await flip('pick 去掉账核对', ['doc.book !== a.book || ', ''], async G => (await G.pick({ get: async () => mk('boss', 'self', 'week', '本周先看库存，再看出库安排，数字照事实。'), unverified: unv }, '2026-11-23', 'boss', 'week')) !== null);
  await flip('vet 去掉账核对', ['if (a && it.book !== a.book) why.push', 'if (false) why.push'], async G => !G.vetItem({ aud: 'boss', book: 'self', kind: 'week', text: '本周先看库存，再看出库安排。' }, {}, { today: '2026-11-23', unverified: unv }).some(w => /账键与受众不符/.test(w)));
  await flip('AUDS 加集采键', ["ap: { book: 'main',", "cs: { book: 'main', label: '集采' },\n  ap: { book: 'main',"], async G => Object.keys(G.AUDS).length !== 4);
  console.log(bad ? '❌ d7999zzz_q1226_08 有 ' + bad + ' 处不对' : '✅ d7999zzz_q1226_08 全过 ' + total + ' 项');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('失败 异常：' + (e && e.stack || e)); process.exit(1); });
