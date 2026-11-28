'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
// -*- coding: utf-8 -*-
// d7322 · 问1004-124（B11「我的客户这个月提了多少货」没调 getMySales）：分诊＝选错工具层，两条工具描述互相抢「提货量」。
//   修法只动工具描述：getMySales 写明「名下全部客户的销售、提货」；getCustOverview 收窄成「点名某客户」才用。不写特判、不动守则、不动判分。
//   本演练只核描述边界与长度不增（真模型落点由审核单题重考）。反证 MUT_BACK=1：用改前措辞 → 必红。
const fs = require('fs'), path = require('path');
const MUT = process.env.MUT_BACK === '1';
let src = fs.readFileSync(path.join(__dirname, '../cloudfunctions/ai/assistant.js'), 'utf8');
if (MUT) src = src.replace('客户全貌：某客户本月提货', '客户全貌：问某客户提货量一律先用本工具；某客户本月提货').replace('我名下各客户的提货和排行', '我名下的销售和客户排行');
const desc = k => { const m = src.match(new RegExp("  " + k + ": *\\{ intent: '[a-zA-Z]*', description: '([^']*)'")); return m ? m[1] : ''; };
let total = 0, bad = 0;
const ok = (c, m) => { total++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const ms = desc('getMySales'), co = desc('getCustOverview');
ok(/我名下各客户的提货/.test(ms), 'getMySales 写明「我名下各客户的提货」（现行描述）');
ok(/某客户/.test(co) && !/一律先用/.test(co) && !/问某客户提货量一律/.test(co), 'getCustOverview 收窄成「某客户」才用，不再一律抢提货量（不含「一律先用」）');
// 问1305-136 重钉：问197 第4轮 v3 分诊（a6a68ec32）给 getCustOverview 点名拿货量，描述长到 101；上限钉在现长，再长即红
ok(ms.length <= 90 && co.length <= 101, '两条描述字数（字符）不超过现长 90／101（问197 v3 后；原改前 82／49）（' + ms.length + '／' + co.length + '；改前 82／49 上下）');
console.log(bad ? '❌ d7322 有 ' + bad + ' 处不对' : 'd7322 全部通过：' + total + ' 项' + (MUT ? '（反证）' : ''));
process.exit(bad ? 1 : 0);
