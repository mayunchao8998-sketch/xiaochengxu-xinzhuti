// d2056 · 2026-10-16 N2：riskFirst 不把「报价高于现售价」这类好消息当风险句；真亏损句仍挪第一句
//   m1 好消息句不加「有亏损风险」、不补选项行（原样返回）
//   m2 进价高于现售价（真倒挂）仍挪到第一句并补选项
//   m3 低于成本、倒挂、亏 N 元 照旧命中
//   m4 反证：D2056_REVERT=1 换回旧正则，m1 必须红
const fs = require('fs');
if (process.env.D2056_REVERT === '1') {
  const rd = fs.readFileSync;
  fs.readFileSync = function (f, ...rest) {
    const t = rd.call(this, f, ...rest);
    if (typeof t !== 'string' || !/cloudfunctions\/ai\/style\.js$/.test(String(f))) return t;
    const a = "(成本|进价|采购价|入库价|拿货价)[^，。；！\\n]{0,6}高于(现售价|售价|\\s*\\d)";
    if (t.indexOf(a) < 0) { console.log('撤修锚点没找到'); process.exit(3); }
    return t.split(a).join('高于(现售价|售价|\\s*\\d)');
  };
}
require('./clock_fixed');
const sty = require('../cloudfunctions/ai/style.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const me = { role: 'boss' };
const good = '这单报价高于现售价 30 元/吨，每吨毛利 120 元。';
const o1 = sty.polish(good, me, '这单毛利多少');
ok(o1.indexOf('有亏损风险') < 0 && o1.indexOf('选项：') < 0, 'm1 好消息句不加风险前缀、不补选项：' + JSON.stringify(o1));
const o2 = sty.polish('今天挂牌平稳。进价高于现售价 40 元/吨，每吨亏 40 元。', me, '这单毛利多少');
ok(/^有亏损风险|^进价高于/.test(o2) && o2.indexOf('选项：') >= 0, 'm2 进价高于现售价仍是风险：' + JSON.stringify(o2));
['这单低于成本 50 元/吨。', '价格倒挂 80 元/吨。', '这单亏 3000 元。'].forEach(t => ok(sty.polish(t, me, '这单毛利多少').indexOf('选项：') >= 0, 'm3 照旧命中：' + t));
console.log(bad ? '\n有失败 ' + bad : '\n全部通过');
process.exit(bad ? 1 : 0);
