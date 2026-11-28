// d3693 · 2026-10-25 问106-7-01／02／03／05／06／07／08／09／10／11 + R2／R3／R4 + 问110-04：领导流水页前端
// 纯函数（flowview.js）、页面数据（mkPage 驱动）、静态（wxml／wxss）三类断言；MUTS 为静态／纯函数反证（页面 vm 加载不走 Module 钩子）
const L = require('./lib_d313x');
const { ok } = L;
const FVJ = 'miniprogram/pages/list/flowview.js', WX = 'miniprogram/pages/list/index.wxml', SS = 'miniprogram/pages/list/index.wxss', JS = 'miniprogram/pages/list/index.js';
const MUTS = {
  exportBoss: [JS, "sCanSaleDoc: _r === 'sales' || _r === 'admin',", "sCanSaleDoc: _r !== 'keeper',"],
  exportPurchase: [JS, "sCanSaleDoc: _r === 'sales' || _r === 'admin',", "sCanSaleDoc: _r !== 'keeper' && _r !== 'boss',"],   // 问106-7-R3：撤回＝物采又出销售单钮
  r2mix: [FVJ, "if (r.mb !== null && r.mb !== undefined) { buy += r.mb; hasBuy = true; }", "if (r.mb !== null && r.mb !== undefined) { sale += r.mb; hasBuy = true; }"],
  r3cut: [FVJ, "    as.forEach(function (a) {\n      milli += num(a.milli);", "    as.slice(0, 2).forEach(function (a) {\n      milli += num(a.milli);"],
  r4code: [FVJ, "out.src = '库房盖章的出库单';", "out.src = 'actQOrderGross 返回的 rows';"],
  stuck: [FVJ, "var STUCK_DAYS = 7;", "var STUCK_DAYS = 9;"],
  liteSheet: [SS, ".page.v2.lite .dsheet", ".page.v2.litex .dsheet"],
  glow: [SS, ".bead.g{color:var(--cel-ink);", ".bead.g{box-shadow:0 0 8rpx var(--cel-9);color:var(--cel-ink);"],
  sdetail: [SS, "min-height:88rpx;margin-top:24rpx;padding:0 8rpx", "min-height:40rpx;margin-top:24rpx;padding:0 8rpx"],
  tint: [SS, ".xsheet{", ".xsheet{background:var(--kbs);"],
  dot: [WX, "<text class=\"fl\">行数</text>", "<text class=\"fl\">行数　吨</text>"],
  chips: [WX, 'data-f="stuck" bindtap="pickFlt">卡住超 7 天', 'data-f="stuck" bindtap="pickFlt">卡住']
};
L.mutate(MUTS);
const vm = require('vm');
function loadFV() { const m = { exports: {} }; vm.runInNewContext(L.src(FVJ), { module: m, exports: m.exports, Date: Date, Math: Math, Number: Number, String: String, isFinite: isFinite, Array: Array }); return m.exports; }
const FV = loadFV();
const wxml = L.src(WX), wxss = L.src(SS), js = L.src(JS), fvsrc = L.src(FVJ);
const strip = s => s.replace(/<!--[\s\S]*?-->/g, '');
const W = strip(wxml);

(async () => {
  console.log('\n【d3693】问106-7 领导流水页前端');
  const now = Date.parse('2026-10-25T10:00:00+08:00');
  // ——— 数据：一车两个规格，跨三批 ———
  const o = { _id: 'T1', code: 'CK-T1', mode: 'out', date: '2026-10-20', channel: 'external', payStatus: 'unpaid', totalWeight: 40, saleSettleStatus: 'settled', saleSettleNo: 'XS-1', saleInvoiceStatus: 'none',
    items: [{ spec: 'Φ20×12000', weight: 25, salePrice: 1500, saleAmount: 37500 }, { spec: 'Φ25×12000', weight: 15, salePrice: 1500, saleAmount: 22500 }] };
  const gross = { status: 'ok', saleFen: 6000000, cogsFen: 4200000, grossFen: 1800000, estimated: false, rows: [
    { line: 0, spec: 'Φ20×12000', milli: 25000, allocs: [{ lot: 'RK-A', milli: 20000, fen: 2000000, days: 30, kind: 'ok', est: false }, { lot: 'RK-B', milli: 5000, fen: 600000, days: 20, kind: 'ok', est: false }] },
    { line: 1, spec: 'Φ25×12000', milli: 15000, allocs: [{ lot: 'RK-B', milli: 5000, fen: 600000, days: 20, kind: 'ok', est: false }, { lot: 'RK-C', milli: 5000, fen: 500000, days: 10, kind: 'ok', est: false }, { lot: 'RK-D', milli: 5000, fen: 500000, days: 5, kind: 'ok', est: false }] }] };
  console.log('\n① 数格与小数位');
  ok(FV.ton3(40) === '40.000' && FV.wan3(60000) === '6.000' && FV.yuan2(1234567.5) === '1,234,567.50', '吨、万元 3 位；元 2 位加千分位');
  const ex = FV.explain('gross', { o: o, gross: gross, scope: false });
  ok(ex.val === '1.800' && ex.unit === '万元', '毛利格 1.800 万元');
  console.log('\n② R3 配次全列、吨数合计＝出库吨');
  ok(ex.lots.length === 5, 'R3 五批全部列出（不截前几条），得 ' + ex.lots.length);
  ok(ex.lotSum === '40.000' && ex.lotOk === true, 'R3 各批吨数之和 ' + ex.lotSum + ' ＝ 本单出库 40.000 吨');
  const sp = FV.specExplain(o, gross, 1, false);
  ok(sp.lots.length === 3 && sp.lotSum === '15.000' && sp.lotOk === true, 'R3 点分规格行：三批全列、合计 15.000 吨');
  const dg = FV.explain('gross', { o: Object.assign({}, o, { mode: 'direct' }), gross: { status: 'ok', saleFen: 1, cogsFen: 1, grossFen: 0, rows: [{ line: 0, spec: 'Φ20×12000', milli: 40000, allocs: [] }] }, scope: false });
  ok(dg.lots.length === 1 && dg.lotSum === '40.000' && dg.lotOk === true, 'R3 直发单：直发一行，吨数仍等于出库吨');
  const sc = FV.explain('gross', { o: o, gross: JSON.parse(JSON.stringify(gross).replace(/"fen":\d+,/g, '')), scope: true });
  ok(sc.lots.length === 5 && sc.lots.every(x => !/元/.test(x.text)), '单位领导视角：批次只写吨与天数，不出钱');
  console.log('\n③ R4 出处只写业务话');
  const keys = ['ton', 'sale', 'unit', 'gross', 'pay', 'inv', 'buy', 'buyUnit', 'settle'];
  const CODE = /[A-Za-z]{3,}\(|[a-z]+[A-Z][A-Za-z]*|actQ|qOrder|qFlow|fifoBuild|orderGross|_raw|function|\.js\b|=>/;
  const srcs = keys.map(k => FV.explain(k, { o: o, gross: gross }).src);
  ok(srcs.every(s => s && !CODE.test(s)), 'R4 九个格的出处无代码、无函数名：' + srcs.join('／'));
  ok(keys.every(k => { const e = FV.explain(k, { o: o, gross: gross }); return e.title && e.why && !e.how && !e.eq; }), '每格讲解只有数格、为什么两段，不再有「怎么来的」how／eq（问897）');
  ok(!CODE.test(FV.ledExplain({ total: true, amtW: '1.000', end: '10.000', estShare: '0.00' }).src), 'R4 台账讲解出处同样无代码');
  console.log('\n④ R2 顶部合计销售、采购不混加');
  const rows = [{ ms: 600000, mb: null }, { ms: null, mb: 300000 }, { ms: 100000, mb: null }, { ms: 999, mb: 999, voided: true }];
  const sm = FV.sumMoney(rows);
  ok(sm.sale === 700000 && sm.buy === 300000 && sm.saleText === '70.000' && sm.buyText === '30.000', 'R2 销售 70.000 万、采购 30.000 万各加各的，得 ' + sm.saleText + '／' + sm.buyText);
  ok(/<text class="fl">销售（万元）<\/text>/.test(W) && /<text class="fl">采购（万元）<\/text>/.test(W) && /<text class="fl">行数<\/text>/.test(W) && /<text class="fl">合计（吨）<\/text>/.test(W), 'R2 顶部四格：行数、合计（吨）、销售（万元）、采购（万元）（单位写进标签，各格各写）');
  console.log('\n⑤ 过滤：未回款、卡住超 7 天');
  ok(FV.flagsOf(o, { cur: 'x' }, now).unpaid === true && FV.flagsOf(Object.assign({}, o, { payStatus: 'paid' }), {}, now).unpaid === false && FV.flagsOf(Object.assign({}, o, { voided: true }), {}, now).unpaid === false && FV.flagsOf(Object.assign({}, o, { mode: 'in' }), {}, now).unpaid === false, '未回款：出库未收款才算；已回款、作废、入库单不算');
  ok(FV.STUCK_DAYS === 7, '卡住阈值 7 天');
  ok(/data-f="all" bindtap="pickFlt">全部[\s\S]*?data-f="unpaid" bindtap="pickFlt">未回款[\s\S]*?data-f="invoice" bindtap="pickFlt">未开票[\s\S]*?data-f="stuck" bindtap="pickFlt">卡住超 7 天/.test(W), '领导筛选四枚：全部／未回款／未开票／卡住超 7 天');
  console.log('\n⑤b 时间线与卡住');
  const stMid = { code: 'field_x', label: '核实中', role: 'x', roleName: '现场', done: false, enteredAt: '2026-10-10T08:00:00+08:00' };
  const tl = FV.timeline(o, stMid, now);
  const curRow = tl.filter(r => r.st === 'cur')[0];
  ok(tl.filter(r => r.st === 'cur').length === 1 && curRow && curRow.name === '核实中' && curRow.wait === 15, '时间线：现场环节为当前珠、名取服务端标签、已等 15 天，得 ' + JSON.stringify(curRow));
  ok(tl.filter(r => r.st === 'done').length >= 1 && tl[tl.length - 1].st === 'wait', '时间线：前面已完成、最后一步未到');
  ok(FV.stuckOf(stMid, now) === true && FV.stuckOf(Object.assign({}, stMid, { enteredAt: '2026-10-20T08:00:00+08:00' }), now) === false && FV.stuckOf(Object.assign({}, stMid, { done: true }), now) === false, '卡住超 7 天：停 15 天算、停 5 天不算、办完不算');
  console.log('\n⑥ 页面数据（mkPage 驱动）：导出钮分岗、白名单、行');
  const { mkPage } = require('./mpload');
  const flush = () => new Promise(r => setTimeout(r, 0));
  const base = (id, x) => Object.assign({ _id: id, code: 'CK-' + id, mode: 'out', date: '2026-10-20', party: 'FAKE客户', totalWeight: 40, channel: 'external', payStatus: 'unpaid', saleSettleStatus: 'settled', saleInvoiceStatus: 'none', saleTotal: 60000, items: o.items, createTime: '2026-10-20T08:00:00+08:00' }, x || {});
  const qrows = [base('p1'), base('p2', { payStatus: 'paid', saleInvoiceStatus: 'invoiced', saleInvoiceNo: 'FP-1' }), base('p3', { mode: 'in', totalWeight: 10, items: [{ spec: 'Φ20×12000', weight: 10, costPrice: 1000 }], channel: undefined, payStatus: undefined })];
  const pageAs = async role => {
    wx.setStorageSync('user_role', role);
    const p = mkPage('pages/list/index.js', { call: async (a, d) => (a === 'qFlow' ? { list: JSON.parse(JSON.stringify(qrows)), hasMore: false, next: null } : a === 'qOrderGross' ? { code: 'CK-p1', date: '2026-10-20', status: 'ok', saleFen: 6000000, cogsFen: 4200000, grossFen: 1800000, rows: gross.rows } : []) });
    p.setData({ ym: '2026-10', list: [], page: 0, done: false, loading: false, flt: 'all' });
    p._mod = '';   // slothost 外壳：onLoad 没跑过，_mod 要先置空才走本岗原页的 onShow
    try { p.onShow(); } catch (e) { console.log("onShow 抛：" + (e && e.message)); }
    await new Promise(r => p.loadMore(r)); await flush();
    return p;
  };
  const pb = await pageAs('boss'), pa = await pageAs('admin'), pk = await pageAs('keeper'), ps = await pageAs('sales'), pp = await pageAs('purchase');
  ok(pb.data.sCanSaleDoc === false && pb.data.sCanPickup === false, '01 领导（boss）半屏：两颗导出钮都不出');
  ok(pa.data.sCanSaleDoc === true, '01 运维（admin）半屏保留销售单导出（照问106-34）');
  ok(pk.data.sCanPickup === true && pk.data.sCanSaleDoc === false, '01 库管：只留提货申请单，不出销售单（销售单整张是售价）');
  ok(ps.data.sCanSaleDoc === true && ps.data.sCanPickup === false, '01 业务经理：只留销售单');
  ok(pp.data.sCanSaleDoc === false, '问106-7-R3 物采半屏：不出销售单钮（服务端 export salebill 只放 sales／boss／admin）');
  ok(/sCanSaleDoc: _r === 'sales' \|\| _r === 'admin',/.test(js) && /sCanPickup: isKeeper\(_r\),/.test(js), '01 源码：半屏销售单钮排除 boss、提货钮只给库管（运维含在 isKeeper 内）');
  ok(pb.data.lead === true && pa.data.lead === true && pk.data.lead === false && ps.data.lead === false, '06 领导筛选只给 boss／admin');
  const r1 = pb.data.list.find(x => x._id === 'p1'), r2 = pb.data.list.find(x => x._id === 'p2');
  ok(r1 && r1.fUnpaid === true && r2 && r2.fUnpaid === false, '06 未回款标志：p1 未回款、p2 已回款');
  const M40 = ['totalSale', 'saleQuoteTotal', 'saleDiffAmount', 'saleSettlePrice', 'saleSettleDate', 'saleSettleNo', 'saleInvoiceDate', 'saleInvoiceTotal', 'totalCost'];
  const full = base('m40', M40.reduce((s, k) => { s[k] = k === 'saleSettleDate' || k === 'saleInvoiceDate' ? '2026-10-21' : k === 'saleSettleNo' ? 'XS-9' : 123.45; return s; }, {}));
  const keep = base('m41'); M40.forEach(k => { delete keep[k]; }); keep.items = [{ spec: 'Φ20×12000', weight: 40 }];
  qrows.push(full, keep);
  const pm = await pageAs('boss'), pkm = await pageAs('keeper');
  const rm = pm.data.list.find(x => x._id === 'm40')._raw, rk = pkm.data.list.find(x => x._id === 'm41')._raw;
  ok(M40.every(k => rm[k] === full[k]), '02 领导：_raw 白名单放行问106-40 全部金额字段（' + M40.length + ' 项）');
  ok(M40.every(k => rk[k] === undefined) && (rk.items || []).every(i => i.salePrice === undefined && i.saleAmount === undefined), '02 库管：服务端没给的钱字段，前端不凭空补（均 undefined）');
  pb.setData({ flt: 'unpaid' }); pb.pickFlt({ currentTarget: { dataset: { f: 'unpaid' } } }); await flush();
  ok(pb.data.fRows === 1, '06 点「未回款」只剩 1 行（得 ' + pb.data.fRows + '）');
  pb.tapItem({ currentTarget: { dataset: { id: 'p1' } } }); await flush();
  const sh = pb.data.sheet || {};
  ok(pb.data.sheetOpen === true && sh.wantGross === true, '03／04 点开半屏：要异步取毛利');
  await flush(); await flush();
  ok(!!pb.data.gross || !!(pb.data.sheet && pb.data.sheet.gross) || /待核|1\.800/.test(JSON.stringify(pb.data.gview || pb.data.sheet || {})), '04 毛利回来后落进半屏数据');
  const vis = JSON.stringify(pb.data.sheet || {});
  ok(!/\d\s*·\s*\d/.test(vis) && !/(吨|元)\s*·\s*[\d.]/.test(vis), '07 半屏数据里没有「·」串数字');
  const lrows = JSON.stringify(pb.data.list.map(x => [x.mny, x.stLabel]));
  ok(!/-\d/.test(JSON.stringify(pb.data.list.map(x => x.mny))), '05 行内金额不带负号');
  ok(!/·/.test(lrows), '07 行内无「·」');
  console.log('\n⑦ 静态：界面规矩');
  ok(!/·/.test(W.replace(/导出提货申请单　出库|导出到货通知单　入库|导出 Excel　\{\{[^}]*\}\}/g, '')), '07 wxml 除按钮名外无「·」（按钮名是动作加方向，不是串数字）');
  ok(/class="sdetail"[^>]*bindtap="goDetail"/.test(W) && /\.sdetail\{[^}]*min-height:\s*88rpx/.test(wxss.replace(/\s+/g, ' ').replace(/\s*([{};:])\s*/g, '$1')), '08 单据详情是实心整行、热区 ≥ 88rpx');
  ok(!/\.sdetail\{[^}]*color:\s*(#999|#9|rgba\(0,0,0,\.[2-5])/.test(wxss), '08 单据详情不是灰字');
  const css = wxss.replace(/\s+/g, ' ').replace(/\s*([{};:,])\s*/g, '$1');
  ok(/\.page\.v2 \.sbtn,\.page\.v2 \.sbtn\.ghost\{[^}]*background:var\(--kbs\)/.test(css) && !/\.page\.v2 \.sbtn[^{]*\{[^}]*background:#[0-9a-f]{3,6}/i.test(css), '09 .sbtn 青瓷染色玻璃，不是实心色块');
  ok(/\.page\.v2\.lite \.dsheet/.test(css) && /\.lite \.xsheet/.test(css) && /rgba\(255,255,255,\.98\)/.test(css), '11 lite 帧：dsheet、xsheet 实底 .98');
  const liteBlock = (css.match(/\.page\.v2\.lite \.dsheet[^{]*\{[^}]*\}/) || [''])[0];
  ok(/backdrop-filter:none/.test(liteBlock) && /box-shadow:none/.test(liteBlock), '11 lite 帧 dsheet 无模糊无阴影');
  // 问1276-03 重钉：问1199-01～04（d0c417efa）回款／发票珠子去圆点、改纯底色标签，.lite .bead／.bdot 光晕复位规则随之删；
  // 现判据更严：全表里凡 .bead／.bdot 选择器的规则一律不得带 box-shadow／animation／text-shadow（任何帧都无光晕），且 wxml 不再有 bdot
  const beadRules = (css.match(/[^}]*\.(bead|bdot)[^{]*\{[^}]*\}/g) || []);
  ok(beadRules.length >= 3 && beadRules.every(r => !/box-shadow:(?!none)|animation:(?!none)|text-shadow:(?!none)/.test(r)) && !/bdot/.test(W), '11 lite 帧：回款／发票珠子无光晕（任何帧都无 box-shadow／animation）');
  const xs = (css.match(/(?:^|\})\.xsheet\{[^}]*\}/) || [''])[0];
  ok(xs && !/var\(--kb[sfpc]\)|--kshp|tone-cer/.test(xs) && /rgba\(255,255,255,\.\d+\)/.test(xs) && /backdrop-filter:blur/.test(xs), '问110-04 讲解层 .xsheet 中性玻璃（半透明白＋模糊），无青瓷染色');
  ok(!/tone-cer/.test(W) && !/tone-cer/.test(css.slice(css.indexOf('问106-7') > 0 ? css.indexOf('问106-7') : 0)), '问110-04 流水页不用 tone-cer／tone-cerf');
  const pads = (css.slice(css.indexOf('问106-7') > 0 ? css.indexOf('问106-7') : 0).match(/(?:padding|margin|gap)[a-z-]*:[^;}]+/g) || []).join(' ').match(/\d+rpx/g) || [];
  ok(pads.every(x => parseInt(x, 10) % 4 === 0), '间距在 4pt 网格上（' + pads.length + ' 处）');
  ok(!/wx:if="\{\{[^}]*\}\}"[^>]*>\s*(点击|点这里|请先)/.test(W), '无说明性灰字提示');
  ok(/_tabHide\(true\)/.test(js) && /closeSheet\(\) \{[^\n]*_tabHide\(false\)/.test(js), '半屏开合收放悬浮条（_tabHide）');
  { const dif = require('child_process').execSync('git diff -U0 -- miniprogram/components/sheet', { cwd: L.ROOT, encoding: 'utf8' }).split('\n').filter(l => /^[+-]/.test(l) && !/^(\+\+\+|---) /.test(l));
    const MASKRE = /问142|sheet-mask|sheetgate|_gHold|_gRelease|rgba\(36,40,44|backdrop-filter:blur\(8px\)|backdrop-filter:none|detached\(\) \{ clearTimeout|vis\(v\) \{/;
    const other = dif.filter(l => !MASKRE.test(l));
    ok(other.length === 0, '不碰 components/sheet（归问110-03；问142 只放行遮罩与遮罩闸相关行，其余行仍守）' + (other.length ? ' 越界行：' + other.slice(0, 3).join(' ‖ ') : '')); }
  L.done(__filename, MUTS);
})().catch(e => { console.log('失败 抛错 ' + (e && e.stack)); process.exit(1); });
