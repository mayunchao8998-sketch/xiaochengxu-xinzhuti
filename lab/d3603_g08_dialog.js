// -*- coding: utf-8 -*-
// d3603 · 2026-10-24 预览落地核对第三轮 G08 ③：领导自己点结算出账后的二次确认走自绘弹层「这单账面亏 X 元」。
//   detail 的 settleSale、issueSaleBill 调 lossgate 都传 ctx.card（并带 dialog）；金额元 2 位加千分位；取不到卡退回系统弹窗；
//   拦截逻辑不动：点取消不重发，点「知道亏，照出」才带 confirmLossFen／confirmLoss 重发。每条带撤修反证（改回去必须变红）。
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram');
const rd = p => fs.readFileSync(path.join(MP, p), 'utf8');
let n = 0, bad = 0;
function ok(name, good) { n++; console.log((good ? '  ✅ ' : '  ❌ ') + name); if (!good) bad++; }
function red(name, f, src, a, b) { const s2 = src.replace(a, b); n++; const good = s2 !== src && !f(s2); console.log((good ? '  ✅ ' : '  ❌ ') + name + (s2 === src ? '（反证撤不动）' : good ? '' : '（反证未变红）')); if (!good) bad++; }
const detail = rd('pages/detail/index.js');
const settleCall = s => /LGU\.lossSubmit\('settleSale', \{[\s\S]*?settleNo: String\(f\.settleNo \|\| ''\)\.trim\(\)\s*\}, \{ card: true, dialog: true \}\)/.test(s);
const billCall = s => /LGU\.lossSubmit\('issueSaleBill', SB\.payload\(id, rows\), \{ card: true, dialog: true \}\)/.test(s);
ok('detail.settleSale 调 lossgate 传 ctx.card', settleCall(detail));
red('  撤修：去掉 settleSale 的 ctx → 变红', settleCall, detail, "}, { card: true, dialog: true })   // 2026-10-24 G08 帧③", '})   // 2026-10-24 G08 帧③');
ok('detail.issueSaleBill 调 lossgate 传 ctx.card', billCall(detail));
red('  撤修：去掉 issueSaleBill 的 ctx → 变红', billCall, detail, "SB.payload(id, rows), { card: true, dialog: true })", 'SB.payload(id, rows))');
ok('detail 页放了 <loss-confirm id="lossConfirm">（取得到卡）', /<loss-confirm id="lossConfirm"/.test(rd('pages/detail/index.wxml')) && /"loss-confirm"/.test(rd('pages/detail/index.json')));

// 功能：按源码文本在内存里装配（可带撤修替换）
function loadCard(mut) {
  let def = null; const src = mut ? mut(rd('components/loss-confirm/index.js')) : rd('components/loss-confirm/index.js');
  new Function('Component', src)(d => { def = d; });
  return Object.assign({ data: Object.assign({}, def.data), setData(o) { Object.assign(this.data, o); } }, def.methods);
}
function loadLG(mut, subs, modalLog, host) {
  const src = mut ? mut(rd('utils/lossgate.js')) : rd('utils/lossgate.js');
  const m = { exports: {} };
  const req = p => /api\.js$/.test(p) ? { modal: o => { modalLog.push(o); setTimeout(() => o.success && o.success({ confirm: true }), 0); } } : { submitFlow: subs };
  new Function('require', 'module', 'getCurrentPages', src)(req, m, () => (host ? [host] : []));
  return m.exports;
}
const LOSS = { bookFen: -123450, text: '账面亏 1,234.50 元，整体亏 1,200.00 元，至少卖到 1,010.9 元/吨' };
const wait = ms => new Promise(r => setTimeout(r, ms));
async function run(cmut, lmut, loss, act, ctx, noHost) {
  const card = loadCard(cmut), ml = [], sent = [];
  const host = noHost ? null : { selectComponent: () => card };
  const subs = (a, d) => { sent.push(d); return sent.length === 1 ? Promise.reject({ needLossConfirm: true, loss }) : Promise.resolve({ ok: true }); };
  const LG = loadLG(lmut, subs, ml, host);
  const p = LG.lossSubmit('settleSale', { id: 'X' }, ctx);
  await wait(10);
  const seen = Object.assign({}, card.data);
  if (act === 'ok') card.onOk(); else if (act === 'cancel') card.onLeft();
  const res = await p;
  return { seen, sent, ml, res };
}
(async () => {
  const CTX = { card: true, dialog: true };
  let r = await run(null, null, LOSS, 'ok', CTX);
  ok('弹层：标题「这单账面亏 1,234.50 元」（元 2 位加千分位）', r.seen.dlg === true && r.seen.dTitle === '这单账面亏 1,234.50 元');
  ok('弹层：正文＝服务端 loss.text 去掉开头那句', r.seen.dBody === '整体亏 1,200.00 元，至少卖到 1,010.9 元/吨');
  ok('点「知道亏，照出」才重发，带 confirmLossFen，且没走系统弹窗', r.sent.length === 2 && r.sent[1].confirmLossFen === -123450 && r.ml.length === 0 && r.res.ok === true);
  r = await run(null, null, LOSS, 'cancel', CTX);
  ok('点「取消」不重发，回 lossCancelled（拦截不放宽）', r.sent.length === 1 && r.res.lossCancelled === true);
  r = await run(null, null, { bookFen: -123456789, text: '账面亏 1,234,567.89 元' }, 'ok', CTX);
  ok('大金额千分位：这单账面亏 1,234,567.89 元', r.seen.dTitle === '这单账面亏 1,234,567.89 元' && r.seen.dBody === '');
  r = await run(null, null, { unit: true, text: '账面亏 2,700 元，整体亏 2,244 元' }, 'ok', CTX);
  ok('只有文字没有分值（unit 型）：金额取自 loss.text，重发带 confirmLoss', r.seen.dTitle === '这单账面亏 2,700 元' && r.sent[1].confirmLoss === true);
  r = await run(null, null, LOSS, 'ok', CTX, true);
  ok('取不到卡：退回系统弹窗（标题「这单亏损」），仍照原样重发', r.ml.length === 1 && r.ml[0].title === '这单亏损' && r.ml[0].content === LOSS.text && r.sent.length === 2 && r.sent[1].confirmLossFen === -123450);
  r = await run(null, null, LOSS, 'ok', { card: true }, false);
  ok('不传 dialog 仍是原底栏确认卡（计划批准那条路不受影响）', r.seen.dlg === false && r.seen.title === '低于保本价');

  // 第四轮：服务端结算亏损文案里的金额一律元 2 位加千分位（至少卖到 1,000.00 元/吨），弹层正文照搬
  const LGS = path.join(__dirname, '..', 'cloudfunctions/api/lossgate.js');
  const lossTextOf = src => { const m = { exports: {} }; new Function('require', 'module', 'exports', src)(require('module').createRequire(LGS), m, m.exports); return m.exports.lossText; };
  const srv = fs.readFileSync(LGS, 'utf8');
  const lt = lossTextOf(srv);
  ok('服务端文案：至少卖到 1,000.00 元/吨（元 2 位加千分位）', lt(270000, -224400, 1000) === '账面亏 2,700.00 元，整体亏 2,244.00 元，至少卖到 1,000.00 元/吨');
  ok('服务端文案：小数与万位 1,010.90、12,345.60', /至少卖到 1,010\.90 元\/吨$/.test(lt(270000, -224400, 1010.9)) && /至少卖到 12,345\.60 元\/吨$/.test(lt(270000, null, 12345.6)));
  r = await run(null, null, { bookFen: -270000, text: lt(270000, -224400, 1000) }, 'ok', CTX);
  ok('弹层正文：至少卖到 1,000.00 元/吨', r.seen.dTitle === '这单账面亏 2,700.00 元' && r.seen.dBody === '整体亏 2,244.00 元，至少卖到 1,000.00 元/吨' && !/\d 元\/吨/.test(r.seen.dBody.replace(/\d,?\d*\.\d\d 元\/吨/g, '')));
  const ltBad = lossTextOf(srv.replace("yuan(Math.round(minPrice * 100))", "minPrice"));
  n++; { const g = ltBad(270000, -224400, 1000).indexOf('至少卖到 1,000.00') < 0; console.log((g ? '  ✅ ' : '  ❌ ') + '  撤修：至少卖到不走千分位两位 → 文案对不上'); if (!g) bad++; }
  // 撤修反证
  r = await run(null, s => s.replace(', dialog: ctx.dialog === true', ''), LOSS, 'ok', CTX);
  n++; { const g = r.seen.dlg !== true; console.log((g ? '  ✅ ' : '  ❌ ') + '  撤修：lossgate 不转交 dialog → 弹层不出现'); if (!g) bad++; }
  r = await run(s => s.replace("toFixed(2)", "toFixed(0)"), null, LOSS, 'ok', CTX);
  n++; { const g = r.seen.dTitle !== '这单账面亏 1,234.50 元'; console.log((g ? '  ✅ ' : '  ❌ ') + '  撤修：金额改成取整 → 标题对不上'); if (!g) bad++; }
  r = await run(s => s.replace(".replace(/\\B(?=(\\d{3})+(?!\\d))/g, ',');\n}\nfunction dialogOf", ";\n}\nfunction dialogOf"), null, LOSS, 'ok', CTX);
  n++; { const g = r.seen.dTitle !== '这单账面亏 1,234.50 元'; console.log((g ? '  ✅ ' : '  ❌ ') + '  撤修：去掉千分位 → 标题对不上'); if (!g) bad++; }
  console.log('共 ' + n + ' 项，失败 ' + bad); process.exit(bad ? 1 : 0);
})();
