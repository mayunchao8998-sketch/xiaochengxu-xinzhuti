// 取价：全小程序唯一一份。定价规则改了只改这里，别再各页面各写一份。
//
// 数据读取统一走云函数 api（服务端按 openid 认人、仅已启用用户可得），前端不直连数据库。
const { call } = require('./api.js');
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
    const unit0 = Number(item.costPrice || 0);
    // 2026-09-24 定价技术修正 1b（Y20 / Y29，审核定、Codex 第八轮改公式）：已结算的**负数订正行**不再夹成 0——
    // 单价恒取正（|costPrice|，没有就 |costAmount| ÷ |吨|）；金额：已有负的 costAmount 原样留，缺了按「负吨 × 正单价」算成负数；
    // 两列都在、而金额符号和吨不一致或 |金额| 和 |吨|×|单价| 差 1 分以上 → 冲突进待核（priceConflict，priced:false，不进 fundUsed、在库货值），不静默取其中一列
    if (w < 0) {
      const aw = -w;
      const unitN = Math.abs(unit0) > 0 ? Math.abs(unit0) : (Math.abs(amt0) > 0 ? r2(Math.abs(amt0) / aw) : 0);
      if (unit0 !== 0 && amt0 !== 0 && (amt0 > 0 || Math.abs(Math.abs(amt0) - r2(aw * Math.abs(unit0))) > 0.01)) {
        return { price: unitN, amount: 0, settled: true, priced: false, priceConflict: true };
      }
      const amtN = amt0 < 0 ? amt0 : r2(w * unitN);
      return { price: unitN, amount: amtN, settled: true, priced: unitN > 0 };
    }
    const w2 = w > 0 ? w : 0;
    const unit = unit0 > 0 ? unit0 : (w2 > 0 && amt0 > 0 ? r2(amt0 / w2) : 0);
    const amt = amt0 > 0 ? amt0 : r2(w2 * unit);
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
  return call('qOrders', where || {}).then(list => list || []);
}

// 单据 + 对应日期的报价，一次拿齐
function loadPriced(where) {
  return fetchOrders(where).then(orders =>
    fetchPricesFor(orders.map(o => o.date)).then(prices => ({ orders, prices })));
}

// FIFO 批次剩余（**只供批次视角的经营测算**，如库存页「出库测算」挑库龄最老的一批、
// 算 0.45 元/吨/天资金成本。2026-08-28 起不再用于在库货值与资金占用，改用下面的 stockRemain）：
// 每规格出库从最老入库批次扣（先进先出），返回还在库的部分：
//   weight = 在库吨（含未计价的那部分吨），cost = 在库实际成本 Σ(剩余×批次单价，只算取得到价的批)，
//   pricedW = 取得到价的在库吨，over = FIFO 扣完仍未抵掉的出库量（超卖，账实不符）。
// 口径与 profit.buildStock 完全一致：老货先出，剩的是新货，cost 是手里这批货的真实成本，
// 不是「全部入库均价×结存」。直发不进库、作废单不算。取价走 lineCost（已结算用实际、未结算按当日指导价暂估）。
function fifoRemain(orders, prices) {
  const map = {};
  (orders || []).filter(o => o.voided !== true).forEach(o => {
    if (o.mode !== 'in' && o.mode !== 'out') return;   // 直发不进库
    (o.items || []).forEach(it => {
      const w = Number(it.weight || 0);
      // 2026-09-20 追加式订正：负吨数是订正笔（不改原记录、另记一笔抵掉），要算进来；
      // 否则同一批货在收发存/流水/台账三处口径不一致。0 跳过。
      if (!w) return;
      const k = normSpec(it.spec);
      if (!map[k]) map[k] = { ins: [], outW: 0 };
      if (o.mode === 'in') {
        const lc = lineCost(it, o.date, prices);
        map[k].ins.push({ date: String(o.date || ''), code: String(o.correctsCode || o.code || ''), weight: w, unitP: Number(lc.price || 0) });
      } else {
        map[k].outW += w;
      }
    });
  });
  const res = {};
  Object.keys(map).forEach(k => {
    const g = map[k];
    g.ins.sort(fifoCmp);   // 2026-09-24 批次涨跌：和 batchLots 同一个先后（入库日，同日按单号）
    let left = g.outW, weight = 0, cost = 0, pricedW = 0;
    g.ins.forEach(b => {
      const take = Math.min(left, b.weight);
      left -= take;
      const remain = b.weight - take;
      if (remain > 0.0005) {
        weight += remain;
        if (b.unitP > 0) { cost += remain * b.unitP; pricedW += remain; }
      }
    });
    res[k] = {
      weight: Number(weight.toFixed(3)),
      cost: r2(cost),
      pricedW: Number(pricedW.toFixed(3)),
      over: Number(Math.max(0, left).toFixed(3))
    };
  });
  return res;
}

// 2026-09-24 先进先出的先后（fifoRemain、batchLots 共用这一个，不另写一套）：入库日早的先出；同一天按入库单号
// （D25 起 batchLots 另加「出库只分到此前已入库的批次」；fifoRemain 按总量扣，不看出库日——两边只在先出后入、同日进出时不一样）
function fifoCmp(a, b) {
  const d = String(a.date || '').localeCompare(String(b.date || ''));
  return d !== 0 ? d : String(a.code || '').localeCompare(String(b.code || ''));
}

// 2026-09-24 经营报告「批次价格涨跌」（规格-周报批次价格涨跌 §一～§四；用户直接下令）。纯函数：小程序、云函数 api / ai / export 逐字同一份。
// 这是**先进先出测算**（method），不是实物批次：不能说「这车实际来自这批」，也不能和经营概况的加权平均毛利加总。
// 一批 = 一张入库单 × 一个规格（同单同规格多行合一批；订正笔按 correctsCode 抵回原批）。直发、作废不算。
// 2026-09-24 D25（Codex 第七八轮正式回复第 3 部分，审核定）：
//  ① 出库只分到**此前已入库**的批次（入库日 < 出库日），按 fifoCmp 从最老的扣；后来的入库不回填早先的出库——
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
  const end = String(o0.end || '9999-12-31'), start = String(o0.start || '0000-00-00');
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
      const k = normSpec(it.spec);
      const key = k + '|' + code;
      const box = o.mode === 'in' ? bat : outs;
      const b = box[key] || (box[key] = { spec: k, code: code, date: '', w: 0, costAmt: 0, pricedW: 0, est: false, sale: 0, saleW: 0 });
      if (!b.date || !o.correctsCode) b.date = (b.date && o.correctsCode) ? b.date : dt;   // 订正笔不改原批的日期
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
  Object.keys(bat).forEach(key => put(bat[key], 'lots'));
  Object.keys(outs).forEach(key => put(outs[key], 'outs'));
  const inP = d => d >= start && d <= end;
  const res = [];
  Object.keys(specs).sort().forEach(k => {
    const g = specs[k];
    g.lots.sort(fifoCmp); g.outs.sort(fifoCmp);
    const lots = g.lots.map(b => ({ code: b.code, inDate: b.date, inW: b.w, cost: b.pricedW > 0 ? b.costAmt / b.pricedW : 0, est: b.est,
      pricedW: Math.min(b.pricedW, b.w), costPending: b.pricedW < b.w - 0.0005, g0: priceOf(prices, k, b.date), outs: [], left: b.w, held: 0 }));
    const unmatched = [], pending = [];
    g.outs.forEach(x => {
      let need = x.w;
      const unit = x.saleW > 0.0005 ? x.sale / x.saleW : 0;
      for (let i = 0; i < lots.length && need > 0.0005; i++) {
        const L = lots[i];
        if (!(L.inDate < x.date) || L.left <= 0.0005) continue;   // ① 只认此前已入库的批次
        const take = Math.min(need, L.left);
        L.left -= take; need -= take;
        L.outs.push({ code: x.code, date: x.date, w: take, sale: unit, g: priceOf(prices, k, x.date) });
      }
      // ① 同一天入库的货：先后不明，这部分列「待定」，同日那几批按先进先出扣住
      let pw = 0;
      for (let i = 0; i < lots.length && need > 0.0005; i++) {
        const L = lots[i];
        if (L.inDate !== x.date || L.left <= 0.0005) continue;
        const take = Math.min(need, L.left);
        L.left -= take; L.held += take; need -= take; pw += take;
      }
      if (pw > 0.0005) pending.push({ code: x.code, date: x.date, w: r3(pw), sale: r2(unit), inPeriod: inP(x.date) });
      if (need > 0.0005) unmatched.push({ code: x.code, date: x.date, w: r3(need), sale: r2(unit), inPeriod: inP(x.date) });
    });
    const out = lots.map(L => {
      const outW = L.outs.reduce((s, y) => s + y.w, 0);
      let soldW = 0, gp = 0, gw = 0, gs = 0;
      L.outs.forEach(y => {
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
        outW: r3(outW), held: r3(L.held), left: r3(Math.max(0, L.inW - outW - L.held)),
        gpTon: ok2 ? r2(gp / soldW) : null, gpSum: ok2 ? r2(gp) : null,
        inPeriod: inP(L.inDate) || L.outs.some(y => inP(y.date))
      };
    });
    const pick = out.filter(L => o0.all ? L.left > 0.0005 : L.inPeriod);
    const um = o0.all ? unmatched : unmatched.filter(u => u.inPeriod);
    const pd = o0.all ? pending : pending.filter(u => u.inPeriod);
    if (pick.length || um.length || pd.length) res.push({ spec: k, lots: pick, unmatched: um, pending: pd });
  });
  // 顶上几格：批数、赚 / 亏（每吨毛利正负；未出库、成本待核的不算）、成本待核批数、指导价入→出（按出库吨加权；本期只算本期那几次出库）
  let n = 0, earn = 0, lose = 0, costPending = 0, gw = 0, gd = 0;
  res.forEach(sp => sp.lots.forEach(L => {
    n++;
    if (L.costPending) costPending++;
    if (L.gpTon !== null && L.gpTon > 0) earn++;
    else if (L.gpTon !== null && L.gpTon < 0) lose++;
    L.outs.forEach(y => { if ((o0.all || y.inPeriod) && y.g > 0 && L.g0 > 0) { gw += y.w; gd += y.w * (y.g - L.g0); } });
  }));
  return { method: '先进先出测算', specs: res, sum: { n: n, earn: earn, lose: lose, costPending: costPending, guide: gw > 0.0005 ? r2(gd / gw) : null } };
}

// 2026-09-24 D25 ③⑤⑥（Codex 第七八轮正式回复第 2、3 部分，审核定）：批次涨跌的 Excel 行、Word 一节、版本号——小程序页面和 export 云函数用同一份，
// 服务端按期间自己重算（不收前端给的行），页面、Excel、Word 三处的列名、标签一致：逐行标「匹配方式」，毛利一律叫「测算毛利（未扣资金成本）」，
// 指导价主指标按出库吨加权，末次出库日价只作「末次参考」、没出库的只作「今日参考」
const BATCH_HEADER = ['规格', '批次（入库单号）', '匹配方式', '入库日', '入库吨', '成本价', '暂估', '成本待核（可计吨）', '入库日指导价', '出库日', '出库单号', '分摊吨', '售价', '出库日指导价', '售价高低',
  '指导价涨跌（按出库吨加权）', '末次参考', '今日参考', '每吨测算毛利（未扣资金成本）', '合计测算毛利（未扣资金成本）', '剩余吨', '重估'];   // 2026-09-24 返修 17（审核 5d-17）：末次参考、今日参考拆成两列（规格原文）
function batchRefTxt(L) { return L.gLast ? (L.gToday ? '今日 ' : '末次 ') + L.gLast + (L.gToday && L.gRefChg !== null && L.gRefChg !== undefined ? '（' + (L.gRefChg > 0 ? '+' : '') + L.gRefChg + '）' : '') : ''; }
function batchPnlRows(res, nameOf) {
  const nm = typeof nameOf === 'function' ? nameOf : (k => k);
  const rows = [];
  ((res && res.specs) || []).forEach(sp => {
    (sp.lots || []).forEach(L => {
      const head = [nm(sp.spec), L.code, '先进先出测算', L.inDate, L.inW, L.cost, L.est ? '估' : '', L.costPending ? '成本待核（' + L.pricedW + ' 吨）' : '', L.g0];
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
// Word 一节（key 给服务端认；分公司领导那头整节丢掉）。meta：{ all, asOf, ver, rev }
function batchDocLines(res, nameOf, meta) {
  const nm = typeof nameOf === 'function' ? nameOf : (k => k);
  const m = meta || {}, s0 = (res && res.sum) || {};
  const specs = (res && res.specs) || [];
  if (!specs.length) return null;
  const L = [];
  const g = s0.guide;
  L.push({ t: '先进先出测算（不是实物批次）· 取数截至 ' + (m.asOf || '') + ' · 版本 ' + (m.ver || batchPnlVer(res)) + (m.rev ? ' · ' + m.rev : ''), small: true });
  L.push({ t: (m.all ? '在库批次 ' : '本期涉及 ') + (s0.n || 0) + ' 批，赚 ' + (s0.earn || 0) + ' 批、亏 ' + (s0.lose || 0) + ' 批' + (s0.costPending ? '、成本待核 ' + s0.costPending + ' 批' : '') +
    '；指导价入→出（按出库吨加权）' + (g === null || g === undefined ? '—' : (g > 0 ? '+' : '') + g) + ' 元/吨。毛利是测算毛利（未扣资金成本）。', bold: true });
  specs.forEach(sp => {
    L.push({ t: nm(sp.spec) + '（' + (sp.lots || []).length + ' 批）', bold: true });
    (sp.lots || []).forEach(x => L.push({ t: x.inDate + ' 入 ' + x.code + ' ' + x.inW + ' 吨 · 成本 ' + x.cost + (x.est ? '（估）' : '') +
      ' · 指导价 ' + x.g0 + (x.gChg !== null ? ' → 出库加权 ' + (x.gChg > 0 ? '+' : '') + x.gChg : '') + ' · ' + batchRefTxt(x).replace(/^末次/, '末次参考').replace(/^今日/, '今日参考') +
      ' · 已出 ' + x.outW + ' 剩 ' + x.left + ' 吨' + (x.costPending ? ' · 成本待核，可计毛利仅覆盖 ' + x.pricedW + ' 吨' : (x.gpTon !== null ? ' · 测算毛利每吨 ' + x.gpTon + ' 合计 ' + x.gpSum : ' · 未出库')), indent: true }));
    (sp.pending || []).forEach(u => L.push({ t: '同日待定 ' + u.date + ' ' + u.code + ' ' + u.w + ' 吨（当天先后不明，不算进批次）', indent: true, warn: true }));
    (sp.unmatched || []).forEach(u => L.push({ t: '未对上批次 ' + u.date + ' ' + u.code + ' ' + u.w + ' 吨（此前无入库）', indent: true, warn: true }));
  });
  return { key: 'batchpnl', h: '批次价格涨跌', lines: L };
}

// 在库结存与成本（全系统「在库货值 / 资金占用」唯一口径，2026-08-28 定）：加权平均。
// 与经营报告的出库成本（吨 × 全历史加权均价）、与桌面《山晋国贸出入库总表》三者同口径。
//
// 为什么不用先进先出：
//   一、钢材同规格混堆，装车拿哪捆是哪捆，物理上根本不存在先进先出，FIFO 只是个约定；
//   二、更要命的是账不平。出库成本一直按加权均价结转，在库这头若按 FIFO 留批次，
//       「采购总额 − 出库成本 = 在库货值」这条恒等式就不成立，差额凭空产生。
//       用真实台账实测：Φ25×12米（2942／2952 两批）出 30 吨，FIFO 口径的在库货值比账上
//       该剩的多 240 元；再出 Φ20×9米（2842／2852）40 吨，虚增累计到 464.50 元。
//       涨价周期里老货先出、剩的都是贵批次，虚高是系统性的 —— 在库货值虚高 → 资金占用虚高
//       → 480 万额度的占用率虚高 → 提前误报「没额度了」，直接影响下单决策。
//
// 口径：每规格 avg      = 有价入库金额 ÷ 有价入库吨（结算用实际价，未结算按当日指导价暂估）
//              在库吨   = 入库吨 − 出库吨
//              有价在库吨 = max(0, 有价入库吨 − 出库吨)   ← 出库既按 avg 结转，就从有价那部分扣
//              在库成本 = 有价在库吨 × avg
// 返回结构与 fifoRemain 完全一致（weight/cost/pricedW/over），调用方字段不用改。
// weight 与旧版同义 —— 在库吨、超卖时为 0；页面上要显真实负结存的，各页自己按净值算。
function stockRemain(orders, prices) {
  const map = {};
  (orders || []).filter(o => o.voided !== true).forEach(o => {
    if (o.mode !== 'in' && o.mode !== 'out') return;   // 直发不进库
    (o.items || []).forEach(it => {
      const w = Number(it.weight || 0);
      // 2026-09-20 追加式订正：负吨数是订正笔（不改原记录、另记一笔抵掉），要算进来；
      // 否则同一批货在收发存/流水/台账三处口径不一致。0 跳过。
      if (!w) return;
      const k = normSpec(it.spec);
      if (!map[k]) map[k] = { inW: 0, inAmt: 0, pricedInW: 0, outW: 0 };
      if (o.mode === 'in') {
        const lc = lineCost(it, o.date, prices);
        map[k].inW += w;
        // 分母只算真取到价的吨。取不到价的吨若也进分母，均价会被生生稀释
        // （60 吨无价 + 40 吨 @3000 会算成 1200），与经营报告 avgAsOf 同一防线。
        if (lc.priced) { map[k].inAmt += Number(lc.amount || 0); map[k].pricedInW += w; }
      } else {
        map[k].outW += w;
      }
    });
  });
  const res = {};
  Object.keys(map).forEach(k => {
    const g = map[k];
    const avg = g.pricedInW > 0 ? g.inAmt / g.pricedInW : 0;
    const left = g.inW - g.outW;
    const pricedW = Math.max(0, g.pricedInW - g.outW);
    res[k] = {
      weight: Number(Math.max(0, left).toFixed(3)),
      // 金额夹 0：超卖不占资金，负货值会让剩余额度虚高、把 480 万红线悄悄松掉
      cost: r2(Math.max(0, pricedW * avg)),
      pricedW: Number(pricedW.toFixed(3)),
      over: Number(Math.max(0, g.outW - g.inW).toFixed(3))
    };
  });
  return res;
}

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
function holdDaysOf(orders) {
  const t = new Date(Date.now() + 8 * 3600 * 1000);
  const today0 = Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()) - 8 * 3600 * 1000;
  const daysOf = function (ymd) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || ''));
    if (!m) return 0;
    // 入库日也按北京零点还原，跟 today0 同一把尺子量
    const d = Math.floor((today0 - (Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) - 8 * 3600 * 1000)) / 86400000);
    return d > 0 ? d : 0;
  };
  const map = {};
  // 不是数组（取失败返回了别的东西）就当没有单据，算出 0 天，别把整页炸掉
  (Array.isArray(orders) ? orders : []).filter(o => o && o.voided !== true).forEach(o => {
    if (o.mode !== 'in' && o.mode !== 'out') return;   // 直发不进库
    (o.items || []).forEach(it => {
      const w = Number(it.weight || 0);
      // 2026-09-20 追加式订正：负吨数是订正笔（不改原记录、另记一笔抵掉），要算进来；
      // 否则同一批货在收发存/流水/台账三处口径不一致。0 跳过。
      if (!w) return;
      const k = normSpec(it.spec);
      if (!map[k]) map[k] = { ins: [], outW: 0 };
      if (o.mode === 'in') map[k].ins.push({ date: String(o.date || ''), weight: w });
      else map[k].outW += w;
    });
  });
  const out = {};
  Object.keys(map).forEach(k => {
    const g = map[k];
    g.ins.sort((a, b) => String(a.date).localeCompare(String(b.date)));
    let left = g.outW, bal = 0, ageW = 0;
    g.ins.forEach(b => {
      const take = Math.min(left, b.weight);
      left -= take;
      const remain = b.weight - take;
      if (remain > 0.0005) { bal += remain; ageW += remain * daysOf(b.date); }
    });
    out[k] = bal > 0.0005 ? (ageW / bal) : 0;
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
function fundUsed(orders, prices) {
  let used = 0;
  (orders || []).forEach(function (o) {
    if (!o || o.voided === true) return;
    if (o.mode !== 'in' && o.mode !== 'direct') return;
    (o.items || []).forEach(function (it) { used += Number(lineCost(it, o.date, prices).amount || 0); });
  });
  return used;
}

module.exports = { r2, r3,
  normSpec, diaOf, catOf, priceOf, millOf, lineCost,
  fetchPricesFor, fetchOrders, loadPriced, expandPrices, fifoRemain, stockRemain,
  fifoCmp, batchLots,   // 2026-09-24 经营报告批次价格涨跌
  BATCH_HEADER, batchPnlRows, batchPnlVer, batchDocLines,   // 2026-09-24 D25：Excel 行、版本号、Word 一节，页面和 export 同一份
  fundUsed,
  // 2026-09-20 导出：取价日归一（非工作日→前一个工作日）要能被演练直接调用验，
  // 只靠正则匹配源码等于「看着像对」，不是「真跑出来是对的」
  toPriceCeiling, isWeekendYMD,
  HOLD_RATE, holdDaysOf
};
