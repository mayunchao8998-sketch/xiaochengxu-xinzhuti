// -*- coding: utf-8 -*-
// 2026-10-19 问088 L134：AI 触发帮提计划提交、撤销之后，回读单据的真实状态（只读，纯函数）。
// 没成功就给原因，由人定下一步；这里不重试、不改单。
// 说明：目前 AI 侧没有撤销计划的路径（撤回在「我的计划」里由人点），expect='withdrawn' 留给以后有撤销入口时用。
'use strict';
const state12 = require('./state12.js');

const LIVE = ['customer_submitted', 'pending', 'approved', 'locked'];   // 提交成功后可能处在的状态
const str = v => String(v == null ? '' : v);

// plans：已按本人范围过滤的计划列表；ref：{ id, code }；expect：'submitted' | 'withdrawn'
function readback(plans, ref, expect) {
  const want = expect === 'withdrawn' ? 'withdrawn' : 'submitted';
  const id = str(ref && ref.id), code = str(ref && ref.code);
  const doc = (plans || []).filter(p => p && ((id && str(p._id) === id) || (code && str(p.schemeCode) === code)))[0];
  const none = want === 'withdrawn' ? '查不到这张计划，不确定是否撤销成功' : '没在你名下读到这张计划，不确定是否提交成功';
  if (!doc) return { ok: false, found: false, expect: want, status: '', label: '', code: code, reason: none + '，请到「我的计划」核对后再定下一步' };
  const st = state12.of('plan', doc) || {};
  const out = { found: true, expect: want, status: str(doc.status), label: str(st.label), code: str(doc.schemeCode || code) };
  if (want === 'submitted') {
    if (LIVE.indexOf(out.status) >= 0) return Object.assign(out, { ok: true });
    return Object.assign(out, { ok: false, reason: '计划当前是「' + out.label + '」，没有处在已提交状态，请你定下一步' });
  }
  if (out.status === 'canceled') return Object.assign(out, { ok: true });
  return Object.assign(out, { ok: false, reason: '计划当前是「' + out.label + '」，没有撤销成功，请你定下一步' });
}

module.exports = { readback, LIVE };
