// 问911 退回三：任务中心请求自己按所选账带 book（自营不带）；curbook 跟账名单里不再放 qTaskIndex。
// 反证：撤掉页面带 book（把 withBk 换成原样返回）本演练必红。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
let bad = 0, total = 0;
const ok = (c, m) => { total++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const MUT = process.env.MUT === '1';
let src = fs.readFileSync(path.join(ROOT, 'miniprogram/pages/taskcenter/index.js'), 'utf8');
if (MUT) src = src.replace(/const withBk = .*\n/, 'const withBk = d => d;\n');
const cb = fs.readFileSync(path.join(ROOT, 'miniprogram/utils/curbook.js'), 'utf8');
console.log('\n【d7922】问911 退回三 任务中心自带 book' + (MUT ? '（反证）' : ''));
ok(/const FOLLOW = \{[\s\S]*?\bqTaskIndex: 1/.test(cb), 'curbook.js 的 FOLLOW 含 qTaskIndex（问1300 取代问911：任务中心也跟看板账，别账单号＝0）');
ok(/const NOBOOK_SELF = \{[^}]*\bqTaskIndex: 1/.test(require('fs').readFileSync(require('path').join(__dirname, '..', 'cloudfunctions/api/index.js'), 'utf8')), '服务端 NOBOOK_SELF 含 qTaskIndex（不带 book＝自营）');
const calls = src.split('\n').filter(l => /call\('qTaskIndex'/.test(l));
ok(calls.length === 2 && calls.every(l => /withBk\(/.test(l)), '任务中心两处 qTaskIndex 请求都经 withBk');
const m = src.match(/const withBk = (.*)\n/);
const CURBOOK = require('../miniprogram/utils/curbook.js');
const withBk = eval('(' + m[1].replace(/;\s*$/, '') + ')');
CURBOOK.reset(); ok(JSON.stringify(withBk({ limit: 50 })) === '{"limit":50}', '自营不带 book');
const BK = CURBOOK.UNITS[0]; CURBOOK.set(BK); const r = withBk({ limit: 50 });
ok(r.book === BK && r.limit === 50, '领导切到集采后任务中心请求带 book=' + r.book);
CURBOOK.reset();
console.log(bad ? '\n❌ d7922 有 ' + bad + ' 处不对（共 ' + total + ' 项）' : '\n✅ d7922 全部通过（' + total + ' 项）');
process.exit(bad ? 1 : 0);
