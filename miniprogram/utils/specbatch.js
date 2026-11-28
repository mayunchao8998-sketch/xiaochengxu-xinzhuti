// 问805：看板「规格结存」点规格行 → 半屏列这个规格在库每一批。
// 批次、剩余吨一律取成本层正本 price.js batchLots（先进先出：入库日早的先出、同日按单号；只认此前已入库的批、
// 未来单不进、订正笔并回原单），不自己另扣一遍，与库存页批次弹层、看板货值同一份数。
// 采购价列只给 seeMoney 的岗位（同库存页：公司领导、运维、物采、业务经理）；不给的岗位这一列连数据都不放进行里。
const { batchLots, stockCutDay } = require('./price.js');
const { specKey } = require('./speckey.js');
const { bjDayNo } = require('./bjday.js');
const { money: money2 } = require('./fmt.js');   // 问894-21：元两位千分位走公共 money（先 r2 再格式化），不再自己 toFixed(2)

const OLD_DAYS = 30;   // 库龄预警线，同库存页 ageWarnDays

function ageOf(ymd) {   // 库龄按北京日序，认不出、未来日按 0
  const d = bjDayNo(Date.now()) - bjDayNo(String(ymd || ''));
  return d > 0 ? d : 0;
}

// 返回 { rows: [{ key, date, code, remain, age, old, price }], total }；没有在库批次 rows 为空
function build(orders, prices, spec, opt) {
  const o = opt || {};
  const k = specKey(spec);
  const res = batchLots(orders || [], prices || [], { all: true, end: stockCutDay(), today: o.today });
  const sp = (res.specs || []).find(x => x.spec === k);
  const lots = sp ? sp.lots : [];
  let sum = 0;
  const rows = lots.map((L, i) => {
    sum += Number(L.left || 0);
    const age = ageOf(L.inDate);
    return {
      key: String(L.code) + '|' + i,
      date: String(L.inDate || '').slice(5),
      code: String(L.code || ''),
      remain: Number(L.left || 0).toFixed(3),
      age: age,
      old: age >= OLD_DAYS,
      price: o.seeMoney ? (L.cost > 0 ? money2(L.cost) : '未计价') : ''
    };
  });
  return { rows: rows, total: sum.toFixed(3) };
}

module.exports = { build, OLD_DAYS };
