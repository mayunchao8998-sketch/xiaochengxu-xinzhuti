// 库存：按 库房 → 规格 看结存，已核实与待核实分开算，点规格看批次
// 结存一律从单据现算，不存单独的库存表——存了就会和流水对不上
const { call, dropCache, alert } = require('../../utils/api.js');
const { submitFlow } = require('../../utils/submitFlow.js');   // 2026-09-24 C2 F11：写动作走三态（提交编号、连点、结果未明、提交时）
const { go } = require('../../utils/go.js');   // 跳转兜底：失败不许静默（全项目一份）
const { okSize } = require('../../utils/filesize.js');   // 选文件后、上传前的大小闸
const modal = require('../../utils/api.js').modal || (o => wx.showModal(o));   // 走查 E7（桩里没有 modal 时退回系统弹窗）
const live = require('../../utils/live.js');
const { getRole, isPurchase, isKeeper } = require('../../utils/role.js');
const { fetchMe } = require('../../utils/user.js');
const { expandPrices, priceOf: sharedPriceOf, stockRemain, lineCost, fundUsed, r2 } = require('../../utils/price.js');   // 2026-09-24 定价技术修正 29（Y03）：金额到分用正本 r2
const { FUND_LIMIT, FUND_WARN } = require('../../utils/config.js');

// 规格归一只认 specs.js 正本（含剥 mm 尾巴），与 price.js/stockRemain 同一实现——
// 归堆键必须和占用计算完全一致，否则带杂质的规格会各算各的。
const { normSpec } = require('../../utils/specs.js');
const { exportStockImage } = require('../../utils/stockcard.js');

// 从 Φ14×9000 / Φ6（盘螺）里取直径，用来排序和匹配指导价
function diaOf(spec) {
  const m = String(spec || '').match(/(\d+(?:\.\d+)?)/);
  return m ? Number(m[1]) : 0;
}

// Φ6 既可能是盘螺也可能是高线，用"是不是卷材"这个布尔量分不开，会取到另一种的价。
// 必须按品类三选一匹配。
function catOf(spec) {
  const s = String(spec || '');
  if (s.indexOf('盘螺') >= 0) return '盘螺';
  // 「线材」是高线在发票/报价单上的常见写法，三份 catOf 必须都认，否则同一批货
  // 在两侧被归成两个品类、取两个价
  if (s.indexOf('高线') >= 0 || s.indexOf('线材') >= 0) return '高线';
  return '螺纹钢';
}

function fx(n, d) {
  return Number(n || 0).toFixed(d === undefined ? 3 : d);
}

function money(n) {
  const v = Math.round(Number(n || 0));
  return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

// 资金占用红线，公司《运营设想》第四条。统一取 config.js 的 FUND_LIMIT，
// 别再各页写死——写死会和看板(用 FUND_LIMIT)分叉，同一条红线两页显示不一样。
const CAP_LIMIT = FUND_LIMIT;
const CAP_WARN = FUND_WARN;

function daysBetween(ymd) {
  if (!ymd) return 0;
  const p = String(ymd).split('-');
  if (p.length !== 3) return 0;
  const t = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2])).getTime();
  return Math.max(0, Math.floor((Date.now() - t) / 86400000));
}

// 库房称呼归一：旧数据写的是老名字，一律显示为「闻喜承岳库」
const WH_ALIAS = { '闻喜一库': '闻喜承岳库' };   // WORD-OK 归一表的键必须是旧写法，库里老单据存的就是它
function whName(w) { return WH_ALIAS[w] || w; }

Page({
  data: {
    // 对清单批量查弹层（2026-09-20 弹层化）：九个状态，逻辑搬自 pages/lookup（整页保留备回退）
    lkOpen: false, lkDone: false, lkBusy: false, lkError: '', lkAiTip: '',
    lkFileName: '', lkTotal: 0, lkHit: 0, lkRows: [],
    // 光斑跟手机倾斜（L7），由 app.js 的 Page 包装统一喂
    gx: 0, gy: 0,

    loading: true,
    error: '',
    filtered: false,   // 是否处于搜索筛选态（首帧未筛选，声明出来免得首帧 undefined）
    // 总览
    total: { weight: '0.000', okWeight: '0.000', pendWeight: '0.000', amount: '0', noPrice: 0 },
    cap: { limit: '0', used: '0', left: '0', pct: '0.0%', state: '', warn: false, over: false },
    houses: [],          // [{name, weight, amount, specs:[...], open}]
    kinds: 0,            // 在库规格数，合计卡副信息用
    kw: '',              // 库存搜索词
    showZero: false,
    // 批次弹层
    batchOpen: false,
    batchTitle: '',
    batchSpec: '',
    // 领导不参与结算录入（role.js 里写死的岗位定义），批次弹层的「人工结算」对他不出现。
    // 而且领导一旦录错，撤销还得走审批，等于给自己挖坑。
    canSettle: false, canVerify: false,
    batches: [],
    salePrice: '',       // 出库测算售价
    recCode: '',         // 推荐出库的批次号
    recLoss: false,      // 推荐批是否亏损（全亏时=亏损最小）
    ageWarnDays: 30      // 《运营设想》的止损天数待公司核定，先按 30 天提示
  },

  // T3 提交成功：把系统那个灰底小方块换成本页玻璃上描出来的对勾。
  // 组件没挂上（旧版基础库、或页面还没渲染完）就退回 toast，不能因为动效丢了反馈。
  okSign(text) {
    const c = this.selectComponent('#ok');
    if (c) c.play(text); else wx.showToast({ title: text, icon: 'success' });
  },

  // 一键导出现货图：画一张能直接发微信的清单。
  // 用户 2026-08-31 定：导出的、对外的、图片这一类**一律不带价**，所以只有规格和吨数。
  // 多库房同规格要先合并——发出去的是"我们有多少货"，不是"哪个库有多少"。
  exportCard() {
    // 多库房同规格先合并——发出去的是「我们有多少货」，不是「哪个库有多少」。
    // 画图那半在 utils/stockcard.js，跟看板「规格结存」那个入口共用同一份。
    const bag = {};
    (this.data.houses || []).forEach(function (h) {
      (h.specs || []).forEach(function (sp) {
        const w = Number(sp.balNum || 0);
        if (!(w > 0.0005)) return;
        const k = normSpec(sp.spec);
        bag[k] = (bag[k] || 0) + w;
      });
    });
    exportStockImage(this, Object.keys(bag).map(function (k) {
      return { spec: k, weight: bag[k] };
    }), 'stockCv');
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) this.getTabBar().refresh();
    const r = getRole();
    // 弹层里的批次是上一次 load 的快照。从详情页作废一张单再返回，
    // load() 已经把这批剔掉了，弹层却还开着、还能对它点「人工结算」。关掉重来。
    // canSettle 管「人工结算」（采购侧，归物采）；canVerify 管「上传凭证核实」（实物侧，归库管）。
    // 核实那个按钮原来压根没判岗——物采点了会先把照片 uploadFile 传上云存储，
    // 再被服务端拒「只有库管可以核实到货」，图白占空间（2026-08-30 巡检抓到）。
    this.setData({ canSettle: isPurchase(r), canVerify: isKeeper(r), batchOpen: false, batches: [] });
    this.load();
    // 实时库存（2026-09-05）：单据一变自动重取
    live.stop(this._live);
    this._live = live.start(() => this.load());
  },

  onPullDownRefresh() {
    dropCache();
    this.load().then(() => wx.stopPullDownRefresh());
  },

  onHide() { live.stop(this._live); this._live = null; },
  onUnload() { live.stop(this._live); this._live = null; },

  load() {
    this.setData({ loading: true, error: '' });
    // 先拿单据，再只取这些发货日当天的报价。
    // 不能一将 limit 取最近 N 条——报价天天存，一期十几条，
    // 取不全会让早期入库的货悄悄变成 0 金额，还不报错。
    // 一次取齐：单据、指导价、预付额度配置（2026-08-30 查卡顿时改的）。
    // 原来是三次云函数往返（qOrders → getConfig 并发，再串一次 qPrices），
    // 一次往返热实例两三百毫秒、冷启动一到三秒。qBoot 顺带多带一份看板聚合，
    // 这一页用不上，但省两次往返划算得多。
    // 预付额度取不到退回 config.js 默认，不吞成 0——否则剩余额度虚高、红线误报。
    return call('qBoot', { start: '', end: '' })
      .then(boot => {
        const orders = (boot && boot.orders) || [];
        const cfg = (boot && boot.config) || {};
        this._capLimit = (cfg && Number(cfg.fundLimit) > 0) ? Number(cfg.fundLimit) : CAP_LIMIT;
        const prices = expandPrices((boot && boot.prices) || [])
          .sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
        this.build(orders, prices);
        // 2026-09-23 待办 4.9（L6）：仓库实际占用 = 公司在库 + 客户存货（货在库里，货权是客户的）；取不到就不显示这一行
        call('qCustHeld').then(h => {
          const cw = Number((h && h.weight) || 0);
          this.setData({ custHeldW: cw > 0.0005 ? cw.toFixed(3) : '', occW: cw > 0.0005 ? (Number(String((this.data.total || {}).weight || '0').replace(/,/g, '')) + cw).toFixed(3) : '' });
        }).catch(() => this.setData({ custHeldW: '', occW: '' }));
        this.setData({ loading: false });
      })
      .catch(err => {
        console.error(err);
        this.setData({ loading: false, error: String((err && err.message) || err) });
      });
  },

  // 全部非作废单据，走云函数（服务端认人后才给，前端不直连数据库）
  fetchOrders() {
    return call('qOrders', {}).then(list => list || []);
  },

  // 指导价：全部报价期都取回来（不按发货日过滤）。
  // 「就近沿用」要能回看到更早的期；只取发货日当天的报价，会漏掉"变价日无发货"的那一期，
  // 导致货在、价却带不出来（待定价）。报价一天最多一条、量小，全量取最稳。
  fetchPrices(orders) {
    // 不能 .catch(() => [])：空价目表会让每一批的进价都算成 0，页面写出
    // 「库存占用 ¥0 / 剩余额度 ¥480 万 / 额度充足」，而实际可能已经压了四百多万。
    // 库管照着这个数继续向建龙下单，公司那条 480 万红线就白设了。让失败往上抛。
    return call('qPrices')
      .then(docs => expandPrices(docs || []).sort(
        (a, b) => String(b.date).localeCompare(String(a.date))));
  },

  // 取价：不再自己抄一份，直接用 utils/price.js 那一份。
  // 抄出来的副本已经和正本分叉过一次——正本加了「生效日期落在周末的报价一律不认」，
  // 副本没加，于是库存货值和看板/报表长期差一截，而且不报错。
  // 同一条业务规则只允许有一处实现。
  priceOf(prices, spec, date) {
    return sharedPriceOf(prices, spec, date);
  },

  build(orders, prices) {
    // 1) 把单据摊成明细行
    const lines = [];
    orders.forEach(o => {
      // 老单据落库时写的是旧称呼，2026-08-31 改称「闻喜承岳库」。
      // 不刷库——读到旧写法就地换个说法，否则同一页会新老两种称呼并排。
      const wh = whName(String(o.warehouse || '').trim()) || '未指定库房';
      (o.items || []).forEach((it, idx) => {
        const w = Number(it.weight || 0);
        if (!w) return;   // 2026-09-24 定价技术修正（Y20）：负吨订正笔要算进来（同取价正本 fifoRemain），只跳过 0
        lines.push({
          orderId: o._id,
          code: o.code || '',
          ticketNo: o.ticketNo || '',
          mode: o.mode,
          warehouse: wh,
          date: o.date || '',
          spec: normSpec(it.spec),
          pieces: Number(it.pieces || 0),
          weight: w,
              // 结算回填过的用实际成本；没回填的按出厂日期当期报价暂估
          settled: it.settled === true,
          // 已结算行用「含税金额÷重量」= 含税单价，和看板 lineCost(取 costAmount) 口径一致，
          // 否则库存页(不含税)和看板(含税)算出的库存占用会差一个税率
          // 已结算行的单价只准走 lineCost（单价/金额互兜底）。这里以前自己算 金额÷吨，
          // 结算单只有单价列没有金额列时这批显示「未计价」，而同页占用金额又把它算进去了
          costPrice: it.settled === true
            ? lineCost(it, o.date, prices).price
            : this.priceOf(prices, normSpec(it.spec), o.date),
          verified: o.verified === true,
          idx: idx
        });
      });
    });

    // 2) 按规格归堆——注意：不能再带库房维度。
    // 库房字段只有「发货表一键入库」会写（闻喜承岳库），出入库页、出库清单导入、结算补录
    // 写的都是空串（落到「未指定库房」）。带库房归堆的后果是：入库进了闻喜承岳库，出库进了
    // 未指定库房，先进先出永远扣不掉——结存等于入库总量，还会凭空冒出一条「超卖」。
    // 看板 qStock 和台账 qLedger 都是按规格全局算的，这里必须同口径，否则三个页三个数。
    // 库房只保留成展示维度：这一档货挂在它最新一批在库入库单的库房下。
    const map = {};
    lines.forEach(L => {
      const k = L.spec;
      if (!map[k]) map[k] = { spec: L.spec, ins: [], outWeight: 0 };
      if (L.mode === 'in') map[k].ins.push(L);
      else if (L.mode === 'out') map[k].outWeight += L.weight;
      // 直发不进库，不影响结存
    });

    // 在库占用统一口径（2026-08-28 起加权平均）：与看板/台账/盈亏共用 stockRemain，四处一个数。
    const rem = stockRemain(orders, prices);
    let tW = 0, tOk = 0, tPend = 0, tAmt = 0, noPrice = 0;
    let tEstBatch = 0;      // 还没结算、按指导价暂估的批次数
    const houseMap = {};

    Object.keys(map).forEach(k => {
      const g = map[k];
      // 3) 批次视角：出库从最老的批次上扣。这一段只服务批次弹层与「出库测算」——
      //    先清老货、算 0.45 元/吨/天库龄成本，是发货建议，不是记账口径。
      //    在库占用金额一律取上面的 stockRemain（加权平均），别拿这里的批次余量去乘价。
      g.ins.sort((a, b) => String(a.date).localeCompare(String(b.date)));
      let left = g.outWeight;
      const batches = [];
      g.ins.forEach(b => {
        const take = Math.min(left, b.weight);
        left -= take;
        const remain = Number((b.weight - take).toFixed(3));
        batches.push(Object.assign({}, b, { remain: remain }));
      });

      // 出多于入 = 超卖：FIFO 扣完所有批次后仍有未抵扣的出库量，这部分是账实不符，必须显式标出，
      // 不能像结存 0 一样静默带过（看板已用负结存标红，库存批次页这里也要看得见）。
      const over = Number(Math.max(0, left).toFixed(3));
      const bal = Number(batches.reduce((s, b) => s + b.remain, 0).toFixed(3));
      if (bal <= 0.0005 && g.outWeight <= 0 && !g.ins.length) return;

      const okW = Number(batches.filter(b => b.verified)
        .reduce((s, b) => s + b.remain, 0).toFixed(3));
      const pendW = Number((bal - okW).toFixed(3));

      // 占用口径：全系统统一「结存 × 该规格加权进价」（stockRemain）。
      // 看板/库存/台账/盈亏四处同一函数、一个数。
      // （批次弹层里每批显示各自到货进价，是到货明细，跟占用口径是两回事）
      const inW = g.ins.reduce((s, b) => s + b.weight, 0);
      // 占用：结存 × 加权进价；均价＝成本÷取到价的在库吨。与看板/台账/盈亏同一函数(stockRemain)。
      // 曾短暂改用 FIFO 批次成本，但出库成本一直是加权均价结转，两个口径拼在一起
      // 会让「采购 − 出库成本 = 在库货值」对不平、涨价期虚高占用，已于 2026-08-28 改回。
      const rr = rem[k] || { cost: 0, pricedW: 0, weight: 0 };
      const avg = rr.pricedW > 0 ? rr.cost / rr.pricedW : 0;
      const amt = r2(rr.cost);
      // 只数「在库那部分有没有缺价」。g.ins 是这个规格建库至今的全部入库行，
      // 早就卖光的批次也算进来的话，这句红字警告永远归不了零，久了就被当噪音，
      // 真出现在库缺价时反而没人看。首页那句话说的是「占用金额存在低估」，
      // 说的就是在库的那部分。
      const unpriced = (Number(rr.weight || 0) > Number(rr.pricedW || 0) + 0.0005)
        ? g.ins.filter(b => !(b.costPrice > 0)).length : 0;
      noPrice += unpriced;
      // 只要还有一行没结算，这一档的均价就是暂估的，账上必须看得出来
      const estCount = g.ins.filter(b => !b.settled).length;

      // 件数按结存比例估——单件理重同规格一致，比例换算不会失真
      const inP = g.ins.reduce((s, b) => s + b.pieces, 0);
      const pieces = inW > 0 ? Math.round(inP * bal / inW) : 0;

      // 头部「在库合计」必须和看板同口径 —— 看板是 入库−出库、含负数。
      // 这里 bal 被 FIFO 夹在 0 以上，超卖的那部分（over）只在规格行上标红，
      // 合计里凭空消失了：入 100 出 130 + 另一规格 50，库存页会写 50 吨、看板写 20 吨。
      const real = bal - over;   // 真实结存（含超卖负数），与看板/台账/报表同口径
      tW += real; tOk += okW; tPend += pendW; tAmt += amt;
      tEstBatch += estCount;

      // 展示归属：先进先出已经按规格全局算完了，库房只剩展示意义。
      // 挂在「剩余量最大的那批」的库房下（比挂最新那批稳），跨库房时在规格行上标出来。
      const alive = batches.filter(b => b.remain > 0.0005);
      const byWh = {};
      alive.forEach(b => { const k = b.warehouse || '未指定库房'; byWh[k] = (byWh[k] || 0) + b.remain; });
      const whKeys = Object.keys(byWh).sort((a, b) => byWh[b] - byWh[a]);
      const whName = whKeys[0]
                  || (g.ins.length ? (g.ins[g.ins.length - 1].warehouse || '未指定库房') : '未指定库房');
      const crossWh = whKeys.length > 1 ? whKeys.length : 0;
      if (!houseMap[whName]) {
        houseMap[whName] = { name: whName, w: 0, amt: 0, specs: [] };
      }
      const H = houseMap[whName];
      H.w += real;      // 和头部「在库合计」同一个口径，否则同一屏两个数
      H.amt += amt;
      H.specs.push({
        spec: g.spec,
        crossWh: crossWh,
        dia: diaOf(g.spec),
        cat: catOf(g.spec),
        bal: fx(bal),
        balNum: bal,        // FIFO 夹过零的余量：用于「这一行有没有货」的判断和荐批
        realNum: real,      // 真实结存（含超卖负数）：一切「合计」都必须用这个
        over: fx(over),
        isOver: over > 0.0005,
        okW: fx(okW),
        pendW: fx(pendW),
        hasPend: pendW > 0.0005,
        pieces: pieces,
        avg: avg > 0 ? money(avg) : '',
        est: estCount > 0,
        estCount: estCount,
        amt: money(amt),
        unpriced: unpriced,
        batches: batches.filter(b => b.remain > 0.0005).map(b => ({
          code: b.code,
          ticketNo: b.ticketNo,
          bkey: (b.orderId || '') + '_' + b.idx,   // 唯一键：单号可能为空或同号多行，用 orderId+行号做 wx:key
          date: b.date,
          age: daysBetween(b.date),
          orig: fx(b.weight),
          remain: fx(b.remain),
          verified: b.verified,
          orderId: b.orderId,
          idx: b.idx,
          settled: b.settled,
          price: b.costPrice > 0 ? money(b.costPrice) : '',
          unitP: Number(b.costPrice || 0),          // 数值单价，供出库毛利测算
          ageNum: daysBetween(b.date),              // 数值库龄，供资金成本测算
          // 在库成本 = 剩余吨 × 单价；原值 = 原始吨 × 单价（已结算=实际，未结算=暂估）
          costRemain: b.costPrice > 0 ? money(b.remain * b.costPrice) : '',
          costOrig: b.costPrice > 0 ? money(b.weight * b.costPrice) : ''
        }))
      });
    });

    const houses = Object.keys(houseMap).sort().map(n => {
      const H = houseMap[n];
      // 螺纹钢在前，盘螺、高线在后；同类按直径从小到大
      const ord = { '螺纹钢': 0, '盘螺': 1, '高线': 2 };
      H.specs.sort((a, b) => (ord[a.cat] - ord[b.cat]) || (a.dia - b.dia));
      return {
        name: H.name,
        weight: fx(H.w),
        amount: money(H.amt),
        specs: H.specs,
        nonZero: H.specs.filter(s => s.balNum > 0.0005 || s.isOver).length,   // 超卖行也算「有内容」，别又显示暂无在库
        open: true
      };
    });

    // 应收账款：已发未回款(与看板同口径——mode==='out'、未回款；对内保供也算，**不按 channel 过滤**)。
    // 2026-08-28 起**应收不再计入额度**：卖货收的钱回我们自己账上，不打给厂里、不回补预付额度。
    // 这里只统计出来做展示，两页数必须一致。
    let recv = 0, directOcc = 0;
    orders.forEach(o => {
      // 应收 = 出库(out)未回款销售额，对内保供 + 对外都算(不按 channel 过滤)，绝不含直发。
      // 与看板 qStock 的 sale 聚合同口径：避免两页占用对不上，也避免 external 直发被 recv+directOcc 双算。
      if (o.mode === 'out' && o.payStatus !== 'paid') {
        recv += Number(o.totalSale || 0);
      }
      // 直发未回款：单独统计只为展示。直发的采购额已经计进下面的「已用」——
      // 直发也是从厂里提的货，照样扣预付额度，跟回款状态无关、卖掉也不还。
      if (o.mode === 'direct' && o.payStatus !== 'paid') {
        (o.items || []).forEach(it => { directOcc += lineCost(it, o.date, prices).amount; });
      }
    });

    // 预付额度（2026-08-28 用户定，硬口径）：480 万是预付给建龙的货款，不是银行给的信用额度。
    //   已用 = 从建龙提的全部货的采购额（入库 + 直发，作废单已在上游剔除）
    //   —— 提货就扣，货卖掉也不还；补额度只有再往厂里打钱一条路。
    // 与看板 stock 页同一算法、同一取价函数(lineCost)，两页必须是一个数。
    const used = fundUsed(orders, prices);   // 全系统唯一一份口径，见 utils/price.js

    // 预付额度红线：可用 = 已预付 － 已用（累计提货采购额）。存货占用和应收都不参与。
    // 已预付取云端配置（this._capLimit，load 时拉的），领导改了这里立刻跟着变。
    const CAP = this._capLimit || CAP_LIMIT;
    const occupied = used;
    const left = CAP - occupied;
    const pct = CAP > 0 ? occupied / CAP : 0;
    const over = occupied > CAP;
    const warn = !over && pct >= CAP_WARN;

    // 在库规格数：合计卡副信息用（原来那一栏是「已核实/待核实」，核实流程从未启用，换成规格数更有用）
    let kinds = 0;
    houses.forEach(function (h) {
      (h.specs || []).forEach(function (sp) { if (Number(sp.balNum) > 0.0005) kinds++; });
    });

    const totalAll = {
      weight: fx(tW), okWeight: fx(tOk), pendWeight: fx(tPend),
      amount: money(tAmt), noPrice: noPrice, estBatch: tEstBatch
    };
    this.fullTotal = totalAll;
    this.setData({
      houses: houses,
      kinds: kinds,
      total: totalAll,
      cap: {
        limit: money(CAP),
        used: money(occupied),
        stock: money(tAmt),
        recv: money(recv),
        hasRecv: recv > 0.005,
        direct: money(directOcc),
        hasDirect: directOcc > 0.005,
        left: money(Math.max(0, left)),
        pct: (pct * 100).toFixed(1) + '%',
        // 走查 C9/C10：页面显示用的万元（3 位）、百分比取整；超额时可用额度显示负数
        leftWan: (left < 0 ? '−' : '') + (Math.abs(left) / 10000).toFixed(3),
        limitWan: (CAP / 10000).toFixed(3), usedWan: (occupied / 10000).toFixed(3),
        pctText: Math.round(pct * 100) + '%', leftNeg: left < 0,
        barPct: Math.min(100, Math.round(pct * 100)),
        state: over ? '已超额度，立即停采并处置库存'
          : (warn ? '接近红线，暂停新增采购' : '额度充足'),
        warn: warn, over: over
      }
    });
    // 全量留底，供搜索过滤；有搜索词则重新套用
    this.fullHouses = houses;
    if ((this.data.kw || '').trim()) this.applyFilter();
  },

  // 搜规格：按规格串（去掉 Φ/×/空格）模糊匹配，命中的库房自动展开，无命中的库房隐藏
  onSearch(e) {
    this.setData({ kw: e.detail.value });
    this.applyFilter();
  },
  clearKw() {
    this.setData({ kw: '' });
    this.applyFilter();
  },
  applyFilter() {
    const kw = (this.data.kw || '').trim();
    const full = this.fullHouses || this.data.houses || [];
    // 头部 hero 也得跟着筛选走。原来只重算了库房行：搜「14」时下面只列一行 45 吨，
    // 上面还写着全库 320 吨，上下两个数对不上。
    if (!kw) { this.setData({ houses: full, total: this.fullTotal || this.data.total, filtered: false }); return; }
    const q = kw.replace(/[Φφ\s×xX*]/g, '').toLowerCase();
    const view = [];
    full.forEach(h => {
      const specs = (h.specs || []).filter(sp =>
        String(sp.spec || '').replace(/[Φφ\s×xX*]/g, '').toLowerCase().indexOf(q) >= 0
      );
      if (!specs.length) return;
      // 头部的吨数/金额必须跟着筛选结果重算，否则搜「14」时下面只列一行、
      // 上面还显示全库房 120 吨，对不上。nonZero 同理，不然会出现空白库房块。
      const w = specs.reduce((s, sp) => s + Number(sp.realNum !== undefined ? sp.realNum : sp.balNum || 0), 0);
      const amt = specs.reduce((s, sp) => s + (Number(String(sp.amt).replace(/,/g, '')) || 0), 0);
      view.push(Object.assign({}, h, {
        specs: specs, open: true,
        weight: fx(w), amount: money(amt),
        nonZero: specs.filter(sp => Number(sp.balNum || 0) > 0.0005 || sp.isOver).length
      }));
    });
    const ft = this.fullTotal || this.data.total || {};
    // 搜索态下这两个计数也要跟着筛：标题写「筛选结果合计 45 吨」，
    // 底下却挂着全库的「37 批缺少指导价」，那 37 批里可能一批都不是搜出来的这档货。
    const fNoPrice = view.reduce((a, h) => a + (h.specs || []).reduce((t, sp) => t + Number(sp.unpriced || 0), 0), 0);
    const fEst = view.reduce((a, h) => a + (h.specs || []).reduce((t, sp) => t + Number(sp.estCount || 0), 0), 0);
    const fw = view.reduce((s, h) => s + (h.specs || []).reduce((t, sp) => t + Number(sp.realNum !== undefined ? sp.realNum : sp.balNum || 0), 0), 0);
    const fa = view.reduce((s, h) => s + (h.specs || []).reduce((t, sp) => t + (Number(String(sp.amt).replace(/,/g, '')) || 0), 0), 0);
    this.setData({
      houses: view, filtered: true,
      total: Object.assign({}, ft, {
        weight: fx(fw), amount: money(fa), okWeight: '', pendWeight: '',
        noPrice: fNoPrice, estBatch: fEst
      })
    });
  },

  toggleHouse(e) {
    const i = e.currentTarget.dataset.i;
    const h = (this.data.houses || [])[i];
    if (!h) return;   // x_tapfuzz：下标越界防御
    this.setData({ ['houses[' + i + '].open']: !h.open });
  },

  // ── 对清单批量查 · 弹层（2026-09-20）：原来跳 pages/lookup 整页，选个文件就为了看一眼有没有货。
  //    工具型动作一律弹层（SKILL.md §0.5 一）。逻辑整份从 pages/lookup/index.js 搬来、只加 lk 前缀，
  //    服务端调用（settle.lookupStock / AI specNorm）一个字不改。pages/lookup 整页保留不删，回退＝改回 goLookup。
  // 本页是二级页、不嵌 custom-tab-bar，没有页签条要藏（审核 2026-09-20：别硬加一个调不到的 _tabHide）
  openLookup() { this.setData({ lkOpen: true }); },
  closeLookup() {
    if (this.data.lkBusy) return;   // 解析中不给关
    this.setData({ lkOpen: false });
  },
  lkChooseFile() {
    wx.chooseMessageFile({
      count: 1, type: 'file', extension: ['xlsx', 'xls'],
      success: res => {
        const f = res.tempFiles[0];
        if (!okSize(f, '查价表')) return;   // 大小闸（2026-09-20，utils/filesize.js 全项目一份）
        this.lkRun(f.path, f.name, false);
      },
      fail: () => {}
    });
  },
  lkChoosePic() {
    wx.chooseMedia({
      count: 1, mediaType: ['image'], sourceType: ['album', 'camera'], sizeType: ['original'],
      success: res => { const f = res.tempFiles[0]; this.lkRun(f.tempFilePath, '清单图片.png', true); },
      fail: () => {}
    });
  },
  lkRun(path, name, isImage) {
    this._lkFile = '';
    this.setData({ lkBusy: true, lkError: '', lkAiTip: '', lkDone: false,
                   lkFileName: String(name || '').replace(/\.[a-zA-Z0-9]+$/, '') });   // 显示不带扩展名
    wx.showLoading({ title: isImage ? '识别中' : '解析中', mask: true });
    const ext = (String(name).split('.').pop() || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    wx.cloud.uploadFile({
      cloudPath: 'lookup/' + Date.now() + '.' + (ext || (isImage ? 'png' : 'xlsx')),
      filePath: path
    })
    .then(r => { this._lkFile = r.fileID; return wx.cloud.callFunction({
      name: 'settle', data: { action: 'lookupStock', fileID: r.fileID, isImage: isImage } }); })
    .then(r => {
      wx.hideLoading();
      const d = (r && r.result) || {};
      if (!d.ok) {
        this.setData({ lkBusy: false, lkError: d.msg || '查库失败', lkAiTip: '' });
        if (!isImage && /认出钢筋规格/.test(d.msg || '')) this.lkAiSpecs(this._lkFile);
        return;
      }
      this.setData({ lkBusy: false, lkDone: true, lkRows: d.rows || [], lkTotal: d.total || 0, lkHit: d.hit || 0 });
    })
    .catch(err => {
      wx.hideLoading();
      console.error('查库失败', String((err && err.errMsg) || err));   // 走查 L22：原始错误只打日志
      this.setData({ lkBusy: false, lkError: '服务暂不可用，请稍后再试或联系管理员' });
    });
  },
  // 规则没认出规格：请 AI 读一遍清单，只给「看着像」的提示，不替人去查
  lkAiSpecs(fileID) {
    const AI = require('../../utils/ai.js');
    AI.on().then(on => on && AI.ask('specNorm', { fileID: fileID })).then(d => {
      if (!d || this._lkFile !== fileID || !this.data.lkError) return;
      const got = (d.items || []).filter(x => x.spec).map(x => x.spec);
      const uniq = got.filter((x, i) => got.indexOf(x) === i).slice(0, 6);
      if (!uniq.length) return;
      this.setData({ lkAiTip: 'AI 看着像：' + uniq.join('、') + (got.filter((x, i) => got.indexOf(x) === i).length > 6 ? ' 等' : '') + '。把清单的规格写成这种格式再查（' + AI.NOTE + '）' });
    });
  },
  lkReset() {
    this.setData({ lkAiTip: '', lkDone: false, lkRows: [], lkFileName: '', lkError: '', lkTotal: 0, lkHit: 0 });
  },

  toggleZero() {
    this.setData({ showZero: !this.data.showZero });
  },

  openBatch(e) {
    const { h, s } = e.currentTarget.dataset;
    const sp = this.data.houses[h].specs[s];
    if (!sp.batches.length) {
      wx.showToast({ title: '该规格暂无在库批次', icon: 'none' });
      return;
    }
    this.setData({
      batchOpen: true,
      batchTitle: this.data.houses[h].name + ' · ' + sp.spec,
      batchSpec: sp.spec,
      batches: sp.batches,
      salePrice: '',
      recCode: ''
    });
  },

  closeBatch() {
    this.setData({ batchOpen: false });
  },

  // 出库测算：输个售价，逐批算毛利=售价−入库单价−资金成本(0.45×库龄)。
  // 推荐口径「先清老货且不亏」：在不亏(毛利≥0)的批次里挑库龄最老的一批。
  // 注意别写成「挑毛利最高的」——那等于永远先出最便宜那批，跟先进先出正好相反，老货会一直压着。
  // 一批都不赚钱时退而求其次：挑亏得最少的，并在界面上标明是亏损。未含运费/出库加价。
  onSalePrice(e) {
    const sp = Number(e.detail.value) || 0;
    const HOLD = require('../../utils/price.js').HOLD_RATE;   // 2026-09-24 定价技术修正 7（Y11）：引正本常量
    const scored = [];
    const bs = this.data.batches.map(b => {
      if (sp > 0 && b.unitP > 0) {
        const fund = HOLD * (b.ageNum || 0);
        const trueCost = b.unitP + fund;
        const m = sp - trueCost;
        // 用 bkey（单据 id + 行号）而不是单号：单号和磅单号都可能为空，
        // 两个都空时原来的 if (bestKey) 为假，推荐会整个失效、一声不吭。
        scored.push({ key: b.bkey, m: m, age: Number(b.ageNum || 0) });
        return Object.assign({}, b, {
          hasM: true, margin: m.toFixed(0).replace(/^-/, '−'), marginNeg: m < 0,   // 走查 W5：负号用 U+2212
          fund: fund.toFixed(0), trueCost: trueCost.toFixed(0)
        });
      }
      return Object.assign({}, b, { hasM: false, margin: '', marginNeg: false });
    }).map(b => Object.assign(b, { recommend: false }));

    let pick = null, loss = false;
    const okBatches = scored.filter(x => x.m >= 0);
    if (okBatches.length) {
      // 不亏的里面挑库龄最老的；库龄一样再挑赚得多的
      okBatches.sort((a, c) => (c.age - a.age) || (c.m - a.m));
      pick = okBatches[0];
    } else if (scored.length) {
      scored.sort((a, c) => c.m - a.m);        // 全亏：挑亏得最少的
      pick = scored[0]; loss = true;
    }
    if (pick) bs.forEach(b => { if (b.bkey === pick.key) b.recommend = true; });
    this.setData({
      salePrice: e.detail.value, batches: bs,
      recCode: pick ? pick.key : '', recLoss: loss
    });
  },

  noop() {},

  // 核实到货：必须上传实物凭证，凭证是这张单能算数的依据
  verify(e) {
    const id = e.currentTarget.dataset.id;
    const code = e.currentTarget.dataset.code;
    wx.chooseMedia({
      count: 1, mediaType: ['image'], sourceType: ['camera', 'album'], sizeType: ['compressed'],
      success: res => {
        const f = res.tempFiles[0];
        wx.showLoading({ title: '上传中', mask: true });
        wx.cloud.uploadFile({
          cloudPath: 'verify/' + id + '-' + Date.now() + '.jpg',
          filePath: f.tempFilePath
        })
        .then(r => submitFlow('verifyOrder', { id: id, photo: r.fileID }))
        .then(() => {
          wx.hideLoading();
          this.okSign('已核实');
          this.setData({ batchOpen: false });
          this.load();
        })
        .catch(err => { wx.hideLoading(); alert('核实失败', err); });
      },
      fail: () => {}
    });
  },

  // 人工结算：钢厂结算单还没来、价钱先谈定了的时候用。
  // 只输价——日期和数量是单据上现成的，改了就跟建龙的发货记录对不上
  manualSettle(e) {
    const d = e.currentTarget.dataset;
    modal({
      title: '人工结算 · ' + (d.code || ''),
      content: d.spec + ' · ' + d.orig + ' 吨\n请输入实际采购单价（元/吨）',
      editable: true,
      // 2026-09-23 占位字统一（§85-3）：本文件 placeholder 只写字段名，不写举例 / 样例值 / 必填选填 / 规则说明
      placeholderText: '单价',
      confirmText: '确认',
      success: m => {
        if (!m.confirm) return;
        const price = Number(String(m.content || '').trim());
        if (!(price > 0)) { wx.showToast({ title: '单价须大于 0', icon: 'none' }); return; }
        // 必须和服务端 actSettleItem 用同一个算法（那边是 r2(w*price)），
        // 原来这边 Math.round(x*100)/100，四十万次随机里有一万两千次差 0.01 元 ——
        // 弹框上写「确认后本行按实际价入账」，结果确认的数和入的数不是一个数。
        const amount = r2(Number(d.orig) * price);
        modal({
          title: '确认结算价',
          content: d.spec + '\n' + d.orig + ' 吨 × ' + price + ' = ' + amount + ' 元\n\n'
            + '确认后本行按实际价入账，不再使用指导价暂估。',
          confirmText: '确认入账',
          success: c => {
            if (!c.confirm) return;
            wx.showLoading({ title: '入账中', mask: true });
            // 带上规格和重量：idx 是页面 build 时算的下标，随快照停在屏幕上。
            // 期间若有改单审批落地重排了明细，只按下标写会把成本贴到另一个规格上。
            submitFlow('settleItem', { id: d.id, idx: Number(d.idx), price: price,
                                 spec: d.spec, weight: Number(d.orig) })
              .then(() => {
                wx.hideLoading();
                this.okSign('已结算');
                this.setData({ batchOpen: false });
                this.load();
              })
              .catch(err => { wx.hideLoading(); alert('结算失败', err); });
          }
        });
      }
    });
  },

  goDetail(e) {
    go('navigateTo', '/pages/detail/index?id=' + e.currentTarget.dataset.id + '&from=inventory', { what: '单据详情', hard: true });   // 2026-09-24 C13-2：进详情带 from=（地图 R4）
  }
});
