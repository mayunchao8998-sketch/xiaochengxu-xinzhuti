// d2924 · 2026-10-19 问090：成本线与货值只给能看进价的岗位（公司领导、运维、业务经理）；其余岗位、分公司／科室领导、客户看不到
const path = require('path'), fs = require('fs'), cp = require('child_process');
const F = require('./g090_fix');
const PB = require(path.join(F.A, 'priceband.js')), BC = require(path.join(F.A, 'bandcard.js'));
const AIU = require(path.join(__dirname, '..', 'miniprogram', 'pages', 'prices', 'band.js'));
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const bands = () => [F.S8, F.S12, F.S16].map(s => PB.priceBand(F.prices(), s, F.DAY, 5));
const card = () => BC.build({ bands: bands(), stock: F.stock(), orders: F.orders(), prices: F.prices(), day: F.DAY });
const done = () => { console.log(bad ? '❌ ' + bad + ' 项不过（共 ' + n + '）' : '✅ 全部通过（共 ' + n + ' 项）'); process.exit(bad ? 1 : 0); };


const keys = ['fifo', 'dlo', 'dhi'];
const has = o => JSON.stringify(o).match(/"(fifo|dlo|dhi|dmid)"/) !== null;
const c = card();
ok(has(c), '1 完整卡里有 fifo／dlo／dhi（前提）');
const M = [['boss', false, true], ['boss', true, false], ['admin', false, true], ['sales', false, true], ['purchase', false, false], ['keeper', false, false], ['guest', false, false], ['wenxi', false, false], [undefined, false, false]];
ok(M.every(x => BC.canSeeCost(x[0], x[1]) === x[2]), '2 岗位矩阵：' + M.map(x => (x[0] || '空') + (x[1] ? '(分公司)' : '') + '=' + BC.canSeeCost(x[0], x[1])).join('，'));
const m = BC.mask(c, false);
ok(!has(m), '3 无进价权限：mask 后整张卡（含组汇总、各规格）一个 fifo／dlo／dhi 都没有');
ok(has(c), '4 mask 不改原对象（原卡仍有成本）');
const vm = AIU.bandView(m), vf = AIU.bandView(c);
const txtM = JSON.stringify(vm), txtF = JSON.stringify(vf);
ok(!/货值|成本线/.test(txtM) && vm.groups[0].sheet.canCost === false && !Buffer.from(vm.groups[0].sheet.chart.split(',')[1], "base64").toString().includes('成本线') && vm.groups[0].sheet.px.every(x => !x.k2), '5 无权限的界面数据：没有「货值」「成本线」格，半屏图里没有成本线');
ok(/货值下沿/.test(txtF) && /货值中位/.test(txtF) && vf.groups[0].sheet.canCost === true && Buffer.from(vf.groups[0].sheet.chart.split(',')[1], "base64").toString().includes('成本线'), '6 有权限的界面数据：货值格（含中位）、成本线都在');
ok(vm.groups[0].main.imp.map(x => x.k).join() === '在库' && vm.groups[0].main.weeks === '1.6' && vm.groups[0].sheet.cells.map(x => x.k).join() === '近5期平均变动,预计变动,把握,近20期区间命中,方向命中,同向期数', '7 无权限仍保留 在库、够卖、命中三格（实得 ' + vm.groups[0].main.imp.map(x => x.k) + '）');
// 反证：一个坏的 mask（什么都不删）必须被第 3 项的检测抓到
const badMask = x => x;
ok(has(badMask(c)), '8 反证：不删字段的坏 mask，第 3 项检测会红');
// 云函数源码：qDaily 用 canSeeCost 做判定，客户不下发 bandCard
const idx = fs.readFileSync(path.join(F.A, 'index.js'), 'utf8');
ok(/BC2\.mask\(base\.bandCard, BC2\.canSeeCost\(me\.role, !!unit\)\)/.test(idx), '9 qDaily 对 bandCard 走 mask(canSeeCost(角色, 是否按单位隔开))');
const guestLine = idx.split('\n').filter(l => /me\.role === 'guest'\) return done/.test(l)).join('');
ok(guestLine && !/bandCard/.test(guestLine), '10 客户那一路不下发 bandCard（只给涨跌）');
const pickKeeper = (idx.match(/keeper: \[([^\]]*)\]/) || [])[1] || '';
ok(!/bandCard/.test(pickKeeper), '11 库管不拿 bandCard');
done();
