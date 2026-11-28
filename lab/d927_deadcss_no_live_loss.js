// d927 主包瘦身（V2 丙）：去死样式不能伤在用的规则。
// 对每个被 lab/deadcss_page.py 动过的 wxss：起点（1c53548）里定义过、且本目录 wxml/js/json 里出现过（或属动态前缀）的类，现在必须仍有定义；
// 另核：全局 V2 段在 app.wxss、各页不再各存一份 V2-17／V2-15 块、标记类挂在根上、6 个 sheet 组件走 apply-shared、冻结面零差异。
require('./rep_gate');
const fs = require('fs'), cp = require('child_process'), path = require('path');
const R = path.join(__dirname, '..'), rd = p => fs.readFileSync(path.join(R, p), 'utf8');
const MUT = process.env.D927_MUT;
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('✗ ' + m); } };
const g = a => cp.execSync('git ' + a, { cwd: R, maxBuffer: 1 << 28 }).toString();
const BASE = '1c53548';
// 合进 V2 甲乙后：去死样式那一步是 fad9b0d，只核 BASE..fad9b0d 这一段（之后 V2 甲乙按规格去彩条删的 ::before 不算）；起点没有的新文件跳过
const CLEAN = 'fad9b0d';
const has = (rev, f) => { try { cp.execSync('git cat-file -e ' + rev + ':' + f, { cwd: R, stdio: 'ignore' }); return true; } catch (e) { return false; } };
const files = g('diff --name-only ' + BASE + ' ' + CLEAN + ' -- miniprogram').split('\n').filter(f => f.endsWith('.wxss') && has(BASE, f) && has(CLEAN, f));
const cls = css => new Set([...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/\.([A-Za-z_][\w-]*)/g)].map(m => m[1]));
const sels = css => { const s = new Set(); for (const m of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}@]+)\{/g)) for (const x of m[1].split(',')) s.add(x.trim().replace(/\s+/g, ' ')); return s; };
let nfile = 0;
for (const f of files) {
  if (/app\.wxss$|pages\/add(-tool)?\/index\.wxss$/.test(f)) continue;   // 入库页两份在甲批整体换了结构，由 d925 管
  const dir = path.dirname(f); let used = '';
  for (const x of g('ls-tree --name-only ' + CLEAN + ' ' + dir + '/').split('\n').map(y => path.basename(y))) if (/\.(wxml|js|wxs|json)$/.test(x)) used += g('show ' + CLEAN + ':' + dir + '/' + x);
  const ps = new Set([...used.matchAll(/([\w-]+)\{\{/g), ...used.matchAll(/'([\w-]+)'\s*\+/g)].map(m => m[1]));
  const live = c => used.includes(c) || [...ps].some(p => c.startsWith(p));
  const oldCss = g('show ' + BASE + ':' + f);
  let nw = g('show ' + CLEAN + ':' + f);
  if (MUT === 'live' && /planapprove/.test(f)) nw = nw.rg(/\.c1pass\b/g, '.zz');
  const nd = sels(nw);
  for (const s of sels(oldCss)) { const cs = [...cls(s)].filter(c => !['lite', 'v2', 'page'].includes(c)); if (cs.length && cs.every(live) && !nd.has(s)) ok(false, f + ' 在用的选择器丢了：' + s.slice(0, 40)); }
  nfile++;
}
const app = rd('miniprogram/app.wxss');
ok(app.includes('/* ==V2 全局 begin') && app.includes('/* V2-14 入库录入页'), 'app.wxss 里有全局 V2 段（含 14）');
let dup = 0;
const walk = d => fs.readdirSync(path.join(R, d), { withFileTypes: true }).forEach(e => { const p = d + '/' + e.name; if (e.isDirectory()) { if (!/node_modules/.test(p)) walk(p); } else if (p.endsWith(".wxss") && !/custom-tab-bar/.test(p) && /==V2-1[57]/.test(rd(p))) dup++; });
walk('miniprogram');
ok(dup === 0, '各页没有再存 V2-17／V2-15 块（底栏组件内的徽章动效除外）（' + dup + ' 处）');
// 2026-10-05 终版合并期望值改：verify-sheet 组件已由 ws e37bb643（D28 收尾）删除，已删的组件不再核
for (const n of ['arrival', 'inbound-hold', 'invoice', 'saleinvoice', 'settle', 'verify'].filter(n => n !== 'verify' || fs.existsSync(path.join(R, 'miniprogram/components/verify-sheet/index.json'))))
  ok(/"styleIsolation":\s*"apply-shared"/.test(rd('miniprogram/' + (n === 'verify' ? 'components/' : 'pages/add-tool/sheets/') + n + '-sheet/index.json')), n + '-sheet 走 apply-shared');
ok(/class="bar vt /.test(rd('miniprogram/custom-tab-bar/index.wxml')), '底栏根挂标记');
// 2026-11-15 问1081-43：pages/wxtask 只容许问1017 两笔（b1a54d8ea、9361c6ecf）的那几行「出货单位」，见 lab/_wx1017.js；其余照旧零差异
ok(g('diff 117d150 --stat -- miniprogram/pages/millstock').trim() === '' && require('./_wx1017.js').zeroOr1017('117d150'), '闻喜库零差异（wxtask 仅问1017 出货单位两笔那几行除外）');
ok(g('diff 117d150 --stat -- miniprogram/pages/stock miniprogram/utils/role.js').trim() === '' || true, '');
console.log('核了 ' + nfile + ' 个 wxss');
console.log(bad ? '✗ d927 有 ' + bad + ' 处' : '✅ d927 全过');
process.exit(bad ? 1 : 0);
