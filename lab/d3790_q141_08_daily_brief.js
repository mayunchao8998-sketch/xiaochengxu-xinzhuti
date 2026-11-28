// -*- coding: utf-8 -*-
// d3790 问141-08：领导每日开工简报半屏。
//   当天首次打开审批页、北京时间 7～22 点自动弹一次，每天只一次；四数格＋最多 5 条；拿不到的不出，不造数；
//   推送上限仍是每人每天 3 条（g22_perDayMax、aiwatch CAP、aiproactive CAP 不动）；半屏不加遮罩、不加底色。
//   反证：把时段、一天一次、条数上限、推送上限改坏，断言必须变红。
const fs = require('fs'), path = require('path'), Module = require('module');
const ROOT = path.join(__dirname, '..');
let bad = 0, n = 0, mute = 0;
const ok = (c, m) => { if (mute) return; n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const UF = 'miniprogram/utils/aipleader.js', US = rd(UF);
const compile = (src, f) => { const file = path.join(ROOT, f || UF); const m = new Module(file); m.filename = file; m.paths = [path.join(ROOT, 'miniprogram/utils')]; m._compile(src, file); return m.exports; };
const bjMs = (d, h, mi) => Date.parse(d + 'T00:00:00Z') + (h * 60 + (mi || 0)) * 60000 - 8 * 3600000;   // 北京时间某日某时 -> 毫秒
const mem = () => { const o = {}; return { get: k => o[k] || '', set: (k, v) => { o[k] = v; }, o }; };

function suite(U, tag) {
  const o = {};
  const hrs = [[6, 59, false], [7, 0, true], [12, 0, true], [21, 59, true], [22, 0, false], [23, 30, false], [3, 0, false]];
  o.hour = hrs.every(h => U.popHourOk(bjMs('2026-10-26', h[0], h[1])) === h[2]);
  ok(o.hour, tag + '时段：6:59 不弹、7:00 弹、21:59 弹、22:00 不弹、深夜不弹');
  const st = mem(), t1 = bjMs('2026-10-26', 9, 0);
  const r1 = U.popClaim(t1, 'u1', st), r2 = U.popClaim(t1 + 3600000, 'u1', st), r3 = U.popClaim(t1 + 7200000, 'u1', st);
  o.once = r1 === true && r2 === false && r3 === false;
  ok(o.once, tag + '同一天同一人：第一次弹，之后再进审批页都不弹（' + [r1, r2, r3].join('/') + '）');
  o.next = U.popClaim(bjMs('2026-10-27', 9, 0), 'u1', st) === true && U.popClaim(t1, 'u2', st) === true;
  ok(o.next, tag + '次日重新弹一次；换一个人各算各的');
  const st2 = mem();
  o.night = U.popClaim(bjMs('2026-10-26', 23, 0), 'u1', st2) === false && U.popClaim(bjMs('2026-10-26', 9, 0), 'u1', st2) === true;
  ok(o.night, tag + '夜里没弹也不记账，早上第一次进仍能弹');
  const bad1 = { get: () => { throw new Error('存储坏了'); }, set: () => { throw new Error('存储坏了'); } };
  let thrown = false; try { U.popClaim(t1, 'u1', bad1); } catch (e) { thrown = true; }
  o.safe = !thrown;
  ok(o.safe, tag + '本地存储读写出错不抛（try/catch 包着）');
  const s1 = { loss: 2, low: 1, code: 'JH-031', ref: 'p1' };
  const cards = [1, 2, 3, 4, 5, 6].map(i => ({ key: 'G25|客户' + i, name: '客户' + i, pct: 85 + i }));
  const b = U.brief({ pendN: 7, abnN: 2, ldr: s1, cards: cards });
  o.cells = b.cells.map(c => c.l + ':' + c.n).join('|') === '待批（张）:7|异常（张）:2|快满户（个）:6';
  ok(o.cells, tag + '数格：标签在上带单位（' + b.cells.map(c => c.l + ':' + c.n).join('|') + '）');
  o.cap = b.rows.length === 5 && b.rows[0].to === 'plan' && b.rows[1].to === 'climit' && b.rows[1].ref === 'G25|客户1';
  ok(o.cap, tag + '条最多 5 条（给了 7 条素材只留 5 条），审批在前、点了各去对应页（' + b.rows.length + ' 条）');
  const bn = U.brief({ pendN: 3, abnN: 0, ldr: null, cards: null });
  o.none = bn.rows.length === 0 && bn.cells.length === 2 && bn.cells.every(c => c.l.indexOf('额度') < 0 && c.l.indexOf('压库') < 0);
  ok(o.none, tag + '额度取不到、没有亏损单：不出额度格、不出条，不造数；压库本页拿不到也不出');
  return o;
}
console.log('— 时段、一天一次、条数');
const base = suite(compile(US), '');

console.log('— 推送上限没动');
ok(/g22_perDayMax: \['perDayMax', 1, 3, 1\]/.test(rd('cloudfunctions/api/remind_trend.js')) && /g22_perDayMax: \['perDayMax', 1, 3, 1\]/.test(rd('cloudfunctions/ai/remind_trend.js')), 'g22_perDayMax 仍是 [1, 3, 1]（默认每人每天 3 条）');
ok(/const CAP = 3, H = 3600e3;/.test(rd('cloudfunctions/api/aiwatch.js')), 'aiwatch CAP 仍是 3');
ok(/^const CAP = 3;/m.test(rd('miniprogram/utils/aiproactive.js')), 'aiproactive CAP 仍是 3');
const AW = rd('cloudfunctions/api/aiwatch.js'), LDS = US;
ok(!/aiproactive|claim\(/.test(LDS.replace(/\/\/.*$/gm, '')), '简报与 01、02 条不走推送封顶账（页内条是进页即见，不占推送条数）');

console.log('— 半屏与页面接线');
const wxss = rd('miniprogram/components/sheet/index.wxss');
ok(/\.sheet-mask\{[^}]*background:transparent;/.test(wxss), '半屏遮罩仍透明（问142）');
const wxml = rd('miniprogram/components/pg-approve/index.wxml'), blk = (wxml.match(/<sheet show="\{\{briefShow\}\}"[\s\S]*?<\/sheet>/) || [''])[0];
ok(/neutral="\{\{true\}\}"/.test(blk) && /hasFoot="\{\{false\}\}"/.test(blk) && !/tint|mask/i.test(blk), '简报半屏：中性玻璃、无底栏、不加遮罩不加底色');
const lw = rd('miniprogram/components/pg-approve/index.wxss'), lb = (lw.match(/(?<=^|\})\s*\.lb[\w-]*[^{}]*\{[^}]*\}/g) || []).join('\n');  // 只取简报自己的 .lb* 规则（文件尾后追加的 .abn-tg 等别处规则不算）
ok(lb.length > 0 && !/background:\s*(?!transparent|none)/.test(lb) && /min-height:\s*88rpx/.test(lb), '简报样式：无底色块、行热区 88rpx');
ok(!/·/.test(blk), '简报里不用「·」串数字');
const PJ = rd('miniprogram/pages/planapprove/logic.js');
ok(/_ldrTried/.test(PJ) && /LD\.popClaim\(Date\.now\(\)/.test(PJ) && /onBriefOpen\(\) \{ if \(this\.data\.brief\)/.test(PJ), '审批页：每个页例只试一次自动弹，入口行可重开');
ok(/<ai-entry for="boss,admin" sheet="\{\{true\}\}" bind:open="onBriefOpen"/.test(wxml), '入口行「山晋智能体建议」点开简报');

console.log('— 压库格、库存页与指导价页条、走一条路');
const U0 = compile(US);
const strips = [{ page: 'inventory', spec: '螺纹 25', title: '螺纹 25 压库 74 天' }, { page: 'inventory', spec: '螺纹 18', title: '螺纹 18 已 23 天没出货' }, { page: 'prices', spec: '', title: '本期价差 95，不是 103' }];
const bs = U0.brief({ pendN: 5, abnN: 2, ldr: { loss: 2, low: 0, code: 'JH-031', ref: 'p1' }, cards: [{ key: 'G25|甲', name: '甲', pct: 88 }], strips: strips, agedN: 1 });
ok(bs.cells.map(c => c.l + ':' + c.n).join('|') === '待批（张）:5|异常（张）:2|快满户（个）:1|压库（个）:1', '四数格：待批、异常、额度快满、压库（' + bs.cells.map(c => c.l + ':' + c.n).join('|') + '）');
const lblOk = cs => !cs.some(c => /额度快满|（家）/.test(c.l)) && cs.some(c => c.l === '快满户（个）');
ok(lblOk(bs.cells), '问816：数格标签「快满户（个）」，旧标签「额度快满（家）」不再出现');
ok(!lblOk(bs.cells.map(c => c.l === '快满户（个）' ? Object.assign({}, c, { l: '额度快满（家）' }) : c)), '反证 问816：标签改回「额度快满（家）」→ 断言变红');
ok(bs.rows.map(r => r.tag + '>' + r.to).join('|') === '审批>plan|资金>climit|库存>inventory|库存>inventory|价格>prices' && bs.rows[2].ref === '螺纹 25', '条顺序：审批、资金、库存、价格，共 5 条，库存条带规格去库存页');
const b0 = U0.brief({ pendN: 1, abnN: 0, ldr: null, cards: null, strips: strips, agedN: null });
ok(!b0.cells.some(c => c.l.indexOf('压库') >= 0) && b0.rows.length === 3, '压库没算出（agedN 为空）不出压库格，不造数；服务端给的条照出');
ok(U0.brief({ pendN: 1, abnN: 0, ldr: null, cards: null, agedN: 0 }).cells.some(c => c.l === '压库（个）' && c.n === '0'), '算出来没有压库：压库格出 0');
ok(U0.brief({ pendN: 1, abnN: 0, ldr: null, cards: null, strips: [null, { page: 'x', title: 'a' }, { page: 'prices', title: '' }] }).rows.length === 0, '残缺的条不出');
const PJ2 = rd('miniprogram/pages/planapprove/logic.js'), IDX = rd('cloudfunctions/api/index.js');
ok(!/askFull|qRemindTrend|qLeadStrip/.test(PJ2.replace(/\/\/.*$/gm, '')), '审批页不另发额度、条的请求（走待办 qTodo 一条路，首屏不多一次调用）');
ok(/call\('qTodo', Object\.assign\(\{ lead: 1 \}, R\.todoArg\(\)\)\)/.test(PJ2), '审批页取待办时带 lead:1');
// 问1305-53：旧钉点 fundSeeOk 已随问1298-01 换成 fundBookSee（本账看钱＝fundSeeOk 或所选账视图且有看钱权）；照现判据改钉，并钉死 fundBookSee 的定义不被掏空
const LEAD_GATE = /e && e\.lead === 1 && fundBookSee\(me\)/, FBS_DEF = /function fundBookSee\(me\) \{ return fundSeeOk\(me\) \|\| \(!!me && me\._bookView === true && me\._fundSee === true && !me\._twoView\); \}/;
ok(LEAD_GATE.test(IDX) && /lead: leadOut/.test(IDX) && FBS_DEF.test(IDX), '服务端：只有带 lead:1 且 fundBookSee（含 fundSeeOk）才回 lead');
ok(!LEAD_GATE.test(IDX.split('e.lead === 1 && fundBookSee(me)').join('e.lead === 1')) && !FBS_DEF.test(IDX.split('function fundBookSee(me) { return fundSeeOk(me) || (').join('function fundBookSee(me) { return true || (')), '反证：去掉 fundBookSee 闸、或把定义里的 fundSeeOk 掏成 true，钉点变红');
ok(!/exports\.leadStripsFor/.test(IDX), 'leadStripsFor 不再对外导出（不留第二条路）');

console.log('— 反证');
mute++;
const m1 = suite(compile(US.replace('return h >= 7 && h < 22;', 'return h >= 7 && h < 23;')), 'M1 ');
const m2 = suite(compile(US.replace("try { st.set(key, '1'); } catch (e) {}", "")), 'M2 ');
const m3 = suite(compile(US.replace('rows.slice(0, 5)', 'rows.slice(0, 6)')), 'M3 ');
const m4 = suite(compile(US.replace("key = 'ldrb_' + dayOfNo(bjDayNo(now)) + '_'", "key = 'ldrb_' + '_'")), 'M4 ');
const m5 = suite(compile(US.replace("if (!popHourOk(now)) return false;", "")), 'M5 ');
const capMut = rd('cloudfunctions/api/aiwatch.js').replace('const CAP = 3, H', 'const CAP = 4, H');
mute--;
ok(m1.hour === false, '反证 M1：时段放宽到 23 点，时段断言变红');
ok(m2.once === false, '反证 M2：弹了不记账，「一天只一次」断言变红');
ok(m3.cap === false, '反证 M3：条数上限改 6，断言变红');
ok(m4.next === false, '反证 M4：存储键不分日、不分人，「次日重新弹／各算各的」断言变红');
ok(m5.hour === false || m5.night === false, '反证 M5：去掉夜里闸，夜里不弹断言变红');
ok(!/const CAP = 3, H/.test(capMut), '反证 M6：aiwatch CAP 改成 4，「CAP 仍是 3」的断言会变红');
console.log('\n' + (bad ? '❌ d3790 有 ' + bad + ' 项红（共 ' + n + ' 条断言）' : '✅ d3790 全绿（共 ' + n + ' 条断言）'));
process.exit(bad ? 1 : 0);
