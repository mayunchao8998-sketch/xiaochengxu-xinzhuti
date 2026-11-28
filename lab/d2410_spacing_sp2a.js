// d2410 · 10-17 间距乙 P20～P34（taskcenter approve detail browse register inventory prices climit import outimport lookup invoice saleinvoice dayin market）
// 钉：① 扫描脚本在负责范围内违规为 0（非 8 倍数间距／页面左右边距／热区<88／底部固定条安全区）
//     ② 固定底条的页面都有底部占位（页面 padding-bottom ≥ 条底距 + 条高 + 16rpx，且含 safe-area-inset-bottom）
//     ③ 自定义导航页都有返回（范围内没有自定义导航页；若将来出现，必须有 navigationStyle 对应的返回钮）
//     ④ 数字／编号类 class 不带 text-overflow:ellipsis
const fs = require('fs'), path = require('path'), cp = require('child_process');
const root = path.join(__dirname, '..'), P = p => path.join(root, 'miniprogram/pages', p);
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '');
console.log('\n【d2410】间距乙');
const r = cp.spawnSync('python3', [path.join(__dirname, 'spacing_scan_sp2a.py')], { encoding: 'utf8' });
ok(r.status === 0, '① 扫描违规为 0：' + (r.stdout.trim().split('\n').pop()));
// ② 固定底条 → 占位
const BARS = [ // 页, wxss 里的固定条选择器片段, 条底距, 条高, 页面容器选择器
  ['detail', '.actbar{', 0, 160, '.page {'], ['register', '.submit.ap-sv{', 60, 108, '.page{'], ['import', '.import-dock{', 16, 124, '.page.v13{padding-bottom'],
  ['outimport', '.foot{', 16, 136, '.page {'], ['invoice', '.apply.cap.main{', 32, 104, '.page{'], ['saleinvoice', '.foot{', 16, 136, '.page{']];
const PAGES = 'taskcenter approve detail browse register inventory prices climit import outimport lookup invoice saleinvoice dayin market'.split(' ');
// 2026-10-24：底部抽屉（点开才出、带整屏遮罩点空白关闭）不是常驻固定条，不进 BARS；进本表，并必须满足：抽屉自带底部安全区内边距、wxml 里 wx:if 条件出现且前面有整屏遮罩 view
const DRAWERS = [['prices', '.bd-sheet', '.bd-dim']];
const isDrawer = (pg, sel) => DRAWERS.some(d => d[0] === pg && sel.trim().split(',').every(x => x.trim().replace(/^\.lite\s+/, '') === d[1]));
const fixedPages = {};
for (const pg of PAGES) {
  const css = strip(fs.readFileSync(P(pg + '/index.wxss'), 'utf8'));
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*position\s*:\s*fixed[^{}]*)\}/g)) {
    if (isDrawer(pg, m[1])) continue;
    if (/bottom\s*:\s*0\s*[;}]?/.test(m[2]) && /top\s*:\s*0/.test(m[2]) && /right\s*:\s*0/.test(m[2])) continue; // 全屏遮罩
    if (/left\s*:\s*-\d{3,}/.test(m[2])) continue; // 屏外画布
    if (/bottom/.test(m[2])) fixedPages[pg] = (fixedPages[pg] || 0) + 1;
  }
}
ok(Object.keys(fixedPages).sort().join() === BARS.map(b => b[0]).sort().join(), '② 固定底条的页面＝' + Object.keys(fixedPages).join('、') + '，与占位表一致（新增固定条要先进表）');
for (const [pg, dsel, mask] of DRAWERS) {
  const css = strip(fs.readFileSync(P(pg + '/index.wxss'), 'utf8')).replace(/\s+/g, ' ');
  const wx = fs.readFileSync(P(pg + '/index.wxml'), 'utf8');
  const rule = (css.match(new RegExp('(?:^|\\})\\s*' + dsel.replace('.', '\\.') + '\\{([^}]*)\\}')) || [])[1] || '';
  ok(/padding:[^;]*calc\(\d+rpx \+ env\(safe-area-inset-bottom\)\)/.test(rule), '② ' + pg + ' 抽屉 ' + dsel + ' 自带底部安全区内边距');
  const mk = (css.match(new RegExp(mask.replace('.', '\\.') + '\\{([^}]*)\\}')) || [])[1] || '';
  ok(/top:0/.test(mk) && /bottom:0/.test(mk) && /left:0/.test(mk) && /right:0/.test(mk), '② ' + pg + ' 抽屉遮罩 ' + mask + ' 铺满整屏');
  ok(new RegExp('class="' + mask.slice(1) + '"[^>]*wx:if=[^>]*bindtap="[a-zA-Z]+"').test(wx) && new RegExp('class="(?:[^"]*\\s)?' + dsel.slice(1) + '(?:\\s[^"]*)?"[^>]*wx:if=')   /* 2026-11-11 问954：抽屉类名前面多了 sxh 玻璃类，按类名词匹配 */.test(wx), '② ' + pg + ' 抽屉与遮罩都是点开才出，点遮罩关闭');
}
for (const [pg, sel, b, h, pc] of BARS) {
  const css = strip(fs.readFileSync(P(pg + '/index.wxss'), 'utf8')).replace(/\s+/g, '');
    let best = 0;
  for (const m of css.matchAll(/(\.page[^{]*)\{([^{}]*)\}/g)) {
    const pb = m[2].match(/padding-bottom:calc\((\d+)rpx\+env\(safe-area-inset-bottom\)\)/) || m[2].match(/padding:[^;]*calc\((\d+)rpx\+env\(safe-area-inset-bottom\)\)/);
    if (pb) best = Math.max(best, +pb[1]);
  }
  ok(best >= b + h + 16, '② ' + pg + ' 页底占位 ' + best + 'rpx + 安全区 ≥ 条底距 ' + b + ' + 条高 ' + h + ' + 16');
}
// ③ 自定义导航页要有返回
for (const pg of PAGES) {
  const j = fs.readFileSync(P(pg + '/index.json'), 'utf8');
  if (/"navigationStyle"\s*:\s*"custom"/.test(j)) {
    const w = fs.readFileSync(P(pg + '/index.wxml'), 'utf8');
    ok(/navigateBack|bindtap="back|goBack|class="[^"]*\bnavback/.test(w + fs.readFileSync(P(pg + '/index.js'), 'utf8')), '③ ' + pg + ' 自定义导航有返回');
  }
}
ok(PAGES.every(pg => !/"navigationStyle"\s*:\s*"custom"/.test(fs.readFileSync(P(pg + '/index.json'), 'utf8'))), '③ 范围内全是原生导航栏（返回由系统提供），无自定义导航页');
// ④ 数字／编号类不带省略号
const NUMCLS = ['rcode', 'bcode', 'dsc-s', 'lgd', 'hv', 'cv', 'tn', 'tb', 'brem', 'lga', 'tnr', 'gn'];
const NUMPAGE = { climit: ['hn'] }; // inventory 的 .hn 是名称类（允许两行省略），climit 的 .hn 是金额数字
let hit = [];
for (const pg of PAGES) {
  const css = strip(fs.readFileSync(P(pg + '/index.wxss'), 'utf8'));
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*text-overflow\s*:\s*ellipsis[^{}]*)\}/g))
    for (const a of m[1].split(',')) { const c = (a.trim().split(/\s+/).pop().match(/\.([\w-]+)/) || [])[1]; if (NUMCLS.includes(c) || (NUMPAGE[pg] || []).includes(c)) hit.push(pg + ' ' + a.trim()); }
}
ok(hit.length === 0, '④ 数字／编号类 class 无 text-overflow:ellipsis' + (hit.length ? '：' + hit.join('；') : ''));
// ⑤ 返回核查（P20～P34 的 js）：每处 wx.navigateBack 要么带 fail 兜底，要么前面有「上一页就是它」的判断；项目通用返回函数 go.backToParent 需要业务类型与父页，换进来会改目的地，故本批只钉、不换
{
  const GUARD = { invoice: /prev\s*&&\s*prev\.route/ };
  let n = 0;
  for (const pg of PAGES) {
    const js = strip(fs.readFileSync(P(pg + '/index.js'), 'utf8'));
    for (const m of js.matchAll(/wx\.navigateBack\(([^;\n]*)/g)) {
      n++;
      const pre = js.slice(Math.max(0, m.index - 160), m.index);
      ok(/fail\s*:/.test(m[1]) || (GUARD[pg] && GUARD[pg].test(pre)), '⑤ ' + pg + ' 的 wx.navigateBack 带 fail 兜底或有上一页判断：' + m[0].slice(0, 60));
    }
  }
  ok(n === 4, '⑤ 范围内 wx.navigateBack 共 4 处（register 2、detail 1、invoice 1），新增要先过本核查，现为 ' + n);
  const reg = strip(fs.readFileSync(P('register/index.js'), 'utf8'));
  ok((reg.match(/navigateBack\(\{ fail: \(\) => go\('reLaunch', '\/pages\/welcome\/index'/g) || []).length === 2, '⑤ register 两处返回失败时 reLaunch 回首页');
  ok(/wx\.navigateBack\(\{ fail: reload \}\)/.test(strip(fs.readFileSync(P('detail/index.js'), 'utf8'))), '⑤ detail 办完返回失败时就地重取');
}
// ⑥ 320pt 压测修法钉子（P22-4、P23-2、P29-3、P33-2/3）
{
  const W = (pg) => strip(fs.readFileSync(P(pg + '/index.wxss'), 'utf8')).replace(/\s+/g, ' ');
  ok(/\.dh-mid\{[^}]*flex-wrap:wrap/.test(W('detail')) && /\.dh-big\{[^}]*white-space:nowrap/.test(W('detail')), '⑥ detail 吨数不断行、车牌放不下换行（P22-4）');
  ok(/\.cline\{[^}]*flex-wrap:wrap/.test(W('browse')), '⑥ browse 四言窄屏换行不切字（P23-2）');
  ok(/\.cellv\{[^}]*flex-wrap:wrap/.test(W('outimport')) && /\.nin\{[^}]*flex:0 1 auto/.test(W('outimport')), '⑥ outimport 三列输入窄屏单位换行（P29-3）');
  ok(/\.hv\{[^}]*white-space:nowrap/.test(W('dayin')) && /\.ohead\{[^}]*flex-wrap:wrap/.test(W('dayin')) && /@media \(max-width:340px\)\{.*\.ir \.a\{ ?flex:1 1 100%/.test(W('dayin')), '⑥ dayin 金额不断行、车牌行与明细行窄屏换行（P33-2/3）');
}
console.log(bad ? '\n❌ ' + bad + ' 项失败' : '\n全部通过'); process.exit(bad ? 1 : 0);
