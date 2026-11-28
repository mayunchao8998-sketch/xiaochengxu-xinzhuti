// d144 — U1 emptydraw: invoice + settle 页添加空态组件
var fs = require('fs'), path = require('path');
var ok = (v, m) => { if (!v) throw new Error('FAIL: ' + m); console.log('  ✓ ' + m); };
var P = f => path.resolve(__dirname, '..', f);

console.log('d144 · emptydraw (invoice/settle)');

// invoice
var ivJson = fs.readFileSync(P('miniprogram/pages/invoice/index.json'), 'utf8');
ok(/"emptydraw"/.test(ivJson), 'invoice 注册了 emptydraw');
var ivWxml = fs.readFileSync(P('miniprogram/pages/invoice/index.wxml'), 'utf8');
ok(/<emptydraw/.test(ivWxml), 'invoice wxml 有 emptydraw');

// settle
var stJson = fs.readFileSync(P('miniprogram/pages/settle/index.json'), 'utf8');
ok(/"emptydraw"/.test(stJson), 'settle 注册了 emptydraw');
var stWxml = fs.readFileSync(P('miniprogram/pages/settle/index.wxml'), 'utf8');
ok(/<todaycard wx:if="\{\{todayOk\}\}"/.test(stWxml) && !/<emptydraw/.test(stWxml), 'D09已定结算页用今天要处理，不再摆旧空态插图');

console.log('d144 全部通过');
