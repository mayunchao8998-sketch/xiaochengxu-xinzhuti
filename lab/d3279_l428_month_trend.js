// d3279 · 问088 L428 月末试结「近 6 个月」三个小图：出库（吨）、毛利（万元，FIFO）、库存货值（万元，FIFO 月末剩余层）
// 反证：撤掉服务端挂接、毛利改成不扣成本、货值不按月末取、未来月硬给数、页面小图、半屏，对应断言变红。
const L = require('./lib_d313x');
L.mutate({
  hook: ['cloudfunctions/api/index.js', '    res.trend = MTRIAL.trend(', '    res.trend0 = MTRIAL.trend('],
  cogs: ['cloudfunctions/api/monthtrial.js', "grossFen[j] += (Number(X.okSaleFen) || 0) - (Number(X.okCogsFen) || 0);", "grossFen[j] += (Number(X.okSaleFen) || 0);"],
  mend: ['cloudfunctions/api/monthtrial.js', "const e = monthEnd(m), day = today && today < e ? today : e;", "const e = m + '-01', day = e;"],
  future: ['cloudfunctions/api/monthtrial.js', "if (today && m > today.slice(0, 7)) return null;", ""],
  page: ['miniprogram/pages/monthtrial/index.js', 'tr: T.minis(d.trend), o3: o3Of(d.orders3) });', 'tr: null, o3: o3Of(d.orders3) });'],
  sheet: ['miniprogram/pages/monthtrial/index.wxml', '<xsheet show="{{tbShow}}"', '<xsheet show="{{false}}"']   // 问108-P 2：原 sheet 换 xsheet（中性玻璃已在 xsheet 内），锚点随改
});
const MT = require('../cloudfunctions/api/monthtrial.js');
const FIFO = require('../cloudfunctions/api/fifo.js'), PRICE = require('../cloudfunctions/api/price.js');
// 1～6 服务端纯算：6 个月由早到晚，出库吨、毛利（售价−FIFO 成本，待核不进毛利）、月末货值
const R = { ready: true, outs: [
  { date: '2026-08-05', okMilli: 40000, pendMilli: 0, okSaleFen: 16000000, okCogsFen: 15200000 },
  { date: '2026-09-05', okMilli: 0, pendMilli: 10000, okSaleFen: 0, okCogsFen: 0 },
  { date: '2026-03-31', okMilli: 9000, pendMilli: 0, okSaleFen: 1, okCogsFen: 1 }], direct: [
  { date: '2026-09-20', okMilli: 5000, pendMilli: 0, okSaleFen: 2000000, okCogsFen: 2100000 }] };
const seen = [];
const t = MT.trend({ month: '2026-09', today: '2026-09-23', R: R, invAt: d => { seen.push(d); return d === '2026-08-31' ? 22800000 : 0; } });
L.ok(t.months.join() === '2026-04,2026-05,2026-06,2026-07,2026-08,2026-09', '1 近 6 个月由早到晚，截到试结月');
L.ok(t.outMilli.join() === '0,0,0,0,40000,15000', '2 出库吨＝出库＋直发（含待核吨），6 个月外的不算：' + t.outMilli.join());
L.ok(t.grossFen[4] === 800000 && t.grossFen[5] === -100000, '3 毛利＝售价−FIFO 成本，待核行不进毛利：' + t.grossFen.slice(4).join());
L.ok(seen.join() === '2026-04-30,2026-05-31,2026-06-30,2026-07-31,2026-08-31,2026-09-23' && t.invFen[4] === 22800000, '4 货值取各月月末，当月取今天（未来单不算在库）：' + seen.join());
const tf = MT.trend({ month: '2026-11', today: '2026-10-23', R: R, invAt: () => 1 });
L.ok(tf.invFen[5] === null && tf.invFen[4] === 1, '5 还没到的月份货值不给数');
L.ok(MT.trend({ month: '2026-09', today: '2026-10-01', R: { ready: false }, invAt: () => 1 }).grossFen.every(x => x === null), '6 FIFO 没就绪：出库、毛利给 null，不当 0');
// 7 真引擎串一遍：入 100 吨、8 月出 40、9 月出 10，月末货值逐月递减
const orders = [{ _id: 'a', code: 'JH1', mode: 'in', date: '2026-07-03', items: [{ spec: 'HRB400 25', weight: 100, settled: true, costPrice: 3800 }] },
  { _id: 'b', code: 'CK1', mode: 'out', wxStatus: 'done', date: '2026-08-05', items: [{ spec: 'HRB400 25', weight: 40, price: 4000 }] },
  { _id: 'c', code: 'CK2', mode: 'out', wxStatus: 'done', date: '2026-09-05', items: [{ spec: 'HRB400 25', weight: 10, price: 3700 }] }];
const prices = PRICE.expandPrices([]);
const R2 = FIFO.fifoBuild(orders, (i, o) => PRICE.lineCost(i, o.date, prices), { attribution: 'booking', asOf: '2026-09-30' });
const t2 = MT.trend({ month: '2026-09', today: '2026-10-23', R: R2, invAt: d => { const v = PRICE.stockShape(PRICE.stockLayers(orders, prices, d)); return Object.keys(v).reduce((s, k) => s + Math.round(v[k].cost * 100), 0); } });
L.ok(t2.invFen.slice(3).join() === '38000000,22800000,19000000' && t2.outMilli.slice(4).join() === '40000,10000', '7 真 FIFO 引擎：月末货值 38.000→22.800→19.000 万元');
// 8～10 接口挂接
const ix = L.src('cloudfunctions/api/index.js'), seg = ix.slice(ix.indexOf('async function actQMonthTrial'), ix.indexOf('async function actQMyCredit'));
L.ok(/res\.trend = MTRIAL\.trend\(/.test(seg) && /return done\(res\)/.test(seg), '8 qMonthTrial 回包带 trend');
L.ok(seg.indexOf('if (!fundSeeOk(me) && !bkUnit) return fail(NOPE_MSG);') > 0 && seg.indexOf('if (!fundSeeOk(me)') < seg.indexOf('MTRIAL.trend('), '9 仍只给公司领导和运维（fundSeeOk 在算之前）');
L.ok(/catch \(err\) \{ res\.trend = null; \}/.test(seg) && /attribution: 'booking'/.test(seg), '10 小图算不出给 null、不拖垮试结；毛利走 FIFO 账本口径');
// 11～15 页面排版
const T = require('../miniprogram/pages/monthtrial/trend.js');
const tt = { months: ['2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09'], outMilli: [900000, 1100000, 1000000, 1300000, 1250000, 1480000],
  grossFen: [38000000, 44000000, 31000000, 52000000, 47000000, 58000000], invFen: [800000000, 860000000, 900000000, 1000000000, 820000000, 9100000000 / 10] };
const mi = T.minis(tt);
L.ok(mi && mi.map(x => x.label).join('/') === '出库（吨）/毛利（万元）/库存货值（万元）', '11 三个小图，标签带单位');
L.ok(mi.map(x => x.v).join(' ') === '1,480.000 58.000 910.000' && mi[0].a0 === '04' && mi[0].a1 === '09', '12 取最近一月、吨万元 3 位千分位、横轴首末月：' + mi.map(x => x.v).join(' '));
L.ok(mi.every(x => x.p && x.p.segs.length === 5 && /^polygon\(/.test(x.p.area) && x.p.w === 160 && x.p.h === 64), '13 每个小图 5 段折线＋面积，尺寸 8 的倍数');
const bg = T.big(tt, 'gross');
L.ok(bg && bg.title === '毛利　FIFO' && bg.cells.map(c => c.k + '=' + c.v).join('|') === '04 月（万元）=38.000|05 月（万元）=44.000|06 月（万元）=31.000|07 月（万元）=52.000|08 月（万元）=47.000|09 月（万元）=58.000', '14 点开半屏：标题、6 个月数格（照预览数）');
L.ok(T.minis(null) === null && T.minis({ months: ['2026-09'] }) === null && T.big({ months: ['a', 'b'], grossFen: [null, -1000000] }, 'gross').cells[1].v === '−1.000', '15 旧回包没有 trend 不出卡；负数用「−」');
const js = L.src('miniprogram/pages/monthtrial/index.js'), wx = L.src('miniprogram/pages/monthtrial/index.wxml'), cj = L.src('miniprogram/pages/monthtrial/index.json');
const css = L.src('miniprogram/pages/monthtrial/index.wxss').split('问088 L428')[1] || '';
// 2026-10-27 问108-P 口径审：o3 段由可选收严为必须（问108-P 第二轮已落三单，不许再缺）
L.ok(/tr: T\.minis\(d\.trend\), o3: o3Of\(d\.orders3\) \}\)/.test(js) && /trOpen\(e\) \{[^\n]*T\.big\(this\._trend/.test(js) && /"xsheet": "\/components\/xsheet\/index"/.test(cj) && !/<sheet\b/.test(wx), '16 页面接 trend、点小图开半屏');
L.ok(/wx:if="\{\{head && tr\}\}"/.test(wx) && wx.indexOf('近 6 个月') < wx.indexOf('试结表（元）') && wx.indexOf('近 6 个月') > wx.indexOf('迟到发票'), '17 落点：差异数格下、试结表上');
L.ok(/<xsheet show="\{\{tbShow\}\}" title="\{\{tb\.title\}\}"/.test(wx) && /class="xsok" bindtap="onClose"[^>]*>完成</.test(L.src('miniprogram/components/xsheet/index.wxml')) && /<sheet neutral="\{\{true\}\}"/.test(L.src('miniprogram/components/xsheet/index.wxml')) && /class="nmg tbg"/.test(wx), '18 半屏数格＋底部「完成」（问108-P 2：随 xsheet）');
L.ok(/wx:if="\{\{!lite\}\}" style="clip-path/.test(wx) && /\.lite \.trok\{/.test(css) && /\.lite \.trl\{/.test(css), '19 .lite 降级：不画面积、按钮实底');
const sp = ((css.replace(/\.trl\{[^}]*\}/g, '').match(/(?:^|[;{\s])(?:margin|padding|height|min-height|margin-top)\s*:[^;}]*/g) || []).join(' ').match(/(\d+)rpx/g)) || [];
L.ok(sp.length >= 8 && sp.every(x => parseInt(x, 10) % 8 === 0), '20 间距 rpx 取 8 的倍数（折线线粗 4rpx 除外）：' + sp.length + ' 处');
L.ok(!/\.trl\{[^}]*margin/.test(css), '20b 折线不用负外边距对位（d2420 非 8 倍数扫描）');
L.ok(/\.tri\{[^}]*min-height:88rpx/.test(css) && /\.trok\{[^}]*height:96rpx/.test(css), '21 热区 ≥88rpx');
L.ok(!/#fff[;,\s)]|#FFFFFF/i.test(css) && /\.trok\{[^}]*linear-gradient\(158deg,rgba\(92,170,172/.test(css) && !/·/.test(wx), '22 青瓷染色玻璃、不用纯白、不用「·」串数');
L.ok(!/call\(|wx\.request|cloud\./.test(L.src('miniprogram/pages/monthtrial/trend.js')), '23 页面只排服务端下发的数，不另取、不另算 FIFO');
L.done(__filename, { hook: 1, cogs: 1, mend: 1, future: 1, page: 1, sheet: 1 });
