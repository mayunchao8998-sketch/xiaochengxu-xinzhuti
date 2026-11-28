// d3343 · 问088 L434 财务 Excel 本机差异看板：本机读 xlsx、本机对比，文件不上传不入库，5MB 上限
// 反证：差额方向/对平判定改了、上限放宽、页面把文件送云、服务端接收文件、入口不挂，对应断言变红。
const L = require('./lib_d313x');
const fs = require('fs'), zlib = require('zlib');
L.mutate({
  sign: ['miniprogram/pages/monthtrial/recon.js', 'const d = by[code].fen - fin;', 'const d = fin - by[code].fen;'],
  cap: ['miniprogram/pages/monthtrial/recon.js', 'const MAX_MB = 5;', 'const MAX_MB = 50;'],
  cloud: ['miniprogram/pages/monthtrial/diff.js', "wx.getFileSystemManager().readFileSync(f.path)", "wx.cloud.uploadFile({ cloudPath: 'fx/' + f.name, filePath: f.path })"],
  gate: ['cloudfunctions/api/index.js', "if (!isActive(me) || !isBoss(me) || (unitScope(me) && me._bookView !== true)) return fail(NOPE_MSG);\n  const orders = (await getAllOrders({ voided: _.neq(true), mode: 'out' }, 'date', 'desc')).filter(ownBook(me));", "if (!isActive(me)) return fail(NOPE_MSG);\n  const orders = (await getAllOrders({ voided: _.neq(true), mode: 'out' }, 'date', 'desc')).filter(ownBook(me));"],
  entry: ['miniprogram/pages/monthtrial/diff.wxml', 'bindtap="pickFx"><text class="zp gi">', 'bindtap=""><text class="zp gi">']
});
const X = require('../miniprogram/pages/monthtrial/xlsxlocal.js');
const C = require('../miniprogram/pages/monthtrial/recon.js');
// 1 解压：固定与动态 Huffman 都与 zlib 一致
const src = Buffer.from('JH-1012-03 某某钢构 160000.00 abcabcabc '.repeat(60));
L.ok(Buffer.from(X.inflate(new Uint8Array(zlib.deflateRawSync(src, { strategy: zlib.constants.Z_FIXED })), 0, src.length)).equals(src) && Buffer.from(X.inflate(new Uint8Array(zlib.deflateRawSync(src)), 0, src.length)).equals(src), '1 本机解压与 zlib 逐字一致（固定、动态两种编码）');
// 2 真文件：样表读得出行、中文不乱
const rows = X.rowsOf(new Uint8Array(fs.readFileSync(__dirname + '/_ref/收发存报表-样表-20261015.xlsx')));
L.ok(rows.length >= 40 && /收发存报表/.test(rows[0][0]), '2 本机读真实 xlsx：行数 ' + rows.length + '，首格含「收发存报表」');
let bad = false; try { X.rowsOf(new Uint8Array([1, 2, 3, 4])); } catch (e) { bad = /不是 xlsx/.test(e.message); }
L.ok(bad, '3 非 xlsx 抛「不是 xlsx」，页面说读不了这份表');
// 4 对比
const tbl = [['对账单'], ['序号', '提货单号', '客户', '含税金额'], [1, 'JH-1', 'a', '144,800.00'], [2, 'JH-2', 'b', '69300'], [3, 'JH-3', 'c', '10.00'], [4, 'JH-9', 'z', '5.00'], [5, 'JH-1', 'a', '1.00']];
const sys = [{ code: 'JH-1', party: '某某钢构', fen: 16000000 }, { code: 'JH-2', party: '某某机械', fen: 6930000 }, { code: 'JH-3', party: '某某钢构', fen: 1000 }, { code: 'JH-7', party: 'x', fen: 100 }];
const r = C.compare(tbl, sys);
L.ok(r.ok && r.diffN === 1 && r.okN === 2 && r.sumFen === 1520000 && r.top[0].code === 'JH-1' && r.top[0].diffFen === 1520000, '4 差额＝系统 − 财务；对平 2、差异 1；系统没有的单号与重复行不算：' + JSON.stringify([r.diffN, r.okN, r.sumFen]));
L.ok(C.compare([['x', 'y']], sys).ok === false && C.fenOf('1,234.5') === 123450 && C.fenOf('abc') === null && C.yuan(28640 * 100) === '28,640.00', '5 认不出两列给错；千分位金额按分整数；元 2 位加千分位');
const v = C.view(r);
L.ok(v.cells.map(c => c.k).join() === '差异项,差异金额（元）,对平（项）' && v.cells[1].v === '15,200.00' && v.top[0].cells.map(c => c.k + c.v).join() === '系统（元）160,000.00,财务（元）144,800.00,差额（元）15,200.00', '6 数格标签带单位、对齐预览的 15,200.00／160,000.00／144,800.00');
const lv = C.limitView(8.2 * 1048576);
L.ok(lv.cells.map(c => c.k + c.v).join() === '文件大小（MB）8.2,上限（MB）5.0' && C.MAX_MB === 5, '7 超限给大小和上限（8.2／5.0）');
const js = L.src('miniprogram/pages/monthtrial/diff.js'), wx = L.src('miniprogram/pages/monthtrial/diff.wxml'), css = L.src('miniprogram/pages/monthtrial/diff.wxss').split('问088 L434')[1] || '';
L.ok(/readFileSync\(f\.path\)/.test(js) && !/uploadFile|cloudPath|callFunction/.test(js) && /Number\(f\.size\) > RC\.MAX_MB \* 1048576/.test(js), '8 页面只在本机读文件，不上传；超 5MB 先拒');
L.ok(/带去问 AI/.test(wx) && /askFx/.test(js) && /只带汇总数字，不带文件内容/.test(js), '9 「带去问 AI」只带汇总数字');
const ix = L.src('cloudfunctions/api/index.js'), seg = ix.slice(ix.indexOf('async function actQReconAmounts'), ix.indexOf('async function actQPlanRepair'));
L.ok(/!isBoss\(me\) \|\| \(unitScope\(me\) && me\._bookView !== true\)\) return fail\(NOPE_MSG\)/.test(seg) && !/\.add\(|\.set\(|\.update\(|e\.file|fileID/.test(seg) && /case 'qReconAmounts':/.test(ix), '10 服务端只读、只运维和公司领导（问1300-05 起切账视图才放行，问1305-156）、没有接收文件的口子');
L.ok(/选择财务 Excel/.test(wx) && /wx:if="\{\{!fx\}\}"><view class="gcap-b fx-b [^"]*"[^>]*bindtap="pickFx"><text class="zp gi">/.test(wx) && /仅本机处理/.test(wx) && /文件超限/.test(wx) && /换一份/.test(wx), '11 入口、仅本机处理标签、超限卡、换一份');
L.ok(!/·/.test(wx) && /\.lite \.fx-b/.test(css) && /env\(safe-area-inset-bottom\)/.test(css) && !/rgba\(92,170,172,\.(?:[5-9])/.test(css), '12 不用「·」；.lite 降级帧；底部条让出安全区；青瓷透明度 ≤ .45');
const sp = (css.match(/(?:margin(?:-[a-z]+)?|padding(?:-[a-z]+)?|min-height|gap|height|left|right|bottom)\s*:[^;}]*/g) || []).join(' ').replace(/calc\([^)]*\)/g, '').match(/(\d+)rpx/g) || [];
L.ok(sp.length >= 6 && sp.every(x => parseInt(x, 10) % 8 === 0), '13 间距 8 的倍数：' + sp.filter(x => parseInt(x, 10) % 8).join());
L.done(__filename, { sign: 1, cap: 1, cloud: 1, gate: 1, entry: 1 });
