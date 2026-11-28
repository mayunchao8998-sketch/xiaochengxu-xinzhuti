// d467 · 2026-10-02 代码：tools/gen_lists.py code() 认正则字面量（审核报：/https?:\/\// 把后半行当注释截掉、/[\/:*?"<>|]/ 里的引号把引号状态弄乱）。
// 判据：「/」前一个有效字符是 ( , = : ! & | ? { } ; [ 、运算符（含 =>，后缀 ++/-- 除外）或行首，或前面是 return 这类关键字 → 正则；体内认 \x 和 […]。
// 每种形态一条正例；除号、字符串里的 //、行内块注释三条不许误判。
// 反证（临时副本改坏 code()，子进程重跑）：M1 去掉正则分支 → r1～r5 红；M2 不认字符类 → r5 红；M3 一律当正则 → v1～v3 红；M4 不认 => → r3 红。
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const ROOT = path.resolve(__dirname, '..');
const CHILD = process.env.D467_CHILD === '1';
const GL = process.env.D467_GL || path.join(ROOT, 'tools/gen_lists.py');
let bad = 0; const R = {};
const ok = (id, c, m) => { R[id] = !!c; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

const CASES = [
  ['r1', "const r = x.replace(/^\\//, '');   // 去掉开头斜杠", "const r = x.replace(/^\\//, '');", '( 后的正则 /^\\//'],
  ['r2', "if (!/^cloud:\\/\\//.test(photo)) return fail('x');   // 只认云存储", "if (!/^cloud:\\/\\//.test(photo)) return fail('x');", '! 后的正则 /^cloud:\\/\\//'],
  ['r3', "const ps = a.filter(p => /^cloud:\\/\\//.test(String(p)));   // 箭头", "const ps = a.filter(p => /^cloud:\\/\\//.test(String(p)));", '=> 后的正则'],
  ['r4', "const s = k.replace(/[\\/\\\\:*?\"<>|]/g, '_');   // 文件名去非法字符", "const s = k.replace(/[\\/\\\\:*?\"<>|]/g, '_');", '字符类里带引号 /[\\/\\\\:*?"<>|]/'],
  ['r5', "if (/[/\"]+$/.test(s)) s = s.slice(0, -1);   // 字符类里裸斜杠带引号", "if (/[/\"]+$/.test(s)) s = s.slice(0, -1);", '字符类里裸斜杠带引号 /[/"]+$/'],
  ['r6', "  return /^https?:\\/\\//.test(u);   // return 后", "  return /^https?:\\/\\//.test(u);", 'return 后的正则'],
  ['v1', "const avg = total / n;   // 除号", "const avg = total / n;", '标识符后的「/」是除号'],
  ['v2', "const w = (a + b) / 2;   // 括号后除号", "const w = (a + b) / 2;", ') 后的「/」是除号'],
  ['v3', "i++ / 2;   // 后缀自增后除号", "i++ / 2;", '后缀 ++ 后的「/」是除号'],
  ['v4', "const u = 'https://x.com/a';   // 字符串里的 //", "const u = 'https://x.com/a';", "字符串里的 // 不截"],
  ['v5', "a = b /* 行内 // 块注释 */ + c;   // 尾注", "a = b /* 行内 // 块注释 */ + c;", '行内块注释里的 // 不截、尾注照截']
];

function run(gl) {
  const py = 'import importlib.util, json, sys\n'
    + 'sp = importlib.util.spec_from_file_location("gl", sys.argv[1]); m = importlib.util.module_from_spec(sp); sp.loader.exec_module(m)\n'
    + 'print(json.dumps([m.code(s) for s in json.loads(sys.stdin.read())], ensure_ascii=False))\n';
  const r = cp.spawnSync('python3', ['-c', py, gl], { input: JSON.stringify(CASES.map(c => c[1])), encoding: 'utf8' });
  if (r.status !== 0) throw new Error('python3 失败：' + (r.stderr || '').trim().split('\n').slice(-1)[0]);
  return JSON.parse(r.stdout);
}

function main() {
  const out = run(GL);
  CASES.forEach(([id, src, want, m], k) => ok(id, out[k] === want, m + (out[k] === want ? '' : '：得到「' + out[k] + '」')));
}

const rep = (a, b) => s => { if (s.indexOf(a) < 0) throw new Error('没找到：' + a.slice(0, 50)); return s.replace(a, b); };
const MUTS = {
  M1: { want: ['r1', 'r2', 'r3', 'r4', 'r5', 'r6'], f: rep("        elif c == '/':\n", "        elif False:\n") },
  M2: { want: ['r5'], f: rep("                    if d == '[': cls = True\n", "                    if False: cls = True\n") },
  M3: { want: ['v1', 'v2', 'v3'], f: rep("            if not pre or (pre[-1] in RX_PREV and not pre.endswith(('++', '--'))) or RX_WORD.search(pre):", '            if True:') },
  M4: { want: ['r3'], f: rep("RX_PREV = '(,=:!&|?{};[<>+-*%~^'", "RX_PREV = '(,=:!&|?{};[<+-*%~^'") }
};
function mutate(k) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd467-'));
  let found = 1, src = fs.readFileSync(GL, 'utf8');
  try { src = MUTS[k].f(src); } catch (e) { found = 0; }
  fs.writeFileSync(path.join(tmp, 'gen_lists.py'), src);
  const r = found ? cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D467_CHILD: '1', D467_GL: path.join(tmp, 'gen_lists.py') }), encoding: 'utf8' }) : { stdout: '' };
  fs.rmSync(tmp, { recursive: true, force: true });
  const out = r.stdout || '';
  return { found, red: MUTS[k].want.filter(id => out.indexOf('RESULT ' + id + '=0') >= 0), tail: (out + (r.stderr || '')).trim().split('\n').slice(-2).join(' | ') };
}

console.log('\n【d467】gen_lists code() 认正则字面量，不把正则里的 // 当注释、不让字符类里的引号乱了状态');
try { main(); } catch (e) { console.error(e); bad++; }
if (CHILD) { Object.keys(R).forEach(k => console.log('RESULT ' + k + '=' + (R[k] ? 1 : 0))); process.exit(0); }
console.log('\n══ 反证：改坏后目标项必须报红 ══');
Object.keys(MUTS).forEach(k => {
  const x = mutate(k);
  ok('m' + k, x.found && x.red.length === MUTS[k].want.length, k + (x.found ? '' : '（没找到要改的行）') + ' 报红 ' + x.red.length + '/' + MUTS[k].want.length + '（' + MUTS[k].want.join('、') + '）' + (x.red.length === MUTS[k].want.length ? '' : ' 子进程末行：' + x.tail));
});
console.log(bad ? `\n❌ d467 有 ${bad} 处不对` : '\n✅ d467 全部通过');
process.exit(bad ? 1 : 0);
