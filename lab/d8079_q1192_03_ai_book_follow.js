// -*- coding: utf-8 -*-
// 问1192-03 d8079：AI 侧 qLedgerDraft／recap 跟所选账本。封存周报是自营口径（寄存货不进）、ailogs 没有账本字段——点名集采／本部账时先拒，不拿自营数冒充；自营／不带 book 照旧。
// 前端：utils/ai.js 的 withBook 给这两口补 book（取 curbook）；其余口不补。反证：撤服务端拒绝／前端不补／范围扩到别的口必红。
process.env.FIXED_NOW = '2026-10-15T02:00:00Z';
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_fixed');
const { load, S, as } = require('./load');
const F = require('./g56_fixture');
const OU = require('../cloudfunctions/ai/orgunits.js'), [CS, HQ] = OU.CONSIGN_UNITS;
let bad = 0, n = 0; const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const seed = () => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [{ _id: 'u-b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' }];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }];
  const o = F.orders(); S.weekly_report_snap = [F.sealed({ orders: o }, load('cloudfunctions/api/weeklyreport.js'))]; S.orders = o; S.plans = F.plans();
};
const call = async (ai, action, extra) => { as('o-b'); return ai.main(Object.assign({ action }, extra || {})); };
const src = fs.readFileSync(path.join(__dirname, '../miniprogram/utils/ai.js'), 'utf8');
const wb = (text, book) => { const m = /const BOOK_ACTIONS[^\n]*\nfunction withBook\(action, data\) \{[\s\S]*?\n\}\n/.exec(text); if (!m) throw new Error('没找到 withBook'); return new Function('require', m[0] + '; return withBook;')(id => ({ get: () => book })); };
(async () => {
  const ai = load('cloudfunctions/ai/index.js'); seed();
  const nodata = r => (r.ok === false && !r.data) || (r.ok === true && !!r.data && r.data.status === 'unavailable' && !r.data.cells);   // 问1293：并入 1231-01 后没封回「暂不可用」，同算拒
  let r = await call(ai, 'qLedgerDraft', { book: CS }); ok(nodata(r), '1 点名集采：出账稿拒、无数（' + JSON.stringify(r).slice(0, 80) + '）');
  r = await call(ai, 'qLedgerDraft', { book: HQ }); ok(nodata(r), '1b 点名本部：拒');
  r = await call(ai, 'qLedgerDraft', { book: 'self' }); ok(r.ok && r.data && r.data.status === 'ok', '2 自营：照出');
  r = await call(ai, 'qLedgerDraft'); ok(r.ok && r.data && r.data.status === 'ok', '2b 不带 book：照出');
  r = await call(ai, 'qLedgerDraft', { book: '乱写' }); ok(r.ok && r.data && r.data.status === 'ok', '2c 不认的 book 值：不当集采（照出，行为同改前）');
  r = await call(ai, 'recap', { book: CS }); ok(r.ok === false && !r.data, '3 点名集采：月度回顾拒');
  r = await call(ai, 'recap', { book: HQ }); ok(r.ok === false, '3b 点名本部：拒');
  r = await call(ai, 'recap'); ok(r.ok === true, '3c 不带 book：照旧可读（' + JSON.stringify(r).slice(0, 60) + '）');
  r = await call(ai, 'recap', { book: 'self' }); ok(r.ok === true, '3d 自营：照旧');
  // 前端
  ok(wb(src, CS)('qLedgerDraft', {}).book === CS && wb(src, 'self')('recap', undefined).book === 'self', '4 前端：两口补 book（集采／自营）');
  ok(wb(src, CS)('qLedgerDraft', { book: HQ }).book === HQ, '4b 已带 book 不覆盖');
  ok(wb(src, CS)('qFlow', { a: 1 }).book === undefined, '4c 别的口不补');
  // MUT
  const mut = (label, f) => { const m = f(src); if (m === src) throw new Error('变异没命中：' + label); let red = false; try { const w = wb(m, CS); red = !(w('qLedgerDraft', {}).book === CS && w('qFlow', {}).book === undefined); } catch (e) { red = true; } ok(red, '反证红：' + label); };
  mut('前端不补', s => s.replace("if (!BOOK_ACTIONS[action] || (data && data.book !== undefined)) return data;", 'return data;'));
  mut('范围扩到所有口', s => s.replace("!BOOK_ACTIONS[action] || ", ''));
  const ldS = fs.readFileSync(path.join(__dirname, '../cloudfunctions/ai/index.js'), 'utf8'), rcS = fs.readFileSync(path.join(__dirname, '../cloudfunctions/ai/p088ef.js'), 'utf8');
  const g1 = "if (!okDoc) doc = null;";   // 问1192-04（问1293 并入 1231-01 主干后的新结构）：没封仍拒（详见 d8080）
  ok(ldS.indexOf(g1) > 0, '5 源码钉：出账稿拒绝在场');
  const ai2 = load('cloudfunctions/ai/index.js', { replace: [{ from: g1, to: '' }] }); seed(); r = await call(ai2, 'qLedgerDraft', { book: CS }); ok(r.ok === true, '反证红：撤掉没封即拒后点名集采会得到空稿而不是拒');
  const g3 = "if (consignBook && (!require('./ownerscope.js').allowed(me, book) || ['admin', 'boss'].indexOf(me.role) < 0)) return fail('没有权限，请联系运维开通');";
  ok(ldS.indexOf(g3) > 0, '5a 源码钉（问1293 加）：点名集采／本部账的额外越权拦截在场');
  const g2 = "if (e && require('./orgunits.js').isConsignUnit(String(e.book || ''))) return fail('月度回顾的留痕不分账，只在自营账下看，请切回自营账。');";
  ok(rcS.indexOf(g2) > 0, '5b 源码钉：月度回顾拒绝在场');
  console.log('共 ' + n + ' 项，通过 ' + (n - bad) + '，失败 ' + bad); process.exit(bad ? 1 : 0);
})();
