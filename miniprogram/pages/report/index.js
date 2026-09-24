// 经营周报 / 月报：不是把数罗列一遍，而是回答三件事——
//   做了多少（结果）、为什么是这个数（归因）、接下来要注意什么（风险）。
// 口径全部复用 utils/price.js 的 lineCost / priceOf，与看板、库存页、导出完全一致，
// 不另写一套算法——报表和看板对不上，比报表难看严重得多。
const { loadPriced, lineCost, normSpec, priceOf, diaOf, catOf, stockRemain, fundUsed } = require('../../utils/price.js');
const { specShort } = require('../../utils/specs.js');
const { today } = require('../../utils/fmt.js');
const { exportDocx } = require('../../utils/xls.js');
const { carsOfOrder } = require('../../utils/cars.js');
const { call } = require('../../utils/api.js');
const { FUND_LIMIT, FUND_WARN } = require('../../utils/config.js');
const AI = require('../../utils/ai.js');   // AI 研判 / 资金预警 / 异常巡检（每天 06:00 预生成，只读）

const DAY = 86400000;
const ymd = d => new Date(d).toISOString().slice(0, 10);
const shift = (s, n) => ymd(new Date(s + 'T00:00:00Z').getTime() + n * DAY);
const daysBetween = (a, b) =>
  Math.round((new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / DAY) + 1;
const t3 = n => Number(n || 0).toFixed(3);
// 汇总三格的吨数只留一位小数：一眼看趋势的地方，后两位是噪音。
// 精确到公斤的数在流水、台账、规格明细里一个不少。（2026-08-30 用户定）
const t1 = n => Number(n || 0).toFixed(1);
const w2 = n => (Number(n || 0) / 10000).toFixed(3);          // 元 → 万元，三位小数（马超 2026-09-09 定）
const p0 = n => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const pct = n => (Number(n) || 0).toFixed(1) + '%';
// ★ 2026-09-20：变化值前面加箭头。改这一个函数，六处变化值（进货/出库/直发/销售额/毛利率/
// 单位成本/单位售价，以及毛利归因三行）一起就有了 —— 逐处去改必然漏。
// **只加箭头、不加颜色**，理由见下面 UPDN。
const sign = n => (Number(n) > 0 ? '↑' : (Number(n) < 0 ? '↓' : ''));

// ★ 阈值写成常量，不硬编码在 wxml 里（2026-09-20 审核定）。
const ALERT_RATE_DROP = 2;    // 毛利率较上期跌超 2 个百分点
const ALERT_TURN_DAYS = 14;   // 周转天数超 14 天
const ALERT_FUND_PCT  = 85;   // 预付额度使用率超 85%

// ★ 颜色这一条我没照「涨绿降红」做，理由写在这儿，别再改回去：
//   1. **涨跌的好坏不是一回事**。毛利、销售额涨是好事；**单位成本涨是坏事** ——
//      一律"涨绿"会把成本上升画成好消息，那是把话说反了。
//   2. 进货吨、出库吨的涨跌**本身没有好坏**（淡季少进不是坏事），给它们上色是硬造判断。
//   3. 本项目的绿和红已经有别的意思：绿＝「已走完/确定的」，红＝「会让他失去已有东西」
//      （utils/api.js 那条判据）。在这里另开一套"涨跌色"，两套语言会打架。
// 所以：**箭头给所有变化值**（方向是事实），**颜色只给好坏明确的那几个**，
// 而且成本那一项是**反的**（涨＝红）。UPDN 把这件事写死。
// good=true 表示「这个数涨了是好事」。
const UPDN = (n, good) => (Math.abs(Number(n) || 0) < 1e-9 ? '' : ((Number(n) > 0) === !!good ? 'up' : 'dn'));
const absF = (n, f) => f(Math.abs(Number(n) || 0));
// 区间标签：同年只显示月-日，跨年才带上年份（走查 T14：统一「09-17 — 09-30」）
const oneD = (sd, y) => (sd.slice(0, 4) === y ? sd.slice(5) : sd);
const rangeLabel = (a, b, y) => (a === b ? oneD(a, y) : oneD(a, y) + ' — ' + oneD(b, y));
// 自定义区间上限。周报本就是「本周一到今天」≤ 7 天、月报「本月 1 号到今天」≤ 31 天，
// 自定义不该比最长的那种报告还宽。
const MAXSPAN = 31;

Page({
  data: {
    bpOn: false, bp: null, bpErr: '', bpAll: false, bpOpen: '',   // 2026-09-24 批次价格涨跌（只公司领导、运维）
    // 光斑跟手机倾斜（L7），由 app.js 的 Page 包装统一喂
    gx: 0, gy: 0,

    showSpec: false,     // 计价口径说明默认收起：原来这段 120 字灰字占掉归因卡近一半
    recon: null,         // 批次勾稽：原来只在 setData 里赋值、data 未声明，首帧那张卡不显示
    kind: 'week',           // week | month | custom
    kindTxt: '周报',
    start: '', end: '', label: '',
    // 自定义区间：默认给最近 7 天，改哪一头都立刻重算
    cStart: '', cEnd: '', maxDate: '',
    ready: false, loading: true, error: '',
    sum: null,              // 结果
    attr: null,             // 归因
    price: null,            // 价格
    inv: null,              // 库存与周转
    fund: null,             // 资金
    points: [],             // 要点
    // 人员（2026-08-30 用户定：写清楚哪个员工干了什么、干了多少、没干多少）
    // 单独一路取数、单独渲染：它算的是留痕，跟上面几节的经营口径没有交集，
    // 拿不到也不该拖垮整张报告，所以失败只置 traceErr，不进 error。
    trace: null, traceErr: ''
  },

  toggleSpec() { this.setData({ showSpec: !this.data.showSpec }); },
  // 业务人员业绩：点一行展开这个人的客户明细（2026-09-20）。
  // **纯显示态，不重新取数** —— 明细在 salesPerf 里已经算好了（见上面 byParty）。
  // 一次只展开一个：这张表最多十几行，同时摊开几行会把"谁的明细"读串。
  toggleSalesDetail(e) {
    const n = String(e.currentTarget.dataset.name || '');
    const list = (this.data.salesPerf || []).map(x => Object.assign({}, x, { open: x.name === n ? !x.open : false }));
    this.setData({ salesPerf: list });
  },

  onUnload() {},

  onLoad(q) {
    // 2026-09-23 待办 1.7 U8：分公司领导的报告标题带单位名（经营报告 · 电商分公司）
    try { this.setData({ scopeTag: require('../../utils/orgunits.js').scopeTag(require('../../utils/user.js').peekMe()) }); } catch (e) {}
    if (this.data.scopeTag) wx.setNavigationBarTitle({ title: '经营报告 · ' + this.data.scopeTag });   // 页标题带单位名（规格 U8）
    // 2026-09-23 返修 F7：冷启动 peekMe 为空——身份取回来再设一次范围和标题（导出 Word 标题不带单位，用户定）
    require('../../utils/user.js').fetchMe().then(me => {
      const t = require('../../utils/orgunits.js').scopeTag(me);
      if (t === this.data.scopeTag) return;
      this.setData({ scopeTag: t });
      wx.setNavigationBarTitle({ title: t ? '经营报告 · ' + t : '经营报告' });
    }).catch(() => {});
    const r = require('../../utils/role.js').getRole();
    if (r !== 'boss' && r !== 'admin') {
      wx.showToast({ title: '经营报告仅领导可看', icon: 'none' });
      wx.navigateBack({ fail: () => require('../../utils/go.js').goHome() });   // 2026-09-24 C13-3：回不去按岗位回第一个页签，不写死看板（客户、闻喜库没有看板）
      return;
    }
    const t = today();
    this.setData({ maxDate: t, cStart: shift(t, -6), cEnd: t });
    this.setKind((q && q.kind) === 'month' ? 'month' : 'week');
  },

  pickWeek() { this.setKind('week'); },
  pickMonth() { this.setKind('month'); },
  pickCustom() { this.setKind('custom'); },

  // 起止各自一个日期选择器。挑到不合理的（起晚于止、跨度超上限）就把另一头跟过去，
  // 不弹错误框——选日期本来就是来回试的，报错比自动纠正烦人。
  // 上限 31 天：和月报同宽。再长的窗口，"对比上期"就跨了两个月，结论没有可比性。
  onCStart(e) {
    const v = e.detail.value;
    let end = v > this.data.cEnd ? v : this.data.cEnd;
    let capped = false;
    if (daysBetween(v, end) > MAXSPAN) { end = shift(v, MAXSPAN - 1); capped = true; }
    this.setData({ cStart: v, cEnd: end });
    if (capped) wx.showToast({ title: '最长 ' + MAXSPAN + ' 天', icon: 'none' });
    this.setKind('custom');
  },
  onCEnd(e) {
    const v = e.detail.value;
    let start = v < this.data.cStart ? v : this.data.cStart;
    let capped = false;
    if (daysBetween(start, v) > MAXSPAN) { start = shift(v, -(MAXSPAN - 1)); capped = true; }
    this.setData({ cEnd: v, cStart: start });
    if (capped) wx.showToast({ title: '最长 ' + MAXSPAN + ' 天', icon: 'none' });
    this.setKind('custom');
  },

  // 读每日批量：周报配周研判、月报配月研判；自定义区间不配（预生成的窗口对不上）
  aiLoad() {
    const put = d => {
      const k = this.data.kind;
      const text = !d ? '' : (k === 'week' ? d.weekInsight : (k === 'month' ? d.monthInsight : ''));
      const f = d && d.fund;
      const fundNote = f && f.warn ? '预付额度已用 ' + f.pct + '%' + (f.daysLeft ? '，按近 14 天用量约 ' + f.daysLeft + ' 天用完' : '') : '';
      const alertNote = d && d.alerts && d.alerts.length ? '异常操作巡检：' + d.alerts.slice(0, 3).map(a => a.text).join('；') + (d.alerts.length > 3 ? ' 等 ' + d.alerts.length + ' 条' : '') : '';
      this.setData({ ai: d ? { text, gen: d.genText, stale: d.stale, fundNote, alertNote } : null });
    };
    if (this._aiD !== undefined) { put(this._aiD); return; }
    AI.daily().then(d => { this._aiD = d; put(d); });
  },

  setKind(kind) {
    const t = today(), y = t.slice(0, 4);
    let start, end, label, kindTxt;
    if (kind === 'month') {
      // 自然月：本月 1 号到今天
      start = t.slice(0, 8) + '01';
      end = t;
      label = t.slice(0, 4) + ' 年 ' + t.slice(5, 7) + ' 月';
      kindTxt = '经营月报';
    } else if (kind === 'custom') {
      start = this.data.cStart || shift(t, -6);
      end = this.data.cEnd || t;
      if (start > end) start = end;
      if (daysBetween(start, end) > MAXSPAN) start = shift(end, -(MAXSPAN - 1));
      label = rangeLabel(start, end, y);
      kindTxt = '专项经营报告';
    } else {
      // 自然周：本周一到今天（周一为一周之始）
      const d = new Date(t + 'T00:00:00Z');
      const dow = d.getUTCDay() || 7;          // 周日=7
      start = shift(t, -(dow - 1));
      end = t;
      label = rangeLabel(start, end, y);
      kindTxt = '经营周报';
    }
    const patch = {
      kind: kind, kindTxt: kindTxt, start: start, end: end, label: label,
      loading: true, ready: false, error: ''
    };
    // 兜底纠正过的区间要写回选择器，否则牌子上的日期和报告口径对不上
    if (kind === 'custom') { patch.cStart = start; patch.cEnd = end; }
    this.setData(patch);
    this.load();
    this.aiLoad();
  },

  load() {
    // 走查 J8：周报 / 月报 / 自定义快切时，先发的那次请求可能后回来，把后发的结果盖掉——
    // 屏幕上标着「经营月报」，数却是上一次周报的，**而且看不出来**。
    // 每次取数发一个号，回来时号对不上就整份丢掉（只丢展示，不影响任何账）。
    const seq = (this._seq = (this._seq || 0) + 1);
    const mine = () => seq === this._seq;
    // 预付额度走云端配置（领导在「预付额度」页改过就用改过的），取不到退回默认，不吞成 0
    const cfgP = call('getConfig').then(c => Number((c && c.fundLimit) || 0)).catch(() => 0);
    Promise.all([cfgP, loadPriced({})]).then(([fl, { orders, prices }]) => {
      if (!mine()) return;                       // 这份是旧请求的，人已经切走了
      this._fundLimit = fl;
      try {
        this.build(orders || [], prices || []);
        this.loadBatch(seq);   // 2026-09-24 批次价格涨跌
      } catch (err) {
        if (mine()) this.setData({ loading: false, error: String((err && err.message) || err) });
      }
    }).catch(err => { if (mine()) this.setData({ loading: false, error: String((err && err.message) || err) }); });
    this.loadTrace(seq);
  },

  // 人员这一节：谁干了什么、干了多少（数留痕），以及这条链眼下卡在谁那儿（没干的）
  loadTrace(seq) {
    const mine = () => seq === undefined || seq === this._seq;   // 走查 J8：旧请求回来就丢掉
    this.setData({ trace: null, traceErr: '' });
    call('qTrace', { start: this.data.start, end: this.data.end }).then(t => {
      if (!mine()) return;
      const people = ((t && t.people) || []).filter(x => x.role !== 'wenxi').map(x => ({
        // key = 姓名|岗位。拿姓名当列表 key 的话，同一个人换过岗（这轮拆岗就让老库管
        // 变成了物采）在跨改岗日的区间里会出现两行同名，列表会串位
        key: x.key || (x.name + '|' + (x.roleName || '')),
        name: x.name,
        roleName: x.roleName || '—',
        total: x.total,
        // 每人只列前四种动作，剩下的收进"等 N 项"，否则一个人能占大半屏
        top: (x.acts || []).slice(0, 4),
        more: Math.max(0, (x.acts || []).length - 4)
      }));
      const pending = ((t && t.pending) || []).map(x => ({
        whoName: x.whoName || '', label: x.label, hint: x.hint || '',
        n: x.n, wText: Number(x.weight || 0) > 0 ? t3(x.weight) : '',
        items: (x.items || []).map(i => (i.code || '') + (i.party ? ' · ' + i.party : ''))
      }));
      this.setData({ trace: { people: people, pending: pending, n: people.length } });
    }).catch(err => {
      if (!mine()) return;
      // 云函数还没部署新版本时这里必然失败，说人话，别让人以为报告坏了
      const m = String((err && (err.errMsg || err.msg || err.message)) || err);
      this.setData({ traceErr: /qTrace|不支持|not found|FUNCTION/i.test(m)
        ? '云函数 api 还没部署新版本，人员这一节暂时出不来。'
        : '人员数据没取到：' + m });
    });
  },

  build(orders, prices) {
    const d = this.data;
    const start = d.start, end = d.end;
    const days = daysBetween(start, end);
    // ---- 上期窗口：星期必须对齐 ----
    // 周六日照样出货，所以「本周一到周五」不能拿「上周三到上周日」当上期比——
    // 后者含一个周末，多出来的量是星期构成造成的，不是经营变化。
    // 周报/自定义一律整体往前推 7 的整数倍（最小的 ≥ 本期天数的那个）：星期构成完全一致，
    // 且因为倍数 ≥ 天数，上期窗口绝不会和本期重叠。
    // 月报例外——月度看的是「上月同期」（1 号到同一天），这是对账时要去核的口径。
    let pStart, pEnd;
    if (d.kind === 'month') {
      const yy = Number(start.slice(0, 4)), mm = Number(start.slice(5, 7));
      const py = mm === 1 ? yy - 1 : yy, pm = mm === 1 ? 12 : mm - 1;
      const lastDom = new Date(Date.UTC(py, pm, 0)).getUTCDate();   // 上月天数
      const p2 = n => (n < 10 ? '0' : '') + n;
      pStart = py + '-' + p2(pm) + '-01';
      pEnd = py + '-' + p2(pm) + '-' + p2(Math.min(Number(end.slice(8, 10)), lastDom));
    } else {
      const back = 7 * Math.ceil(days / 7);
      pStart = shift(start, -back);
      pEnd = shift(end, -back);
    }
    const pDays = daysBetween(pStart, pEnd);
    this._pWin = { pStart: pStart, pEnd: pEnd };   // 2026-09-24 批次价格涨跌：上期窗口同这一对

    // 2026-09-23 待办 1.7 U8：分公司领导拿到的别单位出库/直发单打了 _other（服务端只留实物字段）。
    // 钱、客户、出货这些「经营」口径只算本单位（live）；库存结存、在库货值、预付额度是公司一本账（liveAll）。
    // 公司领导、运维没有 _other，两个数组一模一样，报告一个数都不变。
    const liveAll = orders.filter(o => !o.voided);
    const live = liveAll.filter(o => !o._other);

    // ---- 加权均价（只按入库行；结算用实际、未结算按当日指导价暂估）----
    // 必须按「区间末日」截断：算上个月的出库成本时，绝不能把这个月的进货算进均价，
    // 否则后来的进货会倒改历史月的出库成本、把上月毛利改写掉（同一张报表隔月再看数就变了）。
    // 当前区间的末日≈现在，等于全历史，跟看板/库存口径不变；只有历史区间被截断。
    const avgAsOf = (upto) => {
      const accW = {}, accC = {};
      live.forEach(o => {
        if (o.mode !== 'in') return;
        const dt = String(o.date || '');
        if (!dt || dt > upto) return;   // 期末截断：只认 ≤ upto 的入库
        (o.items || []).forEach(it => {
          // 分母只算「真取到价的吨」。取不到价时 lineCost 的 amount 是 0，
          // 若把这些吨也算进分母，均价会被生生稀释：60 吨无价 + 40 吨 @3000
          // 算出来是 1200 而不是 3000，出库成本压低一半多、毛利率虚高好几倍，
          // 而且整档规格只要有一行有价就绕过了下面 avg[k]===0 的缺价告警，一声不吭。
          // 口径与看板/库存/台账的 stockRemain 一致（那边就是 cost ÷ pricedW）。
          const lc = lineCost(it, o.date, prices);
          if (!lc.priced) return;
          const k = normSpec(it.spec);
          accW[k] = (accW[k] || 0) + Number(it.weight || 0);
          accC[k] = (accC[k] || 0) + lc.amount;
        });
      });
      const a = {};
      Object.keys(accW).forEach(k => { if (accW[k] > 0) a[k] = accC[k] / accW[k]; });
      return a;
    };

    // ---- 区间统计 ----
    const win = (a, b) => {
      const avg = avgAsOf(b);   // 用区间末日截断的均价算这个区间的出库成本
      const r = {
        inW: 0, inAmt: 0, inCars: 0,
        outW: 0, outSale: 0, outCost: 0, outCars: 0,
        dW: 0, dSale: 0, dCost: 0, dCars: 0,
        bySpecOut: {}, bySpecSale: {}, estLines: 0, noPrice: 0,
        noAvgW: 0, noAvgSpec: {}
      };
      live.forEach(o => {
        const dt = String(o.date || '');
        if (!dt || dt < a || dt > b) return;
        let touched = false;
        (o.items || []).forEach(it => {
          const w = Number(it.weight || 0);
          const k = normSpec(it.spec);
          const lc = lineCost(it, o.date, prices);
          // 只有进货侧(入库/直发)的金额才来自 lineCost，也只有它会受「未结算/没指导价」影响。
          // 出库行的成本走全历史加权均价，跟当日指导价无关——原来把出库行也计进来，
          // 于是一份数据完整的报告照样弹「有 2 行没有可用指导价、口径偏低」，纯误报。
          if (o.mode !== 'out') {
            if (!lc.settled) r.estLines++;
            if (!lc.priced) r.noPrice++;
          }
          if (o.mode === 'in') { r.inW += w; r.inAmt += lc.amount; touched = true; }
          else if (o.mode === 'out') {
            r.outW += w;
            r.outSale += Number(it.saleAmount || 0);
            // 出库成本＝吨×截至区间末的全历史加权均价。在库货值(stockRemain)同口径，
            // 「采购总额 − 出库成本 = 期末存货」因此恒成立。
            // 若该规格从来没有可计价的入库行，均价为 0 —— 这会让毛利虚高，必须单独记账并在报告里说破，
            // 绝不能默默按 0 成本算完就交出去。
            if (!(avg[k] > 0)) { r.noAvgW += w; r.noAvgSpec[k] = (r.noAvgSpec[k] || 0) + w; }
            r.outCost += w * (avg[k] || 0);
            r.bySpecOut[k] = (r.bySpecOut[k] || 0) + w;
            r.bySpecSale[k] = (r.bySpecSale[k] || 0) + Number(it.saleAmount || 0);
            touched = true;
          } else if (o.mode === 'direct') {
            r.dW += w; r.dSale += Number(it.saleAmount || 0); r.dCost += lc.amount; touched = true;
          }
        });
        if (touched) {
          const nc = carsOfOrder(o);
          if (o.mode === 'in') r.inCars += nc;
          else if (o.mode === 'out') r.outCars += nc;
          else if (o.mode === 'direct') r.dCars += nc;
        }
      });
      r.sale = r.outSale + r.dSale;
      r.cost = r.outCost + r.dCost;
      r.gross = r.sale - r.cost;
      r.saleW = r.outW + r.dW;
      r.rate = r.sale > 0 ? (r.gross / r.sale * 100) : 0;
      r.hasRate = r.sale > 0.0005;   // 没销售额就算不出毛利率，显示「—」而不是硬写 0.0%
      r.unitSale = r.saleW > 0 ? r.sale / r.saleW : 0;      // 单位售价
      r.unitCost = r.saleW > 0 ? r.cost / r.saleW : 0;      // 单位成本
      r.unitGross = r.unitSale - r.unitCost;
      return r;
    };
    const cur = win(start, end), prev = win(pStart, pEnd);

    // ---- 业务经理业绩（按 salesManager 分组，退回 operator）----
    const avgEnd = avgAsOf(end);
    const salesMap = {};
    live.forEach(o => {
      const dt = String(o.date || '');
      if (!dt || dt < start || dt > end) return;
      if (o.mode !== 'out' && o.mode !== 'direct') return;
      const mgr = o.salesLabel || o.salesManager || o.operatorLabel || o.operator || '未指定';   // 2026-09-23 待办 1.10（D13）：按「单位 · 姓名」归集显示
      // ★ 2026-09-20：按客户再拆一层，给「点一行展开这个人的明细」用。
      // **不用加接口** —— 审核原话是「数据里没有就先不做，回头加接口」，
      // 但 salesPerf 本来就是这一段**在前端自己按业务经理聚合**出来的，
      // 而客户（o.party）就在同一个循环里。多存一层 map 而已，服务端一个字不用改。
      if (!salesMap[mgr]) salesMap[mgr] = { name: mgr, w: 0, sale: 0, cost: 0, cars: 0, byParty: {} };
      const m = salesMap[mgr];
      const party = String(o.party || '未填客户');
      if (!m.byParty[party]) m.byParty[party] = { name: party, w: 0, sale: 0, cars: 0 };
      const pm = m.byParty[party];
      pm.cars += carsOfOrder(o);
      (o.items || []).forEach(it => {
        const w = Number(it.weight || 0);
        const k = normSpec(it.spec);
        m.w += w;
        m.sale += Number(it.saleAmount || 0);
        pm.w += w; pm.sale += Number(it.saleAmount || 0);
        if (o.mode === 'out') {
          m.cost += w * (avgEnd[k] || 0);
        } else {
          m.cost += lineCost(it, o.date, prices).amount;
        }
      });
      m.cars += carsOfOrder(o);
    });
    const salesPerf = Object.values(salesMap)
      .map(m => ({
        name: m.name,
        w: t3(m.w),
        sale: w2(m.sale),
        cost: w2(m.cost),
        gross: w2(m.sale - m.cost),
        rate: m.sale > 0 ? pct((m.sale - m.cost) / m.sale * 100) : '—',
        cars: m.cars,
        // 展开后的明细：这个人卖给了谁、各多少。按销售额从大到小，跟外层一个口径。
        parties: Object.values(m.byParty)
          .sort((a, b) => b.sale - a.sale)
          .map(x => ({ name: x.name, w: t3(x.w), sale: w2(x.sale), cars: x.cars })),
        open: false
      }))
      .sort((a, b) => Number(b.sale) - Number(a.sale));

    // ---- 毛利归因：Δ毛利 拆成 量 / 价 / 本 三个因子 ----
    // 量因子 = (本期销量 − 上期销量) × 上期单位毛利
    // 价因子 = 本期销量 × (本期单位售价 − 上期单位售价)
    // 本因子 = −本期销量 × (本期单位成本 − 上期单位成本)
    // 三者之和恒等于 Δ毛利（可自校验），所以结论可以倒查、不是拍脑袋。
    const dQty = (cur.saleW - prev.saleW) * prev.unitGross;
    const dPrice = cur.saleW * (cur.unitSale - prev.unitSale);
    const dCost = -cur.saleW * (cur.unitCost - prev.unitCost);
    const dGross = cur.gross - prev.gross;
    const mag = Math.max(Math.abs(dQty), Math.abs(dPrice), Math.abs(dCost), 1);
    const attr = {
      dGross: w2(dGross), dGrossSign: sign(dGross), dGrossAbs: absF(dGross, w2),
      rows: [
        { k: '销量', v: w2(dQty), s: sign(dQty), a: absF(dQty, w2), bar: Math.round(Math.abs(dQty) / mag * 100), up: dQty >= 0 },
        { k: '售价', v: w2(dPrice), s: sign(dPrice), a: absF(dPrice, w2), bar: Math.round(Math.abs(dPrice) / mag * 100), up: dPrice >= 0 },
        { k: '成本', v: w2(dCost), s: sign(dCost), a: absF(dCost, w2), bar: Math.round(Math.abs(dCost) / mag * 100), up: dCost >= 0 }
      ],
      // 本期或上期没出货时，单位售价/成本是拿金额÷(≤0 的量)算的垃圾值，
      // 三根柱恒等式虽仍成立却没有业务含义——这时卡里不画柱，改显一句说明。
      valid: cur.saleW > 0.0005 && prev.saleW > 0.0005,
      note: cur.saleW <= 0.0005
        ? '本期没有出货，做不了毛利归因；直接看本期毛利即可。'
        : (prev.saleW <= 0.0005
            ? '上期没有出货，三因子分解不成立（销量因子会被算成 0，整个变化都摊到售价和成本上）；直接看本期数即可，不要按此倒查。'
            : ''),
      checked: Math.abs((dQty + dPrice + dCost) - dGross) < 1    // 恒等自校验
    };

    // 期末结存（基准品种挑选与库存块共用；直发不进库存）
    const bal = upto => {
      const m = {};
      liveAll.forEach(o => {   // 结存：全公司
        const dt = String(o.date || '');
        if (!dt || dt > upto) return;
        if (o.mode === 'direct') return;
        (o.items || []).forEach(it => {
          const k = normSpec(it.spec);
          const w = Number(it.weight || 0);
          m[k] = (m[k] || 0) + (o.mode === 'in' ? w : -w);
        });
      });
      return m;
    };
    const bEndRef = bal(end);

    // ---- 价格：本期真实变价（跳过周末镜像同值）----
    const byDate = {};
    prices.forEach(p => {
      const dt = String(p.date || '');
      if (!dt) return;
      (byDate[dt] = byDate[dt] || []).push(p);
    });
    const dates = Object.keys(byDate).sort();
    const inRange = dates.filter(x => x >= start && x <= end);
    let chgN = 0, chgSum = 0, lastMill = null, firstMill = null;
    // 基准品种由数据自己决定：取本期出货量最大的规格；本期没出货就取库存最大的；
    // 都没有再退回全期报价里出现最多的那个。绝不写死某个直径——写死了那期没价就整块瞎。
    const pickBench = () => {
      const byVol = Object.keys(cur.bySpecOut).sort((a, b) => cur.bySpecOut[b] - cur.bySpecOut[a])[0];
      if (byVol) return byVol;
      const byStock = Object.keys(bEndRef).filter(k => bEndRef[k] > 0.0005)
        .sort((a, b) => bEndRef[b] - bEndRef[a])[0];
      if (byStock) return byStock;
      // 前两级返回的是真规格串。这一级原来返回内部键 '螺纹钢|18'，
      // specShort 不认，会原样印成「基准品种 螺纹钢|18」。
      // 改成：先按报价覆盖度挑出品类+直径，再从历史单据里找一个真实存在的规格串。
      const cnt = {};
      prices.forEach(p => {
        const k = String(p.category || '') + '|' + Number(p.diameter);
        cnt[k] = (cnt[k] || 0) + 1;
      });
      const top = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0] || '';
      if (!top) return '';
      const wantCat = top.split('|')[0], wantDia = Number(top.split('|')[1]);
      const specCnt = {};
      live.forEach(o => (o.items || []).forEach(it => {
        const k = normSpec(it.spec);
        if (k && catOf(k) === wantCat && diaOf(k) === wantDia) specCnt[k] = (specCnt[k] || 0) + 1;
      }));
      return Object.keys(specCnt).sort((a, b) => specCnt[b] - specCnt[a])[0] || '';
    };
    const benchSpec = pickBench();
    const benchDia = diaOf(benchSpec);      // 用共享解析，别自己切字符串（Φ6×9000 会被切成 61）
    const benchCat = catOf(benchSpec);
    const millOfDay = dt => {
      const arr = byDate[dt] || [];
      const hit = arr.filter(p => Number(p.diameter) === benchDia && String(p.category) === benchCat);
      return hit.length ? Number(hit[0].mill || 0) : null;
    };
    // 一直往前找到最近一个「录过这个品种」的报价日为止。
    // 原来只看 dates 里最后一个早于 start 的日子，那天恰好只录了别的品种就当没有价，
    // 于是本期的涨跌一次都算不出来、lag 也永远不报 —— 而报价单本来就只录变价品种。
    const back = dates.filter(x => x < start);
    for (let i = back.length - 1; i >= 0; i--) {
      const m = millOfDay(back[i]);
      if (m !== null && m > 0) { lastMill = m; break; }
    }
    // 「本期变价 N 次」只给个次数，对不上账时没法查是哪几次——2026-08-28 周报报了 2 次，
    // 而桌面大表同期只变过 1 次，两边到底哪一期不一样，光看这个数字查不出来。
    // 所以把每一次变动的日期、变到多少、涨跌多少都留下来，页面上直接列出依据。
    const steps = [];
    inRange.forEach(dt => {
      const m = millOfDay(dt);
      if (m === null || !(m > 0)) return;
      if (firstMill === null) firstMill = m;
      if (lastMill !== null && m !== lastMill) {
        chgN++; chgSum += (m - lastMill);
        steps.push({ d: dt.slice(5), from: lastMill, to: m, chg: m - lastMill });
      }
      if (lastMill === null) lastMill = m; else lastMill = m;
    });
    // 价格传导：拿基准品种「自己的进价」和「自己的售价」比，才是同一个东西的两头。
    // chgSum 是基准品种这段时间指导价的累计变动，是真实进价信号；
    // 售价也只取这个品种自己的，不用全品种加权（那个一换品种就动，比出来是假的）。
    const benchUnitSale = w => {
      if (!benchSpec) return null;
      const t = w.bySpecOut[benchSpec] || 0;
      return t > 0.0005 ? (w.bySpecSale[benchSpec] || 0) / t : null;
    };
    const bsCur = benchUnitSale(cur), bsPrev = benchUnitSale(prev);
    const benchSaleChg = (bsCur !== null && bsPrev !== null) ? (bsCur - bsPrev) : null;
    // 只有「进价确实涨了 + 这个品种两期都有出货可比」时才敢下滞后的结论
    const lagOn = chgSum > 5 && benchSaleChg !== null && benchSaleChg < chgSum - 5;

    const price = {
      bench: benchSpec ? specShort(benchSpec) : '—',
      // pickBench 有两级兜底（出货量最大 → 期末库存最大 → 报价覆盖最全），依据必须跟着变。
      // 写死「出货量最大」的话，选一段本期没出货的区间，Word 上会白纸黑字写出货量最大而实际是 0。
      benchWhy: !benchSpec ? '' : (cur.bySpecOut[benchSpec] > 0.0005 ? '本期出货量最大'
              : (bEndRef[benchSpec] > 0.0005 ? '期末库存最大' : '报价覆盖最全')),
      n: chgN, sum: sign(chgSum) + Math.abs(Math.round(chgSum)),
      steps: steps.map(x => ({
        d: x.d.replace('-', ' 月 ') + ' 日',
        txt: p0(x.from) + ' → ' + p0(x.to),
        chg: sign(x.chg) + Math.abs(Math.round(x.chg))
      })),
      hasSteps: steps.length > 0,
      now: lastMill ? p0(lastMill) : '—',
      unitCostNow: p0(cur.unitCost), unitCostPrev: p0(prev.unitCost),
      unitSaleNow: p0(cur.unitSale), unitSalePrev: p0(prev.unitSale),
      dUnitCost: sign(cur.unitCost - prev.unitCost) + p0(Math.abs(cur.unitCost - prev.unitCost)),
      dUnitSale: sign(cur.unitSale - prev.unitSale) + p0(Math.abs(cur.unitSale - prev.unitSale)),
      // ★ 成本那一项是**反的**：涨＝红。这正是不能一律「涨绿」的地方。
      dUnitCostCls: UPDN(cur.unitCost - prev.unitCost, false),
      dUnitSaleCls: UPDN(cur.unitSale - prev.unitSale, true),
      // 本期一吨没出时 unitCost/unitSale 都是 0，上面那两行会印成「0 元/吨　−3,397」，
      // 看着像成本崩了。没有出货就不显示这两行。
      hasUnit: cur.saleW > 0.0005,
      lag: lagOn, lagBench: benchSpec ? specShort(benchSpec) : '',
      lagMill: sign(chgSum) + Math.abs(Math.round(chgSum)),
      lagSale: benchSaleChg === null ? '' : (sign(benchSaleChg) + Math.abs(Math.round(benchSaleChg)))
    };

    // ---- 库存与周转 ----
    const bBegin = bal(shift(start, -1)), bEnd = bEndRef;
    // 吨数按真实结存算（含负），跟看板、台账一致——那两处卖超都是显负数的。
    // 原来这里逐个规格夹 0，卖超被悄悄抹平，同一时刻三个页面三个数。
    // 只有「金额」才夹 0：负结存没有正货值可言。
    const sum2 = m => Object.keys(m).reduce((s, k) => s + m[k], 0);
    const sumOver = m => Object.keys(m).reduce((s, k) => s + Math.max(0, -m[k]), 0);
    const beginW = sum2(bBegin), endW = sum2(bEnd);
    const overW = sumOver(bEnd);
    const overN = Object.keys(bEnd).filter(k => bEnd[k] < -0.0005).length;
    const dailyOut = cur.outW / days;
    const turnDays = dailyOut > 0.0005 ? (endW / dailyOut) : null;
    const movers = Object.keys(cur.bySpecOut)
      .map(k => ({ k: k, name: specShort(k), w: cur.bySpecOut[k], left: Math.max(0, bEnd[k] || 0) }))
      .sort((a, b) => b.w - a.w).slice(0, 3)
      .map(x => ({
        name: x.name, w: t3(x.w), left: t3(x.left),
        // 余量已为 0（含超卖）→ 不说「0 天见底」，直接标已无货
        empty: x.left <= 0.0005,
        // 余量不足一天时 Math.round 会变成 0，页面写「够 0 天」、要点写「约 0 天就会见底」。
        // 0 天和「已出空」是两回事，这里保底 1 天，另给 coverTxt 说清是「不足 1 天」。
        cover: (x.left > 0.0005 && (x.w / days) > 0.0005) ? Math.max(1, Math.round(x.left / (x.w / days))) : null,
        coverTxt: (x.left > 0.0005 && (x.w / days) > 0.0005)
          ? (x.left / (x.w / days) < 1 ? '不足 1 天' : ('够 ' + Math.round(x.left / (x.w / days)) + ' 天'))
          : ''
      }));
    const idle = Object.keys(bEnd)
      .filter(k => bEnd[k] > 0.0005 && !(cur.bySpecOut[k] > 0.0005))
      .map(k => ({ name: specShort(k), left: t3(bEnd[k]) }))
      .sort((a, b) => Number(b.left) - Number(a.left)).slice(0, 3);
    const inv = {
      begin: t3(beginW), end: t3(endW),
      dW: sign(endW - beginW) + t3(Math.abs(endW - beginW)),
      turn: turnDays === null ? '—' : String(Math.round(turnDays)),
      // 本期没出货时不能显示「约 — 天」（看着像"约一天"），直接说明算不出来
      over: t3(overW), overN: overN, hasOver: overW > 0.0005,
      // 期末货正好卖光时 turnDays=0，不能写「约 0 天见底」
      turnTxt: turnDays === null ? '本期无出货，算不出'
             : (endW <= 0.0005 ? '期末无货' : ('约 ' + Math.round(turnDays) + ' 天')),
      hasTurn: turnDays !== null && endW > 0.0005,
      // ★ 异常：周转超 ALERT_TURN_DAYS 天（货压着卖不动）
      turnAlert: turnDays !== null && endW > 0.0005 && Math.round(turnDays) > ALERT_TURN_DAYS,
      turnLimit: ALERT_TURN_DAYS,
      movers: movers, idle: idle,
      hasMovers: movers.length > 0, hasIdle: idle.length > 0
    };

    // ---- 资金（2026-08-28 用户定的硬口径，与看板同一份；旧的「存货+应收+直发未回款」合计占用已废）----
    // 预付额度：已用 = 截至期末从建龙提的全部货的采购额（入库 + 直发，作废剔除，lineCost 逐行），
    //           可用 = 已预付 − 已用。销售额、应收一律不进额度——卖货的钱回我们账上，不打给厂里。
    // 存货占用 = 期末结存 × 加权进价，只做展示（答的是「压了多少钱在货上」，不是额度占用）。
    // 应收 = 期末未回款的销售额（对内保供 + 对外先货后款），只做展示。
    // 这一段以前还是旧公式、注释还写着「与看板同口径」，领导在看板看到「已用/可用」、在报告
    // 和 Word 里看到另一个「合计占用」，两者对不上（2026-09-02 通篇查抓到）。
    const remEnd = stockRemain(liveAll.filter(o => String(o.date || '') <= end), prices);   // 在库货值：全公司
    const stockCost = Object.keys(remEnd).reduce((s, k) => s + remEnd[k].cost, 0);
    const stockDetail = Object.keys(remEnd)
      .filter(k => remEnd[k].weight > 0.0005)
      .map(k => ({
        name: specShort(k),
        w: t3(remEnd[k].weight),
        cost: w2(remEnd[k].cost),
        avg: remEnd[k].weight > 0 ? p0(remEnd[k].cost / remEnd[k].weight) : '—'
      }))
      .sort((a, b) => Number(b.cost) - Number(a.cost));
    const asOfEnd = liveAll.filter(o => String(o.date || '') <= end);   // 预付额度：全公司（进货侧）；应收只有本单位的单带金额
    const used = fundUsed(asOfEnd, prices);   // 全系统唯一一份口径，见 utils/price.js
    let recv = 0;
    asOfEnd.forEach(o => {
      if ((o.mode === 'out' || o.mode === 'direct') && o.payStatus !== 'paid') {
        recv += Number(o.totalSale || 0);
      }
    });
    const FL = this._fundLimit > 0 ? this._fundLimit : FUND_LIMIT;
    const avail = FL - used;
    const fund = {
      limit: w2(FL), used: w2(used), avail: w2(avail),
      pct: FL > 0 ? Math.max(0, Math.round(used / FL * 100)) : 0,
      // ★ 异常：使用率超 ALERT_FUND_PCT%（快没钱可付了）
      pctAlert: FL > 0 && Math.max(0, Math.round(used / FL * 100)) > ALERT_FUND_PCT,
      pctLimit: ALERT_FUND_PCT,
      stock: w2(stockCost), recv: w2(recv),
      hasRecv: recv > 0.5, over: avail < 0
    };

    // ---- 结果块 ----
    const sum = {
      days: days,
      prevLabel: rangeLabel(pStart, pEnd, today().slice(0, 4)) + (pDays === days ? '' : '（' + pDays + ' 天）'),
      inW: t1(cur.inW), inAmt: w2(cur.inAmt), inCars: cur.inCars,
      outW: t1(cur.outW), outCars: cur.outCars,
      dW: t3(cur.dW), dCars: cur.dCars, hasDirect: cur.dW > 0.0005,
      sale: w2(cur.sale), gross: w2(cur.gross), rate: cur.hasRate ? pct(cur.rate) : '—',
      dInW: sign(cur.inW - prev.inW) + t1(Math.abs(cur.inW - prev.inW)),
      // 必须和同一格显示的 outW 同口径。原来用 saleW(出库+直发)，
      // 出 5 吨 + 直发 100 吨会写成「出库 5.000 吨　+100.000」。
      dOutW: sign(cur.outW - prev.outW) + t1(Math.abs(cur.outW - prev.outW)),
      dDW: sign(cur.dW - prev.dW) + t3(Math.abs(cur.dW - prev.dW)),
      dSale: sign(cur.sale - prev.sale) + w2(Math.abs(cur.sale - prev.sale)),
      dRate: (cur.hasRate && prev.hasRate) ? (sign(cur.rate - prev.rate) + pct(Math.abs(cur.rate - prev.rate))) : '—',
      // 上色只给好坏明确的两个：毛利率、销售额（涨是好事）。进货/出库吨不上色，见 UPDN 上面那段。
      dRateCls: (cur.hasRate && prev.hasRate) ? UPDN(cur.rate - prev.rate, true) : '',
      dSaleCls: UPDN(cur.sale - prev.sale, true),
      // ★ 异常：毛利率较上期跌超 ALERT_RATE_DROP 个百分点
      rateAlert: !!(cur.hasRate && prev.hasRate && (prev.rate - cur.rate) > ALERT_RATE_DROP),
      rateDrop: (cur.hasRate && prev.hasRate) ? pct(Math.abs(prev.rate - cur.rate)) : '',
      grossUp: cur.gross >= prev.gross,
      est: cur.estLines, noPrice: cur.noPrice
    };

    // ---- 要点：只说数据支持的话，每条都带依据 ----
    const pts = [];
    // 天数不等时说破：整月对整月是对账口径，但月份长短不同会让「较上期」的销量/进货天然带日历因素，
    // 不提醒就容易把「3 月比 2 月多几天」误读成销量增长。
    if (pDays !== days) {
      pts.push({ tone: 'flat', t: '本期 ' + days + ' 天、上期 ' + pDays + ' 天，区间不等长，「较上期」含日历因素。需精确同比请用自定义等长区间。' });
    }
    if (cur.saleW < 0.0005) {
      pts.push({ tone: 'flat', t: '本期无出库及直发记录，毛利与周转指标不成立。' });
    } else {
      // 1 归因主因
      // 上期一吨没出时 prev.unitGross = 0，销量因子恒为 0，整个 Δ毛利被摊到售价/成本上——
      // 恒等式仍然成立（所以看着很可信），但「主因是售价」是假的，真实主因是上期停业。
      if (prev.saleW < 0.0005) {
        pts.push({
          tone: 'flat',
          t: '上期无出货，三因子分解不成立，归因结果不可采信。本期毛利 ' + w2(cur.gross) + ' 万元，以本期数为准。'
        });
      } else {
      const cand = [
        { k: '销量', v: dQty }, { k: '售价', v: dPrice }, { k: '成本', v: dCost }
      ].sort((a, b) => Math.abs(b.v) - Math.abs(a.v))[0];
      pts.push({
        tone: dGross >= 0 ? 'good' : 'warn',
        t: '毛利' + (dGross >= 0 ? '增加 ' : '减少 ') + absF(dGross, w2) + ' 万元，主因' + cand.k +
           '，贡献 ' + sign(cand.v) + absF(cand.v, w2) + ' 万元。量价本三项合计与毛利变动吻合，可逐项倒查。'
      });
      }
      // 2 价格传导
      if (price.lag) {
        pts.push({
          tone: 'warn',
          t: price.lagBench + ' 进价本期累计 ' + price.lagMill + ' 元/吨，售价仅跟进 ' +
             price.lagSale + ' 元/吨，传导滞后，单位毛利受压。建议复核在手订单报价。'
        });
      }
      // 3 断货风险
      const gone = movers.filter(m => m.empty);
      const risk = movers.filter(m => !m.empty && m.cover !== null && m.cover <= 7);
      if (gone.length) {
        pts.push({
          tone: 'warn',
          t: gone.map(m => m.name).join('、') + ' 本期已出空，期末无货，建议优先补库。'
        });
      }
      if (risk.length) {
        pts.push({
          tone: 'warn',
          t: '按本期出货速度，' + risk.map(m => m.name + ' ' + (m.coverTxt || ('约 ' + m.cover + ' 天'))).join('、') +
             '见底，建议提前下单。'
        });
      }
      // 4 呆滞
      if (idle.length) {
        pts.push({
          tone: 'flat',
          t: idle.map(x => x.name + '（' + x.left + ' 吨）').join('、') +
             '本期无出库，占用资金与库位，建议纳入促销或调拨。'
        });
      }
    }
    // 5 数据质量：缺均价的出库量会让毛利虚高，必须说破
    if (cur.noAvgW > 0.0005) {
      const nm = Object.keys(cur.noAvgSpec).map(k => specShort(k)).slice(0, 3).join('、');
      pts.push({
        tone: 'warn',
        t: t3(cur.noAvgW) + ' 吨出库（' + nm + '）无可计价入库来源，成本按 0 计入，' +
           '本期毛利偏高，不可采信。补齐入库单或指导价后自动更正。'
      });
    }
    if (cur.noPrice > 0) {
      pts.push({ tone: 'warn', t: '本期 ' + cur.noPrice + ' 行无可用指导价，相关金额未计入，报告口径偏低，补齐后自动更正。' });
    } else if (cur.estLines > 0) {
      pts.push({ tone: 'flat', t: '本期 ' + cur.estLines + ' 条明细按发货当日指导价暂估，待钢厂结算单回填后，毛利将相应调整。' });
    }
    // 6 资金
    if (fund.hasRecv) {
      // 对内保供落库就是 unpaid，天生挂在这里（库存页口径也是不按 channel 过滤）。
      // 原文案「此项应保持为零」把保供款也说成了违规欠款。
      // 2026-08-30 起计划单可以选「先货后款」，对外销售也会有正当的未回款，
      // 所以原来那句「对外销售应款到发货」不再成立，改成两类都点名。
      pts.push({ tone: 'warn', t: '应收账款 ' + fund.recv + ' 万元（对内保供未回款与对外先货后款），不进预付额度，需逐笔核对回款。' });
    }
    if (fund.over) {
      pts.push({ tone: 'warn', t: '预付额度已使用 ' + fund.used + ' 万元，超出已预付额 ' + fund.limit + ' 万元，须先向钢厂追加预付后方可继续提货。' });
    } else if (FL > 0 && used / FL >= FUND_WARN) {
      // 大表和库存页到 85% 就判「接近红线，暂停新增采购」，报告原来只在超额时才说，99% 也一声不吭（2026-09-17 x_report）
      pts.push({ tone: 'warn', t: '预付额度已用 ' + fund.used + ' 万元，使用率 ' + (used / FL * 100).toFixed(1) + '%，仅余 ' + fund.avail + ' 万元，已过 ' + Math.round(FUND_WARN * 100) + '% 预警线，新增采购前须先追加预付。' });
    }
    // 超卖：数据里算出来了（inv.over），要点里必须说——负结存意味着出库单多记或入库单漏录，账实不符
    if (inv.hasOver) {
      const overList = Object.keys(bEnd).filter(k => bEnd[k] < -0.0005)
        .map(k => specShort(k) + ' ' + t3(-bEnd[k]) + ' 吨').slice(0, 3).join('、');
      pts.push({ tone: 'warn', t: '期末有 ' + overN + ' 个规格结存为负（' + overList + '），出库多于入库，账实不符，须核对入库单是否漏录或出库吨数是否多记。' });
    }

    // ---- 批次勾稽（周报/月报都出）：期内每张单欠什么，一眼看清 ----
    // 口径：采购结算/进项票/磅单看采购侧(入库+直发)，销售结算/销项票看出库侧，
    // 与看板缺凭证、结算、发票模块一致；磅单按「已核实」计（qOrders 不下发照片，
    // verified 是同一担保的落库结论）；销项票按打标计。
    const inPeriod = orders.filter(o => o.voided !== true && o.date >= start && o.date <= end);
    const buys = inPeriod.filter(o => o.mode !== 'out');
    const outs = inPeriod.filter(o => o.mode === 'out');
    const dshort = x => String(x.date || '').slice(5);
    const settleMiss = buys.filter(o => o.settleStatus !== 'settled');
    const invGot = buys.filter(o => o.invoiceStatus === 'invoiced');
    const invPart = buys.filter(o => o.invoiceStatus === 'part');
    const poundOk = buys.filter(o => o.verified === true);
    const poundMiss = buys.filter(o => o.verified !== true);
    const saleInv = outs.filter(o => o.saleInvoiceStatus === 'invoiced');
    const saleSet = outs.filter(o => o.saleSettleStatus === 'settled');
    const saleSetMiss = outs.filter(o => o.saleSettleStatus !== 'settled');
    const recon = {
      // 每一行的分母都是本期对应侧的批次数：采购三项分母是采购批次，销售两项分母是出库批次。
      // 分母为 0 时 0/0 不等于「已办妥」，必须另行说明，否则读作凭证齐全。
      noBuy: buys.length === 0, noOut: outs.length === 0,
      buyN: buys.length, outN: outs.length,
      settleOk: buys.length - settleMiss.length,
      settleMissN: settleMiss.length,
      settleMissDates: settleMiss.slice(0, 3).map(dshort).join(' / ') + (settleMiss.length > 3 ? ' 等' : ''),
      invGotN: invGot.length, invPartN: invPart.length,
      invNoneN: buys.length - invGot.length - invPart.length,
      saleInvN: saleInv.length, saleNoneN: outs.length - saleInv.length,
      saleSetN: saleSet.length, saleSetMissN: saleSetMiss.length,
      saleSetMissDates: saleSetMiss.slice(0, 3).map(dshort).join(' / ') + (saleSetMiss.length > 3 ? ' 等' : ''),
      poundOkN: poundOk.length, poundMissN: poundMiss.length,
      poundMissDates: poundMiss.slice(0, 3).map(dshort).join(' / ') + (poundMiss.length > 3 ? ' 等' : '')
    };

    // 勾稽结果进要点：单据缺口是报告里最该被看见的一条，
    // 只挂在下面那张卡上，导出的 Word 读到「要点」就漏了。
    const buyGap = [];
    if (recon.settleMissN) buyGap.push('未结算 ' + recon.settleMissN + ' 批');
    if (recon.invNoneN) buyGap.push('进项发票未收 ' + recon.invNoneN + ' 批');
    if (recon.invPartN) buyGap.push('进项发票部分核销 ' + recon.invPartN + ' 批');
    // 「磅单未核实」撤（2026-09-19 用户定：磅单不再在界面体现）
    if (buyGap.length) pts.push({ tone: 'warn', t: '本期采购 ' + recon.buyN + ' 批，' + buyGap.join('、') + '，需限期补齐。' });
    const outGap = [];
    if (recon.saleSetMissN) outGap.push('未做销售结算 ' + recon.saleSetMissN + ' 批');
    if (recon.saleNoneN) outGap.push('销项发票未开 ' + recon.saleNoneN + ' 批');
    if (outGap.length) pts.push({ tone: 'warn', t: '本期出库 ' + recon.outN + ' 批，' + outGap.join('、') + '，需限期补齐。' });

    this.setData({
      loading: false, ready: true, error: '',
      sum: sum, attr: attr, price: price, inv: inv, fund: fund, points: pts, recon: recon,
      salesPerf: salesPerf, stockDetail: stockDetail
    });
  },

  // 一键导出 Word：分析全在小程序里算完，云函数只负责把这份结果排版成 .docx
  // ── 2026-09-24 经营报告「批次价格涨跌」（规格-周报批次价格涨跌；审核定 A：只公司领导、运维）──
  // 数由服务端 qBatchPnl 算（utils/price.js batchLots，同一份，AI 以后也用它）；这里只排版。分公司领导这一块不出、不取
  loadBatch(seq) {
    const mine = () => seq === undefined || seq === this._seq;
    require('../../utils/user.js').fetchMe().then(me => {
      if (!mine()) return;
      const on = !!me && (me.role === 'admin' || (me.role === 'boss' && !require('../../utils/orgunits.js').scopeTag(me)));
      if (!on) { this.setData({ bpOn: false, bp: null, bpErr: '' }); return; }
      const w = this._pWin || {};
      this.setData({ bpOn: true, bpErr: '' });
      call('qBatchPnl', { start: this.data.start, end: this.data.end, all: this.data.bpAll, pStart: w.pStart || '', pEnd: w.pEnd || '' }).then(r => {
        if (!mine()) return;
        this._bpRaw = r;
        this.setData({ bp: this.bpView(r), bpErr: '' });
      }).catch(() => { if (mine()) this.setData({ bp: null, bpErr: '1' }); });
    }).catch(() => {});
  },
  bpRetry() { this.setData({ bpErr: '' }); this.loadBatch(); },
  bpSeg(e) {
    const all = e.currentTarget.dataset.all === '1';
    if (all === this.data.bpAll) return;
    this.setData({ bpAll: all, bp: null, bpOpen: '' });
    this.loadBatch();
  },
  bpToggle(e) { const k = e.currentTarget.dataset.k; this.setData({ bpOpen: this.data.bpOpen === k ? '' : k }); },
  bpView(r) {
    const { SPEC_NAMES } = require('../../utils/specs.js');
    const nameOf = k => SPEC_NAMES.filter(x => normSpec(x) === k)[0] || k;
    const md = d => String(d || '').slice(5);
    const sg = n => (n > 0 ? '+' : (n < 0 ? '−' : '')) + p0(Math.abs(n));
    const specs = ((r && r.specs) || []).map(sp => {
      const mx = sp.lots.reduce((m, L) => Math.max(m, Math.abs(L.gpTon || 0)), 0) || 1;
      return {
        spec: nameOf(sp.spec), n: sp.lots.length,
        bars: sp.lots.map(L => L.gpTon === null
          ? { h: 12, cls: 'none', lbl: '未出', d: md(L.inDate) }
          : { h: Math.max(12, Math.round(Math.abs(L.gpTon) / mx * 88)), cls: L.gpTon >= 0 ? 'pos' : 'neg', lbl: sg(L.gpTon), d: md(L.inDate) }),
        lots: sp.lots.map(L => ({
          k: sp.spec + '|' + L.code, inDate: md(L.inDate), code: L.code, inW: t3(L.inW), cost: p0(L.cost), est: L.est,
          g0: p0(L.g0), gLast: p0(L.gLast), gToday: L.gToday, gChg: L.gChg ? sign(L.gChg) + p0(Math.abs(L.gChg)) : '', gCls: L.gToday ? '' : UPDN(L.gChg, true),
          outs: L.outs.map(y => ({ d: md(y.date), w: t3(y.w), sale: y.sale > 0 ? p0(y.sale) : '—', g: p0(y.g),
            hi: y.hi === null ? '' : (y.hi >= 0 ? '高 ' : '低 ') + p0(Math.abs(y.hi)), hiCls: y.hi === null ? '' : UPDN(y.hi, true) })),
          outW: t3(L.outW), left: t3(L.left), sold: L.gpTon !== null,
          gpTon: L.gpTon === null ? '' : sg(L.gpTon), gpSum: L.gpSum === null ? '' : sg(L.gpSum), gpCls: L.gpTon === null ? '' : UPDN(L.gpTon, true)
        })),
        um: sp.unmatched.map(u => ({ d: md(u.date), code: u.code, w: t3(u.w), sale: u.sale > 0 ? p0(u.sale) : '—' }))
      };
    });
    const s0 = (r && r.sum) || {}, pv = r && r.prev;
    const g = s0.guide;
    return {
      specs: specs, n: s0.n || 0, earn: s0.earn || 0, lose: s0.lose || 0,
      guide: g === null || g === undefined ? '—' : sign(g) + p0(Math.abs(g)), gCls: g ? UPDN(g, true) : '',
      dN: pv ? (s0.n - pv.n ? sign(s0.n - pv.n) + Math.abs(s0.n - pv.n) : '') : '',
      empty: !specs.length
    };
  },
  // Excel：一行一次分摊（规格 §六-3 列序）；没出库的批次一行、出库几列空；未对上批次单独几行
  batchRows() {
    const r = this._bpRaw; if (!r) return [];
    const { SPEC_NAMES } = require('../../utils/specs.js');
    const nameOf = k => SPEC_NAMES.filter(x => normSpec(x) === k)[0] || k;
    const rows = [];
    (r.specs || []).forEach(sp => {
      sp.lots.forEach(L => {
        const head = [nameOf(sp.spec), L.code, L.inDate, L.inW, L.cost, L.est ? '估' : '', L.g0];
        const tail = [L.gChg, L.gpTon === null ? '' : L.gpTon, L.gpSum === null ? '' : L.gpSum, L.left];
        if (!L.outs.length) rows.push(head.concat(['', '', '', '', '', '', tail[0], '', '', tail[3]]));
        L.outs.forEach(y => rows.push(head.concat([y.date, y.code, y.w, y.sale > 0 ? y.sale : '', y.g, y.hi === null ? '' : y.hi], tail)));
      });
      sp.unmatched.forEach(u => rows.push([nameOf(sp.spec), '未对上批次', '', '', '', '', '', u.date, u.code, u.w, u.sale > 0 ? u.sale : '', '', '', '', '', '', '']));
    });
    return rows;
  },
  exportBatchXls() {
    const rows = this.batchRows();
    if (!rows.length) { wx.showToast({ title: '这一段没有批次', icon: 'none' }); return; }
    require('../../utils/xls.js').exportXls({ type: 'batchpnl', start: this.data.start, end: this.data.end, rows: rows });
  },
  // Word 报告这一节（公司领导、运维才有数；key 给服务端认，分公司领导那头整节丢掉）
  batchDocLines() {
    const b = this.data.bpOn && this.data.bp;
    if (!b || b.empty) return null;
    const L = [];
    L.push({ t: (this.data.bpAll ? '在库批次 ' : '本期涉及 ') + b.n + ' 批，赚 ' + b.earn + ' 批、亏 ' + b.lose + ' 批；指导价入→出（按出库吨加权）' + b.guide + ' 元/吨。出库按先进先出分摊到批次。', bold: true });
    b.specs.forEach(sp => {
      L.push({ t: sp.spec + '（' + sp.n + ' 批）', bold: true });
      sp.lots.forEach(x => L.push({ t: x.inDate + ' 入 ' + x.code + ' ' + x.inW + ' 吨 · 成本 ' + x.cost + (x.est ? '（估）' : '') + ' · 指导价 ' + x.g0 + ' → ' + (x.gToday ? '今日 ' : '') + x.gLast + (x.gChg ? ' ' + x.gChg : '') + ' · 已出 ' + x.outW + ' 剩 ' + x.left + ' 吨' + (x.sold ? ' · 每吨 ' + x.gpTon + ' 合计 ' + x.gpSum : ' · 未出库'), indent: true }));
      sp.um.forEach(u => L.push({ t: '未对上批次 ' + u.d + ' ' + u.code + ' ' + u.w + ' 吨', indent: true, warn: true }));
    });
    return { key: 'batchpnl', h: '批次价格涨跌', lines: L };
  },
  exportDoc() {
    const d = this.data;
    if (!d.ready) return;
    const kindTxt = d.kindTxt;
    const P = [];   // 段落收集器：字符串=正文，对象可带 bold/small/warn/indent

    // 一、经营结果
    const s1 = [];
    s1.push({ t: '本期实现毛利 ' + d.sum.gross + ' 万元，毛利率 ' + d.sum.rate + '，较上期变动 ' + d.sum.dRate + '。', bold: true });
    s1.push('本期采购入库 ' + d.sum.inW + ' 吨（' + d.sum.inCars + ' 车），采购金额 ' + d.sum.inAmt + ' 万元，较上期变动 ' + d.sum.dInW + ' 吨。');
    s1.push('本期销售出库 ' + d.sum.outW + ' 吨（' + d.sum.outCars + ' 车），较上期变动 ' + d.sum.dOutW + ' 吨；实现销售额 ' + d.sum.sale + ' 万元，较上期变动 ' + d.sum.dSale + ' 万元。');
    if (d.sum.hasDirect) s1.push('其中直发 ' + d.sum.dW + ' 吨（' + d.sum.dCars + ' 车，较上期 ' + d.sum.dDW + ' 吨）。直发业务不计入库存，但已占用采购资金，资金占用须单独核算。');
    P.push({ key: 'sum', h: '经营概况', lines: s1 });

    // 一点五、业务经理业绩
    if (d.salesPerf && d.salesPerf.length) {
      const sp = [];
      sp.push({ t: '各业务人员本期销售及毛利情况如下：', bold: true });
      d.salesPerf.forEach(m => sp.push({
        t: m.name + '：销售出库 ' + m.w + ' 吨（' + m.cars + ' 车），销售额 ' + m.sale + ' 万元，销售成本 ' + m.cost + ' 万元，毛利 ' + m.gross + ' 万元，毛利率 ' + m.rate + '。',
        indent: true
      }));
      P.push({ key: 'sales', h: '业务人员业绩', lines: sp });
    }

    // 二、毛利归因
    const s2 = [];
    s2.push({ t: '本期毛利较上期变动 ' + d.attr.dGrossSign + d.attr.dGrossAbs + ' 万元，按销量、售价、成本三项因素分解如下：', bold: true });
    d.attr.rows.forEach(r => s2.push({ t: r.k + '：' + r.s + r.a + ' 万元', indent: true }));
    s2.push({ t: '注：销量因素＝销量变动 × 上期单位毛利；售价因素＝本期销量下售价变动的影响；成本因素＝出库单位成本变动的影响（成本上升计为负值）。', small: true });
    s2.push({ t: '注：出库成本按历史加权平均价计算，成本因素受销售品种结构影响，不等同于采购价格变动；采购价格变动情况详见第四部分「本期调价」。', small: true });
    if (d.attr.checked) s2.push({ t: '三项因素合计与毛利变动额一致，各项均可追溯至单据。', small: true });
    P.push({ key: 'attr', h: '毛利变动分析', lines: s2 });

    // 三、价格与传导
    const s3 = [];
    s3.push('基准品种：' + d.price.bench + (d.price.benchWhy ? '（选取依据：' + d.price.benchWhy + '）' : '') + '。');
    s3.push('本期指导价调整 ' + d.price.n + ' 次，累计变动 ' + d.price.sum + ' 元/吨，现行挂牌价 ' + d.price.now + ' 元/吨。');
    if (d.price.hasUnit) {
      s3.push('出库单位成本 ' + d.price.unitCostNow + ' 元/吨（' + d.price.dUnitCost + '），单位售价 ' + d.price.unitSaleNow + ' 元/吨（' + d.price.dUnitSale + '）。');
      s3.push({ t: '注：上述单位成本与单位售价均为全品种加权数，受销售品种结构影响，不代表单一品种价格变动。', small: true });
    } else {
      s3.push('本期无出库及直发业务，单位成本与单位售价不适用。');
    }
    if (d.price.lag) s3.push({ t: d.price.lagBench + ' 本期采购指导价累计变动 ' + d.price.lagMill +
      ' 元/吨，同期售价仅调整 ' + d.price.lagSale + ' 元/吨，价格传导滞后，单位毛利收窄，建议及时调整销售报价。', warn: true });
    P.push({ key: 'price', h: '价格与成本传导', lines: s3 });
    // 2026-09-24 批次价格涨跌（公司领导、运维才有 bp；分公司领导这一节不出，服务端也丢）
    const bpSec = this.batchDocLines();
    if (bpSec) P.push(bpSec);

    // 四、库存与周转
    const s4 = [];
    s4.push('期初库存 ' + d.inv.begin + ' 吨，期末库存 ' + d.inv.end + ' 吨（较期初 ' + d.inv.dW + '）。');
    if (d.inv.hasOver) s4.push({ t: '其中 ' + d.inv.overN + ' 个规格出现账面超卖，合计 ' + d.inv.over + ' 吨，出库量大于库存量，账实不符，须予核实。', warn: true });
    s4.push(d.inv.hasTurn ? ('按本期出库速度测算，库存周转天数约为 ' + d.inv.turn + ' 天。')
            : (d.inv.turnTxt === '期末无货' ? '期末无库存，周转天数不适用。' : '本期无出库，周转天数不适用。'));
    if (d.inv.hasMovers) {
      s4.push({ t: '周转较快品种：', bold: true });
      d.inv.movers.forEach(m => s4.push({
        t: m.name + ' · 本期出库 ' + m.w + ' 吨，' + (m.empty ? '已售罄' : ('结存 ' + m.left + ' 吨' + (m.cover !== null ? ('，按现有出库速度可供约 ' + m.cover + ' 天') : ''))),
        indent: true
      }));
    }
    if (d.inv.hasIdle) {
      s4.push({ t: '本期未动销品种：', bold: true });
      d.inv.idle.forEach(x => s4.push({ t: x.name + ' · 积压 ' + x.left + ' 吨', indent: true }));
    }
    P.push({ key: 'inv', h: '库存与周转', lines: s4 });

    // 五、资金占用
    P.push({ key: 'fund', h: '预付额度与资金占用', lines: [
      { t: '预付额度：已预付 ' + d.fund.limit + ' 万元，已用 ' + d.fund.used + ' 万元，可用 ' + d.fund.avail + ' 万元（使用率 ' + d.fund.pct + '%）。', bold: true },
      '已用额度为自建龙提货的全部采购金额（含入库及直发），提货即扣减，销售回款不予恢复；补充额度须向钢厂追加预付。',
      '期末库存货值 ' + d.fund.stock + ' 万元（仅作列示，不占用预付额度）。',
      '应收账款 ' + d.fund.recv + ' 万元（不计入预付额度）。'
    ] });

    // 五点二五、在库成本明细
    if (d.stockDetail && d.stockDetail.length) {
      const sd = [];
      sd.push({ t: '期末各规格库存货值明细如下：', bold: true });
      d.stockDetail.forEach(r => sd.push({
        t: r.name + '：' + r.w + ' 吨，均价 ' + r.avg + ' 元/吨，货值 ' + r.cost + ' 万元',
        indent: true
      }));
      P.push({ key: 'stockcost', h: '期末库存成本明细', lines: sd });
    }

    // 六、要点
    if (d.recon) {
      // 本期无采购批次时，采购侧三项写「0/0 批已结」等同于报告凭证齐全，必须换成事实陈述
      const rc = [];
      // 「磅单核实」撤（2026-09-19 用户定：磅单不再在界面体现）：noBuy 句由「三项不适用」改「两项不适用」，并删掉磅单核实那句
      if (d.recon.noBuy) rc.push('本期无采购批次，采购结算、进项发票两项不适用。');
      else {
        rc.push('采购结算：本期采购 ' + d.recon.buyN + ' 批，已结算 ' + d.recon.settleOk + ' 批' + (d.recon.settleMissN ? ('，未结算 ' + d.recon.settleMissN + ' 批（发货日期：' + d.recon.settleMissDates + '）') : '') + '。');
        rc.push('进项发票：本期采购 ' + d.recon.buyN + ' 批，已核销 ' + d.recon.invGotN + ' 批' + (d.recon.invPartN ? ('，部分核销 ' + d.recon.invPartN + ' 批') : '') + (d.recon.invNoneN ? ('，未收票 ' + d.recon.invNoneN + ' 批') : '') + '。');
      }
      if (d.recon.noOut) rc.push('本期无出库批次，销售结算、销项发票两项不适用。');
      else {
        rc.push('销售结算：本期出库 ' + d.recon.outN + ' 批，已结算 ' + d.recon.saleSetN + ' 批' + (d.recon.saleSetMissN ? ('，未结算 ' + d.recon.saleSetMissN + ' 批（发货日期：' + d.recon.saleSetMissDates + '）') : '') + '。');
        rc.push('销项发票：本期出库 ' + d.recon.outN + ' 批，已开票 ' + d.recon.saleInvN + ' 批' + (d.recon.saleNoneN ? ('，未开票 ' + d.recon.saleNoneN + ' 批') : '') + '。');
      }
      P.push({ key: 'recon', h: '单据勾稽情况', lines: rc });
    }
    P.push({ key: 'points', h: '重点事项与建议', lines: d.points.map((p, i) => ({ t: (i + 1) + '. ' + p.t, warn: p.tone === 'warn' })) });

    // 走查 J20：章节号原来写死「一、二、…」，中间任一节（业务人员、期末库存、单据勾稽）
    // 数据为空被跳过时，序号就断档（出现「一、三、四」）。改成落地时按实际有几节顺序编。
    const CN = '一二三四五六七八九十';
    P.forEach(function (sec, i) { sec.h = CN[i] + '、' + sec.h; });
    exportDocx({
      fileName: '山晋国际贸易（海南）有限公司' + kindTxt + '-' + d.label.replace(/[\/\\:*?"<>|]/g, '-'),
      report: {
        // 2026-09-23 待办 1.7 U8：导出的 Word 是对外产物，标题/文件名加单位名要用户点头——先不改，已报审核
        title: '山晋国际贸易（海南）有限公司 · ' + kindTxt,
        // 走查 J20：屏幕上同年可省年份，但 Word 要存档、打印、隔年翻出来看，标题必须带年份
        sub: '报告期间：' + (d.start ? d.start.slice(0, 4) + ' 年 ' : '') + d.label + '（共 ' + d.sum.days + ' 天） · 对比期间：' + d.sum.prevLabel,
        sections: P,
        foot: '统计口径：已结算批次按实际结算价计，未结算批次按发货当日指导价暂估，与系统看板、库存页口径一致。本报告由系统依据实时台账自动生成。'
      }
    });
  }
});
