// -*- coding: utf-8 -*-
// d4884 · 问276-6：问某客户「提了多少」，工具说明要把模型引向 getCustOverview（客户全貌），不是 getCustomer（档案）。
// 判什么：①getCustomer 的说明里不再写「本月提货」（否则两个工具抢同一问）；②getCustomer 说明点名「提货」归 getCustOverview（现行写法：问953-t7 瘦身后「提货、在途计划见 getCustOverview」）；③getCustOverview 说明仍写「提货」，且程序路由 routeFor 把「某客户提了多少／提货量」落到 getCustOverview（原「提货量一律先用本工具」那句话已由问953-t7 挪给路由与选工具词表，d2483 5a/5b 同钉）；④字数不超过 d3230 的上限（120 字）。
// 反证：D4884_MUT=old 把说明还原成改前文字 → ①必红；D4884_MUT=route 撤掉路由里「提了多少」一支 → ③必红。
// 末行「共 N 项，通过 M，失败 K」。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path');
let src = fs.readFileSync(path.join(__dirname, '../cloudfunctions/ai/assistant.js'), 'utf8');
const OLD_DESC = '查某客户档案：近期成交、本月提货、未回款、开票；连在途计划和业务经理一起看用 getCustOverview';
if (process.env.D4884_MUT === 'old') src = src.replace(/(getCustomer:\s*\{[^\n]*?description: ')[^']*'/, (m, h) => h + OLD_DESC + "'");
if (process.env.D4884_MUT === 'route') src = src.replace('re: [/提(了|过)?多少/, ', 're: [');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const d = n => { const m = src.match(new RegExp("\\b" + n + ":\\s*\\{[^\\n]*?description: '([^']*)'")); return m ? m[1] : ''; };
const dc = d('getCustomer'), dov = d('getCustOverview');
ok(dc && !/本月提货/.test(dc), '①getCustomer 说明不含「本月提货」');
ok(/提货/.test(dc) && /getCustOverview/.test(dc), '②getCustomer 说明点名提货归 getCustOverview');
// ③ 说明仍写提货；路由真调：模块用被改过的 src 现编（反证 route 要生效），桩同 d2483 直接 require 现行文件时 src 无改动
let routeTool = null;
{ require('./d2050_common'); const Mod = require('module'); const fn = path.join(__dirname, '../cloudfunctions/ai/assistant.js'); const m = new Mod(fn, module); m.filename = fn; m.paths = Mod._nodeModulePaths(path.dirname(fn)); m._compile(src, fn);
  const qs = ['立昂建材有限公司提了多少', '立昂建材有限公司这个月提了多少货'];
  routeTool = qs.map(q => { const r = m.exports.routeFor(q, ['getCustomer', 'getCustOverview'], [], {}); return r && r.tool; }); }
ok(/提货/.test(dov) && routeTool.every(t => t === 'getCustOverview'), '③getCustOverview 说明写提货，且程序路由把「客户提了多少」落 getCustOverview（实得 ' + routeTool.join('、') + '）');
ok(dc.length <= 120, '④getCustomer 说明不超 120 字（' + dc.length + '）');
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
