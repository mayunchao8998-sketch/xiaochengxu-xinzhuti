// d2430 · 2026-10-17 间距丁（全站按苹果间距，负责页 opsfix/aioutcome/aiexam/aistats/aiprio/remindcfg/aitrade）静态钉子：
//   s1 lab/spacing_scan_sp3.py 六项（A 非 8rpx 倍数的 margin/padding/gap、B .page 左右 32rpx、C 可点热区高 <88rpx、D 底部固定条未让安全区、E 可点热区宽 <88rpx、F 相邻可点元素间距 <16rpx）违规 0（例外见 lab/spacing_exceptions.json）
//   s2 固定在底部的条（dock/sheet）所在页，.page 的底部占位 ≥ 条高＋安全区＋16rpx
//   s3 自定义导航页（json navigationStyle:custom）必须有返回（wxml 有 navigateBack/goBack 绑定）——负责页目前均为系统导航，扫到自定义即查
//   s4 数字类 class（cv gv kv ln cn nv jw num nu）不带 text-overflow:ellipsis
//   s5 正文行高 ≤ 1.4 倍（line-height 小数值 > 1.4 红）
//   s6 闻喜库 pages/wxtask 本分支对基线零差异（本演练只读，不碰）
// 反证（临时副本，子进程重跑）：R1 把 aitrade/list.wxss 一处 padding 改回 30rpx → s1 红；R2 去掉 aitrade/detail.wxss .page 底部占位 → s2 红；
//   R5 remindcfg .eb 的 margin-right 改回 8rpx → s1 红（F）；R6 aistats .go 的 ::after 左右撑开去掉 → s1 红（E）；R7 临时加一个 navigationStyle:custom 且无返回的页 → s3 红。
//   R3 给 opsfix/usage.wxss .cn 加 text-overflow:ellipsis → s4 红；R4 aistats 加 line-height:1.7 → s5 红。
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const CHILD = process.env.D2430_CHILD;
const SRC = path.resolve(__dirname, '..');
const DIRS = ['opsfix', 'aioutcome', 'aiexam', 'aistats', 'aiprio', 'remindcfg', 'aitrade'];
const root = CHILD ? process.env.D2430_ROOT : SRC;
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('FAIL ' + m); } else if (!CHILD) console.log('ok   ' + m); };
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const files = DIRS.flatMap(d => walk(path.join(root, 'miniprogram/pages', d)));
const wxss = files.filter(f => f.endsWith('.wxss'));
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '');
function s1() {
  const r = cp.spawnSync('python3', [path.join(root, 'lab/spacing_scan_sp3.py'), '--json'], { encoding: 'utf8' });
  let j = {}; try { j = JSON.parse(r.stdout); } catch (e) {}
  ok(['A', 'B', 'C', 'D', 'E', 'F'].every(k => j[k] === 0), 's1 间距扫描六项违规均为 0 ' + JSON.stringify(j));
}
function s2() {
  for (const f of wxss) {
    const t = strip(fs.readFileSync(f, 'utf8'));
    // 单行规则内 position:fixed 且 bottom 不是 0 的悬浮条（dock）；全屏遮罩与贴底抽屉不占版面
    for (const m of t.matchAll(/\.([\w-]+)\{([^{}]*position:fixed[^{}]*)\}/g)) {
      const b = (m[2].match(/bottom:\s*calc\((\d+)rpx\s*\+\s*env\(safe-area-inset-bottom\)\)/) || [])[1];
      const h = (m[2].match(/(?:^|;|\s)height:\s*(\d+)rpx/) || [])[1];
      if (b && h && /left:/.test(m[2]) && !/top:/.test(m[2])) {
        const pg = t.match(/\.page\{[^{}]*padding:[^;{}]*calc\((\d+)rpx\s*\+\s*env\(safe-area-inset-bottom\)\)/);
        ok(pg && +pg[1] >= +b + +h + 16, 's2 ' + path.relative(root, f) + ' .' + m[1] + ' 悬浮条（高' + h + '＋距底' + b + '＋16）页底占位 ' + (pg ? pg[1] : '无'));
      }
    }
  }
}
function s3() {
  for (const f of files.filter(f => f.endsWith('.json'))) {
    let j = {}; try { j = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { continue; }
    if (j.navigationStyle === 'custom') {
      const w = fs.readFileSync(f.replace(/\.json$/, '.wxml'), 'utf8');
      ok(/navigateBack|goBack|bindtap="back/.test(w), 's3 自定义导航页有返回 ' + path.relative(root, f));
    }
  }
  // 自定义导航页还必须避开微信胶囊（用 getMenuButtonBoundingClientRect）
  for (const f of files.filter(f => f.endsWith('.json'))) {
    let j = {}; try { j = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { continue; }
    if (j.navigationStyle === 'custom') {
      const js = fs.readFileSync(f.replace(/\.json$/, '.js'), 'utf8');
      ok(/getMenuButtonBoundingClientRect/.test(js), 's3 自定义导航页避让胶囊 ' + path.relative(root, f));
    }
  }
  ok(true, 's3 自定义导航页检查完成');
}
function s4() {
  const NUM = /(^|[\s,>.])\.(cv|gv|kv|ln|cn|nv|jw|num|nu)(\.[\w-]+)*\s*[,{]/;
  for (const f of wxss) {
    const t = strip(fs.readFileSync(f, 'utf8'));
    for (const m of t.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (m[1].split(',').some(s => NUM.test(s.trim() + '{')) && /text-overflow:\s*ellipsis/.test(m[2])) ok(false, 's4 数字类带省略号 ' + path.relative(root, f) + ' ' + m[1].trim());
    }
  }
  ok(true, 's4 数字类 class 不带 text-overflow:ellipsis');
}
function s5() {
  for (const f of wxss) {
    const t = strip(fs.readFileSync(f, 'utf8'));
    for (const m of t.matchAll(/line-height:\s*(\d*\.\d+)\s*[;}]/g)) if (+m[1] > 1.4) ok(false, 's5 行高 ' + m[1] + ' > 1.4 ' + path.relative(root, f));
  }
  ok(true, 's5 小数行高均 ≤ 1.4');
}
function s6() {
  if (CHILD) return;
  const r = cp.spawnSync('git', ['diff', '--stat', '9361c6ecf', '--', 'miniprogram/pages/wxtask', 'miniprogram/pages/millstock'], { cwd: SRC, encoding: 'utf8' });
  ok(r.stdout.trim() === '', 's6 闻喜库（wxtask/millstock）对基线零差异');
}
s1(); s2(); s3(); s4(); s5(); s6();
if (!CHILD) {
  const rev = (name, file, edit, expectStep) => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd2430-'));
    fs.mkdirSync(path.join(tmp, 'lab')); fs.mkdirSync(path.join(tmp, 'miniprogram/pages'), { recursive: true });
    fs.copyFileSync(path.join(SRC, 'lab/spacing_scan_sp3.py'), path.join(tmp, 'lab/spacing_scan_sp3.py'));
    try { fs.copyFileSync(path.join(SRC, 'lab/spacing_exceptions.json'), path.join(tmp, 'lab/spacing_exceptions.json')); } catch (e) {}
    for (const d of DIRS) cp.spawnSync('cp', ['-R', path.join(SRC, 'miniprogram/pages', d), path.join(tmp, 'miniprogram/pages', d)]);
    const p = path.join(tmp, 'miniprogram/pages', file); const s = fs.readFileSync(p, 'utf8'); const n = edit(s);
    if (n === s) { ok(false, name + ' 反证改动没生效'); return; }
    fs.writeFileSync(p, n);
    const r = cp.spawnSync('node', [__filename], { env: Object.assign({}, process.env, { D2430_CHILD: '1', D2430_ROOT: tmp }), encoding: 'utf8' });
    ok(new RegExp('FAIL ' + expectStep).test(r.stdout), name + ' 子进程里目标项变红（' + expectStep + '）');
    cp.spawnSync('rm', ['-rf', tmp]);
  };
  rev('R1', 'aitrade/list.wxss', s => s.replace('padding:8rpx 0 24rpx;', 'padding:8rpx 0 30rpx;'), 's1');
  rev('R2', 'aitrade/detail.wxss', s => s.replace(/(\.page\{[^{}]*padding:16rpx 32rpx )calc\(\d+rpx/, '$1calc(64rpx'), 's2');
  rev('R3', 'opsfix/usage.wxss', s => s + '\n.cn{ text-overflow:ellipsis; }\n', 's4');
  rev('R5', 'remindcfg/index.wxss', s => s.replace(/margin-right:16rpx;\s*\}/, 'margin-right:8rpx; }'), 's1');
  rev('R6', 'aistats/index.wxss', s => s.replace(/(\.go::after\{[^}]*?)left:-20rpx; right:-20rpx;/, '$1left:0; right:0;'), 's1');
  {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd2430-'));
    fs.mkdirSync(path.join(tmp, 'lab')); fs.mkdirSync(path.join(tmp, 'miniprogram/pages'), { recursive: true });
    fs.copyFileSync(path.join(SRC, 'lab/spacing_scan_sp3.py'), path.join(tmp, 'lab/spacing_scan_sp3.py'));
    try { fs.copyFileSync(path.join(SRC, 'lab/spacing_exceptions.json'), path.join(tmp, 'lab/spacing_exceptions.json')); } catch (e) {}
    for (const d of DIRS) cp.spawnSync('cp', ['-R', path.join(SRC, 'miniprogram/pages', d), path.join(tmp, 'miniprogram/pages', d)]);
    const zd = path.join(tmp, 'miniprogram/pages/opsfix'); fs.writeFileSync(path.join(zd, '_zz.json'), '{"navigationStyle":"custom"}'); fs.writeFileSync(path.join(zd, '_zz.wxml'), '<view>无返回</view>'); fs.writeFileSync(path.join(zd, '_zz.js'), 'Page({})');
    const r = cp.spawnSync('node', [__filename], { env: Object.assign({}, process.env, { D2430_CHILD: '1', D2430_ROOT: tmp }), encoding: 'utf8' });
    ok(/FAIL s3/.test(r.stdout), 'R7 子进程里无返回的自定义导航页使 s3 变红');
    cp.spawnSync('rm', ['-rf', tmp]);
  }
  rev('R4', 'aistats/index.wxss', s => s + '\n.mt{ line-height:1.7; }\n', 's5');
}
console.log(fail ? 'd2430 FAIL ' + fail : (CHILD ? '' : 'd2430 spacing_apple_sp3 全过'));
process.exit(fail ? 1 : 0);
