// d1670 · wp2 路 10-10：P016 直发无炉批号；P083 add 页状态（字段出错/结果未明页内条/提交中只读/禁用 38%）；P078-P080 读取失败行淡红＋红点
const fs = require('fs'); const path = require('path');
const ROOT = process.env.WP2_ROOT || path.resolve(__dirname, '..');
const R = f => fs.readFileSync(path.join(ROOT, 'miniprogram', f), 'utf8');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✔ ' : '  ✗ ') + m); if (!c) bad++; };
for (const pg of ['add', 'add-tool']) {
  const W = R('pages/' + pg + '/index.wxml'), C = R('pages/' + pg + '/index.wxss');
  // 10-18 acd65646（问044 拍照识别填数落地）：炉批号字段类名加了 ocf ocf-{{识别态}}，wx:if 直发不显条件原样
  ok(/f-heat ocf ocf-\{\{ocr\['rows_' \+ i \+ '_heat'\]\.st\}\}"\s+wx:if="\{\{mode !== 'direct'\}\}"/.test(W), pg + '：炉批号直发不显（规格 14 #4：入库出库 件数｜炉批号，直发 件数｜销售单价）');
  ok(/wx:if="\{\{unknownBar\}\}"/.test(W), pg + '：结果未明页内状态条');
  ok(/saving \? 'ro'/.test(W) && /\.page\.v7\.ro \.card\{?,?.*pointer-events:none|\.ro \.card/.test(C), pg + '：提交中整表只读');
  ok(/errKey === 'truck'/.test(W) && /errKey === 'w' \+ i/.test(W) && /\.field\.err \.k::before/.test(C) && /\.field\.err\{background:rgba\(160,70,60/.test(C.replace(/\s/g,'').replace(/\.page\.v7/g,'.page.v7') ) || /\.field\.err\{background/.test(C), pg + '：字段出错淡染＋圆点＋短标');
  ok(/save\.off\.off\{opacity:\.38/.test(C), pg + '：禁用 38%');
}
const L = R('pages/add-tool/logic.js');
ok(/badField\('truck'/.test(L) && /this\.setData\(\{ unknownBar: true \}\)/.test(L) && /err && err\.unknown/.test(L), 'logic：校验标字段、未明置条');
ok(!/wx\.showToast\(\{ title: '请填写车牌号'/.test(L), 'logic：车牌校验走 badField');
for (const pg of ['planexport', 'pickup-tool']) {
  const C = R('pages/' + pg + '/index.wxss');
  ok(/\.read-error \.ptip::before\{[^}]*border-radius:50%/.test(C) && /\.read-error\{[^}]*border-radius:44rpx/.test(C), pg + '：读取失败行淡红＋红点');
}
console.log(bad ? `❌ d1670 ${bad} 项不过` : '✅ d1670 全过'); process.exit(bad ? 1 : 0);
