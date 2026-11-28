// d1353 · 2026-10-10 S 路（本版五优先「提交三态防重」）：这些写动作原来没有防连点闸——
//   同一页上一笔还没回来，再确认一次（内容不同，submitFlow 的同内容去重拦不住）就再发一笔；
//   同内容的第二笔 submitFlow 返回一个永不落地的 Promise，loading 一直转。
//   现在每处加忙闸：进入置真、回来（成功 / 失败）复位、为真时直接 return。
// 演练：每处连点两次（内容不同），上一笔没回来时只许发出一笔；放行后复位，能再发。
// 反证：M1 撤任一处的闸 → 该处「只发一笔」红。
const { mkPage } = require('./mpload');
const fs = require('fs'), path = require('path');
let good = 0, bad = 0;
const ok = (n, c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + n + ' ' + m); if (c) good++; else bad++; };
const tick = () => new Promise(r => setTimeout(r, 0));
const settle = async () => { for (let i = 0; i < 40; i++) await tick(); };
const ME = { _openid: 'o1', role: 'keeper', name: '甲', status: 'active' };

// 通用：action 的云调用挂住，直到 release；弹窗一律按「确认」，可编辑弹窗的文字取 nextText()
function env(action) {
  const calls = [], waits = []; let texts = [], ti = 0;
  const h = { me: ME, cache: {}, loadPriced: async () => ({}),
    call: async (a, d) => { if (a !== action) return {}; calls.push(d); return new Promise(r => waits.push(() => r({ removed: 1 }))); },
    alert: () => {},
    modal: o => { o.success && o.success({ confirm: true, content: o.editable ? texts[ti++ % texts.length] : '' }); } };
  const prevModal = globalThis.wx.showModal;
  globalThis.wx.showModal = h.modal;
  return { h, calls, release: async () => { while (waits.length) waits.shift()(); await settle(); }, setTexts: t => { texts = t; ti = 0; }, restore: () => { globalThis.wx.showModal = prevModal; } };
}

async function gate(tag, desc, rel, action, setup, tap, texts) {
  const e = env(action);
  e.setTexts(texts || ['x']);
  const pg = mkPage(rel, e.h);
  setup && setup(pg);
  tap(pg); tap(pg); await settle();
  const n1 = e.calls.length;
  await e.release();
  tap(pg); await settle();
  const n2 = e.calls.length;
  await e.release();
  ok(tag, n1 === 1 && n2 === 2, desc + '：上一笔没回来时只发 1 笔，回来后能再发（连点后 ' + n1 + ' 笔；放行再点后 ' + n2 + ' 笔）');
  e.restore();
}

async function main() {
  // customer 冻结页，审核 10-10 裁回退：S 路 5cc20c23 的 _coBusy 四行已撤，c1 一项摘掉（d1313 P5 指纹回 71e40936）
  await gate('i1', 'inventory 人工结算 settleItem', 'pages/inventory/index.js', 'settleItem', null,
    pg => pg.manualSettle({ currentTarget: { dataset: { id: 'A1', idx: 0, spec: 'HRB400E Φ25', orig: 10, code: 'X' } } }), ['3500', '3600', '3700']);
  // myplan：三个动作共用一个闸
  let seq = 0;
  await gate('m1', 'myplan 同意加入 reviewCompanyJoin', 'pages/myplan/index.js', 'reviewCompanyJoin', null,
    pg => pg.passJoin({ currentTarget: { dataset: { id: 'U' + (++seq) } } }));
  await gate('m2', 'myplan 不同意加入 reviewCompanyJoin', 'pages/myplan/index.js', 'reviewCompanyJoin', null,
    pg => pg.rejectJoin({ currentTarget: { dataset: { id: 'U' + (++seq), n: '某' } } }), ['原因']);
  await gate('m3', 'myplan 移除成员 removeCompanyStaff', 'pages/myplan/index.js', 'removeCompanyStaff', null,
    pg => pg.removeStaff({ currentTarget: { dataset: { id: 'U' + (++seq), n: '某' } } }));
  await gate('p1', 'planexport 就地放行 waiveWb', 'pages/planexport/index.js', 'waiveWb',
    pg => { pg.data.list = [{ _id: 'P1', orderId: 'O1' }, { _id: 'P2', orderId: 'O2' }]; pg.load = () => {}; },
    (() => { let k = 0; return pg => pg.waiveWbHere({ currentTarget: { dataset: { i: k++ % 2 } } }); })(), ['原因一', '原因二', '原因三']);
  await gate('d1', 'prices 删除某天报价 deletePrices', 'pages/prices/index.js', 'deletePrices',
    pg => { pg.data.canEdit = true; pg.load = () => {}; pg.checkPending = () => {}; },
    (() => { let k = 0; return pg => pg.delDate({ currentTarget: { dataset: { date: '2026-10-0' + (1 + k++ % 8) } } }); })());
  // 不同内容才能绕开 submitFlow 同内容去重；register.cancelJoin 无参数，同内容第二笔不会发出 → 看忙闸本身
  {
    const e = env('cancelJoin');
    const pg = mkPage('pages/register/index.js', e.h);
    pg.onShow = () => {};
    pg.cancelJoin(); pg.cancelJoin(); await settle();
    ok('r1', pg._cjBusy === true && e.calls.length === 1, 'register 撤回加入申请 cancelJoin：在路上时忙闸为真，只发 1 笔（得闸 ' + pg._cjBusy + '，' + e.calls.length + ' 笔）');
    await e.release();
    ok('r2', pg._cjBusy === false, '回来后复位（得 ' + pg._cjBusy + '）');
    e.restore();
  }
  // orgask.cancelReq：模块级闸
  {
    const e = env('cancelRequest');
    mkPage('pages/mine/index.js', e.h);
    const org = Object.keys(e.h.cache).filter(f => /utils\/orgask\.js$/.test(f)).map(f => e.h.cache[f].exports)[0];
    org.cancelReq('R1'); org.cancelReq('R2'); await settle();
    const n1 = e.calls.length;
    await e.release();
    org.cancelReq('R3'); await settle();
    const n2 = e.calls.length;
    await e.release();
    ok('o1', n1 === 1 && n2 === 2, 'orgask 撤回申请 cancelRequest：上一笔没回来时只发 1 笔，回来后能再发（' + n1 + ' / ' + n2 + '）');
    e.restore();
  }
  console.log('\n结果 ' + good + ' 过 / ' + bad + ' 红');
  process.exit(bad ? 1 : 0);
}
main().catch(e => { console.log('  ❌ 演练自身出错', e && e.stack || e); process.exit(2); });
