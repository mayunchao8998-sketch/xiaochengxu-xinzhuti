// -*- coding: utf-8 -*-
// d8119 · 问1305-49：单据页用的状态文案与寄存入库通知标题不含「待核」，用「待确认」；五份 state12 镜像一致。
// 反证：把「待核对」塞回任一处，扫描变红。
'use strict';
const fs = require('fs'), path = require('path');
const R = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const F = ['miniprogram/utils/state12.js', 'cloudfunctions/aitrade/runtime/state12.js', 'cloudfunctions/dailyExportMail/state12.js', 'cloudfunctions/ai/state12.js', 'cloudfunctions/api/state12.js'];
const src = F.map(R);
const strip = t => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
src.forEach((t, i) => ok(!/待核/.test(strip(t)) && /改单待确认/.test(t) && /变更待确认/.test(t), F[i] + ' 无「待核」，有「改单待确认」「变更待确认」'));
const body = t => t.replace(/^\/\/ 生成文件，禁止手改[^\n]*\n/, '');   // aitrade/runtime 是脚本生成的副本，首行多一句生成说明
ok(src.every(t => body(t) === body(src[0])), '五份 state12 镜像逐字一致（runtime 副本去掉生成说明首行）');
const API = R('cloudfunctions/api/index.js'), m = API.match(/const UNIT_NOTICE = \{[\s\S]*?\n\};/);
ok(!!m && !/待核/.test(m[0]) && /submitUnitIn: \['us', 'purchase', '待确认', '寄存入库'\]/.test(m[0]) && /resubmitUnitIn: \['us', 'purchase', '待确认', '寄存入库'\]/.test(m[0]), 'UNIT_NOTICE 寄存入库通知标题「待确认」、无「待核」');
ok(/待核/.test(src[0].replace('改单待确认', '改单待核对')) && m && /待核/.test(m[0].replace("'待确认'", "'待核对'")), '反证：塞回「待核对」扫描变红');
console.log(bad ? '\n✗ d8119 有失败 ' + bad : '\n✓ d8119 全部通过'); process.exit(bad ? 1 : 0);
