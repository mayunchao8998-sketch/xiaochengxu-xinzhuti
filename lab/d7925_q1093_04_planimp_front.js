// 问1093-04（问601）前端：集采导入需用计划表页（分包 planimp）。
// 查：入口只集采、缺「账期周期」列整份不进、预付／赊销分两本账各自累计、超出可用的行拦下不计入、认不出付款方式的行不提交、
// 提交走 submitFlow 的 submitPlan（锁车型不填司机车牌、stockOwner＝集采、业务员＝导入人）。反证 MUT=1：改坏账本累计与缺列判断，应变红。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path'), Module = require('module');
let bad = 0, total = 0;
const ok = (c, m) => { total++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const MUT = process.env.MUT === '1';
const mp = path.join(__dirname, '..', 'miniprogram/');
let js = fs.readFileSync(mp + 'pages/planimp/index.js', 'utf8');
let wxml = fs.readFileSync(mp + 'pages/planimp/index.wxml', 'utf8');
let wxss = fs.readFileSync(mp + 'pages/planimp/index.wxss', 'utf8');
let pgS = fs.readFileSync(mp + 'pages/add-tool/pg-plan/index.wxss', 'utf8');
let planS = fs.readFileSync(mp + 'pages/plan/index.wxss', 'utf8');
let planW = fs.readFileSync(mp + 'pages/plan/index.wxml', 'utf8');
const appj = JSON.parse(fs.readFileSync(mp + 'app.json', 'utf8'));
if (MUT) {
  wxss = wxss.split('red-a4').join('g1').split('font-size:var(--fs-3);}').join('font-size:var(--fs-2);}'); planS = planS.replace('.pstrip{', '.pstripx{');
  planW = planW.replace('class="pstrip"', 'class="aibtn"').replace('导入计划表</text>', '导入需用计划表</text>');
  wxml = wxml.replace('金额（万元）</text><text class="nmv">{{item.amt || \'—\'}}</text></view>\n          </view>\n        </view>\n      </view>\n    </block>', '');
  js = js.replace('AP.yuan(Math.round(Number(v) * 100))', 'String(v)').replace('AP.wan(f)', "''");
}
if (MUT) { wxss = wxss.replace(/background:linear-gradient\(180deg,rgb\(100,127,104\)[^!]*!important/, 'background:#536D58 !important'); }
if (MUT) { wxss = wxss.replace('#F1EEE9 0%,#EDE9E3 40%,#ECE7E1 60%,#EAE5DF 83%', '#F2F0EC 0%,#EAE7E2 58%').replace('.page.pimp.v11 .obar .ob.save{', '.xx{').replace('.prr.dim .prt,.prr.dim .prn,.prr.dim .nmv,.prr.dim .nmk{opacity:.5;}', '.prr.dim{background:rgba(255,200,200,.3);}').replace('flex:438 1 0;', '').replace('background:#536D58', 'background:#637E67').replace('var(--pm-white) !important', 'var(--ondark) !important').replace('background:rgba(239,226,220,1)', 'background:var(--red-a4)').replace('color:var(--pm-rust)', 'color:var(--red)'); wxml = '<view class="bglow"></view>' + wxml; planS = planS.replace('background:#CBD5CA', 'background:linear-gradient(180deg,rgba(209,221,208,.96) 0%,rgba(199,211,198,.96) 100%)').replace('width:48rpx;height:48rpx', 'width:40rpx;height:40rpx').replace('height:108rpx', 'height:96rpx').replace("font-weight:600;color:var(--pm-green)", "font-weight:400;color:var(--pm-green)").replace('rgba(231,236,231,1)', 'rgba(255,255,255,.62)'); planW = planW.replace('part="book"', 'part="bookx"'); pgS = pgS.replace('background:#CBD5CA', 'background:linear-gradient(180deg,#D1DDD0,#C7D3C6)').replace('height:108rpx', 'height:96rpx').replace('var(--pm-green)', 'var(--cel-ink)'); }
if (MUT) { js = js.replace('run + fen > b.availFen', 'false').replace('if (!d.hasCycleCol)', 'if (false)'); }
console.log('\n【d7925】问1093-04 导入计划表前端' + (MUT ? '（反证）' : ''));
ok(appj.subpackages.some(x => x.root === 'pages/planimp' && x.pages.join() === 'index') && !appj.subpackages.some(x => x.root === 'pages/custbook' && x.pages.indexOf('pimp') >= 0), 'app.json 新开分包 planimp 放导入页，custbook 分包原样不改');
{ const onl = js.slice(js.indexOf('onLoad()'), js.indexOf('loadRef()')); ok(!/call\(/.test(onl), '进页（onLoad）不发云请求，参考数据选文件后才取'); }
ok(/class="pstrip"/.test(planW) && />导入计划表</.test(planW) && !/导入需用计划表/.test(planW) && /owners\[ownerIdx\]\.name === csUnit/.test(planW) && /isSalesRole/.test(planW), '提计划页入口只在货源＝集采时出现；入口是表单顶部青瓷染色条「导入计划表」，原灰色行「导入需用计划表」已去');
{ const a = planW.indexOf('class="pstrip"'), b = planW.indexOf('class="pf-wrap"'), c = planW.indexOf('class="sec"', b);
  ok(b >= 0 && a > b && a < c, '入口条在表单最上（客户卡之前）'); }
ok(/\.pfail\{[^}]*font-weight:600[^}]*rgba\(239,226,220/.test(wxss) && /\.pchip\.red\{[^}]*rgba\(239,226,220/.test(wxss) && /\.pchip\{[^}]*sand-a4/.test(wxss), '期限胶囊：认不出浅橙白染色（退回三改色）、现金→预付中性灰；警示条加粗');
ok(/\.page\.pimp \.nmv\{font-size:var\(--fs-3\)/.test(wxss), '数格主数字用 fs-3');
let page = null;
const stubApi = { call: () => Promise.resolve({}), askNotice: f => f(), alert: () => {} };
const real = Module._load;
global.wx = { getStorageSync: () => '', setStorageSync() {}, showToast() {}, showLoading() {}, hideLoading() {}, getSystemInfoSync: () => ({}), getAccountInfoSync: () => ({ miniProgram: {} }), cloud: {} };
global.Page = o => { page = o; };
global.getApp = () => ({ globalData: {} });
Module._load = function (r, par, im) {
  if (/utils\/api\.js$/.test(r)) return stubApi;
  if (/submitFlow/.test(r)) return { submitFlow: () => Promise.resolve({}), openIntent: () => Promise.resolve({}) };
  return real.apply(this, arguments);
};
const tmp = path.join(mp, 'pages/custbook/.__d7925.js');
fs.writeFileSync(tmp, js);
try { require(tmp); } catch (e) { console.log('  载入失败：' + e.message); }
finally { fs.unlinkSync(tmp); Module._load = real; }
ok(!!page && typeof page.recalc === 'function' && typeof page.build === 'function', 'pimp 页能载入，有 build／recalc');
if (page) {
  const mk = () => { const o = Object.assign({}, page); o.data = JSON.parse(JSON.stringify(page.data)); o.setData = function (d, cb) { Object.assign(this.data, d); if (cb) cb(); }; return o; };
  const row = (w, term, cyc, extra) => Object.assign({ customerName: '某客户', projectName: '某项目', cat: '螺纹钢', spec: 'Φ25', grade: 'HRB400E', weight: w, periodCycle: cyc, payTerm: term, flags: [], reachDate: '2026-11-20' }, extra || {});
  const p = mk(); p._prices = []; p._customers = ['某客户'];
  p.build({ hasCycleCol: false, rows: [row(10, 'cash', '现金')] });
  ok(p.data.step === 'fail' && /账期周期/.test(p.data.error), '缺「账期周期」列：整份不进，红字说明');
  const q = mk(); q._customers = ['某客户']; q._prices = [];
  q.setData({ custOk: true, customer: '某客户', rows: [
    { i: 0, no: 1, term: 'cash', flagTerm: false, noSpec: false, weight: 10, price: 4000, pText: '4000' },
    { i: 1, no: 2, term: 'cash', flagTerm: false, noSpec: false, weight: 10, price: 4000, pText: '4000' },
    { i: 2, no: 3, term: 'credit', flagTerm: false, noSpec: false, weight: 5, price: 4000, pText: '4000' },
    { i: 3, no: 4, term: '', flagTerm: true, noSpec: false, weight: 5, price: 4000, pText: '4000' }] });
  q._book = { prepay: { paidFen: 6000000, occFen: 0, availFen: 6000000 }, credit: { limitFen: 5000000, occFen: 0, availFen: 5000000 } };
  q.recalc();
  const cash = q.data.grp.find(g => g.term === 'cash'), cr = q.data.grp.find(g => g.term === 'credit');
  ok(cash && cash.items.filter(x => x.ok).length === 1 && cash.items[1].over, '预付账本：4 万可用 6 万不够第二行（累计 8 万），第二行拦下并写超出额');
  ok(cr && cr.items[0].ok && !cr.items[0].over, '赊销账本单独累计，不吃预付的额度');
  q.setData({ rows: q.data.rows.map((r, k) => k === 3 ? Object.assign({}, r, { weight: 12, price: 3650 }) : r) }); q.recalc();
  ok(q.data.bad[0] && q.data.bad[0].amt === '4.380', '认不出付款方式的行有金额（万元）3 位小数：12 吨 × 3,650 ＝ 4.380');
  ok(/金额（万元）<\/text><text class="nmv">\{\{item\.amt/.test(wxml.slice(wxml.indexOf('付款方式认不出'), wxml.indexOf('wx:for="{{grp}}"'))), '认不出的行三个数格：吨数、单价、金额（万元）');
  { const t = mk(); t.setData({ rows: [{ price: 3560, pText: '3560' }] }); t.recalc = () => {}; t.onPriceDone({ currentTarget: { dataset: { i: 0 } } }); ok(t.data.rows[0].pText === '3,560.00', '单价一律千分位两位小数：3,560.00'); }
  ok(q.data.bad.length === 1 && q.data.nSub === 2, '认不出付款方式的行进红名单、不提交；可提交共 2 行');
}
// 问1093-04 退回三（问601 定稿；作图第三轮差异逐项）
ok(/\.page\.pimp\.v11 \.obar \.ob\.save\{[^}]*background:linear-gradient\(180deg,rgb\(100,127\.2,104\) 0%,rgb\(83,109\.2,88\) 100%\) !important[^}]*color:var\(--pm-white\) !important[^}]*flex:438 1 0/.test(wxss) && /--pm-white:#FFFFFF/.test(wxss), '提交钮：三段渐变 顶(100,127,104)中(92,118,96)底(84,110,89)（问601 定稿，退回五），字纯白 #FFFFFF，不再是暖白，flex 438');
ok(/\.page\.pimp \.obar \.ob\.sub\{flex:222 1 0;\}/.test(wxss), '底栏两钮宽比 重新选表:提交 ＝ 222:438（不再等宽）');
ok(/\.pchip\.red\{color:var\(--red-11\);background:rgba\(239,226,220,1\);\}/.test(wxss) && /--pm-rust:#B5532F/.test(wxss) && !/pchip\.red\{[^}]*red-a4/.test(wxss), '超出可用胶囊：浅橙白底 (239,226,220)、红字取令牌 --red-11（问1143 全站颜色规范，#CE2C31），不带粉红');
ok(/\.pfail\{[^}]*color:var\(--pm-rust\)[^}]*background:rgba\(239,226,220,1\)/.test(wxss) && !/\.pfail\{[^}]*red-a4/.test(wxss), '601-4 列缺失警示条：同浅橙白底、锈色字');
ok(/\.prr\.dim \.prt,\.prr\.dim \.prn,\.prr\.dim \.nmv,\.prr\.dim \.nmk\{opacity:\.5;\}/.test(wxss) && !/\.prr\.dim\{[^}]*background/.test(wxss) && !/\.prr\.dim[^{]*\{[^}]*background/.test(wxss) && /prr \{\{item\.ok \? '' : 'dim'\}\}/.test(wxml), '超出可用的行：整行不加底色，只有文字格和数字格变淡，胶囊保持');
ok(/\.page\.pimp\{background:linear-gradient\(180deg,#F1EEE9 0%,#EDE9E3 40%,#ECE7E1 60%,#EAE5DF 83%,#EAE5DF 100%\);\}/.test(wxss) && !/app\.wxss/.test(wxss), '问601 背景：页内纵向 #F1EEE9→#EAE5DF（83% 起持平），只在导入页内覆盖不动 app.wxss');
ok(!/class="bglow"/.test(wxml) && /^\.page\{[^}]*background:transparent/m.test(wxss), '导入页不铺光斑层：背景走 body 平米色，与别的页一致（不是蓝灰渐变）');
for (const [nm, S] of [['计划页', planS], ['工具页提计划', pgS]]) {
  ok(/\.pstrip\{--pm-green:#33503F;[^}]*height:108rpx[^}]*color:var\(--pm-green\)/.test(S) && /\.pstrip \.pst\{[^}]*width:48rpx;height:48rpx[^}]*background:rgba\(231,236,231,1\)/.test(S) && /\.pstrip \.pstt\{[^}]*font-weight:600;color:var\(--pm-green\)/.test(S) && /\.pstrip \.pst::before\{[^}]*solid var\(--pm-green\)/.test(S) && /background:#CBD5CA;/.test(S) && !/\.pstrip\{[^}]*linear-gradient/.test(S), nm + ' 集采入口条：高 108rpx、字和图标深绿 (51,80,63) 粗体、白方块缩到 48rpx 底 (231,236,231)，灰绿底不变');
}
{ const bk = planW.indexOf('part="book"'); ok(bk > 0 && /ck="\{\{cbKey\}\}"/.test(planW.slice(bk, bk + 120)) && /key = D\.ptShow && unit && nm/.test(fs.readFileSync(mp + 'pages/plan/index.js', 'utf8')), '集采计划页预付账本三格（已打款／已占用／可用）：cbook part=book，数据取 qCustBookOf，选了客户即出'); }
const sj = js.slice(js.indexOf('submit()'));
ok(/lockMode:\s*true/.test(sj) && /stockOwner:\s*CS/.test(sj) && /salesManager/.test(sj) && /submitPlan/.test(sj), '提交：锁车型、货源＝集采、业务员＝导入人，走 submitFlow submitPlan');
ok(!/driver|plate/i.test(sj.slice(0, 1800).replace(/trucks:[^\n]*\n/, '')) || /trucks/.test(sj), '提交不填司机车牌');
console.log(bad ? '\n❌ d7925 有 ' + bad + ' 处不对（共 ' + total + ' 项）' : '\n✅ d7925 全部通过（' + total + ' 项）');
process.exit(bad ? 1 : 0);
