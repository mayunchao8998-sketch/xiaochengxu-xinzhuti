// d1335 · P010 结算页文件行图标（Pd 路 10-10）：规格 07 要求取消 !important——旧金棕 .sb-ic 皮肤删掉，.v2 灰图标不再靠 !important 压
const fs = require('fs'); const path = require('path');
const ROOT = process.env.PD_ROOT || path.resolve(__dirname, '..');
const S = fs.readFileSync(path.join(ROOT, 'miniprogram/pages/settle/index.wxss'), 'utf8');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✔ ' : '  ✗ ') + m); if (!c) bad++; };
const rules = S.split('}').filter(r => /\.sb-ic\s*\{/.test(r) || /\.sb-ic\{/.test(r));
ok(!/214,\s*186,\s*142|176,\s*144,\s*102/.test(S), '旧金棕渐变色值不在');
ok(!rules.some(r => /!important/.test(r)), '.sb-ic 任何规则都不带 !important');
ok(/\.v2 \.sb-ic\{[^}]*#8A8D90[^}]*#6E7378/.test(S), '.v2 灰图标仍在');
ok(/\.v2 \.sb-ic\{[^}]*backdrop-filter:none/.test(S), '.v2 图标去 blur');
console.log(bad ? `❌ d1335 ${bad} 项不过` : '✅ d1335 全过'); process.exit(bad ? 1 : 0);
