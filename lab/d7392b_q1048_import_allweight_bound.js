// -*- coding: utf-8 -*-
'use strict';
// d7392b 问1048：导入预览「表内吨数（吨）」数格必须有数——wxml 绑 stat.allWeight、js 用 fx() 补成三位小数串（缺值也出 0.000，不空）、云端 settle 一定回 allWeight。
//   反证：三处各做一次红向变异，必须报红；另外校验 d7392 渲染脚本的示意数据带 allWeight（示意缺数会让数格空白，被误判成代码漏绑）。
const fs = require('fs'), path = require('path');
const R = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
let bad = 0; function ok(c, m) { if (c) console.log('  ✓ ' + m); else { bad++; console.log('  ✗ ' + m); } }
const W = R('miniprogram/pages/import/index.wxml'), J = R('miniprogram/pages/import/index.js'), S = R('cloudfunctions/settle/index.js'), D = R('lab/d7392_q1047_48_render.js');
function chk(w, j, s) {
  return [/表内吨数（吨）<\/text><text class="sall-value">\{\{stat\.allWeight\}\}<\/text>/.test(w), /allWeight:\s*fx\(p\.stat\.allWeight\)/.test(j), /allWeight:\s*Number\(rows\.reduce\(/.test(s)];
}
const nm = ['wxml 数格绑 stat.allWeight', 'js 用 fx() 转三位小数串', '云端 settle 回 allWeight'];
console.log('【一】真文件'); chk(W, J, S).forEach((b, i) => ok(b, nm[i]));
ok(/stat:\s*\{[^}]*allWeight:\s*'9\.538'/.test(D), 'd7392 示意数据带 allWeight');
console.log('【二】变异必须红');
ok(chk(W.replace('{{stat.allWeight}}', '{{stat.weight}}'), J, S)[0] === false, '变异：wxml 改绑别的字段 → 红');
ok(chk(W, J.replace('allWeight: fx(p.stat.allWeight)', 'allWeight: p.stat.allWeight'), S)[1] === false, '变异：js 去掉 fx → 红');
ok(chk(W, J, S.replace('allWeight: Number(rows', 'allW: Number(rows'))[2] === false, '变异：云端不回 allWeight → 红');
console.log(bad ? '✗ 红 ' + bad + ' 项' : '✓ d7392b 全绿'); process.exit(bad ? 1 : 0);
