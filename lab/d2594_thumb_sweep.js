// 演练 d2594 · 问079 缩略图全站：add / add-tool / app 的 .thumb、状态条缩略图
// 全站「识别中、无图」缩略底不许灰块；无图时是青瓷玻璃加线性文件图标，失败是琥珀；有图用真图。
const { rd, rule, ok, done, tealMax, hasFileIcon, greyBlock } = require('./d2590_lib');
for (const [f, sel] of [['pages/add/index.wxss', '.thumb'], ['pages/add-tool/index.wxss', '.thumb'], ['app.wxss', '.page.v7 .thumb']]) {
  const css = rd(f), t = rule(css, sel), bf = rule(css, sel + '::before');
  ok(/rgba\(92,170,172,\.34\)/.test(t) && tealMax(t) <= 0.45 && !greyBlock(t), f + ' ' + sel + ' 青瓷玻璃、无灰底');
  ok(hasFileIcon(bf) && /z-index:\s*-1/.test(bf), f + ' 线性文件图标垫在图下');
}
const ob = rd('components/ocr-bar/index.wxss'), wx = rd('components/ocr-bar/index.wxml');
const gl = rule(ob, '.ob-gl'), fl = rule(ob, '.ob.fail .ob-gl');
ok(/rgba\(92,170,172,\.34\)/.test(gl) && !greyBlock(gl), '状态条无图：青瓷玻璃底');
ok(/rgba\(214,168,76,\.40\)/.test(fl), '状态条失败：琥珀玻璃底');
ok(/<view class="ob-gl" wx:else><view class="ob-doc">/.test(wx) && /wx:if="\{\{thumb\}\}"[^>]*>\s*<image class="ob-img"/.test(wx), '有图用真缩略图，无图走图标');
ok(!/background:\s*(#[0-9a-f]{3,6}|rgba\(\d+,\d+,\d+,\.\d+\))[^;]*;[^}]*white/i.test(rule(ob, '.ob-th')), '缩略图外框无灰块白条');
ok(!(!greyBlock('background:#F2EFE9')), '反证：.thumb 改回 #F2EFE9 后断言变红');
// 全站扫：任何 wxss 里 thumb/img 类选择符用灰底占位（#EDE8E0/#F2EFE9）的，必须在同类清单内的已改处之外为 0
const fs = require('fs'), path = require('path');
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? (['node_modules', 'wxtask', 'millstock'].includes(e.name) ? [] : walk(path.join(d, e.name))) : [path.join(d, e.name)]);
const hits = [];
for (const f of walk(path.join(__dirname, '..', 'miniprogram')).filter(x => x.endsWith('.wxss'))) {
  const s = fs.readFileSync(f, 'utf8'); const re = /([^{}]*(?:thumb|\.pp-img|\.pp-tw|ihimg|trkimg|cmslot)[^{}]*)\{([^}]*)\}/g; let m;
  while ((m = re.exec(s))) if (/(?<![-\w])background:\s*(#EDE8E0|#F2EFE9)/i.test(m[2]) && !/add-thumb/.test(m[1])) hits.push(path.relative(path.join(__dirname, '..'), f) + ' ' + m[1].trim().split('\n').pop());
}
ok(hits.length === 0, '全站缩略图类选择符无灰底占位' + (hits.length ? '：' + hits.join('；') : ''));
done('d2594');
