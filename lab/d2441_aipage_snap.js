// 2026-10-17 P84 拍单据：按岗位只出本岗类型；不一致格不带入；已带入项数与格数一致；snap 页越权进不去；输入栏有圆钮且有热区；
// 反证：临时放开岗位表／让不一致格也带入，对应条必须红。
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..', 'miniprogram');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗ ' + m); } };
const rd = p => fs.readFileSync(path.join(R, p), 'utf8');
function load() { const p = path.join(R, 'pages/aiask/aisnap.js'); delete require.cache[p]; return require(p); }
function suite(tag) {
  const AS = load();
  ok(AS.typesOf('sales').map(x => x.k).join() === 'settle,saleInvoice', tag + '业务经理只出 结算单／销项发票');
  ok(AS.typesOf('purchase').map(x => x.k).join() === 'ship,inInvoice,settle', tag + '物采三类');
  ok(AS.typesOf('keeper').map(x => x.k).join() === 'outBill,inBill,arrive', tag + '库管出库资料、入库单、到货单');
  ok(AS.typesOf('guest').length === 0 && AS.typesOf('wenxi').length === 0, tag + '客户和闻喜库没有拍单据');
  const rs = AS.rows('saleInvoice', { no: 'A1', buyer: '甲公司', inc: 1000, date: '' }, { no: 'A1', buyer: '甲公司', inc: 1000.004, date: '2026-10-01' });
  ok(rs.length === 5 && rs.filter(x => x.info).map(x => x.key).join() === 'taxRate' && rs.filter(x => x.diff).map(x => x.key).join() === 'date', tag + '只有 AI 读空的开票日标黄');
  const rs2 = AS.rows('saleInvoice', { no: 'A1', inc: 900 }, { no: 'A1', inc: 1000, buyer: 'x', date: 'd' });
  const c = AS.carry(rs2);
  ok(c.n === 1 && c.vals.inc === '' && c.vals.no === 'A1', tag + '金额不一致留空，已带入项数 = 带入格数');
  ok(AS.rows('saleInvoice', null, { no: 'A1' }).every(x => x.diff || x.info), tag + 'AI 没读出时全部标黄');
}
suite('');
// 页面静态
const js = rd('pages/aiask/snap/index.js');
ok(/AS\.typesOf\(getRole\(\)\)\.some\(/.test(js) && /t\.photo/.test(js), 'snap 页进页即校验本岗类型');
ok(/leave\(\)/.test(js) && /goHome/.test(js), 'snap 页能返回，无上一页落首页');
ok(/cancel\(\)/.test(rd('pages/aiask/snap/index.wxml').replace(/bindtap="cancel"/, 'cancel()')), 'snap 页识别中有取消');
ok(/\.cbtn\{[^}]*height:88rpx/.test(rd('pages/aiask/snap/index.wxss')), '取消钮热区 88rpx');
// 换钉（L327 输入条改版，圆钮 .snapb 已删）：拍单据入口并进 + 菜单，钉 .plusb 圆钮热区 88rpx 与菜单行 .snr 高 ≥88rpx，且 wxml 里 plusOpen 挂在 .plusb 上、plusPick 的 snap 分支仍走 snapOpen
{ const wxs = rd('pages/aiask/index.wxss'), wxm = rd('pages/aiask/index.wxml'), ajs = rd('pages/aiask/index.js');
  ok(/\.plusb\{[^}]*width:88rpx;\s*height:88rpx/.test(wxs) && /\.snapsh \.snr\{[^}]*min-height:(9\d|1\d\d)rpx/.test(wxs) && /class="plusb[^"]*"[^>]*bindtap="plusOpen"/.test(wxm) && /k === 'snap'\) \{ this\.snapOpen\(\)/.test(ajs), '输入栏拍单据入口（+ 圆钮 .plusb）热区 88rpx、菜单行 ≥88rpx'); }
ok(/snapPick/.test(rd('pages/aiask/index.js')) && /some\(x => x\.k === t\.k\)/.test(rd('pages/aiask/index.js')), '抽屉选择再校验岗位');
ok(/aisnap_carry/.test(js) && /aisnap_carry/.test(rd('pages/saleinvoice/index.js')), '带入走 storage 且销项发票页消费');
ok(!/wenxi|闻喜/.test(js + rd('pages/aiask/aisnap.js')), 'snap 不含闻喜字眼');
// 反证
const p = path.join(R, 'pages/aiask/aisnap.js'), orig = fs.readFileSync(p, 'utf8');
try {
  fs.writeFileSync(p, orig.replace("keeper: ['outBill']", "keeper: ['outBill','settle'], guest: ['settle']"));
  const AS = load(); ok(!(AS.typesOf('keeper').length === 1 && AS.typesOf('guest').length === 0), '反证1：放开岗位表后应被抓到');
  fs.writeFileSync(p, orig.replace("val: same ? r[f[0]] : ''", "val: r[f[0]]").replace("if (!x.diff) { vals[x.key] = x.val; n++; } else vals[x.key] = '';", "vals[x.key] = x.val; n++;"));
  const A2 = load(); const c2 = A2.carry(A2.rows('saleInvoice', { no: 'A1', inc: 900 }, { no: 'A1', inc: 1000, buyer: 'x', date: 'd' }));
  ok(!(c2.n === 1 && c2.vals.inc === ''), '反证2：不一致也带入后应被抓到');
} finally { fs.writeFileSync(p, orig); load(); }
suite('复原后 ');
console.log(fail ? `❌ d2441 ${fail} 条失败` : `✅ d2441 全部通过（共 ${pass} 条）`);
process.exit(fail ? 1 : 0);
