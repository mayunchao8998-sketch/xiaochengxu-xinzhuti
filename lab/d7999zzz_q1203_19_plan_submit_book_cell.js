// -*- coding: utf-8 -*-
// 问1203-19（补覆盖之一）：提计划成功落库的那一格——货源归属 stockOwner 由服务端定，落到计划记录；客户走寄存口时前端传的 stockOwner 一概不认；
//   寄存单位须在本人授权范围内，业务经理换账本提计划要过 granted 闸。只钉 actSubmitPlan 原文；反证＝改掉对应句子，断言必红。
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
let bad = 0, total = 0;
const ok = (n, c) => { total++; if (!c) { bad++; console.log('  ❌', n); } else console.log('  ✅', n); };
const src = fs.readFileSync(path.join(root, 'cloudfunctions/api/index.js'), 'utf8');
const i0 = src.indexOf('async function actSubmitPlan(');
if (i0 < 0) throw new Error('锚点不在 actSubmitPlan');
let d = 0, k0 = src.indexOf('{', i0), i1 = k0;
for (let k = k0; k < src.length; k++) { if (src[k] === '{') d++; if (src[k] === '}' && --d === 0) { i1 = k; break; } }
const body = src.slice(i0, i1 + 1);
const P = [
  ['外部寄存客户：货主、对接单位由服务端按绑定认（cx.owner／cx.host）', /stockOwner = cx\.owner; extHost = cx\.host;/],
  ['外部寄存：没绑定直接拒（cx.err）', /if \(cx\.err\) return fail\(cx\.err\);/],
  ['客户和直发不许自带货源', /if \(asCustomer \|\| planMode === 'direct'\) return fail\('货源只能由业务经理在出库计划上选'\);/],
  ['寄存单位须在授权范围内（granted(me, \'submit\')）', /UNIT_RUNTIME\.granted\(me, 'submit'\)\.indexOf\(stockOwner\) < 0/],
  ['贸易业务经理只多放本部一个口子', /me\.role === 'sales' && String\(me\.orgUnit \|\| ''\) === '贸易分公司' && stockOwner === '物资贸易总部'/],
  ['集采、本部客户自动落本单位账', /if \(asCustomer && !stockOwner && !extHost && OU\.isConsignUnit\(me\.orgUnit\)\) stockOwner = String\(me\.orgUnit\);/],
  ['落库记录写 stockOwner', /\n\s*stockOwner: stockOwner,/],
  ['外部货主才写 stockHost', /\.\.\.\(extHost \? \{ stockHost: extHost \} : \{\}\)/],
  ['库存闸按所选货主算（planStockBlockMsg 带 stockOwner）', /planStockBlockMsg\(n\.rows, null, null, stockOwner\)/]
];
P.forEach(([n, re]) => ok(n, re.test(body)));
// 反证：把每条被钉的原文删掉后，对应断言必翻转
P.forEach(([n, re]) => {
  const m = re.exec(body);
  const mutated = m ? body.replace(m[0], '/*撤*/') : body;
  ok('反证 撤掉「' + n + '」后断言翻转红', m !== null && !re.test(mutated));
});
console.log(bad ? '❌ d7999zzz_q1203_19 有 ' + bad + ' 处不对' : '✅ d7999zzz_q1203_19 全过 ' + total + ' 项');
process.exit(bad ? 1 : 0);
