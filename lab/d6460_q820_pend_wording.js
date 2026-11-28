// -*- coding: utf-8 -*-
// d6460 · 问820 看板「吨待核」文案与算法一致：待核吨（同日先后不明、此前无货、缺进价、缺售价）收入和成本都不计入毛利，
//   不是「没有进价」，也不会让利润「偏高」。断言：看板这行文案写待核、不计入毛利，不含「偏高」「没有进价」；全站（闻喜库除外）不再有同类说法。
// 反证：内存里把文案换回含「偏高」「没有进价」必须变红（不改文件）
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
console.log('\n【d6460】问820 待核吨文案');
const frozen = f => /[\\/]pages[\\/](wxtask|millstock)[\\/]/.test(f);
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => {
  const p = path.join(d, e.name);
  if (e.isDirectory()) return (e.name === 'node_modules' ? [] : walk(p));
  return /\.(js|wxml|json)$/.test(e.name) ? [p] : [];
});
const files = ['miniprogram', 'cloudfunctions', 'shared'].flatMap(d => fs.existsSync(path.join(ROOT, d)) ? walk(path.join(ROOT, d)) : []).filter(f => !frozen(f));
// 同类说法：把待核吨说成「没有进价」或让利润「偏高」
const BAD = /吨\s*没有进价|吨\s*没进价|利润偏高|毛利偏高|没有进价[，,、；;]?\s*(利润|毛利)/;
const scanAll = read => files.filter(f => BAD.test(read(f))).map(f => path.relative(ROOT, f));
const wxmlOf = read => (read(path.join(ROOT, 'miniprogram/pages/stock/index.wxml')).match(/<view class="kg3 kgpend"[^>]*>.*?<\/view>/) || [''])[0];
const check = read => {
  const line = wxmlOf(read), r = [];
  if (!/kpi\.noAvg/.test(line)) r.push('看板待核短标找不到 kpi.noAvg');
  // 问1184-03：问1166 全站不显待核，看板短标改为「缺进价或售价（吨）」；新口径同样钉死标签，并加一条：短标里不许再出现「待核」
  if (!/缺进价或售价（吨）/.test(line)) r.push('看板短标没写「缺进价或售价（吨）」：' + line);
  if (/待核/.test(line)) r.push('看板短标不许再出现「待核」（问1166）：' + line);
  if (/偏高|没有进价/.test(line)) r.push('看板文案含「偏高」或「没有进价」：' + line);
  scanAll(read).forEach(f => r.push('全站同类说法：' + f));
  return r;
};
const real = f => fs.readFileSync(f, 'utf8');
const r0 = check(real);
ok(r0.length === 0, '看板文案与全站扫描通过' + (r0.length ? '；' + r0.join('；') : ''));
ok(files.length > 100, '扫描文件数 ' + files.length);
// 导出说明里的待核口径写全四种
ok(/缺进价或缺售价（含同日先后不明、此前无货）只算缺的那部分/.test(real(path.join(ROOT, 'cloudfunctions/ai/bizexport.js'))), 'AI 导出说明的待核口径写全四种，且写明只算缺的那部分');
// 问1093-12（问972）：看板那句灰字改成可点短标「待核（吨）」，原因、单号、磅差占比进半屏（d7931 钉死）；这里只钉旧灰句不许回来
ok(!/吨出库待核\{\{kpi\.noAvgCoil\}\}，不计入毛利/.test(real(path.join(ROOT, 'miniprogram/pages/stock/index.wxml'))), '看板不再有整句待核灰字');
// 反证
const stockWx = path.join(ROOT, 'miniprogram/pages/stock/index.wxml');
// 问1184-03：只换标签节点（>…<），不误中页内注释里同样的字
const swap = (from, to) => f => { const s = real(f); return f === stockWx ? s.replace('>' + from + '<', '>' + to + '<') : s; };
[['换回「偏高」', swap('缺进价或售价（吨）', '利润偏高')], ['换回「没有进价」', swap('缺进价或售价（吨）', '吨没有进价')], ['去掉「缺进价或售价（吨）」', swap('缺进价或售价（吨）', '')], ['换回「待核（吨）」', swap('缺进价或售价（吨）', '待核（吨）')]].forEach(([n, rd]) => {
  ok(check(rd).length > 0, '反证：' + n + ' 变红');
});
console.log(bad ? '\n❌ d6460 有 ' + bad + ' 项失败' : '\n✅ d6460 全部通过');
process.exit(bad ? 1 : 0);
