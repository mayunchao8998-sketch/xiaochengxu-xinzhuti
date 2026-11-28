// -*- coding: utf-8 -*-
// d8240 · 问1167-02／03：程序兜底排表的 viewTable 不得 fail-open。
//   1 正常：岗位裁剪通过，兜底排出明细行（对照，防「全拒」冒充通过）
//   2 secx.trimByRole 抛错：兜底不排任何明细行（旧：原表直排）
//   3 secx.trimByRole 返回非表：同样不排行
// 撤修 D8240_MUT=open（还原 return t）→ 2、3 红。末行「共 N 项，通过 M，失败 K」。
'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const path = require('path'), fs = require('fs');
const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
if (process.env.D8240_MUT === 'open') {
  const rd = fs.readFileSync; let hit = false;
  fs.readFileSync = function (f, ...r) { const t = rd.call(this, f, ...r);
    if (String(f) !== path.join(AI, 'index.js') || typeof t !== 'string') return t;
    const a = "return v && Array.isArray(v.table) ? v.table : []; } catch (eV) { return []; }";
    if (t.indexOf(a) < 0) { console.log('撤修没生效：锚点不在'); process.exit(3); }
    hit = true; return t.replace(a, "return v && Array.isArray(v.table) ? v.table : t; } catch (eV) { return t; }"); };
  process.on('exit', () => { if (!hit) console.log('撤修没生效'); });
}
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const tc = (id, name, a) => ({ id, type: 'function', function: { name, arguments: JSON.stringify(a || {}) } });
const H = require('./aieval/harness.js');
const mk = names => async p => { const m = p.messages; const nt = m.filter(x => x.role === 'tool').length;
  if (!p.tools || !p.tools.length || nt >= names.length) { const e = new Error('超时'); e.code = 'LLM_BUDGET'; throw e; }
  return { text: '', messages: m.concat([{ role: 'assistant', content: '', tool_calls: [tc('x' + nt, names[nt][0], names[nt][1])] }]), usage: { total_tokens: 1 } }; };
const run = async () => String(((await H.runOnce({ id: 'd8240', who: 'o-a', q: '本月经营', history: [], seed: [] }, mk([['getSales', { from: '2026-11-01', to: '2026-11-11' }]]))) || {}).text || '');
const rowsOf = t => t.split('\n').filter(l => /^(日期|项目) /.test(l)).length;
(async () => {
  const secx = require(path.join(AI, 'secx.js')), orig = secx.trimByRole;
  const a = await run();
  ok(rowsOf(a) > 0, '1 对照：正常取数兜底排出明细行 ← ' + rowsOf(a));
  const only = a => a && typeof a === 'object' && Object.keys(a).length === 1; secx.trimByRole = (v, ...r) => { if (only(v)) throw new Error('boom'); return orig(v, ...r); };   // 只对兜底 viewTable 的 { table } 单键入参抛错，送模型的 toolView 照常
  const b = await run();
  ok(rowsOf(b) === 0, '2 裁剪抛错：不排任何明细行 ← ' + rowsOf(b));
  secx.trimByRole = (v, ...r) => (only(v) ? 'not-a-table' : orig(v, ...r));
  const c = await run();
  ok(rowsOf(c) === 0, '3 裁剪返回非表：不排任何明细行 ← ' + rowsOf(c));
  secx.trimByRole = orig;
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K); process.exit(K ? 1 : 0);
})().catch(e => { console.log('出错 ' + (e && e.stack || e)); process.exit(2); });
