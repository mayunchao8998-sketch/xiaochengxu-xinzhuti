// -*- coding: utf-8 -*-
// 问372：读云端 ailogs 导出（JSON，离线只读），按角色统计最常问的前 20 个问题，写到 docs/AI常问/日期.md。
// 归并：同一角色下，问到同一工具（或同一程序路由）算同一类问法；没走工具的闲聊类按去掉语气词、标点、时间词后的文本归并。内容用 q368 的 scrub 去敏。
// 每类列：角色、次数、有没有走固定流程（程序路由／快捷问题＝是；模型自己选工具＝否；没调工具＝无）、数对不对（程序核过无未核数＝对）、耗时（均值／p90 毫秒）。
// 用法：node lab/q372_top_by_role.js <ailogs导出.json> [日期YYYY-MM-DD，默认取最新一条的日期；all＝全量] [--out 目录]
'use strict';
const fs = require('fs'), path = require('path');
const { scrub } = require('./q368_unanswered.js');
// 固定路由：回放 assistant.js 的 routeFor（和线上预路由同一份判法）看这句有没有固定流程；加载走演练的假桩，不连云端
let ROUTE = () => null;
try { process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1'; const AS = require('./load').load('cloudfunctions/ai/assistant.js'), AX = AS.exports || AS; ROUTE = (q, day) => AX.routeFor(q, Object.keys(AX.TOOLS), [], { today: day }); } catch (e) { console.error('固定路由回放加载失败，按「未知」处理：' + e.message); ROUTE = () => undefined; }
const tsOf = r => r.at && r.at.$date ? (typeof r.at.$date === 'number' ? r.at.$date : Date.parse(r.at.$date)) : Number(r.at) || 0;
const dayOf = t => new Date(t + 8 * 3600e3).toISOString().slice(0, 10);
const qOf = r => String(((r.calls || [])[0] || {}).prompt || '');
const ROLE = { admin: '运维', boss: '领导', sales: '业务经理', purchase: '物采', keeper: '库管', guest: '客户' };
const norm = q => scrub(q).replace(/[\s，。,.？?！!、：:；;]/g, '').replace(/(吗|呢|啊|吧|呀|嘛|一下|帮我|请问|麻烦|我想问|我要)/g, '').replace(/(今天|今日|昨天|本月|上月|本周|上周|十月份|十月|九月份|九月|近[一二三四五六七八九十\d]+个?[天日月周])/g, '');
const pct = (a, p) => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
// 走固定流程＝这句有固定路由、且实际调用的工具没超出路由那一个、次数不超过 1；有路由但模型绕了多轮＝否（有路由，没走通）；没有路由＝否（无固定路由）
function flowOf(r) {
  if (r.quick) return '是（快捷）';
  const tools = (r.toolArgs || []).map(t => t && t.tool).filter(Boolean);
  if (!tools.length) return '无工具';
  const rt = ROUTE(qOf(r), dayOf(tsOf(r)));
  if (rt === undefined) return '未知';
  if (!rt) return '否（无固定路由）';
  return tools.length <= 1 && tools[0] === rt.tool ? '是（固定路由）' : '否（有路由，未走通）';
}
function keyOf(r) {
  const tools = (r.toolArgs || []).map(t => t && t.tool).filter(Boolean);
  if (r.quick) return '快捷:' + r.quick;
  if (tools.length) return '工具:' + Array.from(new Set(tools)).sort().join('+');
  return '文本:' + norm(qOf(r)).slice(0, 12);
}
function top(rows, n) {
  const by = {};
  rows.forEach(r => {
    const role = r.role || '?', k = role + '|' + keyOf(r);
    const g = by[k] = by[k] || { role, key: keyOf(r), n: 0, ms: [], ok: 0, bad: 0, flow: {}, ex: {} };
    g.n++; if (typeof r.ms === 'number') g.ms.push(r.ms);
    (Array.isArray(r.unverified) && r.unverified.length) || r.ok === false || r.err ? g.bad++ : g.ok++;
    const f = flowOf(r); g.flow[f] = (g.flow[f] || 0) + 1;
    const q = scrub(qOf(r)).replace(/\|/g, '/').replace(/\s+/g, ' ').slice(0, 40); g.ex[q] = (g.ex[q] || 0) + 1;
  });
  const out = {};
  Object.keys(by).forEach(k => { const g = by[k]; (out[g.role] = out[g.role] || []).push(g); });
  Object.keys(out).forEach(role => { out[role].sort((a, b) => b.n - a.n); out[role] = out[role].slice(0, n); });
  return out;
}
function render(day, rows) {
  const t = top(rows, 20), L = ['# AI 常问 ' + day, '', '统计 ' + rows.length + ' 条助手留痕（不含无痕、占位、无问句的系统任务）。已脱敏；同类问法按「同一工具／快捷入口」归并，闲聊类按去掉语气词、时间词后的文本归并。',
    '「走固定流程」：是＝程序路由或快捷入口，否＝模型自己选的工具，无工具＝没查数据。「数对不对」：对＝没有未核数、没报错的占比。不达标的按问197 分诊到对应层，不逐题特判。', ''];
  Object.keys(t).sort((a, b) => ({ admin: 0, boss: 1, sales: 2, purchase: 3 }[a] ?? 9) - ({ admin: 0, boss: 1, sales: 2, purchase: 3 }[b] ?? 9)).forEach(role => {
    L.push('## ' + (ROLE[role] || role) + '（' + role + '）', '', '| 排名 | 常问（代表问法） | 归并键 | 次数 | 走固定流程 | 数对不对 | 耗时均值ms | 耗时p90ms |', '|---|---|---|---|---|---|---|---|');
    t[role].forEach((g, i) => {
      const ex = Object.keys(g.ex).sort((a, b) => g.ex[b] - g.ex[a])[0] || '', ms = g.ms.length ? Math.round(g.ms.reduce((a, b) => a + b, 0) / g.ms.length) : '—';
      const fl = Object.keys(g.flow).sort((a, b) => g.flow[b] - g.flow[a]).map(f => f + ' ' + g.flow[f]).join('，');
      L.push('| ' + (i + 1) + ' | ' + ex + ' | ' + g.key + ' | ' + g.n + ' | ' + fl + ' | ' + g.ok + '/' + g.n + ' | ' + ms + ' | ' + (g.ms.length ? pct(g.ms, 0.9) : '—') + ' |');
    });
    L.push('');
  });
  return L.join('\n') + '\n';
}
if (require.main === module) {
  const f = process.argv[2];
  if (!f) { console.error('用法：node lab/q372_top_by_role.js <ailogs导出.json> [日期|all] [--out 目录]'); process.exit(2); }
  const raw = JSON.parse(fs.readFileSync(f, 'utf8'));
  const all = (raw.data || raw).filter(r => r && r.action === 'assistant' && r.incog !== true && r.pending !== true && qOf(r));
  const oi = process.argv.indexOf('--out'), dir = oi > 0 ? process.argv[oi + 1] : path.join(__dirname, '..', 'docs', 'AI常问');
  const a3 = process.argv[3], dArg = a3 === 'all' ? 'all' : (a3 && /^\d{4}-\d{2}-\d{2}$/.test(a3) ? a3 : dayOf(Math.max.apply(null, all.map(tsOf))));
  const rows = dArg === 'all' ? all : all.filter(r => dayOf(tsOf(r)) === dArg);
  fs.mkdirSync(dir, { recursive: true });
  const p = path.join(dir, (dArg === 'all' ? '全量-' + dayOf(Math.max.apply(null, all.map(tsOf))) : dArg) + '.md');
  fs.writeFileSync(p, render(dArg, rows), 'utf8');
  console.log('写入 ' + p + '，共 ' + rows.length + ' 条');
}
module.exports = { top, render, norm, flowOf, keyOf };
