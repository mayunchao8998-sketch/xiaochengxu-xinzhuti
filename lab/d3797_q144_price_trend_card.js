// d3797 · 2026-10-26 问144：价格走势预判卡重做——方向／把握／动作阈值边界、货值中位、mask、镜像、老批次与降级、红涨绿跌
// 纸笔：E＝drift×5；z＝|E|／(σ√5)；E≥+20 且 z≥0.5 偏涨，E≤−20 且 z≥0.5 偏跌；把握看方向命中（hitN<10 或 dr<0.5 低；dr≥0.75 且（横盘或 z≥1）高；其余中）
const path = require('path'), fs = require('fs');
const F = require('./g090_fix');
const PB = require(path.join(F.A, 'priceband.js')), BC = require(path.join(F.A, 'bandcard.js'));
const PBapi = path.join(F.A, '..', 'api', 'priceband.js');
const U = require(path.join(__dirname, '..', 'miniprogram', 'pages', 'prices', 'band.js'));
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const done = () => { console.log(bad ? '❌ ' + bad + ' 项不过（共 ' + n + '）' : '✅ 全部通过（共 ' + n + ' 项）'); process.exit(bad ? 1 : 0); };
const root = path.join(__dirname, '..'), rd = f => fs.readFileSync(path.join(root, f), 'utf8');

// 一条 Φ8 高线序列（逐工作日，起点 base，逐期变动 steps）
function pricesOf(base, steps, until) {
  const days = F.workdays(steps.length + 1, until || F.DAY), ps = []; let v = base;
  days.forEach((d, i) => { if (i) v += steps[i - 1]; ps.push({ diameter: 8, category: '高线', date: d, mill: v, spread: 103 }); });
  return ps;
}
const S = F.S8, band = steps => PB.priceBand(pricesOf(3000, steps), S, F.DAY, 5);
const rep = (x, k) => Array.apply(null, Array(k)).map(() => x);

// 1 预览演示序列：与「演示数据与判断算法.js」同一套数（E、z、方向、方向命中、逐点命中、同向期数）
const GX = [0, -20, 30, 0, -30, 20, 0, -10, 10, 0, 30, -10, 20, 0, 10, 10, 0, 10, 10, 0, 10, 0, 10, 20, 10, 10, 10];
const L12 = [0, 20, -10, 10, -30, 0, -10, 20, -30, 10, -10, -10, -10, 0, -10, -10, 0, -10, -10, -10, -10, 0, -10, -10, 0, -10, -10, 0];
const L16 = [0, 30, -20, 10, 10, -20, 0, 10, -10, 20, -30, 0, 10, -10, 0, 10, -10, 0, 0, 10, -10, 0, 10, -10, 0, 0, -10, 10];
const pv = (base, steps) => PB.priceBand(pricesOf(base, steps), S, F.DAY, 5);
const a = pv(3430, GX), b = pv(3510, L12), c = pv(3330, L16);
const hs = x => x.hits.map(y => +y).join('');
ok(a.E === 45 && a.z === 2.01 && a.dir === 'up' && a.dhit === 9 && a.hitN === 20 && hs(a) === '11111111111111111111' && a.same5 === 5 && a.nz5 === 5, '1 高线演示：E 45、z 2.01、偏涨、方向命中 9/20、同向 5/5（实得 ' + [a.E, a.z, a.dir, a.dhit, a.hitN, a.same5, a.nz5] + '）');
ok(b.E === -35 && b.z === 1.57 && b.dir === 'dn' && b.dhit === 13 && b.hit20 === 19 && hs(b) === '01111111111111111111' && b.same5 === 3 && b.nz5 === 3, '2 Φ12 演示：E −35、z 1.57、偏跌、方向命中 13/20、区间命中 19、首个起点未中（实得 ' + [b.E, b.z, b.dir, b.dhit, b.hit20, hs(b)] + '）');
ok(c.E === 0 && c.dir === 'flat' && c.dhit === 17 && c.same5 === 0 && c.nz5 === 3, '3 Φ16 演示：横盘、方向命中 17/20、同向 0/3（sign(0) 不与任何非零同号）（实得 ' + [c.E, c.dir, c.dhit, c.same5, c.nz5] + '）');
ok(a.low === 3600 && a.high === 3650 && b.low === 3300 && b.high === 3350 && c.low === 3300 && c.high === 3360 && a.hit20 === 20 && a.trend === '偏涨', '4 区间 calcBand 与 trend 原样不变（3600/3650、3300/3350、3300/3360）');

// 5 方向阈值边界：最近 10 个变动 = 5×(d+s)、5×(d−s)，σ＝s·√(10/9)
const mk = (d, s) => band(rep(0, 15).concat(rep(d + s, 5), rep(d - s, 5)));
const lin = d => band(rep(0, 15).concat(rep(d, 10)));
ok(lin(4).E === 20 && lin(4).dir === 'up', '5a E 恰为 +20（σ 取下限 10，z＝0.89）→ 偏涨');
ok(lin(3.8).E === 19 && lin(3.8).dir === 'flat', '5b E＝+19 → 横盘（差 1 元也不算）');
ok(lin(-4).dir === 'dn' && lin(-3.8).dir === 'flat', '5c E 恰为 −20 → 偏跌；−19 → 横盘');
const z1 = mk(9.5, 40), z2 = mk(9.3, 40);
ok(z1.dir === 'up' && z1.z === 0.5 && z2.dir === 'flat' && z2.z === 0.49 && z1.E >= 20 && z2.E >= 20, '5d z 边界：E 都大于 20，z＝0.504（0.50）偏涨、z＝0.493（0.49）横盘（实得 ' + [z1.z, z1.dir, z2.z, z2.dir] + '）');
ok(mk(-9.5, 40).dir === 'dn' && mk(-9.3, 40).dir === 'flat', '5e 偏跌侧同样的 z 边界');

// 6 把握分级
const cf = BC.confOf;
ok(cf(9, 9, 'flat', 0) === 'lo' && cf(10, 10, 'flat', 0) === 'hi' && cf(4, 10, 'up', 2) === 'lo' && cf(5, 10, 'up', 2) === 'mid', '6a hitN<10 低；4/10 低；5/10 中；10/10 横盘高');
ok(cf(15, 20, 'up', 0.99) === 'mid' && cf(15, 20, 'up', 1) === 'hi' && cf(15, 20, 'flat', 0) === 'hi' && cf(14, 20, 'flat', 0) === 'mid' && cf(9, 20, 'up', 2) === 'lo' && cf(10, 20, 'dn', 3) === 'mid', '6b 命中率 0.75：z＝0.99 中、z＝1 高；横盘不看 z；14/20 中；9/20 低');
ok(cf(undefined, 20, 'up', 2) === 'lo' && cf(5, undefined, 'up', 2) === 'lo', '6c 缺命中数据一律低');
// 7 动作阈值
const A = BC.actOf, T = [
  [1.9, 'flat', 'lo', 'restock'], [2, 'flat', 'lo', 'watch'], [1.9, 'dn', 'hi', 'restock'],
  [3.9, 'up', 'mid', 'restock'], [4, 'up', 'mid', 'watch'], [3.9, 'up', 'lo', 'watch'], [3.9, 'up', 'hi', 'restock'], [3.9, 'dn', 'hi', 'watch'], [3.9, 'flat', 'hi', 'watch'],
  [10, 'flat', 'hi', 'watch'], [10.1, 'flat', 'hi', 'cut'], [10.1, 'up', 'mid', 'watch'], [10.1, 'up', 'lo', 'cut'], [10.1, 'dn', 'lo', 'cut'], [40, 'up', 'hi', 'watch'],
  [6, 'dn', 'mid', 'watch'], [6.1, 'dn', 'mid', 'cut'], [6.1, 'dn', 'lo', 'watch'], [6.1, 'dn', 'hi', 'cut'], [6.1, 'up', 'hi', 'watch'], [6.1, 'flat', 'hi', 'watch'],
  [null, 'up', 'hi', 'watch'], [undefined, 'dn', 'hi', 'watch'], [5, undefined, undefined, 'watch'], [1.9, undefined, undefined, 'restock'], [11, undefined, undefined, 'cut']];
const badT = T.filter(t => A(t[0], t[1], t[2]) !== t[3]);
ok(badT.length === 0, '7 动作阈值：够卖 2／4／6／10 周两侧、偏涨偏跌、把握低与否、出库为 0 退观望（共 ' + T.length + ' 例；不对：' + JSON.stringify(badT) + '）');

// 8 卡的拼装：货值中位＝在库吨×E／10000；组汇总；动作
const bands = [F.S8, F.S12, F.S16].map(s => PB.priceBand(F.prices(), s, F.DAY, 5));
const card = BC.build({ bands, stock: F.stock(), orders: F.orders(), prices: F.prices(), day: F.DAY });
const g = k => card.groups.filter(x => x.grp === k)[0], i8 = g('gx').items[0], i12 = g('l12').items[0];
ok(i8.E === 25 && i8.dmid === 0.14 && i12.E === -25 && i12.dmid === -0.25, '8a 货值中位：高线 56×25／10000＝0.140、Φ12 100×(−25)／10000＝−0.250（实得 ' + [i8.dmid, i12.dmid] + '）');
ok(g('gx').dmid === 0.14 && g('l12').dmid === -0.25 && g('l16').dmid === 0, '8b 组汇总货值中位；只有 2 期的 Φ16 组为 0（不编数）');
ok(i8.dir === 'up' && i8.conf === 'hi' && g('gx').act === 'restock' && g('l12').act === 'cut' && g('l16').act === 'watch', '8c 组动作走新规则：高线 1.6 周补货、Φ12 40 周控量、Φ16 无出货观望');
ok(Array.isArray(i8.hits) && i8.hits.length === i8.hitN && i8.dhit === 18 && typeof i8.same5 === 'number', '8d 规格条目带 E／z／dir／dhit／hits／same5／nz5／conf');

// 9 mask：无进价权限岗位一个货值字段都没有（含 dmid），方向把握照给
const m = BC.mask(card, false), mj = JSON.stringify(m);
ok(!/"(fifo|dlo|dhi|dmid)"/.test(mj) && /"dir":"up"/.test(mj) && /"conf"/.test(mj) && /"E":25/.test(mj), '9a mask：fifo／dlo／dhi／dmid 全无（组汇总、各规格），方向、把握、E 保留');
ok(/"dmid"/.test(JSON.stringify(card)) && /"dmid"/.test(JSON.stringify(BC.mask(card, true))), '9b mask 不改原对象；有权限岗位原样带 dmid');
const vm = U.bandView(m);
ok(vm.groups[0].main.imp.map(x => x.k).join() === '在库' && vm.groups[0].sheet.px.every(x => !x.k2 && !x.v2) && !/货值/.test(JSON.stringify(vm)), '9c 无权限界面数据：影响段只剩在库，半屏三情形没有货值行');
const vf = U.bandView(card), mg = vf.groups[0].main;
ok(mg.imp.map(x => x.k).join() === '在库,货值中位,货值下沿,货值上沿' && mg.imp[1].v === '+0.140' && mg.imp[2].v === '0.000' && mg.imp[3].v === '+0.280', '9d 有权限：在库／货值中位／下沿／上沿四格，万元 3 位带正负号');

// 10 界面数据：红涨绿跌 class、数格、不用「·」
ok(mg.judge[0].cls === 'pos' && mg.judge[0].v === '+25.00' && vf.groups[1].main.judge[0].cls === 'neg' && vf.groups[1].main.judge[0].v === '−25.00' && vf.groups[1].main.imp[1].cls === 'neg', '10a 涨用 pos、跌用 neg（预计变动、货值同口径）');
ok(mg.dirTxt === '偏涨' && vf.groups[1].main.dirTxt === '偏跌'  && vf.groups[2].main === null && mg.conf.t === '高' && mg.conf.n === 3, '10b 方向字与把握三格');
ok(!/·|•/.test(JSON.stringify(vf)), '10c 界面数据里没有「·」');
const wx = rd('miniprogram/pages/prices/index.wxss'), wm = rd('miniprogram/pages/prices/index.wxml');
ok(/\.bd-v\.pos\{ ?color:var\(--red\); ?\}\s*\.bd-v\.neg\{ ?color:var\(--in\); ?\}/.test(wx) && /\.bd-v2\.pos\{ ?color:var\(--red\); ?\}\s*\.bd-v2\.neg\{ ?color:var\(--in\); ?\}/.test(wx) && /\.dp-chg\.up\{ ?color:var\(--up\); ?\}/.test(rd('miniprogram/app.wxss')) && /\.dp-chg\.dn\{ ?color:var\(--down\); ?\}/.test(rd('miniprogram/app.wxss')), '10d 样式：pos 取 var(--red)、neg 取 var(--in)，与 app.wxss .dp-chg 红涨绿跌同口径');
{ // 问1081-44-01 同类通查：价格涨跌方向类（跌＝neg／dn／down）不许用红色令牌，红涨绿跌全站一致
  const fs2 = require('fs'), pth = require('path');
  const bad = [];
  ['miniprogram/pages/prices/index.wxss', 'miniprogram/pages/marketref/index.wxss', 'miniprogram/pages/climit/index.wxss', 'miniprogram/components/pg-spot/index.wxss'].forEach(f => {
    rd(f).split('\n').forEach(ln => { if (/\.(bd-v2?\.neg|nmv\.dn|hn\.dn|dp-chg\.dn)\b[^{]*\{[^}]*color:\s*var\(--(red|red-11|up|out)\b/.test(ln)) bad.push(f + '：' + ln.trim().slice(0, 60)); });
  });
  ok(bad.length === 0, '10e 价格跌向类选择器无红色令牌（越界：' + (bad.join('；') || '无') + '）');
  const chk = t => /\.bd-v2?\.neg\{ ?color:var\(--red-11\)/.test(t);
  ok(chk('.bd-v.neg{color:var(--red-11);}') === true && chk(rd('miniprogram/pages/prices/index.wxss')) === false, '10e 自检：把 neg 写回 red-11 会被报出');
}
{ const ap = rd('miniprogram/app.wxss'); const hex = n => (ap.match(new RegExp('--' + n + ':\\s*(#[0-9A-Fa-f]{6})')) || [])[1];   // 2026-11-11 问954：涨跌专用 token 色值必须仍＝红／进库绿
  ok(hex('up') && hex('up') === hex('red') && hex('down') && hex('down') === hex('in'), '10d2 --up＝--red、--down＝--in 色值一致（红涨绿跌不变）'); }
ok(!/\.bd-v\.pos\{[^}]*#436E4D/.test(wx), '10e 问090 原绿正红负已去掉');
ok(!/bd-bar|bd-trk|bd-seg/.test(wm + wx) && /^往后5期$/.test(U.bandView(card).groups[0].main.judge[0].k) && /对我们的影响/.test(wm) && />依据</.test(wm) && /bd-sq/.test(wm) && /方向命中/.test(wm) && U.bandView(card).groups[0].sheet.cells.length === 6, '10f 版式：区间条已换成判断大字＋迷你走势，三段分组，半屏有回测方块');

// 11 降级：老批次（bandCard 无新字段）、样本不足 21 期
const old = JSON.parse(JSON.stringify(card));
old.groups.forEach(gg => { delete gg.dmid; gg.items.forEach(x => { ['E', 'z', 'dir', 'dhit', 'hits', 'same5', 'nz5', 'conf', 'dmid'].forEach(k => delete x[k]); }); });
let vo = null, thrown = '';
try { vo = U.bandView(old); } catch (e) { thrown = e.message; }
ok(vo && !thrown && vo.groups.length === 3 && vo.groups.slice(0, 2).every(x => x.main && x.sheet) && vo.groups[2].insuf.length === 1, '11a 老批次（缺新字段）：三组都在、主卡与半屏都有，不整卡消失（' + thrown + '）');
const o0 = vo.groups[0].main, os0 = vo.groups[0].sheet;
ok(o0.dirTxt === '横盘' && o0.judge[0].v === '—' && o0.conf.t === '低' && o0.conf.n === 1 && o0.dh === '—' && o0.imp[1].v === '—' && os0.hits.length === 0 && os0.cells[1].v === '—' && os0.cells[2].v === '—', '11b 降级态：方向退回旧 trend（老批次 trend 为震荡→横盘；偏涨偏跌各映射）、预计变动／方向命中／同向／货值中位显示「—」、把握低一格');
const oldUp = JSON.parse(JSON.stringify(old)); oldUp.groups[0].items[0].trend = '偏涨'; oldUp.groups[1].items[0].trend = '偏跌';
const ou = U.bandView(oldUp).groups;
ok(ou[0].main.dirTxt === '偏涨' && ou[1].main.dirTxt === '偏跌', '11b2 老批次 trend 偏涨／偏跌映射到方向字');
const v5 = U.bandView(card).groups[2];
ok(v5.insuf.length === 1 && v5.insuf[0].cells.map(x => x.k + '=' + x.v).join() === '已有发布日=2,出判断至少=3' && v5.hasRep === false && v5.main === null, '11c 不足 3 期：一行「数据不足」＋两格，无方向、无半屏');
const ps5 = pricesOf(3000, [10, 10, 10, 10]);   // 5 期
const b5 = PB.priceBand(ps5, S, F.DAY, 5);
const c5 = BC.build({ bands: [b5], stock: F.stock(), orders: F.orders(), prices: ps5, day: F.DAY }), v5b = U.bandView(c5).groups[0].main;
ok(b5.hitN < 5 && v5b.dh === '—' && v5b.basis[1].v === '—' && v5b.basis[2].v === '—' && v5b.conf.t === '低', '11d 5 期样本：近 20 期、20 期位置、方向命中显示「—」，把握固定低（实得 ' + [b5.hitN, v5b.dh, v5b.basis[1].v, v5b.basis[2].v, v5b.conf.t] + '）');
const e0 = BC.build({ bands: [], stock: {}, orders: [], prices: [], day: F.DAY });
ok(e0.head === '暂无挂牌价' && e0.groups.length === 0 && U.bandView(e0).groups.length === 0, '11e 一期价都没有：标题行＋「暂无挂牌价」');

// 11f 标题句原文（问144 预览 03）：补货／控量句、全足数观望句、混合组或老批次加「数据不足，」、全不足句
const hg = (act, items) => ({ act, items });
const fx = (en, dir) => ({ enough: en, dir });
ok(BC.headOf([hg('restock', [fx(true, 'up')]), hg('cut', [fx(true, 'dn')])].map((x, i) => Object.assign(x, { name: i ? '螺纹钢 12～14' : '高线／盘螺' }))) === '先补高线／盘螺，螺纹钢 12～14 控量', '11f1 标题句：先补…，… 控量');
ok(BC.headOf([Object.assign(hg('watch', [fx(true, 'flat')]), { name: 'a' })]) === '库存够卖周数正常，先观望', '11f2 标题句：全部足数且观望');
ok(BC.headOf([Object.assign(hg('watch', [fx(false)]), { name: 'a' }), Object.assign(hg('watch', [fx(true, 'dn')]), { name: 'b' })]) === '数据不足，库存够卖周数正常，先观望', '11f3 标题句：混合组（预览 03 原句）');
ok(BC.headOf([Object.assign(hg('watch', [fx(true, undefined)]), { name: 'a' })]) === '数据不足，库存够卖周数正常，先观望', '11f4 标题句：老批次只有 trend');
ok(BC.headOf([Object.assign(hg('watch', [fx(false)]), { name: 'a' })]) === '数据不足，暂不出预判', '11f5 标题句：全部不足');
ok(BC.headOf([]) === '暂无挂牌价', '11f6 标题句：整卡无价');
ok(BC.build({ bands: [F.S8, F.S12, F.S16].map(s => PB.priceBand(F.prices(), s, F.DAY, 5)), stock: F.stock(), orders: F.orders(), prices: F.prices(), day: F.DAY }).head === '先补高线／盘螺，螺纹钢 12～14 控量', '11f7 真实拼装：预览 01 标题句原文');

// 12 混元理由：只许出现页面上的数，E／方向命中可引，货值中位不可
const it = Object.assign({}, i8, { weeks: 1.6 });
ok(BC.checkReason('近 5 期涨 ' + it.chg5 + ' 元/吨，往后 5 期预计变动 25，方向命中 18 次，先补货。', it) !== '', '12a 理由可引 E、方向命中数');
ok(BC.checkReason('货值中位 0.14 万元，先补货。', it) === '' && U.reasonOk('货值中位 0.14 万元', it) === '' && U.reasonOk('往后 5 期预计变动 25', it) !== '', '12b 货值中位不在页面数集合里（服务端与前端同口径）');
ok(BC.reasonInput(it, 'restock')['往后5期预计变动'] === 25 && BC.reasonInput(it, 'restock')['方向'] === '偏涨' && BC.reasonInput(it, 'restock')['把握'] === '高', '12c 理由入参带 E、方向、把握');

// 13 镜像、落点
ok(fs.readFileSync(PBapi, 'utf8') === fs.readFileSync(path.join(F.A, 'priceband.js'), 'utf8'), '13a api 与 ai 两份 priceband.js 逐字一致');
ok(/bandCard,/.test(rd('cloudfunctions/ai/index.js')) && /BC\.build\(\{ bands: cardBands/.test(rd('cloudfunctions/ai/index.js')), '13b 日批整张 bandCard 写入（新字段随条目落库）');
ok(/function calcBand/.test(rd('cloudfunctions/ai/priceband.js')) && /half = 1\.28 \* sigma \* Math\.sqrt\(h\)/.test(rd('cloudfunctions/ai/priceband.js')) && /Math\.max\(stdev\(recent\), 10\)/.test(rd('cloudfunctions/ai/priceband.js')), '13c calcBand 区间算式原样（1.28σ√h、σ 下限 10）');
done();
