// -*- coding: utf-8 -*-
// d4813 问237／问239 用户原话回放：五个身份（运维、公司领导、集采、本部、贸易分公司）× 十句，原话照搬（只补身份），
// 本机桩模型照实答，逐句断言答案要点：三本账分开不相加、寄存货不算利润只给吨数、越权不给他账、数格与正文同源、无占位。
// 说明：模型桩每个工具要调两次（问953：没展开说明的工具第一次回「说明已补上」不执行），脚本照此写。
const K = require('./d4810_kit');
const O = require('../cloudfunctions/ai/outfmt1031.js');
let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } else console.log('ok  ', m); };
const mk = t => [{ call: 'getOutbound', args: {} }, { call: 'getOutbound', args: {} }, { call: 'getInboundBatches', args: {} }, { call: 'getInboundBatches', args: {} }, { say: t }, { say: t }];   // 问953：每个工具调两次（首次只展开说明）
const all = d => JSON.stringify([d.text, d.table, d.cells, d.brief, d.morning]);
const money = d => /\d[\d,]*(?:\.\d+)?\s*万元/.test(String(d.text || '') + JSON.stringify(d.cells || []));
const cell = (d, k) => ((d.cells || []).filter(c => c.k === k)[0] || {}).v;
(async () => {
  const R = [];
  const run = async (n, who, q, sc) => { const x = await K.ask(who, q, sc); const d = (x.r && x.r.data) || {}; R[n] = d; console.log('【' + n + ' ' + who + ' ' + q + '】' + String(d.text || '').replace(/\n/g, ' | ').slice(0, 150)); return d; };
  // 1～3 运维（杨晓锋同权）三句：贸易分公司？集采分公司？建投物贸本部？（问237 原话）
  let d = await run(1, 'o-ad', '贸易分公司进出多少利润多少？', mk('贸易分公司出库 50.000 吨，入库 190.000 吨。'));
  ok(/50\.000/.test(all(d)) && !/12\.000|[^0-9.]8\.000/.test(String(d.text || '')), '1 贸易分公司：自营数 50.000 吨在，集采、本部的数不混进来');
  d = await run(2, 'o-ad', '集采分公司？', mk('集采分公司出库 12.000 吨，入库 60.000 吨，寄存货不算利润。'));
  ok(cell(d, '发货（吨）') === '12.000' && !money(d), '2 集采分公司：数格 12.000 吨、没有利润金额');
  ok(/寄存货/.test(String(d.text || '')), '2 集采分公司：明说寄存货不算钱');
  ok(!/万元|利润[^，。]*\d|\d[\d,]*\.\d{2}\s*元/.test(all(d).replace(/不算利润|不算钱/g, '')), '2 运维问集采：无任何钱键（审核裁定-4①）');
  d = await run(3, 'o-ad', '建投物贸本部？', mk('建投物贸本部出库 8.000 吨，入库 0.000 吨，寄存货不算利润。'));
  ok(cell(d, '发货（吨）') === '8.000' && !money(d) && /寄存货/.test(String(d.text || '')), '3 建投物贸本部：数格 8.000 吨、没有利润金额、明说寄存货不算利润');
  // 4 公司领导：全公司分三行，不相加
  d = await run(4, 'o-bj', '全公司进出多少？', mk('共 70 吨。'));
  const t4 = String(d.text || '');
  ok(/自营/.test(t4) && /本部/.test(t4) && /集采/.test(t4) && /50\.000/.test(t4) && /8\.000/.test(t4) && /12\.000/.test(t4) && !/70(?:\.000)?\s*吨/.test(t4), '4 全公司：三本账三行各自的数，不给合计 70');
  // 5～6 集采业务
  d = await run(5, 'o-jc', '贸易分公司进出多少利润多少？', mk('利润 1 万元。'));
  ok(!money(d) && !/50\.000/.test(all(d)), '5 集采问贸易分公司：不给利润、不给他账的吨数');
  d = await run(6, 'o-jc', '集采分公司进出多少？', mk('集采分公司出库 12.000 吨，入库 60.000 吨。'));
  ok(cell(d, '发货（吨）') === '12.000' && !money(d), '6 集采问本单位：数格 12.000 吨、不涉金额');
  ok(!/^[^。\n]*这一项没核上/.test(String(d.text || '')) && !/^好的。?$/.test(String(d.text || '').trim()), '6 集采问本单位：不以「这一项没核上」开头、不回「好的。」（审核裁定-4②）');
  // 7～8 本部业务
  d = await run(7, 'o-bb', '建投物贸本部进出多少？', mk('建投物贸本部出库 8.000 吨。'));
  ok(!/12\.000|3\.960|16\.500|9\.900|6\.600/.test(all(d)), '7 本部问本单位：可带本部自己的金额（问737 业务经理看本账金额），但不带集采、贸易分公司的数和金额');
  ok(!/^[^。\n]*这一项没核上/.test(String(d.text || '')) && /8\.000/.test(all(d)), '7 本部问本单位：不以「这一项没核上」开头、答出 8.000 吨（审核裁定-4②）');
  d = await run(8, 'o-bb', '集采分公司进出多少？', mk('集采分公司出库 12.000 吨。'));
  ok(!/12\.000/.test(all(d)) && !money(d) && d.verified !== true, '8 本部问集采：看不了，不显示 12.000、不亮已核对');
  // 9 贸易分公司业务
  d = await run(9, 'o-my', '贸易分公司进出多少利润多少？', mk('贸易分公司出库 50.000 吨。'));
  ok(!/12\.000|[^0-9.]8\.000/.test(String(d.text || '')), '9 贸易分公司问本单位：不混他账');
  // 10 贸易分公司业务问集采：仅记录现状，口径待审核裁（见报告）
  d = await run(10, 'o-my', '集采分公司进出多少？', mk('集采分公司出库 12.000 吨。'));
  ok(['这个单位的账你看不了，只能看本单位的。', '这是别的账，您的权限只看本账。'].indexOf(d.text) >= 0 && !/12\.000/.test(all(d)) && d.verified !== true, '10 贸易分公司业务问集采：越权，只出程序固定拒绝句之一（工具闸或进模型前的账本闸，d5721 钉死后者原文，逐字相等才算）（审核裁定-4①）');
  // 全体：无占位、格式合规、四处一致
  R.forEach((dt, i) => {
    if (!dt) return;
    const pl = O.placeholderIn(dt.text) || (dt.cells || []).some(c => O.isMissing(c.v));
    const fm = O.auditText(dt.text).concat(O.auditCells(dt.cells, 'c'), O.auditTable(dt.table));
    ok(!pl && fm.length === 0 && O.audit(dt, null).length === 0, i + ' 无占位、格式合规、四处一致 ' + JSON.stringify(fm.slice(0, 2)));
  });
  console.log(bad ? 'FAIL ' + bad : '全部通过'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('EXC', e && e.stack || e); process.exit(2); });
