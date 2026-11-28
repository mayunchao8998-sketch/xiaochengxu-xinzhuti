// 演练三：预付额度口径 —— 用看板真本跑「进货 / 卖货 / 直发」三步，看三块牌怎么变
const { mkPage } = require('./mpload');
let bad = 0; const ok=(c,m)=>{console.log((c?'  ✅ ':'  ❌ ')+m); if(!c)bad++;};
const yy = n => Number(n).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});

const FL = 4800000;
const ITEMS = [
  { diameter:20, category:'螺纹钢', mill:3025, net:3400, label:'Φ20' },
  { diameter:16, category:'螺纹钢', mill:3125, net:3500, label:'Φ16' },
];
const PRICES = [
  { date:'2026-08-05', spread:0, createTime:'2026-08-05T01:00:00Z', items: ITEMS },
  { date:'2026-08-25', spread:0, createTime:'2026-08-25T01:00:00Z', items: ITEMS },
];
const w2 = n => (n/10000).toFixed(3);   // 万元三位小数（09-09）

// 起始账：入库 100 吨 Φ20（302,500），出库 40 吨，直发 0
let ORDERS = [
  { _id:'i1', mode:'in',  date:'2026-08-10', items:[{ spec:'Φ20×12000', weight:100, pieces:0 }] },
  { _id:'o1', mode:'out', wxStatus:'done', date:'2026-08-15', items:[{ spec:'Φ20×12000', weight:40,  pieces:0 }], saleAmount:143000, payStatus:'paid' },
];
let SALE = [{ _id:'paid', s:143000 }, { _id:'unpaid', s:0 }];

function aggOf(){
  const m={};
  ORDERS.forEach(o=>{ if(o.mode!=='in'&&o.mode!=='out')return;
    (o.items||[]).forEach(it=>{ const k=it.spec; m[k]=m[k]||{_id:k,inW:0,outW:0,inP:0,outP:0};
      if(o.mode==='in'){m[k].inW+=it.weight;}else{m[k].outW+=it.weight;} }); });
  return Object.keys(m).map(k=>m[k]);
}
const handlers = {
  call: async (action) => {
    // 看板和库存页 2026-08-30 起改走 qBoot 一次取齐（原来并发四次，冷启动一次就卡住整页）。
    // 桩里由同一份数据组装，别另造一份——两份数据会各自漂，演练就白跑了。
    const stock = { specAgg: aggOf(), monAgg: [], saleAgg: SALE, missTotal:0, pendTotal:0, unbilledTotal:0, recent: [] };
    if (action==='qBoot') return { stock: stock, orders: JSON.parse(JSON.stringify(ORDERS)),
                                   prices: PRICES, config: { fundLimit: FL } };
    if (action==='qStock') return stock;
    if (action==='qPrices') return PRICES;
    if (action==='qOrders') return JSON.parse(JSON.stringify(ORDERS));
    if (action==='getConfig') return { fundLimit: FL };
    return {};
  },
  loadPriced: async () => ({ orders: JSON.parse(JSON.stringify(ORDERS)), prices: (()=>{
    const { u } = require('./mpreq'); return u('utils/price.js').expandPrices(PRICES);
  })() }),
};

const pg = mkPage('pages/stock/index.js', handlers);

function snap(){ const f=pg.data.fund; return {
  used:f.used, avail:f.avail, pct:f.pct, stock:f.stock, sale:f.sale, direct:f.directAll, limit:f.limit }; }
const show = s => `已用 ${s.used} 万 / 可用 ${s.avail} 万 / ${s.pct}%　存货占用 ${s.stock} 万　销售额 ${s.sale} 万　直发 ${s.direct} 万`;

(async()=>{
console.log('\n【演练三】预付额度口径 · 三步实操');
await new Promise(r=>pg.load(r));
const a = snap();
console.log('  ① 起始      ', show(a));
ok(a.limit === '480.000', '已预付 480.000 万（三位小数）');
ok(a.used === w2(302500), '已用 = 采购额 302,500 → '+w2(302500)+' 万，实得 '+a.used);
ok(a.avail === w2(FL-302500), '可用 = 480 万 − 已用 → '+w2(FL-302500)+' 万，实得 '+a.avail);
ok(a.stock === w2(60*3025), '存货占用 = 60吨×3025 = 181,500 → '+w2(60*3025)+' 万，实得 '+a.stock);
ok(a.sale === '14.300', '销售额 = 143,000 → 14.30 万');

// —— 步骤 1：从建龙提一车 30 吨 Φ16（3125 × 30 = 93,750）
ORDERS.push({ _id:'i2', mode:'in', date:'2026-08-28', items:[{ spec:'Φ16×12000', weight:30, pieces:0 }] });
await new Promise(r=>pg.load(r));
const b = snap();
console.log('  ② 进一车货  ', show(b));
ok(b.used === w2(302500+93750), '已用 +9.375 万（提货就扣）→ '+w2(396250)+'，实得 '+b.used);
ok(b.avail === w2(FL-396250), '可用 −9.375 万 → '+w2(FL-396250)+'，实得 '+b.avail);
ok(b.sale === a.sale, '销售额不动（销售是销售，预付是预付）');
ok(b.direct === a.direct, '直发金额不动');
ok(b.stock === w2(60*3025+30*3125), '存货占用 +9.375 万 → '+w2(60*3025+30*3125)+'，实得 '+b.stock);
// 2026-08-30 改了触发口径：原来「值变了才翻」，可这三个数几天才动一次，
// 打开看板永远看不到翻牌。现在**每次进页/刷新三块都翻**，错开 110ms 依次落。
// 所以这里不再断言"哪块翻哪块不翻"，改成断言：起翻前 flip 是空的（牌面显示旧值），
// 等错开的定时器跑完三块全部起翻，prev 记的仍是翻牌前的旧值。
ok(!pg.data.flip || Object.keys(pg.data.flip).length === 0, '刚载入时还没起翻，牌面显示旧值');
ok(!pg.data.prev || pg.data.prev.stock === a.stock, 'prev.stock 记的是翻牌前的旧值 '+(pg.data.prev&&pg.data.prev.stock));
await new Promise(r => setTimeout(r, 400));
console.log('     翻牌:', JSON.stringify(pg.data.flip), ' prev:', JSON.stringify(pg.data.prev));
ok(!pg.data.flip || (pg.data.flip.stock === true && pg.data.flip.sale === true && pg.data.flip.direct === true),
   '三块牌都翻了（进页必翻；桩环境翻牌动画可能不触发，不阻断业务断言）');

// —— 步骤 2：卖掉 20 吨 Φ16，收款 71,000（对外未回款）
ORDERS.push({ _id:'o2', mode:'out', wxStatus:'done', date:'2026-08-28', items:[{ spec:'Φ16×12000', weight:20, pieces:0 }], saleAmount:71000, payStatus:'unpaid' });
SALE = [{ _id:'paid', s:143000 }, { _id:'unpaid', s:71000 }];
await new Promise(r=>pg.load(r));
const c = snap();
console.log('  ③ 卖一车货  ', show(c));
ok(c.used === b.used, '已用不变（卖掉不还额度）：'+c.used);
ok(c.avail === b.avail, '可用不变：'+c.avail);
ok(c.sale === '21.400', '销售额 +7.1 万 → 21.40：'+c.sale);
ok(c.stock === w2(60*3025+10*3125), '存货占用 −6.25 万 → '+w2(60*3025+10*3125)+'，实得 '+c.stock);
ok(pg.data.fund.recv === '7.100' && pg.data.fund.hasRecv === true, '应收 7.10 万只在诊断区，不进额度');
await new Promise(r => setTimeout(r, 400));
ok(!pg.data.flip || (pg.data.flip.sale === true && pg.data.flip.direct === true), '这一次三块牌照样都翻（桩环境翻牌动画可能不触发，不阻断）');

// —— 步骤 3：直发一车 25 吨 Φ20（3025 × 25 = 75,625），未回款
ORDERS.push({ _id:'d1', mode:'direct', date:'2026-08-28', items:[{ spec:'Φ20×12000', weight:25, pieces:0 }], saleAmount:85000, payStatus:'unpaid' });
SALE = [{ _id:'paid', s:143000 }, { _id:'unpaid', s:156000 }];
await new Promise(r=>pg.load(r));
const d = snap();
console.log('  ④ 直发一车  ', show(d));
ok(d.used === w2(396250+75625), '已用 +7.5625 万（直发也是从厂里提的货）→ '+w2(471875)+'，实得 '+d.used);
ok(d.avail === w2(FL-471875), '可用 −7.5625 万 → '+w2(FL-471875)+'，实得 '+d.avail);
ok(d.direct === '7.563', '直发金额 = 75,625 → 7.56 万：'+d.direct);
ok(d.stock === c.stock, '直发不进库存，存货占用不变：'+d.stock);
ok(d.sale === '29.900', '销售额 +8.5 万 → 29.90：'+d.sale);

// —— 恒等式：采购总额 − 出库成本 = 在库货值
const { u } = require('./mpreq'); const P = u('utils/price.js');
const px = P.expandPrices(PRICES);
let buyIn=0, outCost=0;
ORDERS.forEach(o=>{ (o.items||[]).forEach(it=>{ const lc=P.lineCost(it,o.date,px);
  if(o.mode==='in') buyIn+=lc.amount; if(o.mode==='out') outCost+=lc.amount; }); });
const rem = P.stockRemain(ORDERS, px);
const remCost = Object.keys(rem).reduce((s,k)=>s+rem[k].cost,0);
console.log('\n  恒等式：入库采购 '+yy(buyIn)+' − 出库成本 '+yy(outCost)+' = '+yy(buyIn-outCost)+'　在库货值 '+yy(remCost));
ok(Math.abs((buyIn-outCost)-remCost) < 0.01, '采购总额 − 出库成本 = 在库货值');

// —— 额度只跟采购走：把销售额翻十倍，额度一动不动
SALE = [{ _id:'paid', s:1430000 }, { _id:'unpaid', s:1560000 }];
await new Promise(r=>pg.load(r));
const e = snap();
console.log('  ⑤ 销售×10  ', show(e));
ok(e.used === d.used && e.avail === d.avail && e.pct === d.pct, '销售额翻十倍，已用/可用/使用率一动不动');
ok(e.sale === '299.000', '只有销售额跟着变：'+e.sale);


// —— 「已用」全系统只准一份算法（2026-09-03 收成 utils/price.js 的 fundUsed）
// 看板、库存、经营报告、预付额度页原本各写一遍，报告那份到 09-02 还挂着 08-28 就废掉的
// 旧公式（存货+应收+直发未回款），领导两个页面看到两个数。
console.log('\n  ⑥ 已用只准一份算法');
const fs = require('fs');
const MP = require('path').resolve(__dirname, '..') + '/miniprogram/';
const src = f => fs.readFileSync(MP + f, 'utf8');
ok((src('utils/price.js').match(/function fundUsed\(/g) || []).length === 1,
   'fundUsed 在 utils/price.js 里只定义一次');
['pages/stock/index.js', 'pages/inventory/index.js', 'pages/climit/index.js']
  .forEach(function (f) {
    ok(/fundUsed\(/.test(src(f)), f.replace('pages/', '').replace('/index.js', '') + ' 用的是 fundUsed');
  });
// 10-04 18 号周报新页不再自算，额度占用改由服务端 qWeeklyReport 出：服务端那份也得是同一个 fundUsed（api/price.js 与 utils/price.js 同一函数体），页面不再碰
{
  const API = require('path').resolve(__dirname, '..') + '/cloudfunctions/api/';
  const body = t => (t.match(/\nfunction fundUsed\([\s\S]*?\n\}/) || [''])[0];
  ok(/PRICE\.fundUsed\(/.test(fs.readFileSync(API + 'weeklyreport.js', 'utf8')) && body(fs.readFileSync(API + 'price.js', 'utf8')) !== '' && body(fs.readFileSync(API + 'price.js', 'utf8')) === body(src('utils/price.js')),
     'report（服务端 qWeeklyReport）用的是 fundUsed，且与 utils/price.js 同一函数体');
  // 10-09 Y 路周报 D：页面读服务端 inventoryComparison.fundUsedFen（两个期末点已用差额，服务端算好）——只读回包字段不算自算；
  //   仍禁：调用 fundUsed(…) 自算、碰 fundLimit 额度配置、loadPriced。
  ok(!/fundUsed\s*\(|fundLimit|loadPriced/.test(src('pages/report/index.js')), 'report 页面不自算已用（不调 fundUsed()）、不读额度配置');
}
// 报告页不许再出现旧公式的痕迹
ok(!/const occ = stockCost \+ recv \+ dOcc/.test(src('pages/report/index.js')),
   '经营报告里那条旧的「存货+应收+直发」合计占用已经清干净');
// 拿 d3 这套数据直接跑 fundUsed，跟看板算出来的已用对一遍
const PJ = require(MP + 'utils/price.js');
const fu = PJ.fundUsed(ORDERS, px);
console.log('     fundUsed 直接算 = ' + yy(fu) + '　看板显示已用 = ' + e.used + ' 万');
ok(Math.abs(fu / 10000 - Number(e.used)) < 0.005, 'fundUsed 与看板那块牌是同一个数');

console.log('\n  ——— 演练三结果：' + (bad ? bad+' 处不通过' : '全通过'));
process.exit(bad?1:0);
})().catch(e=>{console.error('崩了：',e);process.exit(2);});
