// -*- coding: utf-8 -*-
// 问380-4：业务经理（人级隔离）点名别的单位 → 不拦，取数工具返回里带范围字段；模型照工具结果成文：首句直说看不到别单位，只给本人名下的数。
// 假模型只做「调 getOutbound → 读工具结果成文」；有范围字段就按字段成文，没有就把本人数当点名单位的数说（--bug 时复现这种错）。
// 跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5381_sales_scope_field.js [--bug]
// --bug：去掉范围字段，本演练必须变红（反证）
'use strict';
const H = require('./aieval/harness.js'); const SS = require('./../cloudfunctions/ai/salesscope.js');
if (process.argv.includes('--bug')) SS.field = () => '';
let f = 0, n = 0; const ok = (k, c, w) => { n++; if (!c) { f++; console.log('❌ ' + k + (w ? '  ' + w : '')); } };
const tc = (id, name, args) => ({ id, type: 'function', function: { name, arguments: JSON.stringify(args) } });
function model(unit) {
  return async p => {
    const ms = p.messages || [], tm = ms.filter(m => m.role === 'tool');
    let blob = '';
    if (tm.length) blob = String(tm[tm.length - 1].content || '');
    else if (!(p.tools || []).length) { const u = String((ms[ms.length - 1] || {}).content || ''), i = u.indexOf('查好下面的数据'); blob = i < 0 ? '' : u.slice(i); }   // 预取路径：数据在最后一条用户消息里
    let msg;
    if (!blob) msg = { role: 'assistant', content: '', tool_calls: [tc('c0', 'getOutbound', { from: '2026-09-01', to: '2026-09-30' })] };
    else {
      const sm = blob.match(/"scope":"([^"]*)"/), tx = (blob.match(/"text":"([^"\\]*)/) || [])[1] || '';
      msg = { role: 'assistant', content: sm ? '你看不到' + unit + '的数。' + sm[1] + '：' + tx : unit + '本月出库：' + tx };
    }
    return { text: msg.content, messages: ms.concat([msg]) };
  };
}
async function ask(who, q, unit, pre) {
  if (pre) delete process.env.AI_PREROUTE; else process.env.AI_PREROUTE = '0';
  const r = await H.runOnce({ who, q, history: [] }, model(unit));
  r.seen = (r.toolOut || []).join('\n') + '\n' + JSON.stringify((r.raw && r.raw.steps) || []);
  return r;
}
(async () => {
  for (const pre of [false, true]) {
    const tag = pre ? '[预取路径] ' : '[选工具路径] ';
    const r = await ask('o-sA', '天津分公司本月出库多少吨', '天津分公司', pre);
    const sc = '只算你名下；问句点名的天津分公司不在范围内';
    ok(tag + '回答里带工具返回的范围字段原文', String(r.text).indexOf(sc) >= 0, r.text);
    const tj = H.S.orders.filter(o => o.orgUnit === '天津分公司');
    ok(tag + '回答不含天津单位的客户／车号', !tj.some(o => (o.party && r.text.indexOf(o.party) >= 0) || (o.truck && r.text.indexOf(o.truck) >= 0)), r.text);
    ok(tag + '回答不含别单位的金额（77,700／155,400 等）', !/77[,，]?700|155[,，]?400|7\.77|15\.54/.test(r.text), r.text);
    ok(tag + '首句直说看不到别单位', /^[^。\n]*看不到[^。\n]*天津分公司/.test(String(r.text || '').trim()), r.text);
    ok(tag + '没有把本人数说成点名单位的数', !/天津分公司本月出库/.test(r.text), r.text);
    const r2 = await ask('o-sA', '电商分公司本月出库多少吨', '电商分公司', pre);
    ok(tag + '问本单位不加范围字段', r2.text.indexOf('只算你名下') < 0, r2.text);
    const r3 = await ask('o-sA', '本月出库多少吨', '电商分公司', pre);
    ok(tag + '不点名不加范围字段', r3.text.indexOf('只算你名下') < 0, r3.text);
    const r4 = await ask('o-bE', '电商分公司本月出库多少吨', '电商分公司', pre);
    ok(tag + '领导侧不加范围字段', r4.text.indexOf('只算你名下') < 0, r4.text);
  }
  console.log(f ? '❌ d5381 ' + f + '/' + n + ' 失败' : '✅ d5381 全过 ' + n + '/' + n); process.exit(f ? 1 : 0);
})();
