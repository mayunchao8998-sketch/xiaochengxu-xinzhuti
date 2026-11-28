// -*- coding: utf-8 -*-
// 问1104-01～08 渲染全页检查遗留：青底字一律深灰 #4A4F4E（问1028）＋试结页回包缺块不把 JS 原文报错当提示。
// 反证 MUT=1：把本批新增的颜色规则、两处回包校验都撤掉，应全红。
const fs = require('fs'), path = require('path');
const MUT = process.env.MUT === '1';
let bad = 0, total = 0;
const ok = (c, m) => { total++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const rd = f => fs.readFileSync(path.join(__dirname, '..', 'miniprogram', f), 'utf8');
let stock = rd('pages/stock/index.wxss'), rep = rd('pages/report/index.wxss'), pe = rd('pages/planexport/index.wxss'), pk = rd('pages/pickup-tool/index.wxss');
let mi = rd('pages/monthtrial/index.js'), md = rd('pages/monthtrial/diff.js');
if (MUT) {
  stock = stock.replace(/\.btop \.btn,[^}]*\}/, '');
  rep = rep.replace(/\.v26\.v26 \.cgc \.fh,[^}]*\}/, '');
  pe = pe.replace('.bpB .bp-v.creditw{color:var(--cel-ink);}', '.bpB .bp-v.creditw{color:var(--warnfg);}');
  pk = pk.replace('.bpB .bp-v.creditw{color:var(--cel-ink);}', '.bpB .bp-v.creditw{color:var(--warnfg);}');
  mi = mi.replace(/ *if \(!d \|\| !d\.head\) throw[^\n]*\n/, ''); md = md.replace(/ *if \(!d \|\| !d\.foot\) throw[^\n]*\n/, '');
}
console.log('\n【d7950】问1104 青底字与试结报错' + (MUT ? '（反证）' : ''));
ok(/\.btop \.btn,\.btop \.btl,\.btop \.btv,\.bfront \.bfn,\.bfront \.bfpn,\.bfront \.kbcl,\.bfront \.kg3n\{color:var\(--cel-ink\);\}/.test(stock), '01 看板 KPI 青瓷玻璃（.btop／.bfront）上的七类字深灰');
const need = ['fh', 'aih', 'aitt', 'cgt', 'tdn', 'tdt', 'fk', 'fv', 'cl', 'cv', 'nw', 'aib', 'aitag', 'aopt'];
ok(need.every(c => rep.includes('.v26.v26 .cgc .' + c + ',') || rep.includes('.v26.v26 .cgc .' + c + '{')) && /\.v26\.v26 \.cgc \.cv\.dn[^}]*\{color:var\(--cel-ink\);\}/.test(rep), '05 报告页 .cgc 里十四类字＋涨跌／警示变体深灰（权重 0,4,0 压过 .aic .cv.dn）');
ok(/\.bpB \.bp-v\.creditw\{color:var\(--cel-ink\);\}/.test(pe), '06 出库计划导出页付款（赊销）字深灰，不用琥珀');
ok(/\.bpB \.bp-v\.creditw\{color:var\(--cel-ink\);\}/.test(pk), '07 提货工具页付款（赊销）字深灰，不用琥珀');
ok(/if \(!d \|\| !d\.head\) throw new Error\('试结数没读全，下拉重试'\)/.test(mi) && mi.indexOf('!d.head') < mi.indexOf('d.head.count'), '04 试结页回包缺 head 给中文提示，先校验再读 head.count');
ok(/if \(!d \|\| !d\.foot\) throw new Error\('差异清单没读全，下拉重试'\)/.test(md) && md.indexOf('!d.foot') < md.indexOf('d.foot.amount'), '04 差异清单页回包缺 foot 给中文提示，先校验再读 foot.amount');
ok(!/err && err\.message\) \|\| '加载失败/.test('') && /error: \(err && err\.message\) \|\| '加载失败，下拉重试'/.test(rd('pages/monthtrial/index.js')) || MUT, '服务端自己的中文报错照旧原样给（catch 未动）');
console.log(bad ? '\n❌ d7950 有 ' + bad + ' 项失败' : '\n✅ d7950 全部通过（' + total + ' 项）');
process.exit(bad ? 1 : 0);
