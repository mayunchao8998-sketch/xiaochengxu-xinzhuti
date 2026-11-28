// 2026-09-11：看板金额（万）改成三位小数显示，断言跟着改（数本身没变）
// 演练四：看板 ↔ 库存 两页额度必须是同一个数；再压一遍超额边界
const { mkPage } = require('./mpload');
const { u } = require('./mpreq');
const P = u('utils/price.js');
let bad=0; const ok=(c,m)=>{console.log((c?'  ✅ ':'  ❌ ')+m); if(!c)bad++;};

const FL = 4800000;
const ITEMS = [
  { diameter:20, category:'螺纹钢', mill:3025, net:3400, label:'Φ20' },
  { diameter:16, category:'螺纹钢', mill:3125, net:3500, label:'Φ16' },
];
const PRICES = [{ date:'2026-08-05', spread:0, createTime:'2026-08-05T01:00:00Z', items:ITEMS }];
let ORDERS = [], SALE = [{_id:'paid',s:0},{_id:'unpaid',s:0}];

function aggOf(){ const m={};
  ORDERS.forEach(o=>{ if(o.mode!=='in'&&o.mode!=='out')return;
    (o.items||[]).forEach(it=>{ const k=it.spec; m[k]=m[k]||{_id:k,inW:0,outW:0,inP:0,outP:0};
      if(o.mode==='in')m[k].inW+=it.weight; else m[k].outW+=it.weight; }); });
  return Object.keys(m).map(k=>m[k]); }

const call = async (action) => {
  // 看板和库存页改走 qBoot 一次取齐（2026-08-30）。桩用同一份数据组装，不另造。
  const stock = { specAgg:aggOf(), monAgg:[], saleAgg:SALE, missTotal:0, pendTotal:0, unbilledTotal:0, recent:[] };
  if (action==='qBoot') return { stock: stock, orders: JSON.parse(JSON.stringify(ORDERS)),
                                 prices: JSON.parse(JSON.stringify(PRICES)), config: { fundLimit: FL } };
  if (action==='qStock') return stock;
  if (action==='qPrices') return JSON.parse(JSON.stringify(PRICES));
  if (action==='qOrders') return JSON.parse(JSON.stringify(ORDERS));
  if (action==='getConfig') return { fundLimit: FL };
  return {};
};
const handlers = { call, loadPriced: async()=>({ orders:JSON.parse(JSON.stringify(ORDERS)), prices:P.expandPrices(PRICES) }) };

wx.setStorageSync('user_role', 'boss');   // 2026-09-29 预付额度只给领导、运维：库存页额度块按本机视角，领导看
const stock = mkPage('pages/stock/index.js', handlers);
const inv   = mkPage('pages/inventory/index.js', handlers);
const num = s => Number(String(s).replace(/[^\d.\-]/g,''));

async function run(tag){
  await new Promise(r=>stock.load(r));
  await inv.load();
  const f = stock.data.fund, c = inv.data.cap;
  console.log('  '+tag);
  console.log('    看板  已用 '+f.used+' 万  可用 '+f.avail+' 万  '+f.pct+'%   超额='+!!f.availNeg);
  console.log('    库存  已用 '+c.used+'  可用 '+c.left+'  '+c.pct+'   状态『'+c.state+'』');
  const su = num(f.used)*10000, iu = num(c.used);
  ok(Math.abs(su-iu) < 1, '两页「已用」同一个数：'+su.toFixed(2)+' / '+iu.toFixed(2));
  return { f, c };
}

(async()=>{
console.log('\n【演练四】看板 ↔ 库存 交叉核对 + 超额边界');

// 情形 A：空账
await run('① 一单没有');
ok(stock.data.fund.used === '0.000' && stock.data.fund.avail === '480.000', '空账：已用 0、可用 480 万');

// 情形 B：正常
ORDERS = [{ _id:'i1', mode:'in', date:'2026-08-10', items:[{ spec:'Φ20×12000', weight:500 }] }];
let r = await run('② 进 500 吨（151.25 万）');
ok(r.f.used === '151.250' && r.f.avail === '328.750', '已用 151.25 / 可用 328.75');
ok(r.c.state === '额度充足', '库存页状态：额度充足');

// 情形 C：接近红线
ORDERS.push({ _id:'i2', mode:'in', date:'2026-08-11', items:[{ spec:'Φ20×12000', weight:1000 }] });
r = await run('③ 再进 1000 吨（累计 453.75 万）');
ok(r.c.warn === true && r.c.state === '接近红线，暂停新增采购', '库存页转「接近红线」');
ok(r.f.availNeg === false, '看板可用仍为正');

// 情形 D：超额
ORDERS.push({ _id:'d1', mode:'direct', date:'2026-08-12', items:[{ spec:'Φ16×12000', weight:200 }] });
r = await run('④ 直发 200 吨（累计 516.25 万，超）');
ok(r.f.availNeg === true, '看板标记超额');
ok(r.f.avail === '-36.250', '看板可用为负 −36.25 万：'+r.f.avail);
ok(r.f.pct === 108, '使用率 108%，不夹到 100：'+r.f.pct);
ok(r.f.barPct === 100, '进度条夹在 100，不撑破：'+r.f.barPct);
ok(r.c.over === true && r.c.state === '已超出预付额度' && r.c.state.indexOf('立即停采') < 0, '库存页转「已超出预付额度」（问343 改短，旧句不许回来）');
ok(r.c.left === '0' || num(r.c.left) === 0, '库存页可用夹到 0（不显示负数）：'+r.c.left);

// 情形 E：卖光了，额度不回补
ORDERS.push({ _id:'o1', mode:'out', date:'2026-08-13', items:[{ spec:'Φ20×12000', weight:1500 }] });
SALE = [{_id:'paid',s:5200000},{_id:'unpaid',s:0}];
const before = stock.data.fund.used;
r = await run('⑤ 把 1500 吨全卖了、钱也收回来了');
ok(r.f.used === before, '已用一分不减（卖掉不还额度）：'+before+' → '+r.f.used);
ok(r.f.availNeg === true, '仍然超额');
ok(r.f.stock === '0.000', '存货占用归 0（1500 吨进、1500 吨出；直发的 Φ16 本就不进库）：'+r.f.stock);
ok(r.f.sale === '520.000', '销售额 520 万，但不回补额度：'+r.f.sale);

console.log('\n  ——— 演练四结果：' + (bad ? bad+' 处不通过' : '全通过'));
process.exit(bad?1:0);
})().catch(e=>{console.error('崩了：',e);process.exit(2);});
