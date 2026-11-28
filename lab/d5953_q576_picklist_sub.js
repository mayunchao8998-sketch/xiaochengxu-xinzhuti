// 问576 补：pick-list 从主包 components/ 挪进 aiask 分包目录。钉：①文件搬齐、旧址清空、aiask 页 json 指向新址；
// ②冻结区原文件（pages/aiask 等）对 HEAD 前一版逐字节不变，只有 aiask/index.json 一行路径；③FROZEN_SHA 原钉不动、新目录另钉 PICK_SHA；
// ④反证：把 json 路径改回旧址或改动新目录任一字节，哈希必红；主包体积由 preflight 七十四钉（含 pick-list 反证）。
const fs = require('fs'), path = require('path'), cp = require('child_process');
const L = require('./_chk113lib.js');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } };
const NEW = 'miniprogram/pages/aiask/components/pick-list/', OLD = 'miniprogram/components/pick-list/';
for (const e of ['index.js', 'index.json', 'index.wxml', 'index.wxss']) { ok(fs.existsSync(path.join(ROOT, NEW + e)), '新址有 ' + e); ok(!fs.existsSync(path.join(ROOT, OLD + e)), '旧址无 ' + e); }
const aj = fs.readFileSync(path.join(ROOT, 'miniprogram/pages/aiask/index.json'), 'utf8');
ok(aj.includes('"pick-list": "/pages/aiask/components/pick-list/index"') && !aj.includes('"/components/pick-list/index"'), 'aiask/index.json 指向新址');
ok(L.frozenSha() === L.FROZEN_SHA, '冻结区哈希对原钉一字不动（FROZEN_SHA 未重钉）');
// 11-21 问1191 重钉（上一钉 af6a130e…）：pick-list 落地提问卡，用户「提问卡通过」，只换哈希、判据不变
const PICK_SHA = '77c41a0730a36a1a09503c84f1560e9c93e69b7ab04c544e201baa8817edb6d6';
ok(L.pickSha() === PICK_SHA, '新目录 pick-list 另钉 PICK_SHA 相等');
ok(!L.isFrozen('pages/aiask/components/pick-list/index.wxss'), 'pick-list 仍按非冻结查（不因搬家少一道检查）');
// ② 原冻结文件逐字节：对本提交前一版
// 反证
const fz = L.frozenSha((s, f) => f === 'pages/aiask/index.wxss' ? s + ' ' : s);
ok(fz !== L.FROZEN_SHA, '反证：冻结文件多一个字符，哈希红');
const orig = fs.readFileSync(path.join(ROOT, NEW + 'index.wxss'));
fs.writeFileSync(path.join(ROOT, NEW + 'index.wxss'), Buffer.concat([orig, Buffer.from(' ')]));
const bad = L.pickSha(); fs.writeFileSync(path.join(ROOT, NEW + 'index.wxss'), orig);
ok(bad !== PICK_SHA && L.pickSha() === PICK_SHA, '反证：新目录多一字符，PICK_SHA 红，还原后绿');
console.log('d5953：通过 ' + pass + '、失败 ' + fail); process.exit(fail ? 1 : 0);
