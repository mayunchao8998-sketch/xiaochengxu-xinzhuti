// d863 — 静态：非闻喜库的每个选图/选表上传点都接了闸；闻喜库两页不引
var fs = require('fs'), path = require('path');
var ok = (v, m) => { if (!v) throw new Error('FAIL: ' + m); console.log('  ✓ ' + m); };
var R = f => fs.readFileSync(path.resolve(__dirname, '..', f), 'utf8');
console.log('d863 · 各上传点接闸');
// 终版合并：components/verify-sheet 已被 ws e37bb64（D28）整件删除，从清单里拿掉
var IMG = ['pages/add-tool/sheets/lookup-sheet', 'pages/add-tool/sheets/saleinvoice-sheet', 'pages/lookup', 'pages/saleinvoice',
  'pages/inventory', 'pages/import', 'pages/plan', 'pages/detail', 'pages/add'];
IMG.forEach(d => { ok(/utils\/upimg\.js/.test(R('miniprogram/' + d + '/index.js')) && /UP\.prep(All)?\(/.test(R('miniprogram/' + d + '/index.js')), d + ' 图片先压缩再判 7MB'); });
// 2026-10-26 分诊（演练过时·A类）：问138 pages/plan/logic.js 已挪到 pages/add-tool/logic-plan.js，路径随之换，仍逐个核含 UP.prep
['pages/add-tool/logic-plan.js', 'pages/add-tool/logic.js'].forEach(d => ok(R('miniprogram/' + d).indexOf('UP.prep') > 0, d + ' 同步生成'));
var TAB = ['pages/add-tool/sheets/settle-sheet', 'pages/add-tool/sheets/lookup-sheet', 'pages/add-tool/sheets/invoice-sheet', 'pages/add-tool/sheets/saleinvoice-sheet', 'pages/outimport', 'pages/lookup',
  'pages/saleinvoice', 'pages/inventory', 'pages/settle', 'pages/import', 'pages/invoice'];
TAB.forEach(d => ok(/okSize\(f,/.test(R('miniprogram/' + d + '/index.js')), d + ' 表格有 okSize'));
ok(/MAX_MB = 20/.test(R('miniprogram/utils/filesize.js')), '表格闸 20MB');
ok(/MAX_IMG = 7 \* 1024 \* 1024/.test(R('miniprogram/utils/upimg.js')), '图片闸 7MB');
['pages/wxtask', 'pages/millstock'].forEach(d => ok(!/upimg|filesize/.test(R('miniprogram/' + d + '/index.js')), d + ' 不引闸（闻喜库不碰）'));
console.log('d863 通过');
