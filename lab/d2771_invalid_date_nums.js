// d2771 · 2026-10-19 审核：口径审核员提的核数漏洞——不成立的日期（13月25日、12-35、10-45、2026-14-03）原来整段换成空格、里面的数不核
// 正例：回答里不成立日期的数没出处要判出；出处里本来就有的区间（12-35 吨）照抄不误报；成立日期照旧按日期核
// 反证：撤掉回答侧或出处侧任一处，必须有断言变红
const fs = require('fs'), path = require('path'), Module = require('module');
require('./d2050_common');
const FILE = path.join(__dirname, '..', 'cloudfunctions/ai/assistant.js');
const SRC = fs.readFileSync(FILE, 'utf8');
function loadWith(src) { const m = new Module(FILE, null); m.filename = FILE; m.paths = Module._nodeModulePaths(path.dirname(FILE)); m._compile(src, FILE); return m.exports; }
const MUTS = {
  ans_skip: ["if (o.mo > 12 || o.d > 31 || (o.y && o.y < 1900)) return String(a[0]).replace(/[-/月年日号]/g, ' '); if (!(o.y ? ev.ymd.has(o.y + '-' + o.mo + '-' + o.d) : ev.md.has(o.mo + '-' + o.d))) bad0.push(", "if (o.mo > 12 || o.d > 31 || (o.y && o.y < 1900)) return ' '; if (!(o.y ? ev.ymd.has(o.y + '-' + o.mo + '-' + o.d) : ev.md.has(o.mo + '-' + o.d))) bad0.push("],
  src_skip: ["return o.mo > 12 || o.d > 31 || (o.y && o.y < 1900) ? String(a[0]).replace(/[-/月年日号]/g, ' ') : ' '; })", "return ' '; })"]
};
const MUT = process.env.D2771_MUT || '';
let src = SRC;
if (MUT) { const m = MUTS[MUT]; if (!m || src.indexOf(m[0]) < 0) { console.log('撤修锚点没找到 ' + MUT); process.exit(3); } src = src.split(m[0]).join(m[1]); }
const A = loadWith(src);
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
console.log('\n【d2771】不成立日期里的数照常核' + (MUT ? '（撤修：' + MUT + '）' : ''));
const S1 = [{ stock: '螺纹钢 20 在库 85.000 吨，均价 3,510.00 元/吨' }];
const S2 = [{ note: '建议每车 12-35 吨' }, { stock: '在库 85.000 吨' }];
const u = (t, s) => A.unverifiedNumbers(t, s, [], {});
const has = (r, xs) => xs.every(x => r.indexOf(x) >= 0);
let r;
r = u('在库 85.000 吨，13月25日到的', S1); ok(has(r, ['13', '25']), 'a1 「13月25日」没出处判出（' + JSON.stringify(r) + '）');
r = u('在库 85.000 吨，12-35 吨区间', S1); ok(has(r, ['12', '35']), 'a2 「12-35」没出处判出（' + JSON.stringify(r) + '）');
r = u('在库 85.000 吨，2026-14-03 入库', S1); ok(has(r, ['14']), 'a3 「2026-14-03」月份 14 判出（' + JSON.stringify(r) + '）');
r = u('在库 85.000 吨', S1); ok(r.length === 0, 'a4 有出处的数不误报（' + JSON.stringify(r) + '）');
r = u('在库 85.000 吨，10-12 入库', S1); ok(r.indexOf('10-12') >= 0, 'a5 成立日期照旧按日期核（' + JSON.stringify(r) + '）');
r = u('每车 12-35 吨', S2); ok(r.length === 0, 'b1 出处里就有的区间照抄不误报（' + JSON.stringify(r) + '）');
r = u('在库 85.000 吨，每车 12-36 吨', S2); ok(r.length === 1 && r[0] === '36', 'b2 区间改了一个数只判那个数（' + JSON.stringify(r) + '）');
if (!MUT) {
  const cp = require('child_process'); let red = 0; const keys = Object.keys(MUTS);
  for (const k of keys) {
    const o = cp.spawnSync(process.execPath, [__filename], { cwd: path.join(__dirname, '..'), env: Object.assign({}, process.env, { D2771_MUT: k }), encoding: 'utf8', timeout: 120000 });
    const isRed = o.status === 1 && /❌/.test(o.stdout || '');
    console.log('  反证 ' + k + '：' + (isRed ? '红' : '没红（' + o.status + '）')); if (isRed) red++;
  }
  ok(red === keys.length, 'z 反证 ' + red + '/' + keys.length + ' 全红');
  console.log(bad ? '❌ d2771 失败 ' + bad : '✅ d2771 正例全过，反证 ' + red + '/' + keys.length + ' 全红');
}
process.exit(bad ? 1 : 0);
