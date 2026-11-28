// -*- coding: utf-8 -*-
// d7391 · 问1089-13 出库单「单位」行照问1018 定稿图 5～7：贸易线 2 项分段、集采人员只显示文字、运维 3 项分段；确认半屏「出库单位」取所选项
//   反证：对每条断言，各撤一处修（改回固定文字／丢 unitseg／确认半屏写死自营／半屏又带 hide-close）→ 必须有断言变红
//   跑法：perl -e 'alarm 300; exec @ARGV' node lab/d7391_q1089_13_out_unitseg.js
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram');
const rd = f => fs.readFileSync(path.join(MP, f), 'utf8');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const IU = require(path.join(MP, 'utils/inunit.js'));

function check(W, J, tag) {
  const r = [];
  const t = (c, m) => r.push([!!c, tag + m]);
  const strip = W.replace(/<!--[\s\S]*?-->/g, '');
  const outRow = (strip.match(/<view class="field nou wide f-owner"[^>]*mode === 'out'[^>]*>[\s\S]*?<\/view>\s*<\/view>/) || [''])[0];
  t(!/f-owner/.test(strip) && !/ownerPick/.test(strip) && !/ownerPick/.test(J) && /ownerIdx: this\._bookOwnerIdx\(owners\)/.test(J), 'A1 问1300-12：出库「单位」行已撤（页内无单位分段、无 ownerPick），单位只取看板当前账');
  t(/_followBook\(\)/.test(J) && /curbook\.js'\)\.get\(\)/.test(J), 'A2 看板换账后回到本页，单位跟着换（_followBook）');
  t(!/us-one/.test(outRow) && !/\{\{outUnitName\}\}/.test(strip) && !/outUnitName/.test(J), 'A3 不再有「固定文字」写法（us-one／outUnitName 在出库行与页面逻辑里都没有）');
  t(!/us-lb/.test(strip), 'A4 页内不再画单位标签行');
  t(/const outPlan = IU\.unitPlan\(owners\.filter\(x => !\(x && x\.ext\)\)\)/.test(J) && /outMode: outPlan\.mode/.test(J), 'A5 出库项取内部单位（外部寄存方不进出库分段），形态同入库 unitPlan（2／文字／3）');
  t(/cfUnit: d\.mode === 'out' && d\.outMode !== 'seg' && d\.outMode !== 'text' \? BU\.outUnit\(''\)\.name : \(o \? IU\.unitLabel\(o\)/.test(J), 'A6 确认半屏「出库单位」取所选单位，没有分段时才回贸易分公司');
  t(/d\.ownerIdx = 0/.test((J.match(/setMode\(e\) \{[\s\S]*?this\.setData\(d,/) || [''])[0]), 'A7 入／出换方向，单位选择回第一项（不把入库选的外部寄存方带进出库）');
  const cf = (W.match(/<sheet[^>]*show="\{\{cfOpen\}\}"[^>]*>/) || [''])[0];
  t(cf && !/hide-close/.test(cf), 'A8 确认半屏宿主不传 hide-close（d6400 全站规矩）');
  t(/title="\{\{cfKind === 'out' \? '确认出库' : '确认入库'\}\}"/.test(cf) && /neutral="\{\{true\}\}"/.test(cf) && /has-foot="\{\{false\}\}"/.test(cf), 'A9 半屏中性玻璃、标题随入出库、无底栏（照图 5～7）');
  // 问1089-14：提交请求体带所选单位（出库 seg／text 态带 owners[ownerIdx].name，自营 ''；none 态不带）
  const PAY = "stockOwner: (d.mode === 'in' || (d.mode === 'out' && (d.outMode === 'seg' || d.outMode === 'text'))) ? (d.owners[d.ownerIdx] && d.owners[d.ownerIdx].name ? d.owners[d.ownerIdx].name : '') : undefined,";
  t(J.indexOf(PAY) > 0, 'A10 出库提交体：outMode 为 seg／text 带所选单位名（自营 ""），其余（none）与直发不带');
  t(!/stockOwner: d\.mode === 'in' &&/.test(J), 'A11 不再是「只入库才带 stockOwner」的旧写法');
  return r;
}
const W0 = rd('pages/add/index.wxml'), J0 = rd('pages/add/index.js');
check(W0, J0, '').forEach(x => ok(x[0], x[1]));
// 两份生成物与真本同款
ok(rd('pages/add-tool/index.wxml').indexOf('<unitseg') < 0 && rd('pages/add-tool/logic.js').indexOf('_bookOwnerIdx') > 0 && !/hide-close/.test((rd('pages/add-tool/index.wxml').match(/<sheet[^>]*show="\{\{cfOpen\}\}"[^>]*>/) || [''])[0]), 'B1 add-tool 生成物同款（无单位分段、跟看板当前账、半屏无 hide-close）');
ok(rd('pages/add-tool/logic.js').indexOf("(d.mode === 'out' && (d.outMode === 'seg' || d.outMode === 'text'))) ? (d.owners[d.ownerIdx]") > 0, 'B2 add-tool/logic.js 同款：出库带所选单位');
// 请求体行为：把 add/index.js 里 stockOwner 表达式抠出来真算（选集采 → 带集采；自营 → ""；none → 不带；入库不变）
{
  const ex = (J0.match(/stockOwner: (\(d\.mode === 'in'[^\n]*?undefined),/) || [])[1];
  const f = ex ? new Function('d', 'return ' + ex) : () => 'NOEXPR';
  const owners = [{ name: '' }, { name: '物资贸易总部' }, { name: '集采分公司' }];
  const mk = (mode, outMode, i) => ({ mode: mode, outMode: outMode, owners: owners, ownerIdx: i });
  ok(f(mk('out', 'seg', 2)) === '集采分公司', 'D1 出库分段选集采：请求体 stockOwner＝集采分公司');
  ok(f(mk('out', 'seg', 1)) === '物资贸易总部', 'D2 出库分段选本部：请求体带物资贸易总部');
  ok(f(mk('out', 'seg', 0)) === '', 'D3 出库选自营：传空串（不是 undefined、不是「贸易分公司」）');
  ok(f(mk('out', 'text', 0)) === '', 'D4 出库文字态（单项）：带该单项名（自营为空串）');
  ok(f(mk('out', 'none', 2)) === undefined && f(mk('direct', 'seg', 2)) === undefined, 'D5 none 态与直发：不带');
  ok(f(mk('in', 'none', 2)) === '集采分公司' && f({ mode: 'in', owners: [], ownerIdx: 0 }) === '', 'D6 入库照旧（带所选、无名单传空串）');
  // 越界由服务端拒：见 d7392（同批演练）
  ok(fs.existsSync(path.join(__dirname, 'd7392_q1089_14_out_owner_srv.js')), 'D7 服务端越界拒由 d7392 行为级演练把关');
}
// 形态：图 5 贸易线 2 项、图 6 集采文字、图 7 运维 3 项
const O = (name, kind, ext) => Object.assign({ name: name, kind: kind }, ext ? { ext: true } : {});
const pl = l => IU.unitPlan(l.filter(x => !x.ext));
const p5 = pl([O('', 'self'), O('物资贸易总部', 'internal')]);
ok(p5.mode === 'seg' && p5.items.map(x => x.label).join('|') === '贸易分公司|物贸本部', 'C1 图 5 贸易线：分段两项「贸易分公司｜物贸本部」');
const p6 = pl([O('集采分公司', 'internal')]);
ok(p6.mode === 'text' && p6.items.length === 1 && p6.items[0].label === '集采分公司', 'C2 图 6 集采人员：只显示文字「集采分公司」');
const p7 = pl([O('', 'self'), O('物资贸易总部', 'internal'), O('集采分公司', 'internal')]);
ok(p7.mode === 'seg' && p7.items.map(x => x.label).join('|') === '贸易分公司|物贸本部|集采分公司', 'C3 图 7 运维：分段三项「贸易分公司｜物贸本部｜集采分公司」');
const p8 = pl([O('', 'self'), O('物资贸易总部', 'internal'), O('某外部', 'ext', true)]);
ok(p8.mode === 'seg' && p8.items.length === 2, 'C4 名单里的外部寄存方不进出库分段');
ok(pl([O('', 'self')]).mode === 'none', 'C5 只有自营一项：不画行');
// 反证
const mut = [
  ['恢复页内单位分段（ownerPick）', W0.replace('<view class="field nou f-party', '<view class="field nou wide f-owner" wx:if="{{mode === \'out\'}}"><unitseg items="{{outItems}}" bind:pick="ownerPick" /></view><view class="field nou f-party'), J0],
  ['不再跟看板当前账', W0, J0.replace('this._bookOwnerIdx(owners)', '0')],
  ['半屏又带 hide-close', W0.replace('has-foot="{{false}}" bind:close="cfBack"', 'has-foot="{{false}}" hide-close="{{true}}" bind:close="cfBack"'), J0],
  ['确认半屏写死自营', W0, J0.replace("d.mode === 'out' && d.outMode !== 'seg' && d.outMode !== 'text' ? BU.outUnit('').name", "d.mode === 'out' ? BU.outUnit('').name")],
  ['外部寄存方混进出库分段', W0, J0.replace('IU.unitPlan(owners.filter(x => !(x && x.ext)))', 'IU.unitPlan(owners)')],
  ['出库不带所选单位（改回只入库带）', W0, J0.replace(/stockOwner: \(d\.mode === 'in' \|\| \(d\.mode === 'out' && \(d\.outMode === 'seg' \|\| d\.outMode === 'text'\)\)\) \? \(d\.owners/, "stockOwner: (d.mode === 'in') ? (d.owners")],
  ['none 态也带（丢 outMode 条件）', W0, J0.replace("(d.mode === 'out' && (d.outMode === 'seg' || d.outMode === 'text'))", "(d.mode === 'out')")],
  ['换方向不复位', W0, J0.replace("d.ownerIdx = 0; }", "}")]
];
mut.forEach(m => { const rs = check(m[1], m[2], '').filter(x => !x[0]).length; ok(rs > 0, '反证：' + m[0] + ' → 红 ' + rs + ' 处'); });
console.log(bad ? '\n❌ d7391 有 ' + bad + ' 处不对' : '\n✅ d7391 全部通过（' + n + ' 项）');
process.exitCode = bad ? 1 : 0;
