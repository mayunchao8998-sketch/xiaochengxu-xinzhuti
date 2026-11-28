// 2026-11-08 问805（用户已过预览，审核裁定）：看板「规格结存」点规格行 → 半屏列该规格在库每一批（入库日、入库单号、剩余（吨）、库龄（天），有权看成本的岗位加采购价（元/吨）），底部只出剩余吨合计；
//   就地展开（货值、库龄）整块去掉、规格行不加箭头；库存页 pages/inventory 批次弹层原样保留。断言：数据（先进先出、未来单不算在库、合计）、权限（运维/公司领导/业务经理/物采含价，库管不含价，分公司领导不弹）、
//   WXML／WXSS 钉子（表头数字列右对齐、右括号悬挂、行高 88、不加底色、字号字重）、带内存替换反证。
// 用法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d6300_q805_spec_batch_sheet.js
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D6300_MUT ? JSON.parse(process.env.D6300_MUT) : null;
{
  const orig = fs.readFileSync;
  fs.readFileSync = function (f) {
    const s = orig.apply(fs, arguments);
    const fp = typeof f === 'string' ? f.replace(/\\/g, '/') : '';
    const hit = fp && MUT ? MUT.list.filter(m => fp.endsWith(m.file)) : [];
    if (!hit.length) return s;
    let t = String(s);
    for (const m of hit) { if (t.indexOf(m.from) < 0) { console.log('反证锚点没找到：' + m.file + ' ' + m.from.slice(0, 60)); process.exit(3); } t = t.split(m.from).join(m.to); }
    return typeof arguments[1] === 'string' || (arguments[1] && arguments[1].encoding) ? t : Buffer.from(t);
  };
  if (MUT) {
    const M = require('module'), js = M._extensions['.js'];
    M._extensions['.js'] = function (mod, filename) {
      const fp = filename.replace(/\\/g, '/'), hit = MUT.list.filter(m => fp.endsWith(m.file));
      if (!hit.length) return js(mod, filename);
      let t = orig.call(fs, filename, 'utf8');
      for (const m of hit) { if (t.indexOf(m.from) < 0) { console.log('反证锚点没找到：' + m.file); process.exit(3); } t = t.split(m.from).join(m.to); }
      mod._compile(t, filename);
    };
  }
}
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const L = require('./load');
const { load, S, as } = L;
const { mkPage } = require('./mpload');
const ROOTP = path.join(__dirname, '..');
const UCW = require(path.join(ROOTP, 'cloudfunctions/api/ucweek.js'));
const R = {}; let bad = 0;
const ok = (id, c, m) => { if (R[id] === undefined) R[id] = true; R[id] = R[id] && !!c; console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const sh = n => new Date(Date.parse(today + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
// 10-29 审核：暂估价目日期落到工作日——price.js「非工作日不单独出价」会跳过周末日期的价目（09-20 硬规则），
// 原写死 sh(-12) 碰上周六周日（如 10-29 跑时为 10-17 周六）暂估就取不到价，演练按日子时红时绿。判据不动。
const PD_EST = require(require('path').join(__dirname, '../cloudfunctions/api/holiday.js')).prevWorkday(sh(-12));
if (!(PD_EST <= sh(-10))) throw Error('暂估价目日期须不晚于入库日：' + PD_EST);
const E = '贸易分公司';   // 问1106：电商分公司已撤销（问1085 分公司只留三家），夹具换成现存的贸易分公司；判据不动
const U = {
  a: { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  b: { _id: 'b', _openid: 'o-b', name: '总经理', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  s: { _id: 's', _openid: 'o-s', name: '业务甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  p: { _id: 'p', _openid: 'o-p', name: '物采', role: 'purchase', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  k: { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  bE: { _id: 'bE', _openid: 'o-bE', name: '电商领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: E }
};
const SP = 'Φ16×9000', SP0 = 'Φ99×9000';
function seed() {
  const T0 = new Date();
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = Object.keys(U).map(k => Object.assign({}, U[k]));
  const base = { voided: false, party: '建龙供应商甲', truck: '晋M12345', createTime: T0, warehouse: '一号库' };
  const inn = (id, d, w, c) => Object.assign({ _id: id, code: 'RK-' + id, mode: 'in', date: d, totalWeight: w, totalPieces: 1,
    items: [Object.assign({ spec: SP, weight: w, pieces: 1 }, c ? { settled: true, costPrice: c, costAmount: c * w } : {})] }, base);
  const out = (id, d, w) => ({ _id: id, code: 'CK-' + id, mode: 'out', wxStatus: 'done', voided: false, date: d, party: '客户甲', customerName: '客户甲', truck: '晋A00001',
    salesOpenid: 'o-s', orgUnit: '公司领导', totalWeight: w, exported: true, payStatus: 'paid',
    items: [{ spec: SP, weight: w, pieces: 1, salePrice: 4000, saleAmount: w * 4000 }], wenxiBills: [], logs: [], createTime: T0 });
  // 入 2.0@-47、4.0@-34、5.5@-19、6.8@-6（最后一批没结算没报价）；出 3.0@-3 先进先出扣 2.0＋1.0；未来单 +3 天 5.0 不算在库
  S.orders = [inn('a1', sh(-47), 2, 3900), inn('a2', sh(-34), 4, 3920), inn('a3', sh(-19), 5.5, 3940), inn('a4', sh(-6), 6.8, 0), out('o1', sh(-3), 3), inn('af', sh(3), 5, 3999)];
  S.prices = [];
  S.millstock = [{ _id: 'CONFIG', fundLimit: 1500000 }];
  ['requests', 'counters', 'oplogs', 'exports', 'plans', 'aidaily', 'aichecks', 'ailogs', 'unitstock', 'custstock', 'uc_week_snap', 'weekly_reports'].forEach(k => { S[k] = []; });
  S.config = [{ _id: 'subscribe' }];
}
const api = load('cloudfunctions/api/index.js');
const W = globalThis.wx;
W.createSelectorQuery = () => ({ select: () => ({ boundingClientRect: () => ({ exec: cb => { if (typeof cb === 'function') cb([null]); } }), fields: () => ({ exec: cb => { if (typeof cb === 'function') cb([null]); } }) }), in: function () { return this; } });
W.pageScrollTo = () => {};
W.getDeviceInfo = () => ({ platform: 'ios', benchmarkLevel: 50 });
const boot = {};
async function page(who, cfgPatch, noRecon) {
  seed();
  W._store = { user_role: U[who].role };
  let pending = 0;
  const call = async (a, d) => { pending++; try { if (noRecon && a === 'qBoot') { d = Object.assign({}, d); delete d.recon; } as(U[who]._openid); const x = await api.main(Object.assign({ action: a }, d || {})); if (!x || !x.ok) throw new Error((x && x.msg) || '失败'); if (a === 'qBoot') { boot[who] = x.data; if (cfgPatch) return Object.assign({}, x.data, { config: Object.assign({}, x.data.config, cfgPatch) }); } return x.data; } finally { pending--; } };
  const pg = mkPage('pages/stock/index.js', { call: call, alert: () => {}, askNotice: async () => true, me: Object.assign({}, U[who]), fetchMe: async () => Object.assign({}, U[who]) });
  pg.onLoad && pg.onLoad({});
  pg.onShow && pg.onShow();
  const end = Date.now() + 8000; let idle = 0;
  while (idle < 3) { await new Promise(r => setImmediate(r)); idle = pending === 0 ? idle + 1 : 0; if (Date.now() > end) throw Error('页面云调用没排空'); }
  pg.onHide && pg.onHide();
  return pg;
}
const X = 'miniprogram/pages/stock/index.wxml', J = 'miniprogram/pages/stock/index.js', Y = 'miniprogram/pages/stock/index.wxss';
const SBJ = 'miniprogram/utils/specbatch.js', CW = 'miniprogram/components/specbatch/index.wxml', CS = 'miniprogram/components/specbatch/index.wxss';
const rd = f => fs.readFileSync(path.join(ROOTP, f), 'utf8');
const noCm = t => t.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '').split('\n').map(l => l.replace(/(^|[\s;,(){}])\/\/.*$/, '$1')).join('\n');
const rule = (css, sel) => { const i = css.indexOf(sel + '{'); if (i < 0) { const j = css.indexOf(sel + ' {'); if (j < 0) return ''; return css.slice(j, css.indexOf('}', j) + 1); } return css.slice(i, css.indexOf('}', i) + 1); };
const tap = (pg, k) => pg.openSpecBatch({ currentTarget: { dataset: { spec: k } } });
const J2 = (a, b) => JSON.stringify(a) === JSON.stringify(b);
async function main() {
  const WXML = rd(X), JS = rd(J), WXSS = rd(Y), CWX = rd(CW), CWS = rd(CS), SBS = rd(SBJ);
  // ---- 数据：有权看采购价的三岗（运维、公司领导、业务经理、物采）
  const want = { remain: ['3.000', '5.500', '6.800'], age: [34, 19, 6], date: [sh(-34).slice(5), sh(-19).slice(5), sh(-6).slice(5)], code: ['RK-a2', 'RK-a3', 'RK-a4'], price: ['3,920.00', '3,940.00', '未计价'] };
  for (const who of ['a', 'b', 's', 'p']) {
    const pg = await page(who);
    tap(pg, SP);
    const d = pg.data, rows = d.sbRows || [];
    ok('D1.' + who + '弹半屏', d.sbOpen === true && d.sbMoney === true && /在库批次$/.test(d.sbTitle), who + '：点规格行 sbOpen、含采购价、标题「…在库批次」：' + d.sbTitle);
    ok('D2.' + who + '批次先进先出', J2(rows.map(r => r.code), want.code) && J2(rows.map(r => r.remain), want.remain), '入库 2.0 已被出库 3.0 先扣光，第二批剩 3.000；未来单不进：' + JSON.stringify(rows.map(r => r.code + ' ' + r.remain)));
    ok('D3.' + who + '日期库龄', J2(rows.map(r => r.date), want.date) && J2(rows.map(r => r.age), want.age) && J2(rows.map(r => r.old), [true, false, false]), '入库日 MM-DD、库龄天、≥30 天标老：' + JSON.stringify(rows.map(r => r.date + ' ' + r.age)));
    ok('D4.' + who + '采购价', J2(rows.map(r => r.price), want.price), '采购价（元/吨）千分位两位，没价「未计价」：' + JSON.stringify(rows.map(r => r.price)));
    ok('D5.' + who + '合计只剩余吨', d.sbTotal === '15.300', '合计＝剩余吨之和 3 位：' + d.sbTotal);
  }
  // ---- 无权看采购价：库管。行里连价格数据都没有
  {
    const pk = await page('k');
    tap(pk, SP);
    const rows = pk.data.sbRows || [];
    ok('N1.库管不含采购价', pk.data.sbOpen === true && pk.data.sbMoney === false && rows.length > 0 && rows.every(r => r.price === ''), '库管：弹半屏、sbMoney false、行里 price 全空：' + JSON.stringify(rows.map(r => r.price)));
    ok('N2.库管批次同口径', J2(rows.map(r => r.remain), want.remain) && pk.data.sbTotal === '15.300', '不含采购价版批次、合计与含价版同数');
  }
  // ---- 分公司领导：手里的单没有日期，不出批次（同库存页）；没有批次的规格 toast 不弹
  {
    const pe = await page('bE');
    let toasts = 0; const ot = W.showToast; W.showToast = () => { toasts++; };
    tap(pe, SP);
    W.showToast = ot;
    ok('N3.分公司领导行不挂点击', !!pe._uc && pe.data.sbTap === false && pe.data.sbOpen !== true && toasts === 0, '分公司领导（_uc 有值）：sbTap 为 false（行上不挂 openSpecBatch、无按压态），直接调用也不弹半屏、不弹 toast');
    const pa0 = await page('a');
    ok('N3b.其他岗位行可点', pa0.data.sbTap === true, '运维等 _uc 为空的岗位 sbTap 为 true');
    ok('N3c.领导行绑 noop 可调', typeof pe.noop === 'function' && /bindtap="\{\{sbTap \? 'openSpecBatch' : 'noop'\}\}"/.test(rd(X)), '领导行绑到页面已有的 noop（inventory 页同款 \'noop\' 先例），开发者工具不报 handler 缺失');
    const pa = await page('a');
    ok('N6.领导守卫在代码里', /openSpecBatch\(e\)[\s\S]{0,260}this\._uc/.test(noCm(JS)), 'openSpecBatch 首行守卫含 this._uc（分公司领导手里没有逐批日期，不出批次）');
    tap(pa, SP0);
    ok('N4.没批次不弹', pa.data.sbOpen !== true, '点没有在库批次的规格不弹半屏');
    tap(pa, SP); pa.closeSpecBatch();
    ok('N5.关闭', pa.data.sbOpen === false, 'closeSpecBatch 收半屏');
  }
  // ---- WXML：看板规格行只弹半屏；就地展开整块已去掉
  {
    const w = noCm(WXML);
    ok('W1.整行弹半屏', /<view class="srow"[^>]*bindtap="\{\{sbTap \? 'openSpecBatch' : 'noop'\}\}" data-spec="\{\{item\.spec\}\}">/.test(w) && !/hover-class/.test(w.slice(w.indexOf('<view class="srow"'), w.indexOf('<view class="srow"') + 200)), 'srow 整行按 sbTap 绑 openSpecBatch，不给按压态');
    ok('W2.只此一个入口', (w.match(/<specbatch /g) || []).length === 1 && /show="\{\{sbOpen\}\}"/.test(w) && /bind:close="closeSpecBatch"/.test(w), '看板页只挂一个 specbatch 半屏');
    ok('W3.就地展开已去', !/toggleSpec|specOpen|schev|class="sxg"|class="stg"|item\.rc/.test(w) && !/toggleSpec|specOpen/.test(noCm(JS)) && !/\.schev|\.sxg|\.stg|\.sblk\.sx\.op/.test(noCm(WXSS)), 'wxml／js／wxss 里没有 toggleSpec、specOpen、箭头、五格、小签、展开染色');
    ok('W4.无箭头', !/class="schev/.test(w), '规格行不加箭头（首屏结构不动）');
  }
  // ---- 组件：列、表头对齐、合计、不套卡不加底色、字号字重热区
  {
    const w = noCm(CWX), c = noCm(CWS);
    ok('C1.壳', /<sheet [^>]*neutral[^>]*has-foot="\{\{false\}\}"/.test(w), '走通用半屏壳 sheet，中性头，无底部按钮区');
    ok('C2.含价列', /采购价（元\/吨<text class="hang">）<\/text>/.test(w) && /wx:if="\{\{seeMoney\}\}"/.test(w) && /入库日/.test(w) && /剩余（吨<text class="hang">/.test(w) && /库龄（天<text class="hang">/.test(w), '表头：入库日、剩余（吨）、库龄（天）、采购价（元/吨）；采购价列只在 seeMoney 出');
    ok('C3.不写单号', !/item\.code|入库单号|单号|sb-sub|sb-c\b/.test(w + c), '问970：批次半屏不写单号（两版都不画单号列、不留小字次行）');
    ok('C4.数字列右对齐', /\.sb-n\{[^}]*text-align:right/.test(c) && /class="sbc sb-n/.test(w) && !/sb-n[^"]*"[^>]*>(入库日)/.test(w), '数字列表头、数字同一类 sb-n，右对齐');
    ok('C5.括号悬挂', /\.hang\{[^}]*margin-right:-0\.5em/.test(c) && (w.match(/class="hang"/g) || []).length === 3, '三个表头的全角右括号都挂 .hang，负外边距 0.5em 使数字右缘与括号可见字形齐');
    ok('C6.合计只剩余吨', /sbt/.test(w) && /class="sbc sb-n sb-tv">\{\{total\}\}/.test(w) && !/货值|保本价|差额|均价|成本层/.test(w + c), '合计行只出剩余吨；货值、保本价、差额一概没有');
    ok('C7.批次行高照预览', /\.sbb\{[^}]*min-height:72rpx/.test(c) && !/\.sbp \.sbb/.test(c) && /\.sbr\{[^}]*min-height:88rpx/.test(c), '批次行高：两版都是单行 72rpx（含价版不再有单号次行，不留 108rpx）（照预览 375 实测行距），表头与合计行 88rpx');
    // 问805 退回：列位按预览量值（750 宽图 1px=1rpx，页边 32、右缘 718）。不含价：单号起点 144＝32+日期列 112；剩余右缘 551＝718−库龄列 166−16 无；含价：剩余右缘 379＝718−价列 200−库龄列 138
    const wOf = (re) => { const m = c.match(re); return m ? Number(m[1]) : -1; };
    const dW = wOf(/\.sb-d\{[^}]*flex:0 0 (\d+)rpx/), aW = wOf(/\.sb-a\{[^}]*flex:0 0 (\d+)rpx/), apW = wOf(/\.sbp \.sb-a\{[^}]*flex:0 0 (\d+)rpx/), pW = wOf(/\.sbp \.sb-p\{[^}]*flex:0 0 (\d+)rpx/);
    ok('C13.列位照预览', /\.sb-d\{[^}]*flex:1 1 0/.test(c) && 718 - aW === 552 && 718 - pW - apW === 380 && !/\.sbp \.sb-d/.test(c) && /sb-n sb-a">库龄/.test(w) && /sb-n sb-a sb-v/.test(w), '日期列吃剩余宽、不含价版剩余数字右缘 551(552 含 1 抗锯齿)；含价版剩余数字右缘 379(380)；库龄、采购价右缘不动');
    ok('C14.表头入库日', /class="sbc sb-d">入库日<\/text>/.test(w) && !/单号/.test(w), '问970：两版表头首列都只写「入库日」，不带单号');
    ok('C15.表头行高与合计上距照预览', /\.sbh\{[^}]*min-height:64rpx/.test(c) && /\.sbt\{[^}]*margin-top:8rpx/.test(c) && c.indexOf('.sbh{') > c.indexOf('.sbr{'), '表头行高 60rpx（问805 复核：钮中线到表头 90）（表头到首行比 88 时收回 12rpx，写在 .sbr 之后才生效）；合计行上距 8rpx（收回 8rpx）；数据行高不变');
    ok('C16.批次行数字列顶对齐', /\.sbb\{[^}]*align-items:flex-start[^}]*padding-top:14rpx/.test(c) && !/\.sbp \.sbb\{[^}]*padding-top/.test(c) && /\.sbh\{[^}]*min-height:64rpx/.test(c) && !/\.sbb\{[^}]*align-items:center/.test(c), '问805 复核：批次行数字列与日期行顶对齐（含价版上内距 20、不含价 16），不再两行之间居中');
    ok('C17.库龄偏金黄', /\.sb-v\.old\{[^}]*--ag:#B8963A;\s*color:var\(--ag\)/.test(c) && !/\.sb-v\.old\{[^}]*(warnfg|cat-age2)/.test(c), '问805：库龄超线色 #B8963A（组件局部变量 --ag，照预览）');
    ok('C18.面板不透明暖白', /tone="solid"/.test(w) && /\.sheet\.sheet\.tone-solid\{[^}]*background:#FAF9F5[^}]*backdrop-filter:none/.test(noCm(rd('miniprogram/app.wxss'))) && /\.sheet\.tone-solid::before,\.sheet\.tone-solid::after\{\s*display:none/.test(noCm(rd('miniprogram/app.wxss'))), '问805 复核：规格批次半屏面板不透明暖白 #FAF9F5，无模糊、无光学层');
    ok('C19.正文与单号字色', /\.sbc\{[^}]*color:var\(--xink\)/.test(c) && /\.sb-dt\{[^}]*color:var\(--xink\)/.test(c) && /\.sb-tk,\.sb-tv\{[^}]*color:var\(--xink\)/.test(c) && !/sand-12/.test(c), '问805：正文 #2A251C（--xink），不用 --sand-12／--sand-11');
    ok('C20.无次行', !/sb-sub/.test(w + c) && !/\.sbr[^{]*\{[^}]*margin-top:-/.test(c), '问970：含价版也没有单号次行，样式里不留 .sb-sub');
    ok('C8.不套卡不加底色', !/background/.test(c.replace(/\/\*[\s\S]*?\*\//g, '')) && !/box-shadow|border-radius/.test(c), '组件不写 background、不套圆角卡、不写阴影（底是 sheet 的中性玻璃）');
    ok('C9.字号字重', !/font-size:\s*\d+(rpx|px)/.test(c) && /font-weight:600/.test(c) && !/font-weight:\s*(500|700|bold)/.test(c), '字号只走 var(--fs-*)，字重只用 600');
    ok('C10.无说明灰字', !/(请|点击|提示|说明|仅|只给)/.test(w), '组件里没有说明性文字');
    ok('C12.含价版也不写单号', !/item\.code/.test(w) && /<text class="sbc sb-d sb-dt">\{\{item\.date\}\}<\/text>/.test(w), '问970：含价版也只写入库日，每批一行');
    ok('C11.采购价权限在算法', /o\.seeMoney \? \(/.test(SBS), '不含价时 price 在数据层就不生成');
  }
  // ---- 库存页批次弹层原样保留（审核裁定：不换、不动）
  {
    const iw = rd('miniprogram/pages/inventory/index.wxml');
    ok('K1.库存页弹层保留', /openBatch/.test(iw) && /catchtap="manualSettle"/.test(iw) && /catchtap="goDetail"/.test(iw) && /出库毛利/.test(iw) && !/specbatch/.test(iw), '库存页批次弹层的人工结算、查看单据、出库毛利都在，也没换成新半屏');
  }
  console.log('RESULT ' + JSON.stringify(R));
  if (MUT) process.exit(0);
  const CASES = [
    { id: 'X1 行不再弹半屏', list: [{ file: X, from: "bindtap=\"{{sbTap ? 'openSpecBatch' : 'noop'}}\"", to: 'bindtap="noopX"' }], want: ['W1.整行弹半屏'] },
    { id: 'X2 批次不按先进先出', list: [{ file: SBJ, from: "sp ? sp.lots : []", to: "sp ? sp.lots.slice().reverse() : []" }], want: ['D2.a批次先进先出'] },
    { id: 'X3 合计多算原吨', list: [{ file: SBJ, from: 'sum += Number(L.left || 0);', to: 'sum += Number(L.inW || 0);' }], want: ['D5.a合计只剩余吨'] },
    { id: 'X4 库管也给采购价', list: [{ file: SBJ, from: 'o.seeMoney ? (L.cost', to: 'true ? (L.cost' }], want: ['N1.库管不含采购价'] },
    { id: 'X5 库管 seeMoney 放开', list: [{ file: J, from: "['boss', 'admin', 'purchase', 'sales'].indexOf(require", to: "['boss', 'admin', 'purchase', 'sales', 'keeper'].indexOf(require" }], want: ['N1.库管不含采购价'] },
    { id: 'X6 分公司领导也弹', list: [{ file: J, from: 'if (!k || this._uc ||', to: 'if (!k ||' }], want: ['N6.领导守卫在代码里'] },
    { id: 'X18 领导行也挂点击', list: [{ file: J, from: 'sbTap: !this._uc,', to: 'sbTap: true,' }], want: ['N3.分公司领导行不挂点击'] },
    { id: 'X19 行上无条件挂点击', list: [{ file: X, from: "{{sbTap ? 'openSpecBatch' : 'noop'}}", to: 'openSpecBatch' }], want: ['W1.整行弹半屏'] },
    { id: 'X20 其他岗位行不可点', list: [{ file: J, from: 'sbTap: !this._uc,', to: 'sbTap: false,' }], want: ['N3b.其他岗位行可点'] },
    { id: 'X7 没批次也弹', list: [{ file: J, from: "if (!r.rows.length) { wx.showToast({ title: '该规格暂无在库批次', icon: 'none' }); return; }", to: '' }], want: ['N4.没批次不弹'] },
    { id: 'X8 库龄线改 60', list: [{ file: SBJ, from: 'const OLD_DAYS = 30;', to: 'const OLD_DAYS = 60;' }], want: ['D3.a日期库龄'] },
    { id: 'X9 未来单算在库', list: [{ file: SBJ, from: 'end: stockCutDay(),', to: "end: '9999-12-31'," }, { file: 'miniprogram/utils/price.js', from: '(ymdOk(asOf) && asOf <= t) ? asOf : t', to: 'ymdOk(asOf) ? asOf : t' }], want: ['D2.a批次先进先出'] },
    { id: 'X30 数字列退回居中', list: [{ file: CS, from: 'box-sizing:border-box;align-items:flex-start;padding-top:14rpx;', to: 'box-sizing:border-box;align-items:center;padding-top:14rpx;' }], want: ['C16.批次行数字列顶对齐'] },
    { id: 'X31 表头行高退回 64', list: [{ file: CS, from: '.sbh{ min-height:64rpx; }', to: '.sbh{ min-height:60rpx; }' }], want: ['C16.批次行数字列顶对齐', 'C15.表头行高与合计上距照预览'] },
    { id: 'X32 库龄色退回棕', list: [{ file: CS, from: '.sb-v.old{ --ag:#B8963A;color:var(--ag); }', to: '.sb-v.old{ --ag:#B8963A;color:var(--cat-age2); }' }], want: ['C17.库龄偏金黄'] },
    { id: 'X33 面板退回玻璃', list: [{ file: CW, from: 'neutral="{{true}}" tone="solid"', to: 'neutral="{{true}}"' }], want: ['C18.面板不透明暖白'] },
    { id: 'X34 面板底色改透明', list: [{ file: 'miniprogram/app.wxss', from: '.sheet.sheet.tone-solid{ background:#FAF9F5;', to: '.sheet.sheet.tone-solid{ background:rgba(250,249,245,.6);' }], want: ['C18.面板不透明暖白'] },
    { id: 'X35 内距退回 16', list: [{ file: CS, from: 'align-items:flex-start;padding-top:14rpx;', to: 'align-items:flex-start;padding-top:16rpx;' }], want: ['C16.批次行数字列顶对齐'] },
    { id: 'X36 正文色退回 sand-12', list: [{ file: CS, from: '.sb-dt{ font-size:var(--fs-2);color:var(--xink); }', to: '.sb-dt{ font-size:var(--fs-2);color:var(--sand-12); }' }], want: ['C19.正文与单号字色'] },
    { id: 'X38 库龄色退回 #B8A042', list: [{ file: CS, from: '--ag:#B8963A;', to: '--ag:#B8A042;' }], want: ['C17.库龄偏金黄'] },
    { id: 'X39 含价版内距单独加回', list: [{ file: CS, from: '.sbt{ margin-top:8rpx; }', to: '.sbt{ margin-top:8rpx; }\n.sbp .sbb{ padding-top:20rpx; }' }], want: ['C7.批次行高照预览'] },
    { id: 'X40 单号次行加回', list: [{ file: CW, from: '<text class="sbc sb-d sb-dt">{{item.date}}</text>', to: '<view class="sbc sb-d"><text class="sb-dt">{{item.date}}</text><text class="sb-sub">{{item.code}}</text></view>' }], want: ['C3.不写单号', 'C12.含价版也不写单号', 'C20.无次行'] },
    { id: 'X10 括号不悬挂', list: [{ file: CS, from: '.hang{ margin-right:-0.5em; }', to: '.hang{ }' }], want: ['C5.括号悬挂'] },
    { id: 'X11 数字列改左对齐', list: [{ file: CS, from: '.sb-n{ flex:0 0 160rpx;text-align:right; }', to: '.sb-n{ flex:0 0 160rpx;text-align:left; }' }], want: ['C4.数字列右对齐'] },
    { id: 'X12 合计行补货值', list: [{ file: CW, from: '<text class="sbc sb-n sb-tv">{{total}}</text>', to: '<text class="sbc sb-n sb-tv">{{total}}</text><text>货值</text>' }], want: ['C6.合计只剩余吨'] },
    { id: 'X13 表头合计行高缩到 80', list: [{ file: CS, from: '.sbr{ display:flex;align-items:center;min-height:88rpx; }', to: '.sbr{ display:flex;align-items:center;min-height:80rpx; }' }], want: ['C7.批次行高照预览'] },
    { id: 'X21 含价版行高又单列', list: [{ file: CS, from: '.sbt{ margin-top:8rpx; }', to: '.sbt{ margin-top:8rpx; }\n.sbp .sbb{ min-height:108rpx; }' }], want: ['C7.批次行高照预览'] },
    { id: 'X22 不含价版行高改 88', list: [{ file: CS, from: '.sbb{ min-height:72rpx;', to: '.sbb{ min-height:88rpx;' }], want: ['C7.批次行高照预览'] },
    { id: 'X28 含价表头又带单号', list: [{ file: CW, from: '<text class="sbc sb-d">入库日</text>', to: "<text class=\"sbc sb-d\">入库日{{seeMoney ? ' / 单号' : ''}}</text>" }], want: ['C14.表头入库日'] },
    { id: 'X29 表头行高退回 88', list: [{ file: CS, from: '.sbh{ min-height:64rpx; }', to: '.sbh{ min-height:88rpx; }' }], want: ['C15.表头行高与合计上距照预览'] },
    { id: 'X30 合计上距退回 16', list: [{ file: CS, from: '.sbt{ margin-top:8rpx; }', to: '.sbt{ margin-top:16rpx; }' }], want: ['C15.表头行高与合计上距照预览'] },
    { id: 'X31b 表头带上单号', list: [{ file: CW, from: '<text class="sbc sb-d">入库日</text>', to: '<text class="sbc sb-d">入库日 / 单号</text>' }], want: ['C14.表头入库日'] },
    { id: 'X23 日期列退回定宽', list: [{ file: CS, from: '.sb-d{ flex:1 1 0; }', to: '.sb-d{ flex:0 0 152rpx; }' }], want: ['C13.列位照预览'] },
    { id: 'X24 不含价库龄列退回 160', list: [{ file: CS, from: '.sb-a{ flex:0 0 166rpx; }', to: '.sb-a{ flex:0 0 160rpx; }' }], want: ['C13.列位照预览'] },
    { id: 'X25 含价库龄列退回 144', list: [{ file: CS, from: '.sbp .sb-a{ flex:0 0 138rpx; }', to: '.sbp .sb-a{ flex:0 0 144rpx; }' }], want: ['C13.列位照预览'] },
    { id: 'X26 领导行绑空串', list: [{ file: X, from: "sbTap ? 'openSpecBatch' : 'noop'", to: "sbTap ? 'openSpecBatch' : ''" }], want: ['W1.整行弹半屏'] },
    { id: 'X27 页面丢 noop', list: [{ file: J, from: '  noop() {},', to: '  noopX() {},' }], want: ['N3c.领导行绑 noop 可调'] },
    { id: 'X14 组件加实心底色', list: [{ file: CS, from: '.sb{ padding:0 0 32rpx; }', to: '.sb{ padding:0 0 32rpx; background:#fff; }' }], want: ['C8.不套卡不加底色'] },
    { id: 'X15 就地展开回来', list: [{ file: X, from: "bindtap=\"{{sbTap ? 'openSpecBatch' : 'noop'}}\"", to: 'bindtap="toggleSpec"' }], want: ['W1.整行弹半屏', 'W3.就地展开已去'] },
    { id: 'X16 加说明灰字', list: [{ file: CW, from: '<view class="sb {{seeMoney', to: '<text>请核对</text><view class="sb {{seeMoney' }], want: ['C10.无说明灰字'] },
    { id: 'X17 不含价版单号列加回', list: [{ file: CW, from: '<text class="sbc sb-n sb-v">{{item.remain}}</text>', to: '<text class="sbc sb-c">{{item.code}}</text><text class="sbc sb-n sb-v">{{item.remain}}</text>' }], want: ['C3.不写单号', 'C12.含价版也不写单号'] }
  ];
  for (const c of CASES) {
    const env = Object.assign({}, process.env, { D6300_MUT: JSON.stringify({ list: c.list }) });
    const o = cp.spawnSync(process.execPath, [__filename], { env, encoding: 'utf8', maxBuffer: 64 << 20 });
    const m = /RESULT (\{.*\})/.exec(o.stdout || ''), got = m ? JSON.parse(m[1]) : null, red = got ? Object.keys(got).filter(k => !got[k]) : [];
    ok(c.id, got && c.want.every(k => red.indexOf(k) >= 0), '反证应红 ' + c.want.join('、') + '，实红 ' + (red.join('、') || (got ? '无' : '子进程没跑完：' + String(o.stdout || o.stderr).slice(-300))));
  }
  console.log(bad ? '❌ d6300 ' + bad + ' 项不过' : '✅ d6300 全过（四岗含价＋库管不含价＋先进先出＋合计＋权限边界＋表头对齐＋库存页弹层保留＋反证 ' + CASES.length + ' 条）');
  process.exit(bad ? 1 : 0);
}
main().catch(e => { console.error(e); console.log('RESULT ' + JSON.stringify(R)); process.exit(1); });
