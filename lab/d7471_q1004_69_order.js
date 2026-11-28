// -*- coding: utf-8 -*-
'use strict';
// d7471 问1004-69 退回：领导审批页数格顺序＝预览：单据申请｜注册申请｜需用计划（集采）｜需用计划（本部）｜集采待批金额｜本部待批金额｜亏损（集采）｜亏损（本部）。只许加严。
const path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram');
const TC = require(path.join(MP, 'utils/todaycard.js')), BU = require(path.join(MP, 'utils/bookunits.js'));
let comp; global.Component = o => { comp = o; };
require(path.join(MP, 'components/todaycard/index.js'));
let bad = 0;
function ok(c, m) { if (c) console.log('  ✓ ' + m); else { bad++; console.log('  ✗ ' + m); } }
function order(mine) {
  const cells = TC.cellsOf('planapprove', mine); let data = {};
  comp.methods.build.call({ setData: d => { data = d; } }, cells);
  return data.cs.map(x => x.main + (x.unit ? '（' + x.unit + '）' : ''));
}
const T = (label, n, book, amtFen) => ({ label, n, book, amtFen, go: 'x' });
const full = [T('亏损单等我放行', 1, BU.CS), T('亏损单等我放行', 2, BU.HQ), T('需用计划等我审批', 3, BU.CS, 5000000), T('需用计划等我审批', 4, BU.HQ, 6000000), T('有人注册等我通过', 5), T('改单申请等我审批', 6)];
const want = ['单据申请', '注册申请', '需用计划（集采）', '需用计划（本部）', '集采待批金额', '本部待批金额', '亏损待放行（集采）', '亏损待放行（本部）'];
let got = order(full);
ok(JSON.stringify(got) === JSON.stringify(want), '八格顺序＝预览：' + got.join('｜'));
// 反证：把顺序倒过来给（mine 乱序）也必须排成预览顺序
got = order([full[5], full[4], full[0], full[1], full[2], full[3]]); ok(JSON.stringify(got) === JSON.stringify(want), '反证：mine 各类乱序输入（同类内账本顺序不变），顺序仍＝预览');
// 反证：需用计划和金额不许排在单据、注册前面
const ip = got.indexOf('需用计划（集采）'), ia = got.indexOf('集采待批金额'), id = got.indexOf('单据申请'), ir = got.indexOf('注册申请'), il = got.indexOf('亏损待放行（集采）');
ok(id < ip && ir < ip && ip < ia && ia < il, '反证：单据、注册在需用计划之前；金额紧跟计划、在亏损之前');
got = order([T('需用计划等我审批', 3, BU.CS, 5000000), T('亏损单等我放行', 1, BU.CS)]);
ok(got.join('｜') === '需用计划（集采）｜集采待批金额｜亏损待放行（集采）', '只有部分格时相对顺序不变：' + got.join('｜'));
console.log(bad ? '✗ 共 ' + bad + ' 条' : '✅ 全部通过');
process.exit(bad ? 1 : 0);
