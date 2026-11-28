// 演练 d2621 · 问085-z 甲：计划页与 pg-plan 组件的失败占位 .pp-bad.pp-ithumb 热区补到 ≥88rpx（透明扩 8rpx，视觉 72rpx 不变）。
// 判据不动：lab/spacing_scan.py 不改；d2400 起点红即因此二处。反证＝把扩热区规则撤掉，断言必须变红。
const { rd, ok, done } = require('./d2590_lib');
const cp = require('child_process'), path = require('path');
// 问113-H：字号已改引 var(--fs-*)，按 app.wxss 的 token 值等价换算成 rpx 再比；阈值 24rpx 不动，换不出数就不通过
const fsTok = {}; (require('fs').readFileSync(path.join(__dirname, '..', 'miniprogram', 'app.wxss'), 'utf8').match(/--fs-[\w]+:\s*[\d.]+rpx/g) || []).forEach(t => { const m = /^(--fs-[\w]+):\s*([\d.]+)rpx$/.exec(t); fsTok[m[1]] = m[2] + 'rpx'; });
const resolveFs = (css, T) => css.replace(/var\((--fs-[\w]+)\)/g, (a, k) => T[k] || a);
const badOk = (css, T) => /\.pp-bad\.pp-ithumb\{[^}]*font-size:24rpx/.test(resolveFs(css, T));
const ADD = /\.pp-bad\.pp-ithumb::after\{content:"";position:absolute;inset:-8rpx;?\}/;   // 现行写法带尾分号
for (const f of ['pages/plan/index.wxss', 'pages/add-tool/pg-plan/index.wxss']) {
  const s = rd(f);
  ok(ADD.test(s), f + ' 失败占位 ::after 透明扩 8rpx（72+16=88）');
  ok(!ADD.test(s.replace(/\.pp-bad\.pp-ithumb::after\{[^}]*\}/, '')), f + ' · 反证：撤掉扩热区后变红');
  ok(/\.pp-ithumb\{\s*width:72rpx;\s*height:72rpx;/.test(s) && /\.pp-ithumb::after\{content:"";position:absolute;inset:-8rpx;?\}/.test(s), f + ' 缩略图视觉尺寸仍 72rpx');
  ok(badOk(s, fsTok), f + ' 失败占位样式未动（font-size 24rpx，var(--fs-1) 按 app.wxss 值换算）');
  ok(!badOk(s, Object.assign({}, fsTok, { '--fs-1': '22rpx' })), f + ' · 反证：app.wxss 的 --fs-1 改成 22rpx 必须红');
  ok(!badOk(s.replace(/(\.pp-bad\.pp-ithumb\{[^}]*)var\(--fs-1\)/, '$1var(--fs-2)'), fsTok), f + ' · 反证：占位字号改引 --fs-2（28rpx）必须红');
  ok(!badOk(s, {}), f + ' · 反证：token 解析不出数必须红');
}
const r = cp.spawnSync('python3', [path.join(__dirname, 'spacing_scan.py')], { encoding: 'utf8' });
ok(r.status === 0 && /合计 0/.test(r.stdout), 'spacing_scan 合计 0（判据未改）');
const sc = require('fs').readFileSync(path.join(__dirname, 'spacing_scan.py'), 'utf8');
ok(/h < 88 and not ok_after/.test(sc), 'spacing_scan 热区判据仍是 <88 即报（未放宽）');
done('d2621');
