// 2026-10-19 问088 L374～L399（E/F 组·问 AI 页输入栏与回答区）：纯函数，页面只做接线，演练直接测这里。
// 不碰网络、不读数据；岗位与档位的显示规则也在这里，页面和演练用同一份。
'use strict';

// ── 岗位显示规则（预览「适用岗位」）：键＝功能，值＝岗位（tier 为额度档，top＝公司领导＋名单内杨晓锋）
// 10-29 用户令：运维全部功能可用，下表除过程视图外各项加 admin
const WHO = {
  remind: ['sales', 'boss', 'admin'],              // L374 提醒回显
  deep: ['@top'],                          // L375 深度查证
  queue: ['sales', 'purchase', 'admin'],            // L377 回答中排队
  chips: ['purchase', 'sales', 'admin'],            // L378 多图序号
  full: ['boss', 'sales', 'admin'],                 // L379 全屏编辑
  mode: ['boss', 'admin'],                          // L380 档位（公司领导、贸易分公司领导）
  proc: ['@top', 'admin'],                 // L394 过程视图
  voice: ['keeper', 'sales', 'admin'],              // L395 语音
  vers: ['boss', 'admin']                         // L399 重答版本
};
function can(feat, role, tier) {
  const w = WHO[feat] || [];
  return w.indexOf(role) >= 0 || (w.indexOf('@top') >= 0 && tier === 'top');
}

// ── L376 弱网重试：次数、间隔定死（2、4、8 秒，共 3 次），不放大后端压力
const RETRY_MAX = 3, RETRY_GAP = [2, 4, 8];
function retryGap(n) { return RETRY_GAP[Math.max(0, Math.min(RETRY_MAX, Number(n) || 1) - 1)]; }
function retryCells(n, sec) { return [{ k: '第几次', v: String(n) }, { k: '共（次）', v: String(RETRY_MAX) }, { k: '倒计时（秒）', v: String(Math.max(0, sec)) }]; }
function retryEnd() { return [{ k: '已重试（次）', v: String(RETRY_MAX) }, { k: '共（次）', v: String(RETRY_MAX) }]; }
// 只有网络类失败才重试：次数用完、功能关闭、服务繁忙这类有明确原因的不重试
function retryable(r) { return !r || (r.ok === false && !r.limit && !r.off && !r.fallback && !(typeof r.msg === 'string' && /[一-龥]/.test(r.msg))); }

// ── L377 回答中排队：最多 3 条；同一句连点只入一次（防重）
const Q_MAX = 3;
let _qid = 0;
function qAdd(list, text) {
  const t = String(text || '').trim(), l = Array.isArray(list) ? list : [];
  if (!t || l.length >= Q_MAX || l.some(x => x.text === t && x.st === 'wait')) return l;
  return l.concat([{ id: 'q' + (++_qid), text: t, st: 'wait' }]);
}
function qTake(list, id) { const x = (list || []).find(y => y.id === id); return x && x.st === 'wait' ? { rest: list.filter(y => y.id !== id), text: x.text } : { rest: list || [], text: '' }; }
function qHead(list) { return (list || []).find(x => x.st === 'wait') || null; }
function qSending(list, id) { return (list || []).map(x => (x.id === id ? Object.assign({}, x, { st: 'send' }) : x)); }
function qDone(list, id) { return (list || []).filter(x => x.id !== id); }

// ── L378 多图序号芯片
function imgChips(n) { const a = []; for (let i = 1; i <= Math.min(9, Number(n) || 0); i++) a.push({ i, t: '图 ' + i }); return a; }
function imgPrefix(chips) { return chips && chips.length > 1 ? '（' + chips.map(c => c.t).join('、') + '）' : ''; }

// ── L380 / L375 档位：自动不指定；快答、多想由领导手选；深度查证＝多想的开关形态
const MODES = [{ k: 'auto', t: '自动', sec: '—', cost: '—' }, { k: 'fast', t: '快答', sec: '3', cost: '1' }, { k: 'deep', t: '多想', sec: '15', cost: '3' }];
function modeOf(k) { return MODES.find(x => x.k === k) || MODES[0]; }
function modeReq(mode, deep) { return mode === 'fast' || mode === 'deep' ? mode : (deep ? 'deep' : ''); }

// ── L389 / L382 回答详略
const DETAILS = ['简洁', '正式', '讲解'];
// 简洁永远可选；正式、讲解多占额度：额度不足（leftCalls 为数字且小于 2）时置灰。只有两类领导和运维看到「额度不足」
function detailOpts(role, leftCalls) {
  const low = typeof leftCalls === 'number' && leftCalls < 2;
  const show = role === 'boss' || role === 'admin';
  return DETAILS.map((t, i) => ({ t, i, off: i > 0 && low, low: i > 0 && low && show }));
}
function detailPick(cur, want, role, leftCalls) { const o = detailOpts(role, leftCalls).find(x => x.t === want); return o && !o.off ? want : cur; }

// ── L394 过程视图：把工具调用按名折叠；每步 时间／次数／模型
function foldSteps(steps) {
  const order = [], m = {};
  (steps || []).forEach(s => {
    if (!s || !s.tool) return;
    if (!m[s.tool]) { m[s.tool] = { tool: s.tool, n: 0, ms: 0, at: s.at || '', model: s.model || '', items: [] }; order.push(s.tool); }
    const g = m[s.tool]; g.n++; g.ms += Number(s.ms) || 0; g.items.push({ at: s.at || '', sec: ((Number(s.ms) || 0) / 1000).toFixed(1), model: s.model || '' });
  });
  return order.map(k => m[k]);
}
function procSum(proc) {
  const p = proc || {};
  return [{ k: '步骤（步）', v: String(p.n || 0) }, { k: '用时（秒）', v: ((Number(p.ms) || 0) / 1000).toFixed(1) }];
}

// ── L395 语音：识别文字先填进输入框、光标在末尾；已有文字时接在后面
function voiceFill(input, text) {
  const t = String(text || '').trim();
  if (!t) return { input: String(input || ''), cursor: String(input || '').length };
  const v = (String(input || '') + t).slice(0, 1000);
  return { input: v, cursor: v.length };
}

// ── L374 提醒回显：数格「周期／时间／事项」
const DAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
function remindCells(r) {
  const x = r || {};
  const days = Array.isArray(x.days) && x.days.length ? x.days : (x.day !== undefined ? [x.day] : []);
  const period = days.length >= 7 ? '每天' : days.length ? days.map(d => DAYS[d % 7]).join('、') : '每天';
  return [{ k: '周期', v: period }, { k: '时间', v: String(x.time || '08:00') }, { k: '事项', v: String(x.what || '') }];
}

// ── L399 重答版本标签
function verLabel(i, n) { return n > 1 ? (i + 1) + '/' + n : ''; }

module.exports = { WHO, can, RETRY_MAX, retryGap, retryCells, retryEnd, retryable, Q_MAX, qAdd, qTake, qHead, qSending, qDone, imgChips, imgPrefix,
  MODES, modeOf, modeReq, DETAILS, detailOpts, detailPick, foldSteps, procSum, voiceFill, remindCells, verLabel, DAYS };
