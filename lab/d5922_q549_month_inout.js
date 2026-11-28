// -*- coding: utf-8 -*-
// 问549：「N 月进出」三格各在等宽列内居中、侧距与上下卡片对齐（0）；空值吨数一律 3 位小数（0.000，不是 0.0）。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..', 'miniprogram/pages/stock');
const js = fs.readFileSync(path.join(R, 'index.js'), 'utf8'), wxss = fs.readFileSync(path.join(R, 'index.wxss'), 'utf8');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const al = x => /\.mm\{ display:flex; padding:0; /.test(x) && /\.mm \.mc\{ flex:1; min-width:0; text-align:center; \}/.test(x);
const dec = x => /return \{ cars: 0, w: '0\.000' \}/.test(x) && /todayIn: \{ n: 0, w: '0\.000'/.test(x) && /todayOut: \{ n: 0, w: '0\.000'/.test(x) && /mprev: \{ in: '0\.000', out: '0\.000', direct: '0\.000' \}/.test(x);
ok(al(wxss), '三格居中、块侧距 0'); ok(dec(js), '空值吨数 0.000（pick／todayIn／todayOut／mprev）');
ok(!/w: '0\.0'/.test(js) && !/in: '0\.0'/.test(js), '页内没有残留的吨数 0.0 字面量');
ok(!al(wxss.replace('text-align:center; }', 'text-align:left; }')), '反证：改回左对齐照红');
ok(!al(wxss.replace('.mm{ display:flex; padding:0;', '.mm{ display:flex; padding:0 8rpx;')), '反证：侧距缩进回 8rpx 照红');
ok(!dec(js.replace("return { cars: 0, w: '0.000' }", "return { cars: 0, w: '0.0' }")), '反证：pick 空值改回 0.0 照红');
console.log(bad ? '\n❌ d5922 红' : '\n✅ d5922 全过'); process.exit(bad ? 1 : 0);
