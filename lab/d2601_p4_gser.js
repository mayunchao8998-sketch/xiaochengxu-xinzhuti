// 问085 路 4：G01 数格竖线／红玻璃警示条／lite 灰；提醒条共性 S；G18 数字；骨架按页配行数（070-I）
// 每条带撤修反证（对源文本做替换后断言应变红）
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram');
let n = 0, pass = 0, fail = 0;
const ok = (c, m) => { n++; if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } };
const rd = (f, mut) => { let s = fs.readFileSync(path.join(MP, f), 'utf8'); return mut ? mut(s) : s; };
const rep = (a, b) => s => { if (s.indexOf(a) < 0) throw new Error('反证替换串不在原文：' + a); return s.replace(a, b); };
const RS = 'components/remind-strip/index.wxss', DW = 'pages/detail/index.wxss', SW = 'components/skel/index.wxml';
function checks(mut) {
  const r = [], t = (c, m) => r.push([!!c, m]);
  const rs = rd(RS, mut && mut.f === RS ? mut.fn : null), dw = rd(DW, mut && mut.f === DW ? mut.fn : null), sk = rd(SW, mut && mut.f === SW ? mut.fn : null);
  t(/\.rs-tt\{ font-size:var\(--fs-2\)/.test(rs), 'S1 提醒条标题 28rpx');
  t(/^\.rs-n\{ font-size:var\(--fs-3\)/m.test(rs) && /\.c4 \.rs-n\{ font-size:var\(--fs-3\)/.test(rs), 'S2 数格大数 3 格 32rpx、4 格 32rpx');
  t(/\.rsc\{[^}]*border-radius:44rpx/.test(rs), 'S3 圆角 44rpx');
  t(/\.rsc\{[^}]*linear-gradient\(165deg, rgba\(244,226,182,\.70\), rgba\(255,255,255,\.40\) 62%\)/.test(rs) && /\.rsc::before\{[^}]*radial-gradient/.test(rs), 'S4 琥珀染 165deg 奶黄→白＋白色高光 :before');
  t(/\.rsc\{[^}]*margin:24rpx 0/.test(rs), 'S5 外边距 24rpx（合 8 网格，最接近定稿 10px）');
  t(/\.rsc\.lite::before\{ display:none/.test(rs), 'lite 无高光');
  t(/\.g18v\{[^}]*font-size:var\(--fs-3\)/.test(dw), 'G18 四格数 32rpx');
  t(/\.g01g \.nmc \+ \.nmc\{\s*border-left:2rpx solid var\(--sand-a5\)/.test(dw) && /\.g01g \.nmc\{\s*align-items:center/.test(dw), 'G01 数格居中、带竖线');
  t(/\.v2 \.g01al\{[^}]*linear-gradient\(165deg, rgba\(214,120,104/.test(dw) && /\.v2 \.g01al\{[^}]*backdrop-filter:blur/.test(dw) && /\.v2 \.g01al\{[^}]*var\(--sh-glass\)/.test(dw), 'G01 警示条红玻璃（渐变＋模糊＋高光）');
  t(/\.lite\.v2 \.g01al\{\s*background:#EEEEEC/.test(dw) && /\.lite\.v2 \.g01al::before\{\s*background:#80848A/.test(dw) && /\.lite \.g01neg\{\s*color:var\(--ink\)/.test(dw), 'G01 lite 灰（条灰、点灰、负数不红）');
  t(/\.c1k\{\s*flex:1;\s*text-align:center;/.test(dw) && /\.c1k \+ \.c1k\{\s*border-left:2rpx solid/.test(dw) && /\.c1u\{\s*display:block;/.test(dw), '件数／吨数数格居中、带竖线、单位在数下');
  t(/hidden="\{\{!title\}\}"/.test(sk) && /hidden="\{\{index>=rows\}\}"/.test(sk), '骨架：标题条／行数可配');
  return r;
}
checks().forEach(([c, m]) => ok(c, m));
// 骨架组件属性与按页配
ok(/rows: \{ type: Number, value: 3 \}, title: \{ type: Boolean, value: true \}/.test(rd('components/skel/index.js')), '骨架默认 3 行＋标题条（070-1 不动）');
const cfg = { 'pages/planapprove': '<pg-approve id="mod"', 'components/pg-approve': '<skel show="{{loading}}" title="{{false}}" />', 'pages/plan': '<skel show="{{loading}}" rows="{{2}}" title="{{false}}" />', 'pages/add-tool/pg-plan': '<skel show="{{loading}}" rows="{{2}}" title="{{false}}" />' };
for (const f in cfg) ok(rd(f + '/index.wxml').indexOf(cfg[f]) >= 0, f + '：' + (f.indexOf('plan') >= 0 && f.indexOf('approve') < 0 ? '070-3 两行无标题条' : '070-2 三行无标题条'));
ok(rd('pages/list/index.wxml').indexOf('<skel show="{{loading || lLoading}}" />') >= 0, '流水页（070-1）保持默认排法');
console.log('══ 反证 ══');
const muts = [
  ['标题回 30rpx', RS, rep('.rs-tt{ font-size:var(--fs-2)', '.rs-tt{ font-size:30rpx')], ['大数回 44rpx', RS, rep('.rs-n{ font-size:var(--fs-3)', '.rs-n{ font-size:44rpx')],
  ['圆角回 36', RS, rep('border-radius:44rpx', 'border-radius:36rpx')], ['染色回旧', RS, rep('165deg, rgba(244,226,182,.70)', '180deg, rgba(214,172,92,.30)')],
  ['外边距回 16', RS, rep('margin:24rpx 0', 'margin:16rpx 0')], ['去高光', RS, rep('.rsc::before{ content', '.rscx::before{ content')],
  ['G18 数回 44', DW, rep('font-size:var(--fs-3);font-weight:600;color:var(--ink);}\n.g18v.am', 'font-size:44rpx;font-weight:600;color:var(--ink);}\n.g18v.am')],
  ['去竖线', DW, rep('.g01g .nmc + .nmc{border-left', '.g01g .nmcx + .nmc{border-left')], ['警示条无模糊', DW, rep('.v2 .g01al{padding:24rpx 32rpx 24rpx 56rpx;border-radius:32rpx;background:linear-gradient(165deg, rgba(214,120,104,.34), rgba(255,255,255,.34) 70%);border:2rpx solid var(--white-a9);backdrop-filter:blur(48rpx);', '.v2 .g01al{padding:24rpx 32rpx 24rpx 56rpx;border-radius:32rpx;background:#E0B4AA;border:2rpx solid var(--white-a9);backdrop-filter:none;')],
  ['件数格去竖线', DW, rep('.c1k + .c1k{border-left', '.c1k + .c1kx{border-left')], ['单位回行内', DW, rep('.c1u{display:block;', '.c1u{display:inline;')], ['lite 仍红数', DW, rep('.lite .g01neg{color:var(--ink) !important;}', '')], ['骨架不能藏标题', SW, rep('hidden="{{!title}}"', '')]];
for (const [k, f, fn] of muts) ok(checks({ f, fn }).some(([c]) => !c), '撤修：' + k + ' → 报红');
console.log(`共 ${n} 项，通过 ${pass}，失败 ${fail}`);
process.exit(fail ? 1 : 0);
