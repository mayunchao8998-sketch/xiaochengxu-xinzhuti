// -*- coding: utf-8 -*-
// d3789 问141-02：审批页顶，客户预付额度已用 ≥ 85%（G25）时出提醒条。
//   只给公司领导（含贸易分公司领导）与运维；业务经理及其他岗位拿不到，且服务端不下发。先款后货，只讲预付，不讲欠款。
//   数格：额度、已用、剩余（万元三位小数）、已用（%）；按钮去额度页。
//   反证：把岗位判断、门槛、随卡带分的字段改坏，断言必须变红。
process.env.FIXED_NOW = '2026-10-12T02:00:00Z';
const fs = require('fs'), path = require('path'), Module = require('module');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
Module._initPaths();
require('./clock_fixed');
const F = require('./g22_fixture');
const ROOT = path.join(__dirname, '..');
let bad = 0, n = 0, mute = 0;
const ok = (c, m) => { if (mute) return; n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const compile = (f, src, paths) => { const file = path.join(ROOT, f); const m = new Module(file); m.filename = file; m.paths = paths || Module._nodeModulePaths(path.dirname(file)); m._compile(src, file); return m.exports; };

const RTF = 'cloudfunctions/ai/remind_trend.js', UF = 'miniprogram/utils/aipleader.js';
const RTS = rd(RTF), US = rd(UF);
const CREDIT = [{ name: '甲客户', prepaidFen: 1000000, occupiedFen: 900000, state: 'ok' }, { name: '乙客户', prepaidFen: 1000000, occupiedFen: 100000, state: 'ok' }, { name: '丙客户', prepaidFen: 0, occupiedFen: 0, state: 'unknown' }];
const serve = RT => RT.serve(F.sealed(), { orders: F.orders(), today: '2026-10-12', credit: CREDIT, hour: 10, sentToday: 0 });
const U = () => compile(UF, US, [path.join(ROOT, 'miniprogram/utils')]);

function suite(RT, Uu, tag) {
  const o = {};
  const g = serve(RT).g25;
  const cs = Uu.creditCards(g);
  o.a = g.status === 'ok' && g.cards.length === 1 && !!g.cards[0].fen && g.cards[0].fen.prepaid === 1000000 && g.cards[0].fen.occupied === 900000;
  ok(o.a, tag + '服务端 G25 卡随卡带分（额度 1000000、已用 900000），乙（10%）、读不到的丙不出');
  o.b = cs.length === 1 && cs[0].name === '甲客户' && cs[0].pct === 90;
  ok(o.b, tag + '前端只收带分的卡，已用 90%（' + JSON.stringify(cs.map(c => [c.name, c.pct])) + '）');
  const s = Uu.creditStrip(cs);
  o.c = !!s && s.cells.map(c => c.l + ':' + c.n).join('|') === '额度（万元）:1.000|已用（万元）:0.900|剩余（万元）:0.100|已用（%）:90';
  ok(o.c, tag + '四数格：标签在上带单位、万元三位小数（' + (s && s.cells.map(c => c.l + ':' + c.n).join('|')) + '）');
  o.d = !!s && s.act === '看额度' && s.tone === 'am' && s.label === '额度台账 今日' && !/欠款|未回款|回款/.test(JSON.stringify(s));
  ok(o.d, tag + '按钮「看额度」，只讲预付、没有欠款字样');
  const g85 = RT.serve(F.sealed(), { orders: F.orders(), today: '2026-10-12', credit: [{ name: '丁', prepaidFen: 1000000, occupiedFen: 850000, state: 'ok' }, { name: '戊', prepaidFen: 1000000, occupiedFen: 849999, state: 'ok' }], hour: 10, sentToday: 0 }).g25;
  o.e = g85.cards.length === 1 && g85.cards[0].title.indexOf('丁') === 0;
  ok(o.e, tag + '门槛 85%：刚好 85% 出，84.9999% 不出');
  o.f = Uu.creditStrip([]) === null && Uu.creditCards({ status: 'unavailable' }).length === 0 && Uu.creditCards({ status: 'ok', cards: [{ key: 'k', title: 'x' }] }).length === 0;
  ok(o.f, tag + '拿不到（暂不可用、没带分）：不出条，不造数');
  return o;
}
function seeSuite(Uu, tag) {
  const o = {};
  o.a = Uu.seeOk({ role: 'boss', orgUnit: '公司领导' }) && Uu.seeOk({ role: 'boss', orgUnit: '贸易分公司' }) && Uu.seeOk({ role: 'admin', orgUnit: '' });
  ok(o.a, tag + '公司领导、贸易分公司领导、运维：能看');
  o.b = ['sales', 'keeper', 'guest', 'accountant', 'purchaser', 'finance', ''].every(r => !Uu.seeOk({ role: r, orgUnit: '物资贸易总部' })) && !Uu.seeOk({ role: 'boss', orgUnit: '电商分公司' }) && !Uu.seeOk(null);
  ok(o.b, tag + '业务经理、库管、客户等其他岗位与分公司／科室领导：不能看');
  return o;
}

console.log('— 服务端与前端取数');
const base = suite(require('../' + RTF), U(), '');
console.log('— 谁能看');
const see0 = seeSuite(U(), '');
const RT0 = require('../' + RTF);
const rs = [['admin', false, true], ['boss', false, true], ['boss', true, false], ['sales', false, false], ['keeper', false, false], ['guest', false, false]];
ok(rs.every(r => !!RT0.roleSee(r[0], r[1]) === r[2]), '服务端 roleSee：运维、公司领导可看；分公司领导（有单位范围）、业务经理、库管、客户一律不');
const AI = rd('cloudfunctions/ai/index.js');
ok(/qRemindTrend: \['boss', 'admin'\]/.test(AI) && /if \(!RT\.roleSee\(me\.role, me\.role === 'boss' && !!data\.unitScope\(me\)\)\) return fail\('没有权限，请联系运维开通'\)/.test(AI), '服务端路由：qRemindTrend 只开 boss、admin，处理函数里再拒有单位范围的领导，业务经理拿到「无权限」');
ok(rd('cloudfunctions/api/remind_trend.js') === RTS, 'api 与 ai 两份 remind_trend.js 逐字一致');

console.log('— 页面接线');
const PJ = rd('miniprogram/pages/planapprove/logic.js');
ok(/LD\.seeOk\(/.test(PJ) && /LD\.creditCards\(lead\.g25\)/.test(PJ) && !/askFull|qRemindTrend/.test(PJ.replace(/\/\/.*$/gm, '')) && /LD\.creditStrip\(/.test(PJ) && /\/pages\/climit\/index/.test(PJ), '审批页：先核 seeOk 才出额度条，额度卡随待办 qTodo 的 lead 回（不另发 qRemindTrend），条按钮去额度页');
ok(/seeOk[\s\S]{0,200}(ldr: \[\]|ldr:\[\])/.test(PJ.split('ldrApprove(pend)')[1] || ''), '审批页：seeOk 不过就清空，不取数');

console.log('— 反证');
mute++;
// 反证锚点按现行 seeOk（问522：单位判断走 orgunits.isFullUnit）；锚点不在源码里就直接红，不许静默变成空改动
const M1A = "return require('./orgunits.js').isFullUnit(u);", M1B = "if (me.role !== 'boss') return false;";
const m1ok = US.indexOf(M1A) >= 0 && US.indexOf(M1B) >= 0;
const m1 = seeSuite(compile(UF, US.replace(M1A, "return true;").replace(M1B, ""), [path.join(ROOT, 'miniprogram/utils')]), 'M1 ');
const m2 = suite(compile(RTF, RTS.replace(", fen: { prepaid: c.prepaidFen, occupied: c.occupiedFen }", ""), null), U(), 'M2 ');
const m3 = suite(compile(RTF, RTS.replace('c.occupiedFen / c.prepaidFen * 100 >= th.creditUsedPct', 'c.occupiedFen / c.prepaidFen * 100 > th.creditUsedPct'), null), U(), 'M3 ');
const m4 = suite(require('../' + RTF), compile(UF, US.replace("th(Number(fen || 0) / 1000000, 3)", "th(Number(fen || 0) / 1000000, 1)"), [path.join(ROOT, 'miniprogram/utils')]), 'M4 ');
const m5RT = compile(RTF, RTS.replace("function roleSee(role, unitScoped) { return role === 'admin' || (role === 'boss' && !unitScoped); }", "function roleSee(role, unitScoped) { return true; }"), null);
mute--;
ok(m1ok && m1.b === false, '反证 M1：seeOk 放行业务经理，「其他岗位不能看」断言变红');
ok(m2.a === false && m2.b === false, '反证 M2：服务端不随卡带分，前端收不到卡，断言变红');
ok(m3.e === false, '反证 M3：门槛 ≥ 改成 >，「刚好 85% 出」断言变红');
ok(m4.c === false, '反证 M4：万元改一位小数，数格断言变红');
ok(!rs.every(r => !!m5RT.roleSee(r[0], r[1]) === r[2]), '反证 M5：roleSee 改成全放行，岗位断言变红');
console.log('\n' + (bad ? '❌ d3789 有 ' + bad + ' 项红（共 ' + n + ' 条断言）' : '✅ d3789 全绿（共 ' + n + ' 条断言）'));
process.exit(bad ? 1 : 0);
