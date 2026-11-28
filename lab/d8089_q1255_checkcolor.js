// 问1255-02 勾选圈青底青字：作图三查红 1——多选反问卡勾选圈（.pkc.on）与对勾（.pkc.on::after）落在青底上，色值须为 #4A4F4E（问1028），版式不动。
// 钉：两条规则的字色／描边色；反证：把任一处改回 #1F5A5C 须红。
const fs = require('fs'), path = require('path');
const F = path.join(__dirname, '..', 'miniprogram/pages/aiask/index.wxss');
const src = fs.readFileSync(F, 'utf8');
let bad = 0;
const rule = (s, head) => { const i = s.indexOf('\n' + head); if (i < 0) return null; return s.slice(i + 1, s.indexOf('\n', i + 1)); };
function check(s) {
  const a = rule(s, '.pkc.on{'), b = rule(s, '.pkc.on::after{');
  const r = [];
  r.push(!!a && /color:#4A4F4E\b/.test(a) && !/#1f5a5c/i.test(a));
  r.push(!!b && /background:#4A4F4E;-webkit-mask:var\(--zk\)/.test(b) && !/#1f5a5c/i.test(b));   // 候选现状：对勾是 mask 图标，色在 background
  r.push(!!b && /width:24rpx; height:24rpx/.test(b) && /-webkit-mask:var\(--zk\)/.test(b)); // 版式不动
  return r;
}
const ok = (c, m) => { console.log((c ? '✓ ' : '✗ ') + m); if (!c) bad++; };
const r = check(src);
ok(r[0], '① .pkc.on 字色 #4A4F4E（无 #1F5A5C）');
ok(r[1], '② .pkc.on::after 对勾色（mask 的 background）#4A4F4E（无 #1F5A5C）');
ok(r[2], '③ 对勾尺寸与旋转未动');
const m1 = check(src.replace(/(\n\.pkc\.on\{[^\n]*?)color:#4A4F4E/, '$1color:#1F5A5C'));
const m2 = check(src.replace(/(\n\.pkc\.on::after\{[^\n]*?)background:#4A4F4E;-webkit-mask/, '$1background:#1F5A5C;-webkit-mask'));
ok(!m1[0], '④ 反证：字色改回 #1F5A5C 须红');
ok(!m2[1], '⑤ 反证：对勾色改回 #1F5A5C 须红');
console.log(bad ? '✗ ' + bad + ' 项红' : '✓ 全绿');
process.exit(bad ? 1 : 0);
