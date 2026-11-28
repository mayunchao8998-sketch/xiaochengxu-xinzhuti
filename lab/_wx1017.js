// 问1081-43：闻喜库零差异探针对「问1017 出货单位」两笔的精确白名单（只放这两笔的几行，其余照旧零差异）。
// 做法：现状 pages/wxtask 对「比对起点」的逐行差异（+/- 行，-U0），必须与「b1a54d8ea^ → 9361c6ecf」两笔本身的逐行差异完全相同；
// 且目录文件名集合与 b1a54d8ea^ 相同。比对起点若在这两笔之前的 wxtask 本就与 b1a54d8ea^ 逐字相同，则只多这两笔的行；
// 任何别的一行增删（含起点与 b1a54d8ea^ 之间的差异、两笔之后再动的一字）都使两边不等、判红。不是整文件忽略。
const cp = require('child_process'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const PRE = 'b1a54d8ea^', POST = '9361c6ecf', DIR = 'miniprogram/pages/wxtask';
const git = a => cp.execFileSync('git', ['-C', ROOT].concat(a), { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const body = t => t.split('\n').filter(l => /^[+-]/.test(l) && !/^(\+\+\+|---) /.test(l));
const WANT = body(git(['diff', '-U0', PRE, POST, '--', DIR]));
// 现状对 base 的逐行差异（含工作区未提交改动）
function lines(base) { return body(git(['diff', '-U0', base, '--', DIR])); }
function names(ref) { return git(['ls-tree', '-r', '--name-only', ref, '--', DIR]).split('\n').filter(Boolean).sort(); }
function haveNames() { const out = []; (function w(d) { fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).forEach(x => { const r = d + '/' + x.name; if (x.isDirectory()) w(r); else out.push(r); }); })(DIR); return out.sort(); }
// 返回 true＝pages/wxtask 对 base 的差异恰好就是问1017 两笔的那几行
function only1017(base) {
  try {
    if (WANT.length === 0) return false;
    const got = lines(base);
    return JSON.stringify(got) === JSON.stringify(WANT) && JSON.stringify(haveNames()) === JSON.stringify(names(PRE));
  } catch (e) { return false; }
}
// 返回 true＝零差异，或只有问1017 两笔的那几行
function zeroOr1017(base) {
  try { if (git(['diff', '--stat', base, '--', DIR]).trim() === '') return true; } catch (e) { return false; }
  return only1017(base);
}
module.exports = { only1017, zeroOr1017, WANT };
if (require.main === module) { console.log('WANT 行数', WANT.length); WANT.forEach(l => console.log(l.slice(0, 140))); }
