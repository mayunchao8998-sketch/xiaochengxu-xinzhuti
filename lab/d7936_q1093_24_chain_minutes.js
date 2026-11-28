// -*- coding: utf-8 -*-
// 问1093-24（问969）：出库单详情时间线每个已完成节点写到分钟「11/10 14:32」（北京时间），未到的留空；取真实时间字段，没有字段的取日志同名那条。
// 反证：MUT=1 把登记节点换回只出日期的 md()，应变红。 用法：UNITSTOCK_LEGACY_NEW=1 node lab/d7936_q1093_24_chain_minutes.js
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..', 'miniprogram') + '/';
let s = fs.readFileSync(R + 'pages/detail/index.js', 'utf8');
if (process.env.MUT === '1') s = s.replace("const reg = { k: '登记', t: hm(d.createTime) || md(o.date) };", "const reg = { k: '登记', t: md(o.date) };").replace("hm(d.exportTime) || md(o.exportYmd)", "md(o.exportYmd)");
let bad = 0, total = 0;
const ok = (c, m) => { total++; if (!c) bad++; console.log((c ? '  ✅ ' : '  ❌ ') + m); };
console.log('【d7936】问1093-24 出库单时间线到分钟' + (process.env.MUT === '1' ? '（反证）' : ''));
// 取出 hm 本体真跑：北京时间 UTC+8
const hmSrc = (/const hm = \(v\) => \{[^\n]*\};/.exec(s) || [''])[0];
const stamp = v => { if (!v) return ''; const t = new Date(new Date(v).getTime() + 8 * 3600000).toISOString(); return t.slice(0, 10) + ' ' + t.slice(11, 16); };
let hm = null; try { hm = new Function('stamp', hmSrc.replace('const hm =', 'return') ) (stamp); } catch (e) {}
ok(typeof hm === 'function' && hm('2026-11-10T06:32:00.000Z') === '11/10 14:32', 'hm：UTC 06:32 → 北京「11/10 14:32」');
ok(typeof hm === 'function' && hm(null) === '' && hm('') === '', 'hm：没有时间给空，不编');
const chainSrc = (/const chain = \(function \(\) \{[\s\S]*?\n        \}\)\(\);/.exec(s) || [''])[0];
ok(/k: '登记', t: hm\(d\.createTime\)/.test(chainSrc), '登记取 createTime 到分钟');
ok(/k: '提货单', t: [^\n]*hm\(d\.exportTime\)/.test(chainSrc), '提货单取 exportTime 到分钟');
ok(/k: '库房出库单', t: hm\(wbLast/.test(chainSrc) && /d\.wbBills/.test(s), '库房出库单取盖章单最后一张的上传时间');
ok(/k: '库管确认', t: hm\(d\.wbConfirmTime \|\| lastLog\(\['库管确认出库单'\]\)\)/.test(chainSrc), '库管确认取 wbConfirmTime，缺则取日志「库管确认出库单」');
ok(/k: '销售结算', t: hm\(lastLog\(\['开销售结算单'\]\)\)/.test(chainSrc), '销售结算取日志「开销售结算单」');
ok(/if \(c\.s !== 'done'\) c\.t = ''/.test(s), '未走完的节点时间一律清空');
ok(/c\.tl = \/\^\\d\{2\}\\\/\\d\{2\} \\d\{2\}:\\d\{2\}\$\/\.test\(c\.t\)/.test(s), '窄屏：日期／时分分两行（tl），t 仍是「11/10 14:32」单行');
console.log(bad ? '\n❌ d7936 有 ' + bad + ' 处不对（共 ' + total + ' 项）' : '\n✅ d7936 全部通过（' + total + ' 项）');
process.exit(bad ? 1 : 0);
