// d915 · V2 视觉迁移六页（plan/list/salesplan/myplan/customer/mine）静态检查：
//  A 改前改后 wxml：除 class 外的全部属性（wx:if/wx:for/bind/catch/data-/hidden 等）、class 与正文里的 {{表达式}} 集合一致
//    （只许删 .bglow 那一行的倾斜 style，及 root 的 class 增 v2/lite）
//  B 页面 js 相对基线只许多一行 lite 数据，其它逐行不变
//  C 循环卡类（见 LOOP）的 wxss 规则里不得出现生效的 backdrop-filter
//  D 页面根带 v2 与 lite 降级类；wxss 里有 .lite 降级帧
// 基线：BASE=1c53548（克隆起点）。用法：node lab/d915_v2_pages_static.js [page...]
require('./rep_gate');
const fs = require('fs'), cp = require('child_process'), path = require('path');
const BASE = process.env.D915_BASE || '822971d'; // 合 V2 甲乙后基线改为合 V2 甲乙前的 822971d
const ROOT = process.env.D915_ROOT || path.join(__dirname, '..');
// 2026-10-05 wint 终版合并（用户放行）：非冻结页的 A（属性/表达式集合）、B（js 只多一行 lite）只判本批交付区间 BASE..TIP（V2 六页交付止于 wv4 9639513d），
//   之后别的批次给这些页加的功能不算本批；冻结页 customer 的 A/B/D1/D2 与全部页的 C、D 仍查当前文件。D915_TIP 可换（反证用）
const TIP = process.env.D915_TIP || '9639513d';
const tipf = f => cp.execFileSync('git', ['show', TIP + ':' + f], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 });
const PAGES = {
  salesplan: { loop: ['card'], js: ['index.js'] },
  myplan: { loop: ['mp-card'], js: ['index.js'] },
  plan: { loop: ['vc-card', 'cbrow', 'prow', 'mruc'], js: ['index.js'] },
  list: { loop: ['bl-card', 'bl-row', 'bl-ic', 'lchip'], js: ['index.js'] },
  customer: { loop: ['dp', 'cu-mine', 'srow'], js: ['logic.js'], frozen: true },
  mine: { loop: ['wcard', 'p-flow-row', 'swrow'], js: ['index.js'] }
};
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const git = f => cp.execFileSync('git', ['show', BASE + ':' + f], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 });
function facts(w) {
  w = w.replace(/<!--[\s\S]*?-->/g, '');
  const attrs = [], must = [];
  const tagRe = /<([a-zA-Z][\w-]*)([^>]*?)\/?>/g; let m;
  while ((m = tagRe.exec(w))) {
    const ar = /([\w:.-]+)\s*=\s*"([^"]*)"/g; let a;
    while ((a = ar.exec(m[2]))) {
      if (a[1] === 'class') { (a[2].match(/\{\{[\s\S]*?\}\}/g) || []).forEach(x => must.push('class:' + x.replace(/\s+/g, ' '))); continue; }
      attrs.push(m[1] + ' ' + a[1] + '=' + a[2].replace(/\s+/g, ' '));
    }
    // 无值属性（hidden / catchtouchmove 等）
    const bare = m[2].replace(/([\w:.-]+)\s*=\s*"[^"]*"/g, ' ').match(/[\w:.-]+/g) || [];
    bare.forEach(b => attrs.push(m[1] + ' ' + b));
  }
  w.replace(/<[^>]*>/g, '\u0001').split('\u0001').forEach(t => (t.match(/\{\{[\s\S]*?\}\}/g) || []).forEach(x => must.push('text:' + x.replace(/\s+/g, ' '))));
  return { attrs, must };
}
function diff(a, b) { const c = {}; a.forEach(x => c[x] = (c[x] || 0) + 1); b.forEach(x => c[x] = (c[x] || 0) - 1); const rem = [], add = []; Object.keys(c).forEach(k => { for (let i = 0; i < Math.abs(c[k]); i++) (c[k] > 0 ? rem : add).push(k); }); return { rem, add }; }
const want = process.argv.slice(2).filter(x => PAGES[x]);
for (const p of (want.length ? want : Object.keys(PAGES))) {
  const dir = 'miniprogram/pages/' + p + '/';
  if (!fs.existsSync(path.join(ROOT, dir + 'index.wxml'))) continue;
  console.log('— ' + p);
  // 用户 10-12 令「看板和客户也加渐进模糊」授权的唯一差异：客户页 / pg-spot 的 wxml 各多恰好一行 <fade-blur bar anchor=156 after=120>；先断言恰好一处再剔除，其余仍逐字对基线
  const FMNT = '<fade-blur bar="{{true}}" anchor="156" after="120" />\n', fz = (d, t) => (d === 'miniprogram/pages/customer/' || d === 'miniprogram/components/pg-spot/') ? (t.split(FMNT).length === 2 ? t.replace(FMNT, '') : t + '\u0000挂载不是恰好一处') : t;
  const FZ0 = PAGES[p].frozen, now = FZ0 ? fz(dir, fs.readFileSync(path.join(ROOT, dir + 'index.wxml'), 'utf8')) : tipf(dir + 'index.wxml');
  const nw = process.env.D915_MUT === p ? now.rg(/wx:if="[^"]*"/, '') : now;
  const A = facts(git(dir + 'index.wxml')), B = facts(nw);
  // 登记的预期变化：02 页 switch 色值按规格 #436E4D → #3E5A4A（静态属性值，绑定集合不变）
  if (p === 'plan') { const i = A.attrs.indexOf('switch color=#436E4D'); if (i >= 0) A.attrs[i] = 'switch color=#3E5A4A'; }
  const d1 = diff(A.attrs, B.attrs), d2 = diff(A.must, B.must);
  const allowRem = x => /^view style=transform:translate3d\(\{\{gx\}\}rpx,\{\{gy\}\}rpx,0\)$/.test(x);
  const rem = d1.rem.filter(x => !allowRem(x));
  ok(rem.length === 0 && d1.add.length === 0, 'A1 属性集合一致（wx:if/for/bind/catch/data 等）' + (rem.length || d1.add.length ? ' 删:' + JSON.stringify(rem) + ' 增:' + JSON.stringify(d1.add) : ''));
  const rem2 = d2.rem.filter(x => !/^class:\{\{(lite|pin)\b/.test(x)), add2 = d2.add.filter(x => !/lite \? 'lite'/.test(x));
  ok(rem2.length === 0 && add2.length === 0, 'A2 表达式集合一致（class/正文 {{}}）' + (rem2.length || add2.length ? ' 删:' + JSON.stringify(rem2) + ' 增:' + JSON.stringify(add2) : ''));
  const root = (fs.readFileSync(path.join(ROOT, dir + 'index.wxml'), 'utf8').match(/<view class="(?:v\d+ )?page[^"]*"/) || [''])[0]; // 合 wv3 后根节点前带标记类 vN
  const FZ = PAGES[p].frozen;
  if (FZ) ok(git(dir + 'index.wxml') === fz(dir, fs.readFileSync(path.join(ROOT, dir + 'index.wxml'), 'utf8')) && git('miniprogram/components/pg-spot/index.wxml') === fz('miniprogram/components/pg-spot/', fs.readFileSync(path.join(ROOT, 'miniprogram/components/pg-spot/index.wxml'), 'utf8')), 'D1 首屏冻结页：wxml（含根节点与 bglow）与 pg-spot 模板对基线逐字零差异');
  else ok(/\bv2\b/.test(root) && /lite/.test(root), 'D1 根 class 带 v2 与 lite：' + root);
  for (const jf of PAGES[p].js) {
    // 2026-10-17：客户现货 logic.js 在 aab144ed（B 组库存 S1～S5：业务经理库存页与导出用全库实物聚合、qCustHeld 短缓存）合法改过，冻结页 js 改为对该提交零差异（之后再动照旧红）
    // 2026-10-26：客户现货 logic.js 在 dcc34c0a 合批内合法改过一处（问139：盘螺不设件数，pieces 对盘螺归 0；用户 10-25 定），基线换到 dcc34c0a，判定不变，之后再动照旧红
    const JS_REBASE = { 'miniprogram/pages/customer/logic.js': 'dcc34c0a' };
    const o = (JS_REBASE[dir + jf] ? cp.execFileSync('git', ['show', JS_REBASE[dir + jf] + ':' + dir + jf], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 }) : git(dir + jf)).split('\n'), n = (FZ ? fs.readFileSync(path.join(ROOT, dir + jf), 'utf8') : tipf(dir + jf)).split('\n');
    const dd = diff(o, n);
    if (FZ) ok(dd.rem.length === 0 && dd.add.length === 0, 'B ' + jf + ' 冻结页 js 零差异'); else ok(dd.rem.length === 0 && dd.add.length === 1 && /lite:\s*require\('\.\.\/\.\.\/utils\/board4'\)\.lite\(\)/.test(dd.add[0]), 'B ' + jf + ' 只多一行 lite 数据（增 ' + dd.add.length + ' 删 ' + dd.rem.length + '）');
  }
  const ws = fs.readFileSync(path.join(ROOT, dir + 'index.wxss'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = []; ws.replace(/([^{}]+)\{([^{}]*)\}/g, (_, s, b) => { rules.push([s.trim(), b]); });
  let loopBad = [];
  (PAGES[p].loop || []).forEach(c => rules.forEach(([s, b]) => { if (new RegExp('\\.' + c + '\\s*$').test(s) && rules.some(([s2, b2]) => s2.split(',').map(x => x.trim()).includes(s) && /backdrop-filter\s*:\s*none\s*!important/.test(b2))) return; if (new RegExp('\\.' + c + '(?![\\w-])').test(s) && !/^\.lite/.test(s) && /backdrop-filter\s*:\s*(?!none)/.test(b)) loopBad.push(s); }));
  ok(loopBad.length === 0, 'C 循环卡类（' + (PAGES[p].loop || []).join(',') + '）无生效 backdrop-filter' + (loopBad.length ? '：' + loopBad : ''));
  if (FZ) ok(!/\.(v2|lite)\b/.test(ws.replace(/\/\*[\s\S]*?\*\//g, '')) && !/\.(sjhero|total)\b/.test(fs.readFileSync(path.join(ROOT, dir + 'index.wxss'), 'utf8').split('V2 视觉迁移')[1].replace(/^[^]*?\*\//, '').replace(/\/\*[\s\S]*?\*\//g, '')), 'D2 冻结页 wxss 不引 .v2/.lite，新增段不碰 .sjhero'); else ok(/\.lite\s/.test(ws), 'D2 wxss 有 .lite 降级帧');
}
console.log(bad ? 'd915 ❌ ' + bad : 'd915 ✅ 全绿');
process.exit(bad ? 1 : 0);
