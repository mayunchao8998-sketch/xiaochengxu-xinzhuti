// 出库定价 · 盈亏测算（2026-08-26 改版）
//
// 这一页回答的只有一个问题：**客户给了个价，这批货接不接。**
//   塦客户报价 → 点规格 → 系统按这批货的真实成本，直接告诉你这一单赚多少 / 亏多少钱。
// 不做「全库按某价出清」——货不可能一次出清，那个数没有决策意义（用户 2026-08-26 定）。
//
// 口径（全页只有这一套，别在别处再写一份）：
//   实收价   自提 = 客户报价；配送 = 客户报价 − 该地区运费(带符号，与定价规则同源)
//   保本价   = 该规格加权均价 + 0.45 × 库龄（资金成本）  ← 卖到这个数不赚不亏
//   单吨盈亏 = 实收价 − 保本价
//   这一单   = 单吨盈亏 × 吨数（吨数默认取在库全部，客户只要一部分就改）
//
// 本页的均价是 **FIFO 剩余批次均价**，不是全库加权均价 —— 这是有意的：
// 出库定价要按「手里这批货」算保本价（老货先出，剩的是新货），还要按各批入库日
// 累计 0.45 元/吨/天的资金成本。在库货值与资金占用那套用的是 stockRemain 的加权均价，
// 两者口径不同、各有各的用途，别看见「均价」两个字就以为该是一个数（2026-09-03 澄清）。
// 取价仍走 lineCost：已结算用实际结算价，未结算按发货当日指导价暂估。
// 库龄按剩余量加权——一个规格既有老货又有新货，平均库龄才代表这堆货的资金占用。
// 压得越久保本价越高，这是催着货走的那根线。
const { call, dropCache } = require('../../utils/api.js');
const { peekMe } = require('../../utils/user.js');
const { getRole } = require('../../utils/role.js');
// 岗位闸（2026-09-18 走查）：这页有加权均价、保本价、逐批进价和每吨盈亏。
// 「我的」里靠 canQuote 藏入口，但分享卡片、小程序码、待办跳转都能直达，服务端 qOrders 又是按岗擦字段、不拦页面。
function mayQuote() { const me = peekMe(); const r = (me && me.role) ? String(me.role) : getRole(); return ['sales', 'boss', 'admin'].indexOf(r) >= 0; }
const { expandPrices, lineCost, normSpec } = require('../../utils/price.js');
const { SPEC_NAMES, specShort } = require('../../utils/specs.js');
const { FREIGHT } = require('../../utils/freight.js');

const HOLD = require('../../utils/price.js').HOLD_RATE;   // 资金成本 元/吨/天，与库存页、出入库页荐批一致；2026-09-24 定价技术修正 7（Y11）：引正本常量
const AI = require('../../utils/ai.js');   // AI 参考报价区间（每天 06:00 预生成，只读，由人拍板）

function fx(n, d) { return Number(n || 0).toFixed(d === undefined ? 3 : d); }
function money(n) {
  const v = Math.round(Number(n || 0));
  return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}
function money2(n) { return (Math.round(Number(n || 0) * 100) / 100).toFixed(2); }
function sign(n) { return n > 0 ? '+' : (n < 0 ? '−' : ''); }
function daysBetween(ymd) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || ''));
  if (!m) return 0;
  const t = new Date();
  const today0 = new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime();
  const d = Math.floor((today0 - new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime()) / 86400000);
  return d > 0 ? d : 0;
}

Page({
  data: {
    // 光斑跟手机倾斜（L7），由 app.js 的 Page 包装统一喂
    gx: 0, gy: 0,

    showSpec: false,     // 计价口径默认收起：原来卡底两段共 90 余字灰字
    loading: true,
    error: '',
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
    hasStock: false
  },

  toggleSpec() { this.setData({ showSpec: !this.data.showSpec }); },

  onShow() {
    if (!mayQuote()) { this.setData({ loading: false, error: '出库定价与盈亏只给业务经理和领导看' }); return; }
    this.load(); AI.daily().then(d => { this._aiDaily = d; this.aiPick(); });
  },
  // 选中规格对应的参考报价区间；没有就不显示
  aiPick() {
    const d = this._aiDaily;
    const specDb = this.data.si > 0 ? SPEC_NAMES[this.data.si - 1] : '';
    const a = d && d.advices && specDb ? d.advices.find(x => x.spec === normSpec(specDb)) : null;
    this.setData({ aiAdv: a && a.low > 0 ? { even: AI.money(a.even), range: AI.money(a.low) + '–' + AI.money(a.high),
      why: (a.flags || []).join('；') || (a.recentN ? '参考近 ' + a.recentN + ' 笔同规格成交' : '按保本价和挂牌走势测算'), gen: d.genText, stale: d.stale } : null });
  },
  onPullDownRefresh() { dropCache(); this.load().then(function () { wx.stopPullDownRefresh(); }); },

  load() {
    this.setData({ loading: true, error: '' });
    const that = this;
    return Promise.all([
      call('qOrders', {}).then(function (l) { return l || []; }),
      call('qPrices').then(function (d) { return expandPrices(d || []); })
    ]).then(function (r) {
      const orders = r[0], prices = r[1];
      that._prices = prices;
      that._stock = that.buildStock(orders, prices);
      let asOf = '';
      (prices || []).forEach(function (p) {
        const x = String(p.date || ''); if (x > asOf) asOf = x;
      });
      that.setData({ loading: false, asOf: asOf, hasStock: that._stock.length > 0 }, function () { that.calc(); });
    }).catch(function (err) {
      // 不能吞成空数据：取价失败会让成本按 0 算，这一页就会告诉你「怎么卖都赚」
      that.setData({
        loading: false, one: null, cost: null, rows: [], batches: [], hasStock: false,
        error: '数据没加载出来：' + ((err && (err.message || err.errMsg)) || err) + '。下拉重试。'
      });
    });
  },

  // FIFO 扣出每个规格的在库批次，再合成 在库吨 / 加权均价 / 剩余量加权库龄
  buildStock(orders, prices) {
    const live = (orders || []).filter(function (o) { return o.voided !== true; });
    const map = {};
    live.forEach(function (o) {
      const mode = o.mode;
      if (mode !== 'in' && mode !== 'out') return;   // 直发不进库
      (o.items || []).forEach(function (it) {
        const w = Number(it.weight || 0);
        if (!w) return;   // 2026-09-24 定价技术修正（Y20）：负吨订正笔要算进来（同取价正本 fifoRemain），只跳过 0
        const k = normSpec(it.spec);
        if (!map[k]) map[k] = { spec: k, ins: [], outW: 0 };
        if (mode === 'in') {
          const lc = lineCost(it, o.date, prices);
          map[k].ins.push({
            date: String(o.date || ''), weight: w, unitP: Number(lc.price || 0),
            code: String(o.code || o.ticketNo || '')
          });
        } else {
          map[k].outW += w;
        }
      });
    });
    const out = [];
    Object.keys(map).forEach(function (k) {
      const g = map[k];
      g.ins.sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
      let left = g.outW, bal = 0, ageW = 0, priced = 0, pricedW = 0;
      const batches = [];
      g.ins.forEach(function (b) {
        const take = Math.min(left, b.weight);
        left -= take;
        const remain = b.weight - take;
        if (remain > 0.0005) {
          bal += remain;
          ageW += remain * daysBetween(b.date);
          if (b.unitP > 0) { priced += remain * b.unitP; pricedW += remain; }
          batches.push({ date: b.date, code: b.code, remain: remain, unitP: b.unitP });
        }
      });
      if (bal <= 0.0005) return;
      out.push({
        spec: k, bal: bal, batches: batches,
        age: bal > 0 ? (ageW / bal) : 0,
        // 加权均价只按「取得到价的那部分」算；取不到价的部分单独记着报出来，
        // 不能默默按 0 计入——那会让成本虚低、这一页告诉你怎么卖都赚
        avg: pricedW > 0 ? (priced / pricedW) : 0,
        noPriceW: bal - pricedW
      });
    });
    return out;
  },

  onPrice(e) { this.setData({ price: e.detail.value }, this.calc.bind(this)); },
  onTons(e) { this.setData({ tons: e.detail.value, tonsAuto: false }, this.calc.bind(this)); },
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
    const k = normSpec(specDb);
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
      this.setData({ one: null, cost: null, batches: [], rows: [], lossN: 0 });
      return;
    }

    // ——— 这一单 ———
    const specDb = d.si > 0 ? SPEC_NAMES[d.si - 1] : '';
    const s = specDb ? this._pick(specDb) : null;
    let one = null, cost = null, batches = [];
    if (s && s.avg > 0) {
      const fund = HOLD * s.age;
      const even = s.avg + fund;
      const unit = net - even;
      const tons = Math.max(0, Number(d.tons) || 0);
      const total = unit * tons;
      one = {
        total: sign(total) + money(Math.abs(total)),
        neg: unit < 0,
        unit: sign(unit) + money2(Math.abs(unit)),
        tons: fx(tons),
        even: money2(even),
        net: money2(net),
        price: money(price),
        deliver: d.deliver,
        fr: (fr >= 0 ? '+' : '−') + Math.abs(fr),
        rate: net > 0 ? (sign(unit) + Math.abs(unit / net * 100).toFixed(1) + '%') : '—'
      };
      cost = {
        avg: money2(s.avg),
        nb: s.batches.length,
        span: s.batches.length
          ? (String(s.batches[0].date).slice(5) + ' / ' + String(s.batches[s.batches.length - 1].date).slice(5))
          : '',
        age: Math.round(s.age),
        fund: '+' + money2(fund),
        even: money2(even),
        noPrice: s.noPriceW > 0.0005 ? fx(s.noPriceW) : ''
      };
      // 逐批：同一规格不同批，进价和库龄都不一样，保本价各算各的
      batches = s.batches.map(function (b) {
        const bage = daysBetween(b.date);
        const bev = b.unitP > 0 ? (b.unitP + HOLD * bage) : 0;
        const bu = bev > 0 ? (net - bev) : 0;
        const bt = bu * b.remain;
        return {
          date: String(b.date || '').slice(5),
          code: b.code || '',
          remain: fx(b.remain),
          age: bage,
          even: bev > 0 ? money(bev) : '',
          has: bev > 0,
          unit: bev > 0 ? (sign(bu) + money(Math.abs(bu))) : '',
          neg: bu < 0,
          total: bev > 0 ? (sign(bt) + money(Math.abs(bt))) : ''
        };
      });
    }

    // ——— 同一个价放到别的规格：客户常常一个价问好几档 ———
    const rows = stock.map(function (x) {
      const fund = HOLD * x.age;
      const even = x.avg > 0 ? (x.avg + fund) : 0;
      const has = even > 0;
      const unit = has ? (net - even) : 0;
      const total = unit * x.bal;
      return {
        spec: x.spec, name: specShort(x.spec),
        nb: x.batches.length,
        bal: fx(x.bal),
        age: Math.round(x.age),
        even: has ? money(even) : '—',
        has: has,
        unit: has ? (sign(unit) + money(Math.abs(unit))) : '—',
        unitNum: unit,
        neg: unit < 0,
        total: has ? (sign(total) + money(Math.abs(total))) : '',
        cur: !!(specDb && x.spec === normSpec(specDb))
      };
    });
    // 亏的排最前，亏得多的更前——要先看见问题
    rows.sort(function (a, b) {
      if (a.has !== b.has) return a.has ? -1 : 1;
      return a.unitNum - b.unitNum;
    });

    this.setData({
      one: one, cost: cost, batches: batches, rows: rows,
      lossN: rows.filter(function (r) { return r.has && r.unitNum < 0; }).length
    });
  }
});
