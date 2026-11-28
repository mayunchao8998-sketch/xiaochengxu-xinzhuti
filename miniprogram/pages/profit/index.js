// 出库定价 · 盈亏测算（2026-08-26 改版）
//
// 这一页回答的只有一个问题：**客户给了个价，这批货接不接。**
//   塦客户报价 → 点规格 → 系统按这批货的真实成本，直接告诉你这一单赚多少 / 亏多少钱。
// 不做「全库按某价出清」——货不可能一次出清，那个数没有决策意义（用户 2026-08-26 定）。
//
// 口径（全页只有这一套，别在别处再写一份）：
//   实收价   自提 = 客户报价；配送 = 客户报价 − 该地区运费(带符号，与定价规则同源)
//   本单成本 = 按用户输入吨数，从现存成本层由老到新影子分配（权威 shared/fifo.js）
//   本单资金 = 本次分配各层吨数 × 北京日序库龄 × 0.45 元/吨/天
//   保本价 = (本单 FIFO 成本 + 本单资金成本) ÷ 本次吨数；缺价、超库存或 FIFO 不完整时不出确定盈亏。
//   在库货值仍由原有库存口径负责；本页不把全库加权均价冒充为部分出库的 FIFO 成本。
const { call, dropCache } = require('../../utils/api.js');
const live = require('../../utils/live.js');   // 2026-10-03 V1-1（审核 A2 六条表「profit 前台刷新」）：前台 30 秒静默重取，同库存页
const { peekMe, fetchMe } = require('../../utils/user.js');
const { getRole } = require('../../utils/role.js');
// 岗位闸（2026-09-18 走查）：这页有加权均价、保本价、逐批进价和每吨盈亏。
// 「我的」里靠 canQuote 藏入口，但分享卡片、小程序码、待办跳转都能直达，服务端 qOrders 又是按岗擦字段、不拦页面。
function mayQuote(m) { const me = m || peekMe(); const r = (me && me.role) ? String(me.role) : getRole(); if (r === 'boss' && unitBoss(me)) return false; return ['sales', 'boss', 'admin'].indexOf(r) >= 0; }
// 2026-10-02 待办 1.7 补丁乙第 1 条（审核 10-02 对 D9 1.7 第 3 条的解读：汇总成本可给，入库单据层面（单号、供应商、车牌、逐批进价，以及能把日期对上批次成本的批次明细）不给）：这页逐车/逐批列进价，是入库单据层面——分公司、科室领导不给
function unitBoss(me) { try { return !!require('../../utils/orgunits.js').scopeTag(me); } catch (e) { return false; } }
const { expandPrices, lineCost, normSpec, specKey } = require('../../utils/price.js');
const { SPEC_NAMES, specShort } = require('../../utils/specs.js');
const { FREIGHT } = require('../../utils/freight.js');
const FIFO = require('../../utils/fifo.js');
const { lineCents, toMilli } = require('../../utils/cents.js');

const HOLD = require('../../utils/price.js').HOLD_RATE;   // 资金成本 元/吨/天，与库存页、出入库页荐批一致；2026-09-24 定价技术修正 7（Y11）：引正本常量
const AI = require('../../utils/ai.js');   // AI 参考报价区间（每天 06:00 预生成，只读，由人拍板）

// 找不到原交易的负吨行：不进 FIFO 成本，计入待核（引擎 issues 里这两类；其余异常照旧拦）
const ORPHAN = { NEG_QTY: true, CORR_ORPHAN: true };
function orphanOf(issues, orders) {
  const byCode = Object.create(null);
  (orders || []).forEach(function (o) { if (o && o.voided !== true && o.code && !byCode[o.code]) byCode[o.code] = o; });
  let n = 0, milli = 0;
  (issues || []).forEach(function (x) {
    if (!x || !ORPHAN[x.code]) return;
    let m = typeof x.milli === 'number' ? x.milli : null;
    if (m === null) { const o = byCode[x.order], it = o && Array.isArray(o.items) ? o.items[x.line] : null; m = it ? toMilli(it.weight) : null; }
    n += 1; milli += Math.abs(m || 0);
  });
  return { n: n, milli: milli };
}
function fx(n, d) { return Number(n || 0).toFixed(d === undefined ? 3 : d); }
function money(n) {
  const v = Math.round(Number(n || 0));
  return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}
// 问1093-09 退回二：这一单合计（元）两位小数加千分位
function yuan2(n) { const t = (Math.round(Math.abs(Number(n || 0)) * 100) / 100).toFixed(2).split('.'); return t[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '.' + t[1]; }
function money2(n) { return (Math.round(Number(n || 0) * 100) / 100).toFixed(2); }
function sign(n) { return n > 0 ? '+' : (n < 0 ? '−' : ''); }
// 2026-10-03 A2-6：库龄按北京日序（shared/bjday.js），不随手机时区；认不出的日期、未来日期按 0
const { bjDayNo } = require('../../utils/bjday.js');
function daysBetween(ymd) {
  const d = bjDayNo(Date.now()) - bjDayNo(String(ymd || ''));
  return d > 0 ? d : 0;
}

// 问1305-43：选哪本账就取哪本账的单算 FIFO（自营＝空，集采、本部＝单位全称）；单位员工没切账条，按本人单位定账，与服务端 bookOfMe 一致
function bookKeyOf() {
  const cur = require('../../utils/curbook.js').get();
  if (cur && cur !== 'self') return String(cur);
  const me = peekMe();
  const u = me && ['sales', 'purchase', 'keeper', 'boss'].indexOf(me.role) >= 0 ? String(me.orgUnit || '') : '';
  return require('../../utils/bookunits.js').UNITS.indexOf(u) >= 0 ? u : '';
}

Page({
  onBookChange() { this.load(); },   // 问1192：全站切换条换了所选账，本页重取
  // 2026-10-15 E04：列表导出（一律走 export 云函数的 listx，范围由服务端按本人身份划）
  exportListX(e) {
    const k = e.currentTarget.dataset.k;
    const ex = { type: 'listx', kind: k };
    
    require('../../utils/xls.js').exportXls(ex);
  },

  data: {
    // 光斑跟手机倾斜（L7），由 app.js 的 Page 包装统一喂
    gx: 0, gy: 0,

    showSpec: false,     // 计价口径默认收起：原来卡底两段共 90 余字灰字
    loading: true,
    lite: false,         // 10-04 T07：低端机降级帧
    error: '', readFailed: false,
    price: '',                 // 客户报价（这一页的主输入）
    specNames: [''].concat(SPEC_NAMES.map(specShort)),
    si: 0,
    specText: '选规格',
    tons: '',
    tonsAuto: true,            // 吨数是否还跟着「在库全部」；用户手改过就不再自动覆盖
    deliver: false,            // false 自提（报价即实收）/ true 配送（扣地区运费）
    labels: FREIGHT.map(f => f.label),
    ri: 0,
    region: FREIGHT[0].label,
    freight: FREIGHT[0].v,
    asOf: '',
    one: null,                 // 这一单的结论
    cost: null,                // 保本价拆解
    batches: [],               // 选中规格的逐批
    rows: [],                  // 这个价放到别的规格
    lossN: 0,
    hasStock: false,
    salesView: false,          // 2026-10-04 用户定第 4 条（B）：业务经理只看在库吨数和指导价，不出成本、利润
    qrows: [],
    pendN: 0, pendW: '0.000',  // 找不到原交易的负吨行：待核条数、吨数
    quoteNote: ''
  },

  toggleSpec() { this.setData({ showSpec: !this.data.showSpec }); },

  onLoad() {   // 10-04 待办 T07（23 profit 退回）
    this.setData({ lite: require('../../utils/lite.js').lite() });
  },

  onShow() {
    this._shown = true;
    this.setData({ readFailed: false });
    if (!mayQuote()) { this.setData({ loading: false, error: unitBoss(peekMe()) ? '无权限' : '出库定价与盈亏只给业务经理和领导看' }); return; }
    // 2026-10-02 待办 1.7 补丁乙（隔离审查疑2）：冷启动 peekMe 空着时本地岗位可能是 boss——先等身份回来，什么都不出；认出是分公司/科室领导就关门
    const had = !!this._liveOkAt;   // 2026-10-16 R14：已有数据时回到本页不清空整页，静默刷新
    if (!had) this.setData({ loading: true, error: '' });
    fetchMe().then(me => {
      if (!me) { this.setData({ loading: false, error: '身份没取到' }); return; }
      if (!mayQuote(me)) { this.setData({ loading: false, error: unitBoss(me) ? '无权限' : '出库定价与盈亏只给业务经理和领导看' }); return; }
      this._sales = me.role === 'sales';
      try { this.setData({ lockWho: require('./lockslot.js').whoOf('margin') }); } catch (e) {}   // 问088 L363：业务经理看不到毛利，格内锁形＋岗位名
      if (this.data.salesView !== this._sales) this.setData({ salesView: this._sales });
      if (!(had && live.fresh(this))) this.load(had); if (!this._sales) AI.daily().then(d => { this._aiDaily = d; this.aiPick(); });
      live.stop(this._live);
      if (this._shown) this._live = live.start(() => this.load(true));   // 身份回来前已离开就不起轮询   // 静默：不铺载入页（输入框不丢焦点），正在填价 / 吨数的 2 分钟内让路
    });
  },
  // 选中规格对应的参考报价区间；没有就不显示
  aiPick() {
    const d = this._aiDaily;
    const specDb = this.data.si > 0 ? SPEC_NAMES[this.data.si - 1] : '';
    const a = d && d.advices && specDb ? d.advices.find(x => x.spec === specKey(specDb)) : null;
    this.setData({ aiAdv: a && a.low > 0 ? { range: AI.money(a.low) + '—' + AI.money(a.high),
      why: (a.flags || []).join('；') || (a.recentN ? '参考近 ' + a.recentN + ' 笔同规格成交' : '按保本价和挂牌走势测算'), gen: d.genText, stale: d.stale } : null });
  },
  onHide() { this._shown = false; live.stop(this._live); this._live = null; },
  onUnload() { this._shown = false; live.stop(this._live); this._live = null; },
  onPullDownRefresh() { if (!peekMe() || !mayQuote()) { wx.stopPullDownRefresh(); this.onShow(); return; } dropCache(); this.load().then(function () { wx.stopPullDownRefresh(); }); },   // 疑2：身份没回来不直接取数

  load(silent) {
    const seq = this._loadSeq = (this._loadSeq || 0) + 1;
    const quiet = live.quiet(this, silent);
    this._quiet = quiet;
    if (!quiet) this.setData({ loading: true, error: '' });
    const that = this;
    if (this._sales) return this.loadSales(seq, quiet);
    return Promise.all([
      call('qOrders', {}).then(function (l) { if (!Array.isArray(l)) throw new Error('库存单据响应不完整'); return l; }),
      call('qPrices').then(function (d) { if (!Array.isArray(d)) throw new Error('指导价响应不完整'); return expandPrices(d); })
    ]).then(function (r) {
      if (seq !== that._loadSeq) return;
      const orders = r[0], prices = r[1];
      if (orders.some(function (o) { return o && o._trim; })) { that._stock = []; that._prices = []; that.setData({ loading: false, error: '无权限', pendN: 0, one: null, cost: null, rows: [], batches: [], hasStock: false }); return; }   // 冷启动 peekMe 还空着时的第二道：拿到的入库单没进价就是分公司/科室领导
      that._prices = prices;
      that._stock = that.buildStock(orders, prices);
      let asOf = '';
      (prices || []).forEach(function (p) {
        const x = String(p.date || ''); if (x > asOf) asOf = x;
      });
      const orp = that._stock.orphan || { n: 0, milli: 0 };
      live.ok(that);
      that.setData({ loading: false, error: '', readFailed: false, asOf: asOf, hasStock: that._stock.length > 0, pendN: orp.n, pendW: fx(orp.milli / 1000) }, function () { that.calc(); });
    }).catch(function (err) {
      if (seq !== that._loadSeq) return;
      // 2026-10-17 审核：本页是定价用的成本与在库，静默重取失败也照实报错、清掉旧数（d509 v4：不留旧数冒充当前），不走 R14 的保留旧数据
      // 不能吞成空数据：取价失败会让成本按 0 算，这一页就会告诉你「怎么卖都赚」
      that._stock = []; that._prices = [];
      that.setData({
        loading: false, readFailed: true, pendN: 0, one: null, cost: null, rows: [], batches: [], hasStock: false,
        error: '数据没加载出来：' + ((err && (err.message || err.errMsg)) || err) + '。下拉重试。'
      });
    });
  },

  // 业务经理：服务端 qQuoteStock 只回 规格 / 在库吨 / 指导价，这里只排版，不算成本
  loadSales(seq, quiet) {
    if (!seq) seq = this._loadSeq = (this._loadSeq || 0) + 1;
    const that = this;
    return call('qQuoteStock').then(function (d) {
      if (seq !== that._loadSeq) return;
      if (!d || !Array.isArray(d.rows) || d.rows.some(x => !x || typeof x.spec !== 'string' || !x.spec || typeof x.tons !== 'number' || !isFinite(x.tons) || x.tons < 0)) throw new Error('报价库存响应不完整');
      const rows = d.rows.map(function (x) {
        return { spec: x.spec, name: specShort(normSpec(x.spec)) || x.spec, tons: fx(x.tons), guide: Number(x.guide) > 0 ? money(x.guide) : '—' };
      });
      live.ok(that);
      that.setData({ loading: false, error: '', readFailed: false, asOf: (d && d.asOf) || '', qrows: rows, hasStock: rows.length > 0 });
    }).catch(function (err) {
      if (seq !== that._loadSeq) return;
      that.setData({ loading: false, readFailed: true, qrows: [], hasStock: false, error: '数据没加载出来：' + ((err && (err.message || err.errMsg)) || err) + '。下拉重试。' });
    });
  },

  // 在库余量与成本层统一从权威 FIFO 引擎取得，避免本页另写一份扣层算法。
  buildStock(orders, prices) {
    const asOf = require('../../utils/bjday.js').bjDay(Date.now());
    if (!asOf) throw new Error('北京时间日期未取得，无法按 FIFO 计算');
    const fifo = FIFO.fifoBuild((orders || []).filter(function (o) { return o && String(o.stockOwner || '') === bookKeyOf(); }), (it, o) => lineCost(it, o.date, prices), {
      asOf: asOf, rateFen: Math.round(Number(HOLD) * 100)
    });
    // 2026-10-09 Codex 口径「找不到原交易则待核，不凭空生成成本」：负吨行找不到原单（无 correctsCode 的 NEG_QTY、原单不存在的 CORR_ORPHAN）
    // 引擎本就不入账；这里只把它们计入待核（条数、吨数），其余照常算。别的异常仍整页不出数。
    const hard = (fifo && fifo.issues || []).filter(x => !ORPHAN[x && x.code]);
    if (!fifo || fifo.ready === false || hard.length) {
      const codes = hard.map(x => x.code).filter(Boolean);
      throw new Error('FIFO 账本存在未能识别的单据，暂不能测算' + (codes.length ? '：' + codes.join('、') : '，请核对单据'));
    }
    const left = FIFO.fifoLeft(fifo), groups = Object.create(null);
    (fifo.layers || []).forEach(function (L) {
      const milli = Math.max(0, L.milli - L.used);
      if (!milli) return;
      const k = L.key;
      if (!groups[k]) groups[k] = { spec: k, balMilli: 0, batches: [] };
      const unitP = L.costFen !== null && L.milli > 0 ? (L.costFen * 10 / L.milli) : 0;
      groups[k].balMilli += milli;
      groups[k].batches.push({ date: L.date, code: L.code, remain: milli / 1000, unitP: unitP,
        age: daysBetween(L.date), est: L.est === true });
    });
    const out = Object.keys(groups).map(function (k) {
      const g = groups[k], bal = g.balMilli / 1000, lf = left[k] || { pricedMilli: 0 };
      return { spec: k, bal: bal, balMilli: g.balMilli, batches: g.batches,
        noPriceW: (g.balMilli - (lf.pricedMilli || 0)) / 1000 };
    }).filter(x => x.bal > 0.0005);
    out.fifo = fifo;
    out.orphan = orphanOf(fifo.issues, orders);
    return out;
  },

  onPrice(e) { live.touch(); this.setData({ price: e.detail.value }, this.calc.bind(this)); },
  onTons(e) { live.touch(); this.setData({ tons: e.detail.value, tonsAuto: false }, this.calc.bind(this)); },
  onDeliver(e) { this.setData({ deliver: !!e.currentTarget.dataset.d }, this.calc.bind(this)); },
  onRegion(e) {
    const i = Number(e.detail.value);
    this.setData({ ri: i, region: FREIGHT[i].label, freight: FREIGHT[i].v }, this.calc.bind(this));
  },
  // 选规格：吨数自动填在库全部（用户手改过就不动他的数）
  onSpec(e) {
    const i = Number(e.detail.value);
    if (i <= 0) { this.setData({ si: 0, specText: '选规格' }, this.calc.bind(this)); return; }
    const specDb = SPEC_NAMES[i - 1];
    const s = this._pick(specDb);
    const patch = { si: i, specText: specShort(specDb) };
    if (s && this.data.tonsAuto) patch.tons = fx(s.bal);
    this.setData(patch, () => { this.calc(); this.aiPick(); });
  },
  _pick(specDb) {
    const k = specKey(specDb);   // 2026-10-04 R6 Q1：同 buildStock 的桶键
    return (this._stock || []).filter(function (x) { return x.spec === k; })[0] || null;
  },

  calc() {
    const d = this.data;
    const stock = this._stock || [];
    const price = Number(d.price);
    // 实收：自提=报价；配送=报价 − 该地区运费（带符号，与定价规则同源）
    const fr = d.deliver ? (Number(d.freight) || 0) : 0;
    const net = price > 0 ? (price - fr) : 0;

    if (!(price > 0)) {
      this.setData({ one: null, cost: null, batches: [], rows: [], lossN: 0, quoteNote: '' });
      return;
    }

    // ——— 这一单 ———
    const specDb = d.si > 0 ? SPEC_NAMES[d.si - 1] : '';
    const s = specDb ? this._pick(specDb) : null;
    let one = null, cost = null, batches = [], quoteNote = '';
    const quote = (stockRow, tons) => {
      const saleFen = lineCents(tons, net);
      if (saleFen === null || !(Number(tons) > 0) || !this._stock || !this._stock.fifo) return null;
      return FIFO.fifoShadow(this._stock.fifo, [{ id: 'profit-quote', dayNo: bjDayNo(Date.now()),
        rows: [{ spec: stockRow.spec, weight: tons, saleAmount: saleFen / 100 }] }], {
        rateFen: Math.round(Number(HOLD) * 100)
      })[0] || null;
    };
    if (s) {
      const tons = Math.max(0, Number(d.tons) || 0), result = quote(s, tons), line = result && result.rows && result.rows[0];
      if (line && line.pendMilli === 0 && line.okMilli > 0 && line.okFundFen !== null) {
        const qty = line.okMilli / 1000, cogs = line.okCogsFen, fundFen = line.okFundFen;
        const saleFen = line.okSaleFen, profitFen = saleFen - cogs - fundFen;
        const even = (cogs + fundFen) / 100 / qty, unit = profitFen / 100 / qty;
        const ageW = line.allocs.reduce((n, a) => n + (a.kind === 'ok' || a.kind === 'COIL_EXCESS' || a.kind === 'BORROW' ? a.milli * Math.max(0, a.days) : 0), 0);
        const age = line.okMilli > 0 ? ageW / line.okMilli : 0;
        one = {
          total: sign(profitFen) + yuan2(profitFen / 100), neg: unit < 0,
          // 2026-10-10 审核裁定（E13c）：数字照 23-profit 定稿预览——千分位整数（每吨 +108、保本价 3,042、实收 3,150）、毛利率一位小数无「+」（3.4%，亏损仍写「−」）
          unit: sign(unit) + money(Math.abs(unit)), tons: fx(qty), even: money(even), net: money(net),
          price: money(price), deliver: d.deliver, fr: (fr >= 0 ? '+' : '−') + Math.abs(fr),
          rate: net > 0 ? ((unit < 0 ? '−' : '') + Math.abs(unit / net * 100).toFixed(1) + '%') : '—'
        };
        cost = {
          avg: money2(cogs / 100 / qty), qty: fx(qty), layers: line.allocs.filter(a => a.kind === 'ok' || a.kind === 'COIL_EXCESS' || a.kind === 'BORROW').length,
          nb: s.batches.length,
          span: s.batches.length ? (String(s.batches[0].date).slice(5) + ' / ' + String(s.batches[s.batches.length - 1].date).slice(5)) : '',
          age: Math.round(age), fund: '+' + money2(fundFen / 100 / qty), even: money2(even)
        };
      } else if (tons > 0) {
        const unmatched = line && line.reasons && line.reasons.UNMATCHED;
        quoteNote = unmatched ? '输入吨数超过在库吨数，不能按现有库存给出盈亏。' : '本次 FIFO 分配含待定价批次，先补齐成本后再测算。';
      }
      // 逐入库明细层显示各层剩余量的独立盈亏；不把不同成本层压成平均价。
      batches = s.batches.map(function (b) {
        const bev = b.unitP > 0 ? (b.unitP + HOLD * b.age) : 0;
        const bu = bev > 0 ? (net - bev) : 0, bt = bu * b.remain;
        return { date: String(b.date || '').slice(5), code: b.code || '', remain: fx(b.remain), age: b.age,
          even: bev > 0 ? money(bev) : '', has: bev > 0, unit: bev > 0 ? (sign(bu) + money(Math.abs(bu))) : '',
          neg: bu < 0, total: bev > 0 ? (sign(bt) + yuan2(bt)) : '', est: b.est };
      });
    }

    // ——— 同一个价放到别的规格：客户常常一个价问好几档 ———
    const rows = stock.map((x) => {
      const result = quote(x, x.bal), line = result && result.rows && result.rows[0];
      const has = !!(line && line.pendMilli === 0 && line.okMilli > 0 && line.okFundFen !== null);
      const qty = has ? line.okMilli / 1000 : 0;
      const even = has ? (line.okCogsFen + line.okFundFen) / 100 / qty : 0;
      const unit = has ? (line.okSaleFen - line.okCogsFen - line.okFundFen) / 100 / qty : 0;
      const total = has ? (line.okSaleFen - line.okCogsFen - line.okFundFen) / 100 : 0;
      const ageW = has ? line.allocs.reduce((n, a) => n + (a.kind === 'ok' || a.kind === 'COIL_EXCESS' || a.kind === 'BORROW' ? a.milli * Math.max(0, a.days) : 0), 0) : 0;
      return {
        spec: x.spec, name: specShort(x.spec),
        nb: x.batches.length,
        bal: fx(x.bal),
        age: has ? Math.round(ageW / line.okMilli) : '—',
        even: has ? money(even) : '—',
        has: has,
        unit: has ? (sign(unit) + money(Math.abs(unit))) : '—',
        unitNum: unit,
        neg: unit < 0,
        total: has ? (sign(total) + yuan2(total)) : '',
        pending: !has,
        cur: !!(specDb && x.spec === specKey(specDb))
      };
    });
    // 亏的排最前，亏得多的更前——要先看见问题
    rows.sort(function (a, b) {
      if (a.has !== b.has) return a.has ? -1 : 1;
      return a.unitNum - b.unitNum;
    });

    this.setData({
      one: one, cost: cost, batches: batches, rows: rows,
      lossN: rows.filter(function (r) { return r.has && r.unitNum < 0; }).length,
      quoteNote: quoteNote
    });
  }
});
