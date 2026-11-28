// 2026-10-25 fx1025b 第五件：613edfbf 之后新增的 wxss 间距全在 8rpx 网格（≤4rpx 细线、GRID-OK/SPACE-OK 例外），
// 并钉住本次修正的 13 处具体取值；带反证（临时往盘上 wxss 追加一条 20rpx，必须变红，finally 还原）。
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗ ' + m); } };
// 问502：下列为已定稿预览的设计值，按「文件|声明」逐条登记（不记行号、按条数配对）：问395 G4 热区＝高度撑到 88rpx、用等量内边距＋负外边距把版面占位抵回；
//   问366 常驻条／输入条同心留白 12／4；aiask 末行热区 28／-28。多出一条同写法或少一条都红（见 scan 末尾的配对与反证）。
const HZ_ALLOW = [
  "miniprogram/app.wxss|margin:-22rpx 0",
  "miniprogram/app.wxss|margin:-14rpx 0",
  "miniprogram/app.wxss|margin:-20rpx 0",
  "miniprogram/components/proxybar/index.wxss|padding:0 12rpx 0 32rpx",
  "miniprogram/components/sheet/index.wxss|margin:-14rpx !important",
  "miniprogram/pages/add-tool/pg-plan/index.wxss|padding-top:24.8rpx",
  "miniprogram/pages/add-tool/pg-plan/index.wxss|padding-bottom:24.8rpx",
  "miniprogram/pages/add-tool/pg-plan/index.wxss|margin:-16.8rpx 0",
  "miniprogram/pages/add-tool/pg-plan/index.wxss|padding-top:24.8rpx",
  "miniprogram/pages/add-tool/pg-plan/index.wxss|padding-bottom:24.8rpx",
  "miniprogram/pages/add-tool/pg-plan/index.wxss|margin:-8.8rpx 0",
  "miniprogram/pages/add-tool/pg-plan/index.wxss|margin-top:-24.8rpx",
  "miniprogram/pages/add-tool/pg-plan/index.wxss|margin-bottom:-24.8rpx",
  "miniprogram/pages/add-tool/pg-plan/index.wxss|margin:-20rpx 0",
  "miniprogram/pages/add-tool/pg-plan/index.wxss|padding:22rpx 30rpx",
  "miniprogram/pages/add-tool/pg-plan/index.wxss|margin:-22rpx -22rpx",
  "miniprogram/pages/add-tool/pg-plan/index.wxss|margin:-18.4rpx 0 !important",
  "miniprogram/pages/add-tool/pg-plan/index.wxss|margin:-11rpx 16rpx -11rpx 0",
  "miniprogram/pages/add-tool/pg-plan/index.wxss|margin:-13.6rpx 0",
  "miniprogram/pages/add-tool/pg-plan/index.wxss|padding:19rpx 2rpx",
  "miniprogram/pages/add-tool/pg-plan/index.wxss|margin:-19rpx -2rpx",
  "miniprogram/pages/add-tool/pg-plan/index.wxss|padding:19rpx 12rpx",
  "miniprogram/pages/add-tool/pg-plan/index.wxss|margin:-19rpx -12rpx",
  "miniprogram/pages/add-tool/pg-plan/index.wxss|margin:-5.6rpx 0 -5.6rpx !important",
  "miniprogram/pages/add-tool/pg-plan/index.wxss|margin-top:-16.8rpx",
  "miniprogram/pages/add-tool/pg-plan/index.wxss|margin-bottom:-16.8rpx",
  "miniprogram/pages/aiask/index.wxss|padding:28rpx 0",
  "miniprogram/pages/aiask/index.wxss|margin:-28rpx 0",
  "miniprogram/pages/plan/index.wxss|padding-top:24.8rpx",
  "miniprogram/pages/plan/index.wxss|padding-bottom:24.8rpx",
  "miniprogram/pages/plan/index.wxss|margin:-16.8rpx 0",
  "miniprogram/pages/plan/index.wxss|padding-top:24.8rpx",
  "miniprogram/pages/plan/index.wxss|padding-bottom:24.8rpx",
  "miniprogram/pages/plan/index.wxss|margin:-8.8rpx 0",
  "miniprogram/pages/plan/index.wxss|margin-top:-24.8rpx",
  "miniprogram/pages/plan/index.wxss|margin-bottom:-24.8rpx",
  "miniprogram/pages/plan/index.wxss|margin:-20rpx 0",
  "miniprogram/pages/plan/index.wxss|padding:22rpx 30rpx",
  "miniprogram/pages/plan/index.wxss|margin:-22rpx -22rpx",
  "miniprogram/pages/plan/index.wxss|margin:-18.4rpx 0 !important",
  "miniprogram/pages/plan/index.wxss|margin:-11rpx 16rpx -11rpx 0",
  "miniprogram/pages/plan/index.wxss|margin:-13.6rpx 0",
  "miniprogram/pages/plan/index.wxss|padding:19rpx 2rpx",
  "miniprogram/pages/plan/index.wxss|margin:-19rpx -2rpx",
  "miniprogram/pages/plan/index.wxss|padding:19rpx 12rpx",
  "miniprogram/pages/plan/index.wxss|margin:-19rpx -12rpx",
  "miniprogram/pages/plan/index.wxss|margin:-5.6rpx 0 -5.6rpx !important",
  "miniprogram/pages/plan/index.wxss|margin-top:-16.8rpx",
  "miniprogram/pages/plan/index.wxss|margin-bottom:-16.8rpx",
];
function scanRaw() {
  const out = cp.execSync('git diff -U0 613edfbf -- "miniprogram/*.wxss"', { cwd: ROOT, maxBuffer: 1 << 28 }).toString();
  const bad = []; let f = '', ln = 0;
  for (const l of out.split('\n')) {
    if (l.startsWith('+++ ')) f = l.slice(6);
    else if (l.startsWith('@@')) ln = +(l.match(/\+(\d+)/) || [0, 0])[1];
    else if (l.startsWith('+') && !l.startsWith('+++')) {
      const body = l.slice(1);
      const re = /(margin(?:-[a-z]+)?|padding(?:-[a-z]+)?|gap|row-gap|column-gap)\s*:\s*([^;}]+)/g; let m;
      while ((m = re.exec(body))) {
        const vs = (m[2].match(/-?\d+(?:\.\d+)?rpx/g) || []).map(v => Math.abs(parseFloat(v)));
        // 2026-10-29 问183／热区 ≥88：伪元素 ::after 用「top:50%＋height:88rpx＋margin-top:-44rpx」垂直居中补热区，-44 是 88 的一半（居中偏移，不是间距）。
        //   只放行这一种精确写法：属性是 margin-top、值恰为 -44rpx、同一行里同时有 top:50% 与 height:88rpx；其他非 8 倍数的负边距照旧报出（见下方两条反证）。
        const centerOff = m[1] === 'margin-top' && m[2].trim() === '-44rpx' && /top:\s*50%/.test(body) && /height:\s*88rpx/.test(body) && /min-height:\s*88rpx/.test(body);
        if (!centerOff && vs.some(x => x !== 0 && x % 8 !== 0 && x > 4) && !/GRID-OK|SPACE-OK/.test(body)) bad.push(f + ':' + ln + ' ' + m[0].trim());
      }
      ln++;
    }
  }
  return bad;
}
function scan() {
  const left = HZ_ALLOW.slice(), bad = [];
  for (const b of scanRaw()) {
    const k = b.replace(/^(\S+?):\d+ /, '$1|'), i = left.indexOf(k);
    if (i >= 0) left.splice(i, 1); else bad.push(b);
  }
  for (const k of left) bad.push('登记项已无对应写法（过期）：' + k);
  return bad;
}
const rd = p => fs.readFileSync(path.join(ROOT, 'miniprogram', p), 'utf8');
const b0 = scan();
ok(b0.length === 0, '613edfbf 之后新增 wxss 间距全在 8 倍数：' + b0.join(' | '));
// 具体取值钉子
const pins = [
  ['components/ai-entry/index.wxss', /\.en\{[^}]*padding:0 24rpx/], ['components/ai-entry/index.wxss', /margin-right:16rpx/], ['components/ai-entry/index.wxss', /line-height:44rpx; padding:0 16rpx/],
  ['components/todaycard/index.wxss', /padding:8rpx; box-sizing:border-box; border-radius:999rpx/], ['components/todaycard/index.wxss', /\.tcc\{[^}]*padding:16rpx 0/],
  ['pages/aiask/index.wxss', /\.panel\{[^}]*padding:24rpx 32rpx calc\(32rpx \+ env/], ['pages/aiask/index.wxss', /padding:24rpx 32rpx calc\(48rpx \+ env/],
  ['pages/aimem/perm.wxss', /height:44rpx; padding:0 16rpx/], ['pages/aiqc/index.wxss', /\.pill\{ padding:0 16rpx/],
  ['pages/approve/aisug/index.wxss', /padding:8rpx 16rpx/], ['pages/approve/aisug/index.wxss', /margin-left:8rpx/], ['pages/approve/aisug/index.wxss', /padding:24rpx 32rpx/],
  ['pages/approve/aisug/index.wxss', /margin-top:16rpx; font-size:var\(--fs-1\)/], ['pages/approve/aisug/index.wxss', /height:56rpx; padding:0 24rpx/],
];
pins.forEach(([f, re], i) => ok(re.test(rd(f)), '取值钉子 ' + (i + 1) + ' ' + f + ' ' + re));
// 反证：追加一条 20rpx，扫描必须报出
const tgt = path.join(ROOT, 'miniprogram/pages/aiqc/index.wxss'), orig = fs.readFileSync(tgt, 'utf8');
try { fs.writeFileSync(tgt, orig + '\n.zz-probe{ padding:0 20rpx; }\n'); ok(scan().some(x => /zz-probe|padding:0 20rpx/.test(x)), '反证：追加 20rpx 间距后扫描变红'); }
finally { fs.writeFileSync(tgt, orig); }
for (const [nm, css, re] of [['居中偏移值不是 88 的一半（-20）', '.zz-probe2::after{ position:absolute; top:50%; height:88rpx; min-height:88rpx; margin-top:-20rpx; }', /margin-top:-20rpx/], ['-44rpx 但不是居中热区写法（没有 top:50%）', '.zz-probe3{ height:88rpx; min-height:88rpx; margin-top:-44rpx; }', /margin-top:-44rpx/]]) {
  try { fs.writeFileSync(tgt, orig + '\n' + css + '\n'); ok(scan().some(x => re.test(x)), '反证：' + nm + ' 扫描变红'); }
  finally { fs.writeFileSync(tgt, orig); }
}
ok(scan().length === 0, '反证还原后恢复绿');
ok(HZ_ALLOW.length === 49, '登记项恰 49 条（现 ' + HZ_ALLOW.length + '）');
{ // 撤修反证：往 plan 页多写一条登记过的写法（同写法第二处）→ 必须红；还原 → 绿
  const pt = path.join(ROOT, 'miniprogram/pages/plan/index.wxss'), po = fs.readFileSync(pt, 'utf8');
  try { fs.writeFileSync(pt, po + '\n.zz-probe3{ margin:-20rpx 0; }\n'); ok(scan().length > 0, '反证：登记过的写法多出一处 → 变红'); }
  finally { fs.writeFileSync(pt, po); }
  ok(scan().length === 0, '反证：多出一处还原后恢复绿');
}
console.log(fail ? '✗ d3764 失败 ' + fail + ' 项（通过 ' + pass + '）' : '✓ d3764 全过 ' + pass + ' 项');
process.exit(fail ? 1 : 0);
