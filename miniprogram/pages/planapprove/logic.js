// ★ 本文件由 lab/pgmod.py 从 index.js 生成，别手改——改 index.js 后重跑 `python3 lab/pgmod.py`（preflight【四十九】核一致）
// 领导 · 审批需用计划：补齐标黄行 → 批准(后台生成提货单+销售单并入账)或驳回
const AI = require('../../utils/ai.js');   // AI 审批风险提示：只提示，不影响批准/驳回（2026-09-17）
const { call, dropCache, alert, askNotice, modal } = require('../../utils/api.js');
// askNotice：领导每批一张顺手攒一条通知额度，后面「计划提交待审」的服务通知才发得到他（2026-09-09 第 1/4 条）。
const { specShort } = require('../../utils/specs.js');
const { stamp, mdOf, today } = require('../../utils/fmt.js');
// 取价一律走这一份公共模块——看板、库存台账、周报用的是同一个 priceOf/millOf。
// 不在这里另写一套「当日建龙价」，否则同一个毛利会长出第二种算法（2026-08-28 车数那次的教训）。
const { fetchPricesFor, holdDaysOf } = require('../../utils/price.js');
const { takeLocate } = require('../../utils/todolocate.js');

const LEN_OPTS = ['9 米', '12 米'];
const live = require('../../utils/live.js');
const CUSTN = require('../../utils/custname.js');   // 2026-09-23 待办 1.8：客户只显示公司名，全项目一份

var CHAIN_KEYS = ['提交', '确认', '审批', '提货', '结算', '开票'];
// ★ 恒定 phase=2（「审批」）是对的，但**它靠的是一个前提**（2026-09-20 记下来）：
// 这一页只列**待审**的计划，进得来的必然就在审批那一环，所以不看状态也画不错。
// **哪天这一页开始列已驳回/已撤回的单，它就会照样画「正在审批」** —— 和 myplan/salesplan
// 今天修掉的那个病一模一样。真要列，先给这里补 error 态（组件已经有了）。
function buildChainApprove() {
  var steps = CHAIN_KEYS.map(function (k, i) {
    return { k: k, s: i < 2 ? 'done' : (i === 2 ? 'now' : '') };
  });
  return { steps: steps, action: '' };
}



function dispRow(r) {
  const bare = String(r.spec || '').replace(r.cat || '', '');
  const disp = r.cat === '螺纹钢'
    ? (r.spec ? specShort(r.spec) : ('Φ' + (r.dia || (bare.match(/\d+/) || [''])[0])))
    : ((r.cat || '') + ' ' + bare);
  const q = Number(r.quotePrice) || 0;
  return Object.assign({}, r, {
    disp: disp,
    quoteText: q > 0 ? money(q) : '',
    amtText: (q > 0 && Number(r.weight) > 0) ? money(Math.round(q * Number(r.weight))) : '',
    wText: Number(r.weight) > 0 ? Number(r.weight).toFixed(3) : '',   // 走查 C8：吨数 3 位
    needLen: r.cat === '螺纹钢' && !/×\d{4,5}$/.test(String(r.spec || '')),
    needW: !(Number(r.weight) > 0)
  });
}
// 本单盈亏 calcPL、缺报价行数 noQuoteN：2026-09-23 待办 C1 搬进 utils/planpl.js（详情页服务端同一份）
const { calcPL, noQuoteN, money } = require('../../utils/planpl.js');
// 待补 = 缺定尺 + 缺吨数 + 缺报价，三样任一没齐都不许批
function badNOf(rows) {
  return (rows || []).filter(function (r) { return r.needLen || r.needW; }).length + noQuoteN(rows);
}

function fmtPlan(p, prices, day, hold) {
  const rows = (p.rows || []).map(dispRow);
  const badN = badNOf(rows);
  return {
    _id: p._id, rev: p.rev, schemeCode: p.schemeCode || '（无编号）',   // 2026-09-24 第 1-2 批 F12：带上版本号，抢先类提交时回传 seenRev
    customerName: CUSTN.custOf(p),
    // 提交人＝库管（代客户录入的人），与客户方联系人是两个人，之前只显示了后者，
    // 领导看不出这单是谁报上来的
    byName: p.byLabel || p.byName || '',   // 2026-09-23 待办 1.8：客户提的显示公司名（服务端 qPlans 给 byLabel）
    unitTag: p.unitTag || '', noUnitBoss: p.noUnitBoss === true, unitFull: p.orgUnit || p.unitTag || '',   // 返修 W6：回落整句放得下全称   // 2026-09-23 待办 1.7 U4/U5：服务端只给公司领导/运维
    contact: (p.contactor ? p.contactor + ' ' : '') + (p.contactorPhone || ''),
    // 业务经理（谁的业务）与回款方式。回款方式不是文案，是账：credit 批下去就按未回款建单、
    // 整笔销售额进应收，所以卡上单独盖一枚印戳，领导扫一眼就知道这单是赊的。
    // 领导只能看不能改——这是库管跟客户谈定的商务条件，要改就驳回让库管重报，责任才清楚。
    pl: withShort(calcPL(p, prices, day, hold)),
    // delivery / freight 要原样带出来：领导就地改米数或吨数后会用这个对象重算盈亏，
    // 少了这两个字段，规则价会一律按自提算，送货那一档的运费和 15 元加价就丢了
    delivery: p.delivery || 'self',
    freight: Number(p.freight || 0),
    salesManager: p.salesLabel || p.salesManager || '',   // 2026-09-23 待办 1.10（D13）：显示「单位 · 姓名」（服务端给的 salesLabel）
    credit: p.payMode === 'credit',
    lockMode: !!p.lockMode,
    payModeText: p.payMode === 'credit' ? '先货后款' : '先款后货',
    // 切 ISO 串切出来的是 UTC，比北京时间早 8 小时；走 fmt.stamp 按 UTC+8 折算
    t: stamp(p.createTime),
    rows: rows, badN: badN, canPass: badN === 0, noQuoteN: noQuoteN(rows),
    canReview: (p.acts || []).indexOf('reviewPlan') >= 0,   // 2026-09-23 待办 3.4：按钮取自服务端给的 acts（权限状态表），页面不自己判谁能点
    w: rows.reduce((s, r) => s + (Number(r.weight) || 0), 0).toFixed(3),
    // 领导批的不该是一张没有金额的单子：报价、金额、提货方式都摆出来
    deliverText: p.delivery === 'ship' ? ('我方送货' + (p.region ? ' · ' + p.region : '')) : '自提',
    amt: (function () {
      let a = 0, n = 0;
      rows.forEach(function (r) {
        const q = Number(r.quotePrice) || 0;
        if (q > 0) { a += (Number(r.weight) || 0) * q; n++; }
      });
      return n > 0 ? money(Math.round(a)) : '';
    })(),
    chain: buildChainApprove().steps,
    action: buildChainApprove().action
  };
}

// 2026-09-23 待办 C1：列表卡只留一行毛利——算不出时一句短话（原因在右边琥珀字：N 行没有单价 / 规格或吨数不全），长解释在详情小票里
function withShort(pl) { if (pl && !pl.has) pl.missShort = /报价/.test(pl.miss || '') ? '毛利算不出' : '取不到当日指导价'; return pl; }
const PA = require('../../utils/planActs.js');   // 2026-09-23 待办 C1：计划动作全项目一份（详情钉底栏同一个函数）
// 列表上办完：卡当场移出「待审」、落到「已处理」，对勾下面「真实结果 · 已转到已处理」（2026-09-23 审核定，规格-C1 §三之3 原「原地留着」作废）

const R = require('../../utils/role.js');

const { go } = require('../../utils/go.js');   // 2026-09-23 待办 3.3：跳转兜底（全项目一份）
const STV = require('../../utils/stview.js');   // 2026-09-24 C6

module.exports = function () { return {
  data: {
    withdraws: [],   // 规格①：计划撤回申请（客户或业务经理提的，领导在这一页批）
    // 光斑跟手机倾斜（L7），由 app.js 的 Page 包装统一喂
    gx: 0, gy: 0,
 lenOpts: LEN_OPTS, loading: true, error: false, list: [], done: [], busyId: '', focusCode: '' },

  // T3 提交成功：把系统那个灰底小方块换成本页玻璃上描出来的对勾。
  // 组件没挂上（旧版基础库、或页面还没渲染完）就退回 toast，不能因为动效丢了反馈。
  okSign(text) {
    const c = this.selectComponent('#ok');
    if (c) c.play(text); else wx.showToast({ title: text, icon: 'success' });
  },

  // 2026-09-23 待办 2.3：服务通知 ?locate=单号 → 同待办卡那把钥匙，onShow 接住定位
  // 2026-09-23 待办 3.3（规格-统一详情页模板 §六之二）：卡片最底「查看完整单据 ›」→ 详情页一页走到底（已出单落出库单，未出看计划版）。
  // navigateTo 保留本页，返回时滚动位置和展开态都还在（铁律二）；高频动作一步不变
  openFullDoc(e) {
    const id = e.currentTarget.dataset.id;
    if (!id) return;
    go('navigateTo', '/pages/detail/index?plan=' + id + '&from=planapprove', { what: '单据详情', hard: true });
  },
  onLoad(q) {
    wx.setNavigationBarTitle({ title: '审批' });   // 2026-09-24 C2 批 B（施工单 3-1 / 3-3 / 3-5、导航地图定稿标题）：标题由逻辑页自己设（外壳页 json 标题为空，挂在别的槽里也对）
    require('../../utils/todolocate.js').locateFromQuery('planapprove', q);
    // 2026-09-23 待办 1.7 U4/U5：分公司领导的空态写「{单位}暂无待审批」
    try { this.setData({ scopeTag: require('../../utils/orgunits.js').scopeTag(require('../../utils/user.js').peekMe()) }); } catch (e) {}
    // 2026-09-23 返修 F7：从通知冷启动时 peekMe 还是空的——身份取回来再设一次（同看板兜底）
    require('../../utils/user.js').fetchMe().then(me => {
      const t = require('../../utils/orgunits.js').scopeTag(me);
      if (t !== this.data.scopeTag) this.setData({ scopeTag: t });
    }).catch(() => {});
  },

  onShow() {
    // 走查 ⑫-1：非页签页也自己判一次岗位（分享卡片、小程序码、手打 URL 都能绕过入口）
    if (!R.guardPage(['boss'])) return;
    var tb = this.selectComponent('#tabbar'); if (tb && tb.refresh) tb.refresh();
    this._loc = takeLocate('planapprove') || this._loc;
    this.load();
    live.stop(this._live);
    this._live = live.start(() => this.load(null, true));
  },
  onHide() { live.stop(this._live); this._live = null; },
  onUnload() { live.stop(this._live); this._live = null; },
  onPullDownRefresh() { dropCache(); this.load(() => wx.stopPullDownRefresh()); },
  // 2026-09-23 审核定（用户原话「立马刷新」，改规格-C1 第 70 行「原地留着」）：办完卡片当场移出「待审」，
  // 对勾下面带一句「已转到已处理」；不再留原地卡、不等下拉刷新
  _movedHost() {
    const h = PA.hostOf(this, () => this.load(null, true));
    h.ok = t => this.okSign((t ? t + ' · ' : '') + '已转到已处理');
    return h;
  },

  // 撤回申请：批准＝计划撤掉、随行提货单一并作废（2026-09-23 待办 C1：动作搬进 utils/planActs.js；「不同意」要写原因，只在详情里办）
  passWithdraw(e) {
    const wi = Number(e.currentTarget.dataset.i), w = this.data.withdraws[wi];
    if (!w) return;
    PA.passWithdraw(w, this._movedHost());
  },

  load(cb, silent) {
    if (!silent) this.setData({ loading: true });
    // 指导价跟三份计划一起拉：少一次串行等待，且失败要浮出来——
    // 空价目表会让每一单都显示「取不到指导价」，那是假象，不是真没价。
    Promise.all([
      call('qPlans', { status: 'pending' }),
      call('qPlans', { status: 'approved' }).catch(() => []),
      call('qPlans', { status: 'rejected' }).catch(() => []),
      // 2026-09-24 定价技术修正 9（Y33）：取价、取单据失败不再吞成空——空价表会出「取不到指导价」、库龄算成 0，都是假象；失败走页面现成的「没加载出来，点此重试」
      fetchPricesFor(),
      call('qOrders', {}),
      // 锁货批准后是 locked：原来历史里看不到领导批过的锁货单（2026-09-11 审计）
      call('qPlans', { status: 'locked' }).catch(() => []),
      // 规格① 第七节：计划撤回申请也在这一页批（客户或业务经理提的）
      call('listRequests', { status: 'pending' }).catch(() => [])
    ]).then(([pend, ap, rj, prices, orders, lk, reqs]) => {
      const day = today();
      const px = prices || [];
      const hold = holdDaysOf(orders || []);
      // 存下来：领导在这一页就地改米数、吨数之后，盈亏要跟着重算，不能还挂着改之前的数
      this._px = px; this._day = day; this._hold = hold;
      // 撤回申请卡：只挑计划撤回那一类。已出提货申请单的要加警示——库房那时可能已经在备货了。
      const withdraws = ((reqs || []).filter ? reqs : []).filter(function (r) {
        return r && r.kind === 'plan' && r.type === 'withdraw' && r.status === 'pending';
      }).map(function (r) {
        return {
          _id: r._id, rev: r.rev, code: r.planCode || r.orderCode || '（无编号）', planId: r.planId || '',   // 2026-09-23 待办 C1：卡身进详情
          byName: r.byLabel || r.byName || '', byRole: r.byRole === 'guest' ? '客户' : (r.byRole === 'sales' ? '业务经理' : ''),   // 2026-09-23 待办 1.8
          t: stamp(r.createTime), reason: r.reason || '',
          diffs: r.diffs || [],
          exported: r.exported === true
        };
      });
      this.setData({ withdraws: withdraws });

      const hist = (ap || []).concat(rj || []).concat(lk || [])
        .sort((a, b) => String(b.reviewTime || '') < String(a.reviewTime || '') ? -1 : 1)
        .slice(0, 10)
        .map(p => ({
          _id: p._id, rev: p.rev, schemeCode: p.schemeCode || '（无编号）',   // 2026-09-24 第 1-2 批 F12：带上版本号，抢先类提交时回传 seenRev
          customerName: CUSTN.custOf(p),
          ok: p.status === 'approved' || p.status === 'locked',
          // 同理：slice(5,10) 切的是 UTC 日期，晚上八点以后办的事会记成前一天
          // 2026-09-24 C6（清单 A8）：状态词读 st.label（已批准 / 已批准（锁货待提）/ 已驳回），日期、单号、原因照旧拼
          meta: [mdOf(p.reviewTime), STV.label(p.st), p.status === 'approved' ? [p.code, p.saleCode].filter(Boolean).join(' · ') : (p.status === 'rejected' ? (p.reviewNote || '') : '')].filter(Boolean).join(' · '),
          dot: p.status === 'locked' ? 'da' : (p.status === 'approved' ? 'dg' : 'dr'),   // 走查 C6：锁货用琥珀点
          w: Number(p.totalWeight || 0).toFixed(3)
        }));
      // 2026-09-23 审核定：办完的不再原地留卡——服务端不在待审里的，当场就只在「已处理」里
      const list = (pend || []).map(function (x) { return fmtPlan(x, px, day, hold); });
      this.setData({ loading: false, error: false, list: list, done: hist, focusCode: '' });
      this.applyTodoLocate();
      this.aiRisk();
      cb && cb();
    }).catch(err => { this.setData({ loading: false, error: true }); if (!silent) alert('读取失败', err); cb && cb(); });   // 走查 V8
  },
  retry() { this.load(); },
  applyTodoLocate() {
    var loc = this._loc; if (!loc) return; this._loc = null;
    var set = {}; loc.codes.forEach(function (c) { set[c] = 1; });
    var list = this.data.list || [];
    if (!list.some(function (p) { return set[p.schemeCode]; })) return;
    if (loc.n === 1) {
      this.setData({ focusCode: loc.codes[0] });
      wx.nextTick(function () { wx.pageScrollTo({ selector: '.todofocus-wrap', duration: 300 }); });
    }
  },

  onLen(e) {
    const pi = Number(e.currentTarget.dataset.p), i = Number(e.currentTarget.dataset.i);
    const lengthM = Number(e.detail.value) === 0 ? 9 : 12;
    const list = this.data.list.slice();
    const rows = list[pi].rows.slice();
    const dia = rows[i].dia || Number((String(rows[i].spec || '').match(/\d+/) || [0])[0]);
    rows[i] = dispRow(Object.assign({}, rows[i], { spec: 'Φ' + dia + '×' + lengthM * 1000, dia: dia }));
    list[pi] = Object.assign({}, list[pi], { rows: rows });
    list[pi].badN = badNOf(rows);
    list[pi].canPass = list[pi].badN === 0;
    list[pi].noQuoteN = noQuoteN(rows);
    // 米数一改，规格就变了，取价和成本跟着变——盈亏必须重算，否则票面上挂的是改之前的数
    list[pi].pl = calcPL(list[pi], this._px || [], this._day || today(), this._hold || {});
    this.setData({ list: list });
  },
  onW(e) {
    const pi = Number(e.currentTarget.dataset.p), i = Number(e.currentTarget.dataset.i);
    const w = Number(e.detail.value) || 0;
    const list = this.data.list.slice();
    const rows = list[pi].rows.slice();
    rows[i] = Object.assign(dispRow(Object.assign({}, rows[i], { weight: w })), { wText: e.detail.value });
    list[pi] = Object.assign({}, list[pi], { rows: rows });
    list[pi].badN = badNOf(rows);
    list[pi].canPass = list[pi].badN === 0;
    list[pi].noQuoteN = noQuoteN(rows);
    list[pi].pl = calcPL(list[pi], this._px || [], this._day || today(), this._hold || {});
    this.setData({ list: list, ['list[' + pi + '].w']: rows.reduce((s, r) => s + (Number(r.weight) || 0), 0).toFixed(3) });
  },

  // AI 风险提示：读已生成的；没生成的补发一次（不等），隔 5 秒再读，最多 6 次。读不到就什么都不显示
  aiRisk() {
    AI.on().then(on => {
      if (!on) return;
      const ids = (this.data.list || []).map(p => p._id);
      if (!ids.length) return;
      AI.ask('qRisk', { planIds: ids }).then(rs => {
        const m = {};
        (rs || []).forEach(x => { if (x.hits && x.hits.length) m[x.planId] = x.text; });
        const has = {}; (rs || []).forEach(x => { has[x.planId] = 1; });
        const list = (this.data.list || []).map(p => Object.assign({}, p, { aiRisk: m[p._id] || '' }));
        this.setData({ list });
        const missing = ids.filter(id => !has[id]);
        if (missing.length && !this._aiAsked) { this._aiAsked = 1; missing.slice(0, 5).forEach(id => AI.fire('approveRisk', { planId: id })); }
        if (missing.length && (this._aiTries = (this._aiTries || 0) + 1) <= 6) { clearTimeout(this._aiT); this._aiT = setTimeout(() => this.aiRisk(), 5000); }
      });
    });
  },

  // 2026-09-23 待办 C1：批准搬进 utils/planActs.js（详情钉底栏同一个函数）。库存被扣走时照旧弹「库存不够 → 退回」（B4 offerReturn 原样）
  approve(e) {
    const pi = Number(e.currentTarget.dataset.p);
    const p = this.data.list[pi];
    if (!p || p.done) return;
    PA.approve(p, this._movedHost(), {
      rows: p.rows.map(r => ({ cat: r.cat, spec: r.cat === '螺纹钢' ? r.spec : String(r.spec || '').replace(r.cat, ''),
        grade: r.grade || '', weight: Number(r.weight) || 0, weightType: r.weightType || '',
        factory: r.factory || '', reachDate: r.reachDate || '', note: r.note || '',
        // 报价必须一起送回：不送的话后端拿到的行没有价，售价又退回按当日指导价暂估，前面填的全白填
        quotePrice: Number(r.quotePrice) || 0 }))
    });
  },

  onCardAction() {}
}; };
