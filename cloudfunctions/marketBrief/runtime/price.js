// 生成文件，禁止手改：正本 cloudfunctions/ai/price.js，由 tools/build_marketbrief_runtime.py 生成。正本 sha256 47ab5d63ee92324b285f1b3da202d2c2e60d571b8f382a7d5128c4fb6ca7587e
// 取价：全小程序唯一一份。定价规则改了只改这里，别再各页面各写一份。
//
// 数据读取统一走云函数 api（服务端按 openid 认人、仅已启用用户可得），前端不直连数据库。
const { call } = require('./api.js');
const { bjDayNo, bjDay, ymdOk } = require('./bjday.js');   // 2026-10-03 A2-6：库龄北京日序，各镜像目录都有 bjday.js（gen_shared）
//
// 取价规则（与《山晋国贸出入库总表》完全一致）：
// 取「生效日期 ≤ 发货日」里日期最晚的那一期，按直径 + 品类匹配。
// 也就是「就近沿用」：建投物贸只有变价才出新价，没变就一直沿用上一期。
// 因此周末、以及任何没出新价的日子，都自动落到上一期，无需逐日补价。
// 只有当发货日早于最早一期、或该直径/品类从未出过价时，才取不到 → 待定价。
//
// 硬规则（不可放宽，马超 2026-09-20 推广）：**非工作日不单独出价，一律用前一个工作日的报价。**
//   · 普通周六/周日 → 当周周五（老规则，是新规则的一个特例，没有被推翻）；
//   · 法定节假日 → **节假日前一天的工作日**（用户原话）；
//   · 补班日（日历上是周末但要上班）→ **按当天正常出价、正常录入**，不归。
// 日历见 utils/holiday.js（与 cloudfunctions/api/holiday.js 逐字同一份）。

const { isWorkday, prevWorkday } = require('./holiday.js');

// 非工作日归到前一个工作日；工作日（含补班日）原样返回
// 「这一天能不能单独出价」= 它是不是非工作日。**补班日虽然是周日，但能出价**（马超 2026-09-20），
// 所以这里不能再按星期几判 —— 名字保留是为了不动调用方，判据已经换成工作日历。
function isWeekendYMD(d) {
  const w = isWorkday(d);
  if (w !== null) return w === false;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d || ''));
  if (!m) return false;
  const dw = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getDay();
  return dw === 0 || dw === 6;
}

function toPriceCeiling(d) {
  const t = new Date(d + 'T00:00:00Z');
  if (isNaN(t.getTime())) return d;
  const w = isWorkday(d);
  // 日历认得这一天：工作日（含补班日）按当天，非工作日往前找最近的工作日
  if (w === true) return d;
  if (w === false) return prevWorkday(d);
  // 认不出（日期非法）→ 退回老规则，别瞎猜
  const dow = t.getUTCDay();
  if (dow === 6) t.setUTCDate(t.getUTCDate() - 1);        // 周六 → 周五
  else if (dow === 0) t.setUTCDate(t.getUTCDate() - 2);   // 周日 → 周五
  return t.toISOString().slice(0, 10);
}

// 规格归一只认 specs.js 那一份正本（Ф/φ/⌀/mm 尾巴/大小写全处理）。
// 原来这里自己抄了个阉割版：不剥 mm、不认小写 ф —— 带 mm 的规格会和正常规格
// 分成两个归堆键，FIFO 扣不掉、结存虚高。同一条规则只许有一处实现。
const { normSpec } = require('./specs.js');
const { specKey, coilDone } = require('./speckey.js');   // 2026-10-03 V1-2（A1 ①）：batchLots 按规格键分桶（「×9米」并进 ×9000）；2026-10-04 R6 Q1：stockRemain / holdDaysOf 也改按 specKey 分桶，和 FIFO 同一个键

function diaOf(spec) {
  const m = String(spec || '').match(/(\d+(?:\.\d+)?)/);
  return m ? Number(m[1]) : 0;
}

// Φ6 既可能是盘螺也可能是高线，两个价差 100 块，用布尔量分不开，必须三选一
function catOf(spec) {
  const s = String(spec || '');
  if (s.indexOf('盘螺') >= 0) return '盘螺';
  // 「线材」是高线在发票/报价单上的常见写法，三份 catOf 必须都认，否则同一批货
  // 在两侧被归成两个品类、取两个价
  if (s.indexOf('高线') >= 0 || s.indexOf('线材') >= 0) return '高线';
  return '螺纹钢';
}

function priceOf(prices, spec, date) {
  const dia = diaOf(spec);
  const cat = catOf(spec);
  const d0 = String(date || '');
  if (!d0) return 0;
  const d = toPriceCeiling(d0);   // 周六/周日先归到当周周五
  const ctOf = x => { const t = x ? new Date(x).getTime() : 0; return isNaN(t) ? 0 : t; };
  // 就近沿用：在直径+品类都对得上、且生效日期 ≤ 取价基准日的各期里，取日期最晚的一期；
  // 同一生效日若存在多条（历史遗留/写入残留），取写入时间更晚的，保证读到的是最新那条。
  let best = null;
  for (let i = 0; i < (prices || []).length; i++) {
    const p = prices[i];
    if (Number(p.diameter) !== dia) continue;
    if (String(p.category || '') !== cat) continue;
    const pd = String(p.date || '');
    if (!pd || pd > d) continue;                 // 只用生效日 ≤ 发货日的期
    // 「周末不认」这条硬规则也得管住历史残留：把发货日归到周五只挡住了周六周日当天，
    // 到了周一，一条生效日期是周六的报价就成了「日期最晚的一期」，从此一直沿用下去。
    if (isWeekendYMD(pd)) continue;
    if (p.spread == null || p.spread === '' || !isFinite(Number(p.spread))) continue;   // 问894-6：价差缺了或不是数，这一期取不到价，不按 0 当采购价＝指导价
    const ct = ctOf(p.createTime);
    if (!best || pd > best.pd || (pd === best.pd && ct > best.ct)) {
      best = { pd: pd, ct: ct, v: Number(p.mill || 0) - Number(p.spread || 0) };
    }
  }
  return best && best.v > 0 ? best.v : 0;
}

// 当期建龙价(mill)本身：供「建议售价 = 建龙价 + 运费 + 加价」用真实 mill 计算，
// 不要用固定价差(103)从进货价反推——某些期价差并非 103，反推会让建议价偏差。
function millOf(prices, spec, date) {
  const dia = diaOf(spec);
  const cat = catOf(spec);
  const d0 = String(date || '');
  if (!d0) return 0;
  const d = toPriceCeiling(d0);
  const ctOf = x => { const t = x ? new Date(x).getTime() : 0; return isNaN(t) ? 0 : t; };
  let best = null;
  for (let i = 0; i < (prices || []).length; i++) {
    const p = prices[i];
    if (Number(p.diameter) !== dia) continue;
    if (String(p.category || '') !== cat) continue;
    const pd = String(p.date || '');
    if (!pd || pd > d) continue;
    // 「周末不认」这条硬规则也得管住历史残留：把发货日归到周五只挡住了周六周日当天，
    // 到了周一，一条生效日期是周六的报价就成了「日期最晚的一期」，从此一直沿用下去。
    if (isWeekendYMD(pd)) continue;
    const ct = ctOf(p.createTime);
    if (!best || pd > best.pd || (pd === best.pd && ct > best.ct)) {
      best = { pd: pd, ct: ct, v: Number(p.mill || 0) };
    }
  }
  return best && best.v > 0 ? best.v : 0;
}

// 一行明细该按多少钱算：结算过的用实际结算价，没结算的用发货当日指导价暂估
// 钱只能按「四舍五入到分」算，不能直接 toFixed：浮点里 30.005×2855 = 85664.274999…，
// toFixed 得 85664.27，而 Excel 的 ROUND 得 85664.28。抽样里近一半的「正好半分」都少进 1 分，
// 跟财务的表天天对不上（2026-09-18 审查）。先提到 12 位有效数字消掉浮点尾巴再进位。
function r2(n) { const v = Number(n) || 0; return Math.round(Number((Math.abs(v) * 100).toPrecision(12))) / 100 * (v < 0 ? -1 : 1); }
function r3(n) { const v = Number(n) || 0; return Math.round(Number((Math.abs(v) * 1000).toPrecision(12))) / 1000 * (v < 0 ? -1 : 1); }

function lineCost(item, orderDate, prices) {
  const w = Number(item.weight || 0);
  if (item.settled === true) {
    // costPrice(单价) 与 costAmount(含税金额) 是结算单上两个**独立**的列，
    // 建龙那边缺哪一列都出现过，缺了就只落一个字段，两者从此分叉：
    //   · 只有金额没有单价 → 在库成本按「取到价」判，整批货被当成取不到价，
    //     看板/流水台账/经营报告的在库成本全少算，而库存页(用 金额÷吨 兜底)却是对的，
    //     同一批货看板 ¥0、库存页 ¥64,000；
    //   · 只有单价没有金额 → priced=false，看板把这行列进「缺价」诊断、采购金额少记，
    //     可在库占用又按单价全额算了，同一张页面自相矛盾。
    // 两个字段互相兜底，谁有值用谁；只要有一个有值就算取到价了。
    const amt0 = Number(item.costAmount || 0);
    const cf = u => ({ price: u, amount: 0, settled: true, priced: false, priceConflict: true });
    const unit0 = Number(item.costPrice || 0);
    // 2026-09-24 定价技术修正 1b（Y20 / Y29，审核定、Codex 第八轮改公式）：已结算的**负数订正行**不再夹成 0——
    // 单价恒取正（|costPrice|，没有就 |costAmount| ÷ |吨|）；金额：已有负的 costAmount 原样留，缺了按「负吨 × 正单价」算成负数；
    // 两列都在、而金额符号和吨不一致或 |金额| 和 |吨|×|单价| 差 1 分以上 → 冲突进待核（priceConflict，priced:false，不进 fundUsed、在库货值），不静默取其中一列
    if (w < 0) {
      const aw = -w;
      const au = Math.abs(unit0), aa = Math.abs(amt0), unitN = au > 0 ? au : (aa > 0 ? r2(aa / aw) : 0);
      if (au && aa && (amt0 > 0 || Math.abs(aa - r2(aw * au)) > 0.01)) {
        return cf(unitN);
      }
      const amtN = amt0 < 0 ? amt0 : r2(w * unitN);
      return { price: unitN, amount: amtN, settled: true, priced: unitN > 0 };
    }
    const w2 = w > 0 ? w : 0;
    const unit = unit0 > 0 ? unit0 : (w2 > 0 && amt0 > 0 ? r2(amt0 / w2) : 0);
    const amt = amt0 > 0 ? amt0 : r2(w2 * unit);
    if (unit0 > 0 && amt0 > 0 && Math.abs(amt0 - r2(w2 * unit0)) > w2 * 0.005 + 0.01) {
      // 问1081-03：库存按入库吨、金额按结算吨。行上有结算吨 settleQty，且金额恰等于 结算吨×单价（差 ≤1 分），
      // 说明两列不矛盾，只是入库吨与结算吨有差（盘螺过磅差等）：层成本取结算金额，不整行置待核；差额随行带出 qtyGap（吨，入库−结算），
      // 只记不拦（事后只能记）。仍对不上结算吨的照旧进待核。
      const sq = Number(item.settleQty);
      if (sq > 0 && Math.abs(amt0 - r2(sq * unit0)) <= 0.01) return { price: unit, amount: amt0, settled: true, priced: true, qtyGap: r3(w2 - sq) };
      return cf(unit);   // 问894-11：单价与金额互相矛盾进待核，同负数行
    }
    return { price: unit, amount: amt, settled: true, priced: unit > 0 || amt > 0 };
  }
  const p = priceOf(prices, normSpec(item.spec), orderDate);
  return {
    price: p,
    amount: r2(w * p),
    settled: false,
    priced: p > 0
  };
}

// 新版：一天的价存成一整条记录（{date, spread, items:[...]}），原子写入不会残缺。
// 这里把它展开成扁平价目（每规格一条），下游 priceOf 用法完全不变。
// 同时兼容老的「一条一个规格」记录，切换期新老并存也不会漏读。
function expandPrices(docs) {
  const out = [];
  (docs || []).forEach(d => {
    if (d && Array.isArray(d.items)) {
      d.items.forEach(it => out.push({
        date: d.date, spread: d.spread, createTime: d.createTime,
        diameter: it.diameter, category: it.category, label: it.label,
        mill: it.mill, net: it.net, price: it.price, coil: it.coil
      }));
    } else if (d && d.diameter !== undefined) {
      out.push(d);   // 老的扁平记录（自带 createTime 则一并用于同日择新）
    }
  });
  return out;
}

// 取全部报价期（dates 入参保留仅为兼容，不用它过滤）。
// 关键：不能只取"发货日当天"的报价——「就近沿用」要能回看到更早的期，
// 变价日若当天没进货、那期价又只在那天存了一条，按发货日过滤就取不到它，
// 结果货在、价却带不出来（待定价）。报价一天最多一条、总量很小，直接全量取最稳。
// 数据一律走云函数 api（服务端认人后才给），前端不再直接读库——集合已设「仅管理端可读写」。
function fetchPricesFor(dates) {
  // 绝不能 .catch(() => [])。空价目表会被下游全部解释成「你还没录指导价」：
  // 库存页写「库存占用 ¥0 / 额度充足」、报告写「毛利率 99.8%」并能一键导成 Word 发出去。
  // 让失败浮出来，由各页显式报错。
  return call('qPrices').then(docs => expandPrices(docs || []));
}

// 把所有未作废单据取全（可带 {mode|modeIn|dateFrom|dateTo|settleIn} 明文筛选，服务端拼 where）
function fetchOrders(where) {
  return call('qOrders', where || {}).then(r => ordersOf(r).list);
}
// 2026-09-27 T4（规格-65-上线过渡 §二）：带 withMeta:true 时新服务端回 { list, asOf, dataVer }；老服务端回数组 → meta 为 null（页面写「取数截至未取得」）
function ordersOf(r) {
  if (r && !Array.isArray(r) && Array.isArray(r.list)) return { list: r.list, meta: (r.asOf && r.dataVer) ? { asOf: String(r.asOf), dataVer: String(r.dataVer) } : null };
  return { list: r || [], meta: null };
}

// 单据 + 对应日期的报价，一次拿齐（meta 见 ordersOf）
function loadPriced(where) {
  return call('qOrders', where || {}).then(r => {
    const { list: orders, meta } = ordersOf(r);
    return fetchPricesFor(orders.map(o => o.date)).then(prices => ({ orders, prices, meta }));
  });
}

// 2026-09-24 先进先出的先后（batchLots 用）：入库日早的先出；同一天按入库单号
// 2026-10-03 V1-2（A1 ②）：fifoRemain 已删（无调用方、订正不抵回原批），盈亏先进先出统一走 shared/fifo.js
function fifoCmp(a, b) {
  const d = String(a.date || '').localeCompare(String(b.date || ''));
  return d !== 0 ? d : String(a.code || '').localeCompare(String(b.code || ''));
}

// 2026-09-24 经营报告「批次价格涨跌」（规格-周报批次价格涨跌 §一～§四；用户直接下令）。纯函数：小程序、云函数 api / ai / export 逐字同一份。
// 这是**先进先出测算**（method），不是实物批次：不能说「这车实际来自这批」，也不能和经营概况的加权平均毛利加总。
// 一批 = 一张入库单 × 一个规格（同单同规格多行合一批；订正笔按 correctsCode 抵回原批）。直发、作废不算。
// 2026-09-24 D25（Codex 第七八轮正式回复第 3 部分，审核定）：
//  ① 出库只分到**此前已入库**的批次（入库日 < 出库日），按 fifoCmp 从最老的扣；非盘螺出库超出当时库存、之后同规格有入库的，缺的部分由之后最早一批补还（借货，问820，BORROW）；盘螺超出在磅差内按最后一批进价计（COIL_EXCESS）——
//     此前没货的那部分列「未对上」（unmatched）；只剩同一天入库的货能对（当天先后不明，不按单号猜）→ 列「待定」（pending），
//     待定的吨不进任何批次毛利，但把同日那批的货先扣住（held），别再被后面的出库算一遍
//  ② 一批里有吨取不到成本价（半批缺价）：标 costPending、可计吨 pricedW，不算这批毛利（gpTon / gpSum 为 null），不进赚 / 亏批数；
//     缺价吨不拿有价吨的单价顶
//  ④ 指导价入→出主指标 gChg = 按每次分摊出库吨加权的出库日指导价 − 入库日指导价；末次出库日价 gLast 只作「末次参考」；
//     完全没出库的 gToday=true、gLast 是今日价、gRefChg = 今日 − 入库日，只作「今日参考」，gChg 为 null，不和已出库的混算
// 一次出库（出库单 × 规格，订正笔并回原出库单）可拆到两批。成本 = 这批取到价那部分吨的加权单价；有没结算的行挂 est（「估」）。
// 售价 = 这次出库的 saleAmount ÷ 吨；没售价的吨照样分摊，不算毛利。
// opt：{ start, end, all, today }。end 期末截断（只认 ≤ end 的入库和出库）；all=true 取剩余 > 0 的全部批次，否则取本期有入库或有出库的批次。
function batchLots(orders, prices, opt) {
  const o0 = opt || {};
  const end = String(o0.end || stockCutDay()), start = String(o0.start || '0000-00-00');
  const today = String(o0.today || end);
  const bat = {}, outs = {};
  (orders || []).forEach(o => {
    if (!o || o.voided === true) return;
    if (o.mode !== 'in' && o.mode !== 'out') return;   // 直发不进库
    const dt = String(o.date || '');
    if (!dt || dt > end) return;                          // 期末截断
    const code = String(o.correctsCode || o.code || '');
    (o.items || []).forEach(it => {
      const w = Number(it.weight || 0);
      if (!w) return;
      const k = specKey(it.spec);
      const key = k + '|' + code;
      const box = o.mode === 'in' ? bat : outs;
      const b = box[key] || (box[key] = { spec: k, code: code, date: '', w: 0, costAmt: 0, pricedW: 0, est: false, sale: 0, saleW: 0 });
      if (!b.date || !o.correctsCode) b.date = dt;   // 订正笔不改原批的日期
      b.w += w;
      if (o.mode === 'in') {
        const lc = lineCost(it, o.date, prices);
        if (lc.priced) { b.costAmt += lc.amount; b.pricedW += w; if (!lc.settled) b.est = true; }
      } else {
        const sa = Number(it.saleAmount || 0);
        if (sa) { b.sale += sa; b.saleW += w; }
      }
    });
  });
  const specs = {};
  const put = (x, f) => { if (x.w > 0.0005) (specs[x.spec] = specs[x.spec] || { lots: [], outs: [] })[f].push(x); };
  Object.values(bat).forEach(x => put(x, 'lots'));
  Object.values(outs).forEach(x => put(x, 'outs'));
  const inP = d => d >= start && d <= end;
  const res = [], eng = {}, rp = {}, lo = {}, hd = {}, mt = {}, SL = stockLayers(orders, prices, end, o0.book), EP = SL.specs;   // 问894-12：批次剩余取引擎层，不再自扣第二遍
  const unitOf = x => x.saleW > 0.0005 && x.saleW > x.w - 0.0005 ? x.sale / x.saleW : 0;   // 问894-1：同单同规格有一行没填售价，整笔不算毛利，不拿有价行的单价套到没价的吨上
  Object.keys(EP).forEach(k => EP[k].layers.forEach(y => { const c = k + '|' + y.id.split('#')[0]; eng[c] = (eng[c] || 0) + y.leftMilli; }));
  ((SL.R && SL.R.outs) || []).forEach(X => {   // 出库分到哪批全取引擎的 allocs：days>0 此前入库的批；=0 同日入库先后不明列待定、扣住；<0 问820 借货补还（单列 repay，不当普通出库）
    const xk = X.key + '|' + X.code, o = outs[xk], m = mt[xk] = { b: 0, p: 0, r: 0 };
    if (!o) return;
    (X.allocs || []).forEach(a => {
      if (!a.lot) return;
      const c = X.key + '|' + String(a.lot).split('#')[0], w = a.milli / 1000, y = { code: X.code, date: o.date, w: w, sale: unitOf(o), g: priceOf(prices, X.key, o.date) };
      if (a.days < 0) { y.date = X.date; y.g = priceOf(prices, X.key, X.date); (rp[c] = rp[c] || []).push(y); m.r += w; }
      else if (a.days === 0) { hd[c] = (hd[c] || 0) + w; m.p += w; }
      else { const l = lo[c] = lo[c] || [], e = l.filter(z => z.code === X.code)[0]; if (e) e.w += w; else l.push(y); m.b += w; }
    });
  });
  Object.keys(specs).sort().forEach(k => {
    const g = specs[k];
    g.lots.sort(fifoCmp); g.outs.sort(fifoCmp);
    const lots = g.lots.map(b => ({ code: b.code, inDate: b.date, inW: b.w, cost: b.pricedW > 0 ? b.costAmt / b.pricedW : 0, est: b.est,
      pricedW: Math.min(b.pricedW, b.w), costPending: b.pricedW < b.w - 0.0005, g0: priceOf(prices, k, b.date), outs: lo[k + '|' + b.code] || [], rep: rp[k + '|' + b.code] || [], held: hd[k + '|' + b.code] || 0 }));
    const unmatched = [], pending = [], repaid = [];
    g.outs.forEach(x => {
      const m = mt[k + '|' + x.code] || { b: 0, p: 0, r: 0 }, unit = unitOf(x), need = x.w - m.b - m.p - m.r, row = (w) => ({ code: x.code, date: x.date, w: r3(w), sale: r2(unit), inPeriod: inP(x.date) });
      if (m.p > 0.0005) pending.push(row(m.p));   // ① 同一天入库的货：先后不明，这部分列「待定」，同日那几批按先进先出扣住
      if (m.r > 0.0005) repaid.push(row(m.r));
      if (need > 0.0005) unmatched.push(row(need));
    });
    const out = lots.map(L => {
      let soldW = 0, gp = 0, gw = 0, gs = 0;
      L.outs.concat(L.rep).forEach(y => {
        if (y.sale > 0 && L.cost > 0) { soldW += y.w; gp += y.w * (y.sale - L.cost); }
        if (y.g > 0) { gw += y.w; gs += y.w * y.g; }
      });
      const last = L.outs.length ? L.outs[L.outs.length - 1].date : '';
      const gLast = priceOf(prices, k, last || today);
      const gOut = gw > 0.0005 ? gs / gw : 0;
      const ok2 = soldW > 0.0005 && !L.costPending;   // ② 半批缺价：不算这批毛利
      return {
        code: L.code, inDate: L.inDate, inW: r3(L.inW), cost: r2(L.cost), est: L.est, costPending: L.costPending, pricedW: r3(L.pricedW), g0: L.g0,
        gLast: gLast, gToday: !last, gChg: (last && gOut && L.g0) ? r2(gOut - L.g0) : null, gRefChg: (gLast && L.g0) ? r2(gLast - L.g0) : null,
        outs: L.outs.map(y => ({ code: y.code, date: y.date, w: r3(y.w), sale: r2(y.sale), g: y.g, hi: (y.sale > 0 && y.g > 0) ? r2(y.sale - y.g) : null, inPeriod: inP(y.date) })),
        repay: L.rep.map(y => ({ code: y.code, date: y.date, w: r3(y.w), sale: r2(y.sale), g: y.g, inPeriod: inP(y.date) })), repayW: r3(L.rep.reduce((s, y) => s + y.w, 0)),
        outW: r3(L.outs.reduce((s, y) => s + y.w, 0)), held: r3(L.held), left: r3((eng[k + '|' + L.code] || 0) / 1000),
        gpTon: ok2 ? r2(gp / soldW) : null, gpSum: ok2 ? r2(gp) : null,
        inPeriod: inP(L.inDate) || L.outs.concat(L.rep).some(y => inP(y.date))
      };
    });
    const pick = out.filter(L => o0.all ? L.left > 0.0005 : L.inPeriod);
    const um = o0.all ? unmatched : unmatched.filter(u => u.inPeriod);
    const pd = o0.all ? pending : pending.filter(u => u.inPeriod);
    const rd = o0.all ? repaid : repaid.filter(u => u.inPeriod);
    if (pick.length || um.length || pd.length || rd.length) res.push({ spec: k, lots: pick, unmatched: um, pending: pd, repaid: rd });
  });
  // 顶上几格：批数、赚 / 亏（每吨毛利正负；未出库、成本待核的不算）、成本待核批数、指导价入→出（按出库吨加权；本期只算本期那几次出库）
  let n = 0, earn = 0, lose = 0, costPending = 0, gw = 0, gd = 0;
  res.forEach(sp => sp.lots.forEach(L => {
    n++;
    if (L.costPending) costPending++;
    if (L.gpTon > 0) earn++;
    else if (L.gpTon < 0) lose++;
    L.outs.forEach(y => { if ((o0.all || y.inPeriod) && y.g > 0 && L.g0 > 0) { gw += y.w; gd += y.w * (y.g - L.g0); } });
  }));
  return { method: '先进先出测算', specs: res, sum: { n: n, earn: earn, lose: lose, costPending: costPending, guide: gw > 0.0005 ? r2(gd / gw) : null } };
}

// 2026-09-24 D25 ③⑤⑥（Codex 第七八轮正式回复第 2、3 部分，审核定）：批次涨跌的 Excel 行、Word 一节、版本号——小程序页面和 export 云函数用同一份，
// 服务端按期间自己重算（不收前端给的行），页面、Excel、Word 三处的列名、标签一致：逐行标「匹配方式」，毛利一律叫「测算毛利（未扣资金成本）」，
// 指导价主指标按出库吨加权，末次出库日价只作「末次参考」、没出库的只作「今日参考」
const BATCH_HEADER = ['规格', '批次（入库单号）', '匹配方式', '入库日', '入库吨', '成本价', '暂估', '成本未全（可计吨）', '入库日指导价', '出库日', '出库单号', '分摊吨', '售价', '出库日指导价', '售价高低',
  '指导价涨跌（按出库吨加权）', '末次参考', '今日参考', '每吨测算毛利（未扣资金成本）', '合计测算毛利（未扣资金成本）', '剩余吨', '重估'];   // 2026-09-24 返修 17（审核 5d-17）：末次参考、今日参考拆成两列（规格原文）
function batchRefTxt(L) { return L.gLast ? (L.gToday ? '今日 ' : '末次 ') + L.gLast + (L.gToday && L.gRefChg !== null && L.gRefChg !== undefined ? '（' + (L.gRefChg > 0 ? '+' : '') + L.gRefChg + '）' : '') : ''; }
function batchPnlRows(res, nameOf) {
  const nm = typeof nameOf === 'function' ? nameOf : (k => k);
  const rows = [];
  ((res && res.specs) || []).forEach(sp => {
    (sp.lots || []).forEach(L => {
      const head = [nm(sp.spec), L.code, '先进先出测算', L.inDate, L.inW, L.cost, L.est ? '估' : '', L.costPending ? '成本未全（' + L.pricedW + ' 吨）' : '', L.g0];
      // 2026-09-25 返修 35（审核 5k）：变了的那批 Excel 里也标「重估」（+ 原因）
      const tail = [L.gChg === null ? '' : L.gChg, !L.gToday && L.gLast ? L.gLast : '', L.gToday && L.gLast ? L.gLast : '', L.gpTon === null ? '' : L.gpTon, L.gpSum === null ? '' : L.gpSum, L.left, L.revalMark ? '重估' + (L.reval ? ' ' + L.reval : '') : ''];
      if (!(L.outs || []).length) rows.push(head.concat(['', '', '', '', '', ''], tail));
      (L.outs || []).forEach(y => rows.push(head.concat([y.date, y.code, y.w, y.sale > 0 ? y.sale : '', y.g, y.hi === null ? '' : y.hi], tail)));
    });
    (sp.pending || []).forEach(u => rows.push([nm(sp.spec), '同日待定', '当天先后不明', '', '', '', '', '', '', u.date, u.code, u.w, u.sale > 0 ? u.sale : '', '', '', '', '', '', '', '', '', '']));
    (sp.unmatched || []).forEach(u => rows.push([nm(sp.spec), '未对上批次', '此前无入库', '', '', '', '', '', '', u.date, u.code, u.w, u.sale > 0 ? u.sale : '', '', '', '', '', '', '', '', '', '']));
  });
  return rows;
}
// 版本号：结果内容的短指纹（纯 JS，小程序和云函数一样算）。暂估转结算、补单、订正后重算，指纹就变——导出据此标「重估版」
function batchPnlVer(res) {
  const t = JSON.stringify({ s: (res && res.specs) || [], m: (res && res.sum) || {} });
  let h = 5381;
  for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0;
  return ('0000000' + h.toString(16)).slice(-8);
}
// 2026-09-27 T4（规格-65-上线过渡 §二）：算法版本——改 batchLots / 报告口径时手动升；qBatchPnl 回包、凭证、报告页期间栏和批次块都带
const ALGO_VER = 'fifo-D25';
// 2026-09-27 T4：单据列表的数据版本（同 batchPnlVer 的指纹算法），qOrders withMeta 回包用
function dataVerOf(list) {
  const t = JSON.stringify(list || []);
  let h = 5381;
  for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0;
  return ('0000000' + h.toString(16)).slice(-8);
}
// Word 一节（key 给服务端认；分公司领导那头整节丢掉）。meta：{ all, asOf, ver, rev }
function batchDocLines(res, nameOf, meta) {
  const nm = typeof nameOf === 'function' ? nameOf : (k => k);
  const m = meta || {}, s0 = (res && res.sum) || {};
  const specs = (res && res.specs) || [];
  if (!specs.length) return null;
  const L = [];
  const g = s0.guide;
  L.push({ t: '先进先出测算（不是实物批次）· 取数截至 ' + (m.asOf || '') + ' · 版本 ' + (m.ver || batchPnlVer(res)) + (m.algoVer ? '/' + m.algoVer : '') + (m.rev ? ' · ' + m.rev : ''), small: true });
  L.push({ t: (m.all ? '在库批次 ' : '本期涉及 ') + (s0.n || 0) + ' 批，赚 ' + (s0.earn || 0) + ' 批、亏 ' + (s0.lose || 0) + ' 批' + (s0.costPending ? '、成本未全 ' + s0.costPending + ' 批' : '') +
    (g === null || g === undefined ? '' : '；指导价入→出（按出库吨加权）' + (g > 0 ? '+' : '') + g + ' 元/吨') + '。毛利是测算毛利（未扣资金成本）。', bold: true });
  specs.forEach(sp => {
    L.push({ t: nm(sp.spec) + '（' + (sp.lots || []).length + ' 批）', bold: true });
    (sp.lots || []).forEach(x => L.push({ t: x.inDate + ' 入 ' + x.code + ' ' + x.inW + ' 吨 · 成本 ' + x.cost + (x.est ? '（估）' : '') +
      ' · 指导价 ' + x.g0 + (x.gChg !== null ? ' → 出库加权 ' + (x.gChg > 0 ? '+' : '') + x.gChg : '') + ' · ' + batchRefTxt(x).replace(/^末次/, '末次参考').replace(/^今日/, '今日参考') +
      ' · 已出 ' + x.outW + ' 剩 ' + x.left + ' 吨' + (x.costPending ? ' · 成本未全，可计毛利仅覆盖 ' + x.pricedW + ' 吨' : (x.gpTon !== null ? ' · 测算毛利每吨 ' + x.gpTon + ' 合计 ' + x.gpSum : ' · 未出库')), indent: true }));
    (sp.pending || []).forEach(u => L.push({ t: '同日待定 ' + u.date + ' ' + u.code + ' ' + u.w + ' 吨（当天先后不明，不算进批次）', indent: true, warn: true }));
    (sp.unmatched || []).forEach(u => L.push({ t: '未对上批次 ' + u.date + ' ' + u.code + ' ' + u.w + ' 吨（此前无入库）', indent: true, warn: true }));
  });
  return { key: 'batchpnl', h: '批次价格涨跌', lines: L };
}

// 在库结存与成本（全系统「在库货值 / 库存均价」唯一口径）：先进先出。
// 2026-10-11 用户终定「在库成本改先进先出，全小程序含 AI」（依据其 09-29 原话）：此前（08-28 加权平均、10-09 移动加权）作废，
//   在库货值＝各未耗尽入库层（一张有效入库单的一行＝一层）剩余吨 × 该层进价之和，库存均价＝货值 ÷ 有价在库吨。
//   层、出库扣层一律取 shared/fifo.js（盈亏同一份引擎，booking 归期；引擎认不了的数据退回引擎自带的逐单模式，仍是同一个引擎），这里不另写 FIFO。
//   额度占用 fundUsed（累计采购额，08-28 硬口径）不动。恒等式：同一规格无待核、无未计价、无直发时，累计采购额 − FIFO 已结转出库成本 ＝ 在库货值（到分）。
// 口径：
//   截止日 ≤ min(asOf, 今天北京日)，未来日期的单不进（见 stockCutDay）；日期为空的单当最早（照旧不算未来）；直发不进库、作废不算。
//   出库只扣此前已入库的层（同日入库的先后不明，扣同日那层，吨照扣、货值按所在层进价，dayAssumedW 标注）；后来的入库不回填早先的出库——
//     出库超过入库的吨（卖超）等后到的入库来补：补的吨从最老的剩余层里扣掉，扣不完的是 over（超卖吨，同旧语义）；未计价＝剩余层里取不到进价的吨，不进货值，单列 unpricedW。
//   追加式订正：找得到原单的由引擎并回原单；找不到原单／冲过头的部分只动实物，成本待核（corrPendW）。
//   出完之后的均价：取最后一个被耗尽的有价入库层的进价（stockAvg）。
// 返回结构 weight/cost/pricedW/over/unpricedW/pendOutW/corrPendW/dayAssumedW（与旧版同形），调用方字段不用改。
// weight 与旧版同义 —— 在库吨、超卖时为 0；页面上要显真实负结存的，各页自己按净值算。
const FIFO = require('./fifo.js');
const { toMilli: fifoMilli } = require('./cents.js');
const FIFO_EARLY = '2000-01-01';   // 日期为空的单当最早入层（取价仍按它自己的空日期）
// 问1201（用户令）：集采、物资贸易总部与自营（山晋国贸，stockOwner 为空）三家功能完全一样、全部带价，只按账分开。
//   book 不传＝按传进来的单算（调用方已按所选账取单）；传了（'' ＝自营、'集采分公司'、'物资贸易总部'）就只收该账的单。不再有「寄存货不进层／不占额度」的排除。
function bookOnly(orders, book) {
  if (book === undefined || book === null) {
    // 不传 book：单据同属一个账（自营、集采、本部都行）就照传入的算；混着几个账时只算自营，绝不把几本账混成一池（隔离兜底）
    const seen = {}; let n = 0;
    (orders || []).forEach(o => { if (!o) return; const k = String(o.stockOwner || ''); if (!seen[k]) { seen[k] = 1; n++; } });
    if (n <= 1) return orders || [];
    return (orders || []).filter(o => o && !o.stockOwner);
  }
  const b = String(book || '');
  return (orders || []).filter(o => o && String((o && o.stockOwner) || '') === b);
}
function stockLayers(orders, prices, asOf, book) {
  const cutDay = stockCutDay(asOf);
  const live = bookOnly(orders, book).filter(o => o && o.voided !== true && (o.mode === 'in' || o.mode === 'out') && !(String(o.date || '') > cutDay));   // 直发不进库；未来单不进层。2026-11-20 问1201：去掉「寄存货（stockOwner 非空）不进层」的排除，三家同一套
  const sp = {};
  const touch = k => sp[k] || (sp[k] = { corrPend: 0, negIn: 0, back: 0, backX: 0, un: 0, pendUnp: 0, dayAssumed: 0, layers: [] });
  const idx = {};   // 原单号 → { 模式|规格键 }：订正笔找不找得到原单
  live.forEach(o => {
    if (o.correctsCode) return;
    const code = String(o.code || '');
    if (!code) return;
    (o.items || []).forEach(it => { const w = Number((it && it.weight) || 0); if (w && isFinite(w)) (idx[code] || (idx[code] = {}))[o.mode + '|' + specKey(it.spec)] = true; });
  });
  const feed = [], seen = {}, skipped = [];   // 问894-5：没算进货值的单（认不出吨数的行、逐单模式下的坏单）单号＋原因随结果下发
  let seq = 0;
  const extra = (o, mode, items, unp) => feed.push({ mode: mode, code: '~x' + (seq++), date: String(o.date || '') || FIFO_EARLY, _d0: String(o.date || ''), _unp: !!unp, items: items });
  live.forEach(o => {
    const date0 = String(o.date || ''), corr = String(o.correctsCode || ''), keep = [];
    (o.items || []).forEach(it => {
      const w = Number((it && it.weight) || 0);
      if (!w || !isFinite(w)) { if (it && it.weight != null && it.weight !== '' && !w) skipped.push({ code: String(o.code || ''), why: 'BAD_QTY' }); return; }
      const k = specKey(it.spec), st = touch(k);
      const orphan = corr ? !(idx[corr] && idx[corr][o.mode + '|' + k]) : w < 0;   // 找不到原单的订正笔／没指回原单的负吨：只动实物，成本待核
      if (!orphan) { keep.push(it); return; }
      const m = fifoMilli(Math.abs(w)) || 0;
      st.corrPend += m;
      if (w > 0) extra(o, o.mode, [{ spec: it.spec, weight: w, settled: it.settled, costPrice: it.costPrice, costAmount: it.costAmount }]);
      else if (o.mode === 'in') st.negIn += m;
      else { st.back += m; extra(o, 'in', [{ spec: it.spec, weight: -w }], true); }   // 出库冲回：实物回来，成本不明
    });
    if (!keep.length) return;
    const code = o.code ? String(o.code) : '~n' + (seq++);
    feed.push(Object.assign({}, o, { code: code, date: date0 || FIFO_EARLY, _d0: date0, items: keep }));
  });
  const costOf = (it, o) => o._unp ? { price: 0, amount: 0, settled: false, priced: false } : lineCost(it, o._d0 === undefined ? o.date : o._d0, prices);
  const build = booking => FIFO.fifoBuild(feed, costOf, booking ? { attribution: 'booking', asOf: cutDay } : { asOf: cutDay });
  let R = build(true), mode = 'booking';
  if (R.ready === false) { R = build(false); mode = 'legacy'; }   // 引擎 booking 模式认不了的数据（重复单号、订正链、碰已用层的冲减……）退回同一个引擎的逐单模式，不整体清零
  if (mode === 'legacy') {
    const byCode = {};
    feed.forEach(o => { byCode[o.code] = o; });
    (R.issues || []).forEach(is => {
      if (is.code !== 'CORR_EXCESS') { skipped.push({ code: String(is.order || ''), why: is.code }); return; }   // 冲过头：多出的只动实物，成本待核
      const o = byCode[is.order], it = o && o.items && o.items[is.line];
      if (!it) return;
      const st = touch(specKey(it.spec));
      st.corrPend += is.left;
      if (o.mode === 'in') st.negIn += is.left; else { st.back += is.left; st.backX += is.left; }   // 2026-10-11 复核：只有冲过头这部分没有层；找不到原单的负出库上面已另建未计价层，不重复加
    });
  }
  (R.outs || []).forEach(X => (X.allocs || []).forEach(a => {
    if (a.kind === 'UNMATCHED') touch(X.key).un += a.milli;
    else if (a.kind === 'UNPRICED') touch(X.key).pendUnp += a.milli;
  }));
  FIFO.fifoLayerLeft(R).forEach(L => touch(L.key).layers.push(L));
  // 2026-11-08 问820：同日待核只在引擎真用了同日层（SAME_DAY 分配）时才标，吨数取引擎该分配的吨（原来同日有入有出的规格，出库吨全标，4.688 那笔并没用同日层也被标）
  (R.outs || []).forEach(X => (X.allocs || []).forEach(al => { if (al.kind === 'SAME_DAY') touch(X.key).dayAssumed += al.milli; }));
  const out = {};
  Object.keys(sp).forEach(k => {
    const st = sp[k];
    const ls = st.layers.slice();
    if (st.backX > 0 && mode === 'legacy') ls.push({ key: k, id: '~back', date: cutDay, dayNo: bjDayNo(cutDay), milli: 0, left: st.backX, leftFen: null, unit: null, est: false });   // 冲过头的出库冲回：实物回来，没有层，按未计价
    // 2026-10-23 问091-4：盘螺过磅误差口径（共用 speckey.coilDone）——单批剩余 ≤ 该批入库吨 COIL_TOL 当出完；
    //   规格合计（剩余层 − 未对上的出库）绝对值 ≤ 入库总吨 COIL_TOL（出多于入）也当出完（超出的照旧：多出的负数仍记超卖，不转成正残留）
    let inTot = 0, sf = 0, tf = 0;   // 问894-3／4：削层、清尾抹掉的分记下来下发，不再无声消失
    ls.forEach(L => { inTot += Math.max(0, L.milli || 0); if (L.left > 0 && coilDone(k, (L.milli || 0) / 1000, L.left / 1000)) { tf += L.leftFen || 0; L.left = 0; } });
    let pend = Math.max(0, st.un) + st.negIn, total = 0;
    ls.forEach(L => { total += Math.max(0, L.left); });
    if (coilDone(k, inTot / 1000, (total - pend) / 1000)) { ls.forEach(L => { tf += L.left > 0 ? L.leftFen || 0 : 0; L.left = 0; }); total = 0; pend = 0; }
    let shave = Math.min(pend, total);
    const over = pend - shave;
    ls.forEach(L => {
      L.left = Math.max(0, L.left);
      const t = Math.min(L.left, shave);
      if (t > 0) { if (L.leftFen !== null && L.left > 0) { const d = Math.round(L.leftFen * t / L.left); L.leftFen -= d; sf += d; } L.left -= t; shave -= t; }
      if (L.left === 0 && L.leftFen !== null) L.leftFen = 0;
    });
    let wM = 0, pM = 0, fen = 0, last = 0;
    ls.forEach(L => { wM += L.left; if (L.leftFen !== null) { pM += L.left; fen += L.leftFen; } });
    for (let i = ls.length - 1; i >= 0; i--) if (ls[i].left === 0 && ls[i].unit > 0) { last = ls[i].unit; break; }
    out[k] = { weightM: wM, pricedM: pM, fen: fen, overM: over, pendOutM: Math.max(0, st.pendUnp + st.un) + st.back, corrPendM: st.corrPend, dayAssumedM: st.dayAssumed, last: last, shaveFen: sf, tailFen: tf,
      layers: ls.filter(L => L.left > 0).map(L => ({ id: L.id, code: L.code || '', unit: L.unit, date: L.date === FIFO_EARLY ? '' : L.date, dayNo: L.dayNo, leftMilli: L.left, leftFen: L.leftFen, est: L.est })) };
  });
  // 2026-10-15 G00：把本次建好的权威 FIFO（R）以不可枚举属性带出，给「计划影子队列」用；不进 JSON、不进遍历，原调用方零感知
  const pool = { cutDay: cutDay, mode: mode, specs: out, skipped: skipped };
  Object.defineProperty(pool, 'R', { value: R, enumerable: false });
  return pool;
}
function stockShape(pool) {
  const res = {}, t3 = m => Number((Math.max(0, m) / 1000).toFixed(3));
  Object.keys(pool.specs).forEach(k => {
    const g = pool.specs[k];
    res[k] = {
      weight: t3(g.weightM),
      // 金额夹 0：超卖不占资金，负货值会让剩余额度虚高、把 480 万红线悄悄松掉
      cost: Math.max(0, g.fen) / 100,
      pricedW: t3(g.pricedM),
      over: t3(g.overM),
      unpricedW: t3(g.weightM - g.pricedM),   // 在库未计价吨（成本不明）
      pendOutW: t3(g.pendOutM),               // 出库里成本待核的吨
      corrPendW: t3(g.corrPendM),             // 订正找不到原单／冲过头的吨
      dayAssumedW: t3(g.dayAssumedM)          // 按「同日先入后出」假设走账的出库吨
    };
  });
  return res;
}
function stockRemain(orders, prices, asOf, book) { return stockShape(stockLayers(orders, prices, asOf, book)); }
// 库存均价（看板首屏 kpi.avgAsOf 用）：有价在库吨 > 0 取 货值 ÷ 有价在库吨；出完了取最后一个被耗尽的有价入库层的进价；从没取到过价的规格不给
function stockAvg(orders, prices, asOf, book) {
  const pool = stockLayers(orders, prices, asOf, book), rem = stockShape(pool), a = {};
  Object.keys(rem).forEach(k => {
    const v = rem[k].pricedW > 0.0005 ? rem[k].cost / rem[k].pricedW : pool.specs[k].last;
    if (v > 0) a[k] = v;
  });
  return a;
}

// 2026-10-10 用户令「未来单不算在库」：当前在库只计业务日 ≤ 今天（北京日）的单；asOf 给了（'YYYY-MM-DD'）按 asOf 截止（历史查询）。
//   未来日期的单本身不删不改，流水照常显示，只是不进池子；到了那天自然计入。日期为空的不算未来（照旧）。
function stockCutDay(asOf) { const t = bjDay(Date.now()); return (ymdOk(asOf) && asOf <= t) ? asOf : t; }   // asOf 在今天之后的也按今天

// 资金成本 0.45 元/吨/天（《进货价与销售价规则》）。profit / inventory / add 三页各写了一个 HOLD = 0.45，
// 这里立一份正本；新代码一律引这个，老的三处顺手改过来时再收。
const HOLD_RATE = 0.45;

// 每规格的库龄（天）：FIFO 扣掉出库后，**剩余批次按剩余吨数加权**的在库天数。
// 口径与出库定价页（profit.buildStock）、库存页「推荐出这批」完全一致——
// 一个规格既有老货又有新货，平均库龄才代表这堆货压了多久的钱。
// 2026-09-01 用户在审批页看到「资金成本（当日提货 0 天）0.00」——原来那里假设
// 「计划批准即提货、天数为 0」，把资金成本恒写成 0。货是库里压了半个月的货，天数不是 0。
// 「今天」一律按**北京零点**算（2026-09-03 用户定：这个小程序的时间绑北京时间）。
// 原来写的是 new Date().getFullYear()/getMonth()/getDate()，取的是**运行环境的本地时区**：
// 前端跑在手机上碰巧是北京时间，看着没事；但这份文件在 dailyExportMail 里有一份逐字镜像，
// 云函数跑在 UTC —— 定时任务一触发，today0 就落在前一天，库龄整整少算 1 天、资金成本跟着少。
// 显式 +8 之后两份都对，也不再受手机时区设置影响。
// 2026-10-03 A2-6：今天和入库日都改用 shared/bjday.js 的北京日序（与 add、profit、inventory 同一函数）；
//   认不出的日期（含 2026-02-30 这类不存在的日子，原来按 Date.UTC 进位算成 3 月）、未来日期按 0。
function holdDaysOf(orders) {   // 问894-2：库龄取引擎层（整数吨、同 FIFO），不再自己第三遍浮点先进先出
  const today = bjDayNo(Date.now()), out = {}, P = stockLayers(orders, [], stockCutDay()).specs;
  Object.keys(P).forEach(k => {
    let m = 0, a = 0;
    P[k].layers.forEach(L => { m += L.leftMilli; a += L.date ? L.leftMilli * Math.max(0, today - L.dayNo) : 0; });
    out[k] = m > 0 ? a / m : 0;
  });
  return out;
}

// 预付额度「已用」：从建龙提的全部货的采购额（2026-08-28 用户定的硬口径，全系统唯一一份）。
//   进库 + 直发都算——都是从厂里提的货；作废单剔除。
//   提货就扣，货卖掉也不还；要补额度只有再往厂里打钱一条路。
//   **销售额、应收一律不进**：卖货收的钱回我们自己账上，不打给厂里。
//   存货占用（在库货值）也不等于额度占用，它答的是「压了多少钱在货上」，只做展示。
// 取价走 lineCost：已结算用实际结算价，未结算按发货当日指导价暂估。
// 要算某个时点的已用，调用方先按 date 过滤 orders 再传进来。
// 2026-09-03 收成一份：看板、库存、经营报告、日报、预付额度页原本各写一遍，
// 报告页那一份到 09-02 还挂着 08-28 就废掉的旧公式（存货+应收+直发未回款）。
// 2026-10-04 R6 U1（全计算台账）：按单到分再相加（同 fundbatch.js fundUses 每单 n2，额度分批冲抵、额度流水都按它），
//   原来整体浮点累加不舍入；已结算行的 costAmount 原样带进来（不一定是两位小数），两边能差 1 分
function fundUsed(orders, prices, book) {
  let used = 0;
  bookOnly(orders, book).forEach(function (o) {
    if (!o || o.voided === true) return;
    // 2026-11-20 问1201：去掉「寄存货不占额度」的排除；三家各按自己的账（book）取单，额度占用同一套算法
    if (o.mode !== 'in' && o.mode !== 'direct') return;
    let amt = 0;
    (o.items || []).forEach(function (it) { amt += Number(lineCost(it, o.date, prices).amount || 0); });
    used += r2(amt);
  });
  return r2(used);
}

// 问1081-45-26：价差 103＝93 到太原运费＋10 让价（指导价−103＝采购价）。全站唯一一处定义，云端、页面都从这里取
const FREIGHT_YUAN = 93, GIVE_YUAN = 10;
const SPREAD_YUAN = FREIGHT_YUAN + GIVE_YUAN, FREIGHT_FEN = FREIGHT_YUAN * 100;

module.exports = { bookOnly, r2, r3, FREIGHT_YUAN, GIVE_YUAN, SPREAD_YUAN, FREIGHT_FEN,
  normSpec, specKey, diaOf, catOf, priceOf, millOf, lineCost,
  fetchPricesFor, fetchOrders, loadPriced, expandPrices, stockRemain, stockLayers, stockShape, stockAvg, stockCutDay,
  fifoCmp, batchLots,   // 2026-09-24 经营报告批次价格涨跌
  BATCH_HEADER, batchPnlRows, batchPnlVer, batchDocLines, ALGO_VER, dataVerOf, ordersOf,   // 2026-09-24 D25：Excel 行、版本号、Word 一节，页面和 export 同一份
  fundUsed,
  // 2026-09-20 导出：取价日归一（非工作日→前一个工作日）要能被演练直接调用验，
  // 只靠正则匹配源码等于「看着像对」，不是「真跑出来是对的」
  toPriceCeiling, isWeekendYMD,
  HOLD_RATE, holdDaysOf
};
