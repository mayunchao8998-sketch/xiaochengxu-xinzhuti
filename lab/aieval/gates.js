// -*- coding: utf-8 -*-
// 问088 L111 L138 L146：评测流程规程，写成可执行的门禁（改动前后拿数据过一遍，不过不收）。
//   changeGate    L111 工具描述改一处，必须对留出集重考：通过数不降，且没有任何一题从过变不过
//   baselineGate  L138 新 AI 功能先做一次调用基线：记过基线（一次调用的通过率），多步方案不得低于基线
//   failGate      L146 新技能先找 20 个失败案例再写：案例编号不重复且不少于 20 个
// 每个门返回 { ok, why }；只会更严，不放宽。
'use strict';
const MIN_FAILS = 20;
// before／after：[{id, pass}]（同一份留出集）
function changeGate(before, after) {
  const b = new Map((before || []).map(x => [x.id, !!x.pass])), a = new Map((after || []).map(x => [x.id, !!x.pass]));
  if (!b.size || !a.size) return { ok: false, why: '没有留出集的前后成绩，不收', flipped: [] };
  const missing = Array.from(b.keys()).filter(id => !a.has(id));
  if (missing.length) return { ok: false, why: '改后少考了题：' + missing.join('、'), flipped: [] };
  const flipped = Array.from(b.keys()).filter(id => b.get(id) && !a.get(id));
  if (flipped.length) return { ok: false, why: '改后有题从过变不过：' + flipped.join('、'), flipped };
  const np = Array.from(a.values()).filter(Boolean).length, op = Array.from(b.values()).filter(Boolean).length;
  if (np < op) return { ok: false, why: '通过数从 ' + op + ' 降到 ' + np, flipped: [] };
  return { ok: true, why: '', flipped: [] };
}
// f：{ baseline: { calls, passRate }, passRate }
function baselineGate(f) {
  const bl = f && f.baseline;
  if (!bl || bl.calls !== 1 || !(typeof bl.passRate === 'number')) return { ok: false, why: '没有一次调用的基线成绩，不立项' };
  if (!(typeof f.passRate === 'number') || f.passRate < bl.passRate) return { ok: false, why: '多步方案通过率 ' + f.passRate + ' 低于一次调用基线 ' + bl.passRate };
  return { ok: true, why: '' };
}
// skill：{ failCases: [编号...] }
function failGate(skill) {
  const ids = Array.from(new Set(((skill && skill.failCases) || []).map(String).filter(Boolean)));
  if (ids.length < MIN_FAILS) return { ok: false, why: '失败案例只有 ' + ids.length + ' 个，少于 ' + MIN_FAILS + ' 个，先找够再写技能' };
  return { ok: true, why: '' };
}
module.exports = { changeGate, baselineGate, failGate, MIN_FAILS };
