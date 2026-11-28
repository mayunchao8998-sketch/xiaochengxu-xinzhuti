'use strict';
// -*- coding: utf-8 -*-
// d7314 · 问1004 B06／B11 治慢（工具层／对话层通则，不按题特判）
//  B11：业务经理本人把「单位 · 姓名」整串填进 sales，剥单位前缀按本人走；别人的名字、非本人岗位照旧不认，岗位闸不变。
//  B06：成功的空表工具结果带「没有符合条件的记录，别重复调用」；出错／被拒／要重试的结果不带。
const fs = require('fs'), path = require('path');
const SQ = require('../cloudfunctions/ai/staffq.js');
let fail = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) fail++; };
(async () => {
  const L = SQ.build([{ role: 'sales', name: '业务甲', status: 'active', _openid: 'o-a' }, { role: 'sales', name: '业务乙', status: 'active', _openid: 'o-b' }]);
  const env = { staff: async () => L };
  const me = { role: 'sales', name: '业务甲', _openid: 'o-a' };
  for (const sv of ['电商分公司 · 业务甲', '电商分公司·业务甲', '业务甲']) {
    const r = await SQ.apply(me, { sales: sv }, env, []);
    ok(!r.stop && r.ids && r.ids.has('o-a'), '本人「' + sv + '」按本人查');
  }
  const r2 = await SQ.apply(me, { sales: '电商分公司 · 业务乙' }, env, []);
  ok(r2.stop && (r2.stop.notFound || r2.stop.refused), '别人「单位 · 业务乙」不剥前缀、仍不认（' + String(r2.stop && r2.stop.text).slice(0, 20) + '）');
  const r3 = await SQ.apply({ role: 'boss', name: '业务甲', _openid: 'o-x' }, { sales: '电商分公司 · 业务甲' }, env, []);
  ok(r3.stop && r3.stop.notFound, '非业务经理岗不套本人规则');
  const src = fs.readFileSync(path.join(__dirname, '../cloudfunctions/ai/llm.js'), 'utf8');
  ok(/没有符合条件的记录；请直接据此回答/.test(src) && /!result\.retry && !result\.error && !result\.refused && !result\.stop/.test(src), 'llm 空表提示只给成功结果');
  const idx = fs.readFileSync(path.join(__dirname, '../cloudfunctions/ai/index.js'), 'utf8');
  const j = idx.indexOf("data:budget-fallback-empty"), blk = j < 0 ? '' : idx.slice(idx.lastIndexOf('const emptyOuts', j), j + 300);
  ok(j > 0 && /!o\.result\.error && !o\.result\.refused && !o\.result\.retry/.test(blk) && /emptyOuts\.length === outs\.length/.test(blk), '超时收尾：全是成功空结果时用工具原话，有拒绝／报错不走');
  ok(j < idx.indexOf("throw e2;   // ③") && /!outs\.some\(o => o\.denied\)/.test(idx.slice(idx.lastIndexOf('// 问410', j), j)), '空结果兜底在 AIDOWN 前且仍在「无拒绝」闸内');
  const as = fs.readFileSync(path.join(__dirname, '../cloudfunctions/ai/assistant.js'), 'utf8');
  // B11 现行落点：getOutbound 描述不再带「sales 填名字」的引导，选工具由 toolsel.js 目录里 getMySales 词条「问我的客户用它」承担（问1004 选工具词表层）
  const tsel = fs.readFileSync(path.join(__dirname, '../cloudfunctions/ai/toolsel.js'), 'utf8');
  const msLine = (tsel.match(/getMySales: '([^']*)'/) || [])[1] || '', obLine = (tsel.match(/getOutbound: '([^']*)'/) || [])[1] || '';
  ok(/我的客户/.test(msLine) && /getMySales/.test(tsel), 'B11 选工具层：toolsel 目录 getMySales 词条含「我的客户」（实「' + msLine + '」）');
  ok(!/sales|名字/.test(obLine) && !/不要把自己的名字填进 sales/.test(as), 'B11 选工具层：getOutbound 词条不含 sales 填名字的引导');
  ok(/mySales: *\{ roles: \[[^\]]*'sales'/.test(as) && /getMySales: *\{ intent: 'mySales'/.test(as), 'B11 选工具层：getMySales 在业务经理工具表内');
  ok(/STEP_CLOSE_MS = 10000/.test(src) && /Math\.min\(_stepWrite, STEP_CLOSE_MS\)/.test(src) && /STEP_WRITE_MS = 15000/.test(src), '收尾调用单独 10 秒窗口，成文窗口仍 15 秒（问1004 治慢）');
  console.log(fail ? '\nd7314 有失败 ' + fail + ' 项' : '\nd7314 全部通过：12 项');
  process.exit(fail ? 1 : 0);
})();
