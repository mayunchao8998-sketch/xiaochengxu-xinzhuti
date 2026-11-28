// -*- coding: utf-8 -*-
// 问597：集采、本部按客户分预付／赊销两本账——落地页 375 设备宽真渲染（750 画布，一屏 812 高），和作图预览逐帧对照用。
// 页面一律跑真 onLoad／真方法拿 data（call 桩按服务端 shape()／qCustBooks／qCustBook／qCustBookOf／planView 的回包结构回数）；
// plan 页 cbook 组件：异步取数 compInst 跑不出，故把组件 ck 观察器换成「直接塞 qCustBookOf 回包到 _raw 再走组件真 sum_」，组件整形逻辑仍是真的。
// 用法：node lab/render_q597.js 输出目录；同名文件已存在就不覆盖。
const path = require('path'), fs = require('fs');
process.env.UNITSTOCK_LEGACY_NEW = '1';
const MP = require('./mpload');
const realMk = MP.mkPage;
globalThis.__CBRAW = {};
MP.mkPage = function (rel, h) {   // 必须在 require e5b_expand 之前换掉（它在加载时解构 mkPage）
  const inst = realMk(rel, h);
  if (/custbook\/cbook\/index\.js$/.test(rel)) {
    inst.observers = {
      ck(k) { this._raw = (globalThis.__CBRAW || {})[k] || null; this.sum_(); },
      'term, fen'() { this.sum_(); }
    };
  }
  return inst;
};
const { mkPage } = MP;
const { pageHtml } = require('./e5b_expand');
const RS = require('./render_safe');
const OUT = process.argv[2];
if (!OUT) { console.error('用法：node lab/render_q597.js 输出目录'); process.exit(2); }
const px = h => h.replace(/style="([^"]*)"/g, (m, t) => 'style="' + t.replace(/(-?[\d.]+)rpx/g, (_, n) => n + 'px') + '"');
const oneScreen = h => h + '<style>html,body{height:1624px;overflow:hidden}*,*::before,*::after{animation:none!important;transition:none!important}</style>';
const CLEAN = '<style>*,*::before,*::after{animation:none!important;transition:none!important}</style>';
const W = fen => Math.round(fen * 1e6);   // 万元 → 分
const tick = async () => { for (let i = 0; i < 4; i++) await new Promise(r => setImmediate(r)); };

// ---- 服务端回包（shape() 结构；万元数照作图预览）----
const bk = (paid, occ, avail, lim, cocc, cav, pf, cf) => ({
  prepay: { paidFen: W(paid), usedFen: 0, occFen: W(occ), availFen: W(avail), flag: pf || '' },
  credit: { limitFen: W(lim), occFen: W(cocc), arFen: 0, availFen: W(cav), flag: cf || '' } });
const cust = (name, b, flag) => Object.assign({ customerKey: name, customerName: name, flag: flag || '' }, b);
const JC = [   // 集采
  cust('运城恒达建材', bk(500, 412.35, 87.65, 200, 186.42, 13.58, '', 'near'), 'near'),
  cust('临汾宏盛钢贸', bk(300, 318.6, -18.6, 100, 40.2, 59.8, 'over', ''), 'over'),
  cust('绛县永兴建设', bk(80, 10, 70, 120, 131.5, -11.5, '', 'over'), 'over'),
  cust('侯马瑞丰物资', bk(150, 52.3, 97.7, 0, 0, 0), '')];
const BB = [   // 本部
  cust('太原安泰工贸', bk(260, 198.765, 61.235, 300, 120, 180), ''),
  cust('晋中华通建设', bk(90, 86.42, 3.58, 50, 0, 50, 'near', ''), 'near'),
  cust('阳泉鑫源物资', bk(420, 120, 300, 0, 0, 0), '')];
const sumOf = rows => ({ n: rows.length, over: rows.filter(r => r.flag === 'over').length, near: rows.filter(r => r.flag === 'near').length });
const listData = (unit, rows, mineOnly, canEdit) => ({ ownerUnit: unit, mineOnly, canEdit, rows, summary: sumOf(rows) });
const ONE = Object.assign({}, JC[0], { ownerUnit: '集采分公司', canEdit: false,
  pays: [
    { id: 'y3', n: 3, payDate: '2026-10-28', amountFen: W(200) },
    { id: 'y2', n: 2, payDate: '2026-10-09', amountFen: W(150) },
    { id: 'y1', n: 1, payDate: '2026-09-21', amountFen: W(150) }],
  items: [
    { planId: 'a1', code: 'P1105-012', book: 'cash', status: '待审批', weight: 30, amountFen: W(12.22) },
    { planId: 'a2', code: 'P1103-008', book: 'cash', status: '已批未出', weight: 140, amountFen: W(50) },
    { planId: 'a3', code: 'P1102-005', book: 'credit', status: '已批未出', weight: 175, amountFen: W(62.22) },
    { planId: 'a4', code: 'P1101-003', book: 'credit', status: '已出未结', weight: 348.6, amountFen: W(124.2) },
    { planId: 'a5', code: '10 月出库', book: 'cash', status: '已用', weight: 983.12, amountFen: W(350.13) },
    { planId: 'a6', code: 'P1104-009', book: 'cash', status: '已驳回', gone: true, weight: 22.5, amountFen: W(8) }] });

async function loadPage(rel, role, me, callFn, q) {
  wx._store = { user_role: role };
  const p = mkPage(rel, { call: async (a, d) => callFn(a, d), me });
  p.getTabBar = () => null; p.createIntersectionObserver = undefined;
  p.onLoad && p.onLoad(q || {});
  await tick();
  return p;
}
const mkDone = (p, extra) => Object.assign({}, p.data, extra || {});

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const frames = [];   // { name, html }
  const add = (name, html, mode) => frames.push({ name, mode: mode || 'screen', html: mode === 'full' ? px(html) + CLEAN : oneScreen(px(html)) });   // screen＝一屏 812 高；full＝整页长度（带固定底栏的长页：固定条压内容是设计，整页高度下底栏落在内容之后，自检才有意义）；sheet＝半屏帧（遮罩盖整页是设计）

  // 1 额度页 集采-领导（boss 集采分公司，canEdit=false，非 mineOnly）
  { const p = await loadPage('pages/custbook/index.js', 'boss', { role: 'boss', orgUnit: '集采分公司' }, a => a === 'qCustBooks' ? listData('集采分公司', JC, false, false) : {});
    add('1-额度页-集采-领导', pageHtml('pages/custbook/index', p.data, false), 'full'); }
  // 2 额度页 本部-领导（物资贸易总部）
  { const p = await loadPage('pages/custbook/index.js', 'boss', { role: 'boss', orgUnit: '物资贸易总部' }, a => a === 'qCustBooks' ? listData('物资贸易总部', BB, false, false) : {});
    add('2-额度页-本部-领导', pageHtml('pages/custbook/index', p.data, false), 'full'); }
  // 3 额度页 集采-业务经理（sales，mineOnly=true）
  { const mine = [JC[0], JC[3]];
    const p = await loadPage('pages/custbook/index.js', 'sales', { role: 'sales', orgUnit: '集采分公司' }, a => a === 'qCustBooks' ? listData('集采分公司', mine, true, false) : {});
    add('3-额度页-集采-业务经理', pageHtml('pages/custbook/index', p.data, false), 'full'); }
  // 4 客户详情 集采-领导视角（canEdit=false）；4b 公司领导／运维 canEdit=true
  const oneQ = { unit: encodeURIComponent('集采分公司'), ck: encodeURIComponent('运城恒达建材') };
  { const p = await loadPage('pages/custbook/one.js', 'boss', { role: 'boss', orgUnit: '集采分公司' }, a => a === 'qCustBook' ? Object.assign({}, ONE, { canEdit: false }) : {}, oneQ);
    add('4-客户详情-集采-领导', pageHtml('pages/custbook/one', p.data, false)); }
  let pe;
  { pe = await loadPage('pages/custbook/one.js', 'admin', { role: 'admin', orgUnit: '' }, a => a === 'qCustBook' ? Object.assign({}, ONE, { canEdit: true }) : {}, oneQ);
    add('4b-客户详情-运维-有操作条', pageHtml('pages/custbook/one', pe.data, false), 'full'); }
  // 5 设赊销额度半屏  6 记打款半屏
  { pe.openLim(); pe.onLim({ detail: { value: '250' } });
    add('5-设赊销额度-半屏', pageHtml('pages/custbook/one', pe.data, false), 'sheet');
    pe.closeLim();
    pe.openPay(); pe.setData({ 'pay.date': '2026-11-05' }); pe.onPayAmt({ detail: { value: '1000000' } }); pe.onPayAmtBlur({ detail: { value: '1000000' } }); pe.onPayVno({ detail: { value: 'JC-2611-017' } });
    add('6-记打款-半屏', pageHtml('pages/custbook/one', pe.data, false), 'sheet'); }
  // 11 业务经理客户详情（canEdit=false）
  { const p = await loadPage('pages/custbook/one.js', 'sales', { role: 'sales', orgUnit: '集采分公司' }, a => a === 'qCustBook' ? Object.assign({}, ONE, { canEdit: false, items: ONE.items.slice(0, 2).concat([{ planId: 'other', code: '其他占用', book: '', status: '', weight: 0, amountFen: W(236.55), other: true }]) }) : {}, oneQ);
    add('11-业务经理客户详情', pageHtml('pages/custbook/one', p.data, false)); }

  // 7、8 录计划（plan 页：喂单车一行，cbook 走组件真 sum_）
  const ck = '集采分公司|运城恒达建材';
  globalThis.__CBRAW[ck] = Object.assign({}, JC[0], { ownerUnit: '集采分公司' });
  const planBase = { isStaff: true, isAdmin: false, loading: false, error: '', plans: [], mode: 'single', carCount: 1, customerName: '运城恒达建材',
    ptShow: true, ptRO: false, cbKey: ck, lite: false,
    cars: [{ prov: '晋', plateBody: '', driver: '', rows: [{ line: 1, spec: '螺纹钢 HRB400E Φ18', disp: '螺纹钢 HRB400E Φ18', pieces: 0, noPiece: false, wText: '20.000', quoteText: '3560.00' }] }],
    carTally: [{ w: '20.000', amt: '71,200.00' }], sumW: '20.000', sumAmt: '71,200.00', noQuoteN: 0, cbFen: 7120000, cbOver: '', payTerm: 'cash', planDate: '2026-11-08',
    channel: 'external', owners: [{ name: '集采分公司', label: '集采分公司' }], ownerIdx: 0, noMoney: false };
  add('7-录入计划-集采-预付', pageHtml('pages/plan/index', planBase, false), 'full');
  { const D8 = Object.assign({}, planBase, { payTerm: 'credit', ptText: '30 天，出库日起算，免息', cbFen: 17800000, cbOver: '4.220', sumW: '50.000', sumAmt: '178,000.00',
      carTally: [{ w: '50.000', amt: '178,000.00' }] });
    D8.cars = [{ prov: '晋', plateBody: '', driver: '', rows: [{ line: 1, spec: '螺纹钢 HRB400E Φ18', disp: '螺纹钢 HRB400E Φ18', pieces: 0, noPiece: false, wText: '50.000', quoteText: '3560.00' }] }];
    add('8-录入计划-集采-赊销超额被拦', pageHtml('pages/plan/index', D8, false), 'full'); }

  // 9 审批 集采-领导（detail 页真 loadPlan，qPlanDoc 回包带 custBook = planView 结构）
  { const plan = { _id: 'pl1', schemeCode: 'P1105-012', customerName: '运城恒达建材', salesLabel: '集采 业务经理', salesManager: '业务经理', totalWeight: 30, status: 'pending_approval',
      st: { code: 'pending_approval', label: '待审批' }, planDate: '2026-11-08', stockOwner: '集采分公司', projectName: '', address: '',
      rows: [{ spec: '螺纹钢 HRB400E Φ18', weight: 30, quotePrice: 4073.33 }], logs: [],
      custBook: { book: 'cash', occupied: true, amtFen: W(12.22), totalFen: W(500), occFen: W(412.35), availFen: W(87.65) } };
    const p = await loadPage('pages/detail/index.js', 'boss', { role: 'boss', orgUnit: '集采分公司' }, a => a === 'resolveBiz' ? { ok: true, parent: '' } : a === 'qPlanDoc' ? { plan } : {}, { plan: 'pl1' });
    if (p.onShow) { try { p.onShow(); } catch (e) { console.log('detail onShow：' + e.message); } }
    await tick();
    add('9-审批-集采-领导', pageHtml('pages/detail/index', p.data, false)); }

  // 10 山晋国贸（自营）点预付额度仍是原 climit 页（运维、curbook=self）
  { require('../miniprogram/utils/curbook.js').reset && 0;
    const cfg = { fundLimit: 4800000, canSeeBatch: true, byName: '运维', updText: '11-01 09:30', fundBatches: [] };
    const p = await loadPage('pages/climit/index.js', 'admin', { role: 'admin', orgUnit: '山晋国贸' }, a => a === 'getConfig' ? cfg : a === 'qOrders' ? { list: [] } : a === 'qPrices' ? [] : {}, {});
    await tick(); await tick();
    add('10-山晋国贸-预付额度-原climit', pageHtml('pages/climit/index', p.data, false)); }

  const b = await RS.open();
  let badAll = 0;
  try {
    let seq = 0;
    for (const f of frames) {
      const name = f.name, idx = name.split('-')[0];
      const png = path.join(OUT, '问597落地-' + idx.replace(/^(\d)$/, '$1') + '-' + name.replace(/^[0-9a-z]+-/, '') + '-375.png');
      if (fs.existsSync(png)) throw new Error('已有同名图，不覆盖：' + png);
      try {
        const r = await RS.shot(b, f.html, { w: 750, png, tag: name, allowBad: true });
        let chk = r.chk;
        if (f.mode === 'sheet') {   // 半屏：整页被遮罩盖住是设计；自检只查半屏本身：遮罩与被遮罩压暗的页面本体摘掉（与半屏相交是设计，截图里页面本体照常渲染），半屏内文字照查
          chk = await RS.check(b, f.html + '<style>.sheet-mask{display:none!important}</style><script>document.querySelectorAll("body *").forEach(function(e){var sh=e.closest(".sheet");if(sh||e.querySelector(".sheet")||e.classList.contains("sheet"))return;e.style.visibility="hidden";});</script>', 750);
        }
        const c = chk, bad = c.ovlN + c.badN + c.phN + c.hideN; badAll += bad;
        console.log(name + (f.mode === 'sheet' ? '（半屏自检）' : '') + '：相交 ' + c.ovlN + '、undefined ' + c.badN + '、占位 ' + c.phN + '、被盖 ' + c.hideN + ' → ' + r.png);
        if (bad) { ['ovl', 'bad', 'ph', 'hide'].forEach(k => { if (c[k + 'N']) console.log('   ' + k + '：' + c[k].slice(0, 6).join('；')); }); }
      } catch (e) { console.log(name + '：出图失败 ' + e.message.slice(0, 300)); }
    }
  } finally { await b.close(); }
  console.log('共 ' + frames.length + ' 帧，自检非零合计 ' + badAll);
  process.exit(0);
})().catch(e => { console.error('❌ ' + e.stack); process.exit(1); });
