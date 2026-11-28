// -*- coding: utf-8 -*-
// 2026-10-19 问088 L118 L119 L161：夜批（每日批量）的错峰、编号、24 小时未完降级。纯函数，不读库不调模型。
//   L118 错峰匀速：一批十一段文字不再同一瞬间全发给模型，分波发，波间留空隙（runWaves）
//   L119 低峰预生成：日报由 aiDaily 定时器在低峰生成并落库，白天只读（qDaily 本就只读），本文件不新建触发器
//   L161 夜批任务编号 NB-日期-种类；超过 24 小时还没做完的，用程序拼稿补上（不再等模型），标 degraded
//   上线要在 shared/timer_source.js 的 REGISTRY 与 tools/check_triggers.py 登记新触发器；本次没有新增触发器，沿用 ai.aiDaily
'use strict';
const WAVE = 4;            // 每波最多并发几段
const GAP_MS = 150;        // 波间空隙
const STALE_MS = 24 * 3600 * 1000;
const CALL_CAP_MS = 15000;   // 问1305-57：夜批单路模型调用的上限；一路卡住最多占 15 秒，不再吃光全批共用的 48 秒
const cfg = { gapMs: GAP_MS, callCapMs: CALL_CAP_MS };
function jobNo(day, kind) { return 'NB-' + String(day || '').replace(/-/g, '') + '-' + String(kind || 'daily'); }
// thunks：[() => Promise]；返回与原顺序一致的结果数组；一个失败不拖垮别的（调用方的 S 已自行兜底，这里照抛）
async function runWaves(thunks, size, gapMs) {
  // 问1305-57：改工作池——同时最多 n 路在飞，谁先完谁让位；原先「整波等最慢的一路」，一路卡死会拖住同波其余、后面的波全部撞上截止
  const n = size > 0 ? size : WAVE, gap = gapMs === undefined ? cfg.gapMs : gapMs, out = new Array(thunks.length);
  let next = 0;
  const worker = async (w) => {
    if (w > 0 && gap > 0) await new Promise(r => setTimeout(r, gap * w));   // 起跑错开，不同一瞬间全发
    while (next < thunks.length) { const i = next++; out[i] = await thunks[i](); }
  };
  await Promise.all(Array.from({ length: Math.min(n, thunks.length) }, (_, w) => worker(w)));
  return out;
}
// 这条夜批记录算不算「24 小时未完」：没做完（不是 done）且起跑时间已超 24 小时
function isStale(rec, nowMs) {
  if (!rec || rec.status === 'done') return false;
  const t = Number(rec.startedAt);
  return Number.isFinite(t) && t > 0 && nowMs - t > STALE_MS;
}
const f3 = v => (Math.round(Number(v || 0) * 1000) / 1000).toFixed(3);
// 程序拼稿：只用落盘的程序算的数，不调模型。吨 3 位
function stitch(rec) {
  const f = (rec && rec.facts) || {}, t = f['待办'] || {};
  const lines = [];
  const add = (n, label, unit) => { if (Number(n) > 0) lines.push(label + ' ' + n + ' ' + unit); };
  add(t['待审批'], '待审批', '张'); add(t['客户提交待审'], '客户提交待审', '张'); add(t['待开票'], '待开票', '张');
  if (Number(f['异常操作']) > 0) lines.push('异常操作 ' + f['异常操作'] + ' 条');
  if (f['在库吨数'] !== undefined) lines.push('在库 ' + f3(f['在库吨数']) + ' 吨');
  return { digest: lines.slice(0, 3).join('；'), weekInsight: '', monthInsight: '', scenarioNote: '' };
}
module.exports = { cfg, jobNo, runWaves, isStale, stitch, STALE_MS, WAVE, CALL_CAP_MS };
