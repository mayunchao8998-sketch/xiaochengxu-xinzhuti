// d1634 · E13c 条4（profit）：数字照 23-profit 定稿预览——千分位整数（每吨 +93、保本价 3,057、实收 3,150）、毛利率一位小数无「+」、
// 参考区间用「—」、交货地区行只写地区名＋›（运费不在行里）。页面真本经 d1627 接真 api 取数后核对。
const fs = require('fs'), path = require('path'), cp = require('child_process');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
cp.execFileSync('node', [path.join(__dirname, 'd1627_ai_t23_rich_dump.js')], { stdio: 'pipe' });
const d = JSON.parse(fs.readFileSync(path.join(__dirname, 'render_out/ai_t/_data/p23n_profit.json'), 'utf8')).data, o = d.one || {};
ok(/^[+−]?\d{1,3}(,\d{3})*$/.test(o.unit), '每吨＝整数（' + o.unit + '）');
ok(/^\d{1,3}(,\d{3})*$/.test(o.even) && /^\d{1,3}(,\d{3})*$/.test(o.net), '保本价／实收＝千分位整数（' + o.even + '／' + o.net + '）');
ok(/^\d+\.\d%$/.test(o.rate), '毛利率一位小数、盈利不带「+」（' + o.rate + '）');
const js = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/profit/index.js'), 'utf8');
ok(/AI\.money\(a\.low\) \+ '—' \+ AI\.money\(a\.high\)/.test(js), '参考区间写法 低—高');
const wx = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/profit/index.wxml'), 'utf8');
// 问807 裁定②：全站通用小图标换集中遮罩图标，行尾「›」文字字符改成 <text class="zf"></text>（icons.wxss），同一位置；行里仍只有地区名＋箭头，不带运费
ok(/<view class="fv2">\{\{region\}\} <text class="zf"><\/text><\/view>/.test(wx) && !/\{\{region\}\}[^<]*›/.test(wx), '交货地区行＝「地区 ›」（箭头为 zf 集中图标，无「›」字符）');
console.log(bad ? '❌ d1634 失败 ' + bad + ' 项' : '✅ d1634 全部通过'); process.exit(bad ? 1 : 0);
