'use strict';
// -*- coding: utf-8 -*-
// d7340 · 问1053-02：程序兜底两处（Zd0e3a1 越权判断、Z93361d 漏斗类别）
//   ① deniedRouteFb：首选工具不在名单、但同类别对口工具在名单 → 不判越权；名单里一个对口工具都没有 → 仍拦（不放宽）
//   ② ROUTES 有漏斗类别：问漏斗走 getFunnel，不被出库类接住；没有漏斗工具的岗位仍判看不了
const D = require('./d7300_q1004_wu_common');
D.seedAll();
D.K.L.load('cloudfunctions/ai/index.js', {});
const a = require(D.K.L.ROOT + '/cloudfunctions/ai/assistant.js');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  ❌ ' + m); } };
const q1 = '我手下的计划都卡在哪个环节了';
ok(!a.deniedRouteFb('我的计划到哪一步了', ['getPlanProgress', 'getStock']), '名单有 getPlanProgress（同类对口）→ 不判越权');
ok(!!a.deniedRouteFb('我的计划到哪一步了', ['getStock', 'getSales']), '名单里没有任何计划类对口工具 → 仍拦');
ok(a.deniedRoute('我的计划到哪一步了', ['getPlanProgress']) !== null, '对照：旧判法 deniedRoute 对同一情形仍会判越权（证明新函数是兜底专用、没改旧函数）');
const r = a.routeFor('漏斗现在卡在哪个环节', ['getFunnel', 'getOutbound'], [], { today: '2026-11-13' });
ok(r && r.tool === 'getFunnel', '领导问漏斗 → 路由 getFunnel（实 ' + (r && r.tool) + '）');
const r2 = a.routeFor('今天出了几车', ['getFunnel', 'getOutbound'], [], { today: '2026-11-13' });
ok(r2 && r2.tool === 'getOutbound', '对照：问出几车仍走 getOutbound（实 ' + (r2 && r2.tool) + '）');
ok(!!a.deniedRouteFb('漏斗现在卡在哪个环节', ['getStock', 'getOutbound']), '没有 getFunnel 的岗位问漏斗 → 仍判看不了');
console.log(fail ? 'd7340 未通过：' + fail + ' 项失败，' + pass + ' 项通过' : 'd7340 全部通过：' + pass + ' 项');
process.exit(fail ? 1 : 0);
