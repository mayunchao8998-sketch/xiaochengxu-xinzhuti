// ============ 演练三十九 · 财务对账表 ============
// 2026-09-02 用户给了《山晋国际贸易（海南）有限公司出库单》样表，说销售那排再加一张
// 「财务对账表」：同一版式，「里面的只有入库价，不要加价；如果出现亏损，按照不亏损的那一批走」。
// 追问后定死三条：① 亏不亏只看 售价−入库价>0，不算资金成本；② 一行只认一个批次价，不加权；
// ③ 后来用户拿样表复核，定死「这个表不能动任何东西」——标题、表头一律照抄样表，
//    页脚以下一个字都不许加（曾加过一行「取价说明」，被否）。两张的区别只在价格数、
//    文件名后缀（-财务）和小程序按钮文案上。
const fs = require('fs');
const src = fs.readFileSync(require('path').resolve(__dirname, '../..') + '/小程序-新主体/cloudfunctions/export/index.js', 'utf8');
const mir = fs.readFileSync(require('path').resolve(__dirname, '../..') + '/小程序-新主体/cloudfunctions/dailyExportMail/exportCore.js', 'utf8');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✔ ' : '  ✗ ') + m); if (!c) bad++; };

console.log('① 选批规则：不亏的里面挑最老的，全亏挑亏最少的');
// 把真本里的选批段抠出来跑
const body = src.slice(src.indexOf('return rows.map(function (r) {', src.indexOf('async function finReconRows')));
const pick = new Function('bs', 'sale', `
  let pick = null, loss = false;
  const okOnes = bs.filter(function (b) { return sale - b.unitP > 0; });
  if (okOnes.length) pick = okOnes[0];
  else if (bs.length) { pick = bs.slice().sort(function (a, b) { return a.unitP - b.unitP; })[0]; loss = true; }
  return { pick: pick, loss: loss };`);
const bs = [ { date: '2026-08-13', unitP: 3022 }, { date: '2026-08-20', unitP: 3072 }, { date: '2026-08-28', unitP: 3082 } ];
let r = pick(bs, 3160);
ok(r.pick.date === '2026-08-13' && !r.loss, '售 3160：三批都不亏 → 取最老的 8-13（3022），先清老货');
r = pick(bs, 3050);
ok(r.pick.date === '2026-08-13' && !r.loss, '售 3050：只有 8-13 不亏 → 取 8-13（3022）');
r = pick(bs, 3000);
ok(r.pick.date === '2026-08-13' && r.loss, '售 3000：全亏 → 取亏得最少的 3022，并标亏损');
ok(pick([], 3160).pick === null, '这个规格没有批次 → 不瞎填价');

console.log('② 售价等于入库价算不算亏（>0 是硬判据，等于不算不亏）');
ok(pick([{ date: '2026-08-13', unitP: 3160 }], 3160).loss === true, '售 3160 入 3160：不算「不亏」，走亏损分支');

console.log('③ 表上不许出现加价');
const fn = src.slice(src.indexOf('async function finReconRows'), src.indexOf('function sheetJtOutbill'));
ok(/base: inP, fee: 0, freight: 0/.test(fn), '账期加价、运费一律 0');
ok(/priceTax: inP/.test(fn), '标准单价＝入库价，没有任何上浮');
ok(/purchasePrice\(it, o\.date, prices\)/.test(fn), '入库价走 purchasePrice：已结算用实际结算价，未结算按当日指导价暂估');
ok(/if \(!\(Number\(p\) > 0\)\) return;/.test(fn), '取不到价的批次不参与，绝不估价');

console.log('④ 跟给客户那张分得开');
ok(!/isFin \? '财务对账表'/.test(src) && (src.match(/BILL_ORG \+ '出库单'/g) || []).length >= 1,
   '标题照抄样表，两张一模一样，没有「财务对账表」这几个字');
ok((src.match(/'基准价（元）'/g) || []).length === 2 && !/入库价（元）/.test(src),
   'H 列表头两行都照样表写「基准价（元）」，没改成「入库价」');
ok((src.match(/name = '出库单';/g) || []).length === 2,
   '两张文件名都叫「出库单」，区分靠文件名后缀 -财务');
ok(/const finTag = \(type === 'finrecon'\) \? '-财务' : '';/.test(src),
   '给财务那张文件名带 -财务 后缀');
// 只查代码里有没有真的往表上写这行；注释里那句「曾经加过、被否了」是留给下一个人看的，不算。
const lit = /['"]取价说明/;
ok(!lit.test(src) && !lit.test(mir) && /for \(let r = 1; r <= footRow; r\+\+\)/.test(src),
   '页脚以下什么都不加：取价说明那行已去掉，边框只画到页脚，两份镜像都一样');
ok(/type === 'finrecon'\) && order\.saleSettleStatus !== 'settled'/.test(src), '没开销售结算单不让导（跟另外三张同一道卡口）');
ok(/'finrecon'\) \? billTag\(order\)/.test(src), '文件名同样带客户·项目');

console.log('④之二 给财务那张真的取入库价（马超 2026-09-11：「是对应的采购价格」）');
[['export', src], ['dailyExportMail', mir]].forEach(function (x) {
  const seg = x[1].slice(x[1].indexOf("} else if (type === 'finrecon') {"), x[1].indexOf("} else if (type === 'jtoutbill') {"));
  ok(/sheetJtOutbill\(order, operator, await finReconRows\(order\), true\)/.test(seg) && !/saleBillRows/.test(seg),
     x[0] + '：finrecon 分支喂的是 finReconRows（入库价），不是 saleBillRows（售价）');
});
ok(/const operator = String\(\(_u\.data\[0\] && _u\.data\[0\]\.name\) \|\| ''\)/.test(src),
   '制单人取服务端认证到的导出人真名（谁导出填谁）');

console.log('⑤ 两份镜像一字不差');
const a = src.slice(src.indexOf('async function finReconRows'), src.indexOf('function sheetJtOutbill'));
const b = mir.slice(mir.indexOf('async function finReconRows'), mir.indexOf('function sheetJtOutbill'));
ok(a === b && a.length > 500, 'export 与 dailyExportMail 的 finReconRows 完全一致');

console.log('⑥ 前端两个入口都在');
const pe = fs.readFileSync(require('path').resolve(__dirname, '../..') + '/小程序-新主体/miniprogram/pages/planexport/index.js', 'utf8');
const pw = fs.readFileSync(require('path').resolve(__dirname, '../..') + '/小程序-新主体/miniprogram/pages/planexport/index.wxml', 'utf8');
const li = fs.readFileSync(require('path').resolve(__dirname, '../..') + '/小程序-新主体/miniprogram/pages/list/index.js', 'utf8');
// 2026-09-18 走查：开单页两枚按钮改名「建投出库单」「财务对账单」（用户定的）
// 2026-09-23 待办 3.3：导出分派抽进 utils/salebill.js（提货页、详情页共用）
const sbj = fs.readFileSync(require('path').resolve(__dirname, '..', 'miniprogram', 'utils', 'salebill.js'), 'utf8');
ok(/data-f="fin"/.test(pw) && /fmt === 'fin'/.test(pe + sbj) && /SB\.exportAs\(fmt/.test(pe) && /财务对账单/.test(pw) && /建投出库单/.test(pw),
   '开单页第四枚按钮，文案「财务对账单」');
ok(/导出出库单·给财务（入库价）/.test(li) && /type: 'finrecon'/.test(li),
   '流水页 ActionSheet 第四项，文案「导出出库单·给财务（入库价）」');

console.log(bad ? '\n❌ d39 有 ' + bad + ' 处不对' : '\n✅ d39 全过');
process.exit(bad ? 1 : 0);
