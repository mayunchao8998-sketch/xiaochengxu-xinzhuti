// ★ 本文件由 lab/pgmod.py 从 index.js 生成，别手改——改 index.js 后重跑 `python3 lab/pgmod.py`（preflight【四十九】核一致）
// 客户·我的：已提计划流水 + 状态。价格不下发（后端 myPlans 已把报价剥掉）。
// 业务经理确认前客户可撤回；要改动跳到提计划页。底部页签走全局 custom-tab-bar。
const { call, dropCache, modal, alert } = require('../../utils/api.js');   // 2026-09-24 F11：alert 认结果未明
const { submitFlow } = require('../../utils/submitFlow.js');   // 2026-09-24 C2 F11：写动作走三态（提交编号、连点、结果未明、提交时）
const { go } = require('../../utils/go.js');   // 跳转兜底：失败不许静默（全项目一份）
const PA = require('../../utils/planActs.js');   // 2026-09-23 待办 C1：计划动作全项目一份（详情钉底栏同一个函数）
const live = require('../../utils/live.js');
const { specShort } = require('../../utils/specs.js');
const { sameDayCN, stampShort, groupPhone } = require('../../utils/fmt.js');   // 时间按北京
const { isPreview, setPreview, setRole } = require('../../utils/role.js');
const { peekMe } = require('../../utils/user.js');
const { askNotice } = require('../../utils/api.js');

// 客户看得懂的状态说法（不用内部「已通过/已驳回」那套）
var CHAIN_KEYS = ['提交', '确认', '审批', '提货', '完成'];
function buildChainMy(p) {
  var st = p.st || '';
  var exp = !!p.exported;
  var phase = 1;
  if (st === 'customer_submitted') phase = 1;
  else if (st === 'pending') phase = 2;
  else if (st === 'approved' && !exp) phase = 3;
  // 已排提货单：五环都走完，不再挂一个「卡在完成」（2026-09-11 审计）
  else if (st === 'approved' && exp) phase = 5;
  // 锁货锁价：已批准、等提货，停在「提货」
  else if (st === 'locked') phase = 3;
  // ══ 第四态「停住了」（2026-09-20，规格 docs/规格-节点链出事了那一态-20260920.md）══
  // 病根：链子只有三种态（走过 / 正在走 / 还没走），**没有第四种**。
  // 所以被退回的单和正在等审批的单画得一模一样 —— 链子在说一件不成立的事：
  // 「你的单正在审批中」，而它其实已经停住、在等他动手。
  // 依据第一手：蚂蚁 Ant Design Steps 的状态是 wait/process/finish/**error**，error 是一等状态。
  // 三种「停住」不许合并成一种：①他做错了要改（红）②③不是他的错（琥珀/灰）。
  var errAt = -1, errTone = '', action = '';
  if (st === 'rejected') {
    phase = 2; errAt = 2; errTone = ''; action = '修改单据';          // 红：他要动手改
  } else if (st === 'canceled' && p.lockExpired) {
    // 锁价满 3 天系统自动退回：**他没动过手，货和价一起退了**。
    // 用红等于责备他，用灰等于当成他自己撤的 —— 琥珀是「提醒你一件发生过的事」，正好。
    phase = 3; errAt = 3; errTone = 'soft'; action = '重新提一张';
  } else if (st === 'canceled') {
    // 他自己撤的：停在**他撤的时候走到的那一环**，不再整条全灰（全灰看不出走到哪一步被撤的）。
    // 计划文档没有记「撤的时候在第几环」，只能按现有信号推：
    //   withdrawn=true 是「确认之后申请撤回」那条路（服务端 :2795 写的），说明已经过了确认；
    //   直接撤只在 customer_submitted 才给（服务端 :3574 的 where 条件），那就是第 1 环。
    // ★ 只画**确定的事实**，不画推出来的：画错一环和「被退回却显示审批中」是同一种骗人。
    //   · 直接撤：服务端只允许 customer_submitted 撤（:3574 的 where），**确定**停在第 1 环；
    //   · withdrawn=true：那是"确认之后申请撤回"（:2795），**确定**过了「确认」，但再往后
    //     是批了、锁了还是没有，计划文档没记，**不知道就不往后画**；
    //   · 出过提货申请单（exported）是硬事实 → 第 4 环。
    // 宁可少画一环（他顶多觉得"记得比这远一点"），也不多画一环（多画就是替他编了一段没发生的事）。
    phase = exp ? 3 : (p.withdrawn ? 2 : 1);   // 环名：0提交 1确认 2审批 3提货（4完成/结算）
    errAt = phase; errTone = 'mute'; action = '重新提一张';
  }
  var steps = CHAIN_KEYS.map(function (k, i) {
    var s = i < phase ? 'done' : (i === phase ? 'now' : '');
    if (i === errAt) s = 'error' + (errTone ? ' ' + errTone : '');
    return { k: k, s: s };
  });
  // 出路按钮不新造机制：nodecard 本来就有 action 槽和 bindaction，只是没人在停住态给它值。
  // 依据：官方 2.3「告知解决方案，使其有路可退」——光说「已退回」不算有路。
  return { steps: steps, action: action, errAt: errAt };
}

// 2026-09-24 C6（审核：最急的 4 处之①）：原来自写 ST_TEXT——「待提交」写成「待业务经理确认」、导出后写成「已完成」（计划导出不等于完成）。
// 改读服务端 st（state12 13 态），和详情页状态行同一个字、同一个颜色
const STV = require('../../utils/stview.js');

// 客户动线错位①：节点链只把灯点亮，客户看得懂"走到第几环"，看不懂"现在轮到谁、我要不要动"。
// 依据：微信官方《设计指南》2.1「告诉用户当前在哪、如何往下」；C 端状态时间线惯例（物流轨迹式，每一步配一句人话）。
// 口径：一句话说清「等谁 + 客户要不要动」，≤20 字；不重复 stText 已经说过的。
// 不重复状态标已经说过的字（标说"等谁"，这句说"下一步 / 你要不要动"）
function nextText(st, exp) {
  if (st === 'customer_submitted') return '确认前你还可以改或撤';
  if (st === 'approved') return exp ? '可安排车辆来提货' : '我们正在排提货申请单，排好通知你';
  // 2026-09-26 72（用户令：锁货锁价取消 3 天期限）：原「满 3 天未提货自动退回」删掉，锁价单这一行不再写时限
  if (st === 'rejected') return '改好后可重新提交';
  if (st === 'canceled') return '需要的话可以重新提';
  return '';
}

function fmtTime(t) {
  if (!t) return '';
  // 一律按北京时间显示（stampShort 给 "MM-DD HH:MM"，北京口径）
  const s = stampShort(t);   // 例：09-16 17:22
  if (!s) return '';
  return sameDayCN(t) ? ('今天 ' + s.slice(6)) : s;
}

const idOf = e => e.currentTarget.dataset.id, planOf = (t, id) => (t.data.plans || []).find(x => x._id === id), goTab0 = () => require('../../utils/go.js').goTab('/pages/plan/index');
module.exports = function () { return {
  data: {
    lite: require('../../utils/lite.js').lite(),
    gx: 0, gy: 0,
    loading: true, error: '', staleTip: '',   // 2026-10-04 夜（待改清单 #5）：铺快照时「正在更新…」，拉新失败还留着旧内容时「缓存中」
    ntUnread: 0,   // 2026-10-05 乙组 E14：通知行角标
    plans: [], shown: [], seg: 'live', focusCode: '', cntAll: 0, sumW: '0.000', cntLive: 0, busyId: '',
    // 2026-09-23 待办 1.4 K3：公司卡 + 员工管理
    co: null, staffOpen: false, staff: { applicants: [], members: [] },
    meName: '', meCompany: '', maskPhone: '', cardStats: null   // 2026-09-23 待办 1.11 G7：工牌卡
  },


  // 2026-09-28 C3：定位通知里那一张——不在当前分段就切过去，滚过去、柔光高亮，接着进详情
  applyTodoLocate() {
    const loc = this._loc; if (!loc) return; this._loc = null;
    const c0 = loc.codes[0], plans = this.data.plans || [];
    const hit = plans.filter(x => x.code === c0 || x.schemeCode === c0)[0];
    if (!hit) { wx.showToast({ title: '这一笔已处理或不在列表里', icon: 'none' }); return; }
    const seg = hit.live ? 'live' : 'done';
    this.setData({ seg: seg, shown: plans.filter(x => seg === 'done' ? !x.live : x.live), focusCode: hit.code });
    wx.nextTick(() => wx.pageScrollTo({ selector: '.todofocus-wrap', duration: 300 }));
    require('../../utils/todolocate.js').openAfterFocus('myplan', loc, c0, '/pages/detail/index?plan=' + hit._id + '&from=myplan');
  },
  // 2026-09-23 待办 3.3（规格 §六之二，审核定 A）：进详情「计划版」；navigateTo 保留本页，返回时展开态还在
  openFullDoc(e) {
    const id = idOf(e);
    if (!id) return;
    go('navigateTo', '/pages/detail/index?plan=' + id + '&from=myplan', { what: '单据详情', hard: true });
  },
  onLoad(q) {
    wx.setNavigationBarTitle({ title: '我的计划' });   // 2026-09-24 C2 批 B（施工单 3-1 / 3-3 / 3-5、导航地图定稿标题）：标题由逻辑页自己设（外壳页 json 标题为空，挂在别的槽里也对）
    // 2026-09-23 待办 1.4 K3：订阅消息「有人申请加入」点进来带 ?staff=1，公司卡取回来后自动打开员工管理
    this._openStaff = !!(q && q.staff === '1');
    require('../../utils/todolocate.js').locateFromQuery('myplan', q);   // 2026-09-28 C3：服务通知 ?locate=计划号
    this.load(); this.setData({ previewing: isPreview() && ((peekMe() || {}).role || 'admin') === 'admin' }); },
  onShow() {
    require('../../utils/route.js').restoreCtx(this, '/pages/myplan/index');   // 2026-10-04 乙组 E10：父页被重建时恢复筛选 / 滚动 / 定位（一次性钥匙）
    this._loc = require('../../utils/todolocate.js').takeLocate('myplan') || this._loc;
    var tb = this.selectComponent('#tabbar'); if (tb && tb.refresh) tb.refresh(); if (this._loaded && (!live.fresh(this) || this._loc)) this.load(); live.stop(this._live);   // 2026-10-16 R14：15 秒内刚成功读过不重拉（10-17 审核：带回程定位钥匙时照拉，d462）
     this._live = live.start(() => { this.load(); this.loadNotice(true); });
    this.loadCo(); this.loadNotice(); },

  // 2026-10-05 乙组 E14：通知行角标（同「我的」页，utils/notice.js 一份）
  loadNotice(force) {
    require('../../utils/notice.js').unread(force).then(n => this.setData({ ntUnread: n }));
  },
  goNotices() { go('navigateTo', '/pages/notices/index', { what: '通知', hard: true }); },

  // ---- 2026-09-23 待办 1.4 K3 公司卡 / 员工管理 ----
  loadCo() {
    call('qCompanyStaff').then(d => {
      const fmt = x => Object.assign({}, x, { atText: x.at ? require('../../utils/fmt.js').mdOf(x.at) : '' });   // 09-23 这样
      this.setData({ co: d && d.company ? { company: d.company, isOwner: !!d.isOwner, count: d.count || 0, pendingCount: d.pendingCount || 0 } : null,
        staff: { applicants: ((d && d.applicants) || []).map(fmt), members: ((d && d.members) || []).map(fmt) } });
      if (this._openStaff && d && d.isOwner) { this._openStaff = false; this.openStaff(); }
    }).catch(() => this.setData({ co: null }));
  },
  // 2026-09-23 待办 1.11 G7：面板三格（原顶部 mp-sum 那组数，按公司归属）；单位写进标签、吨 3 位小数带千分位
  _cardStats() {
    const d = this.data;
    const me = peekMe() || {};
    const p = String(me.phone || '');
    this.setData({
      meName: String(me.name || ''), meCompany: String(me.company || ''),
      maskPhone: /^\d{11}$/.test(p) ? p.slice(0, 3) + '****' + p.slice(7) : '',
      cardStats: [{ k: '累计提计划（张）', v: String(d.cntAll || 0) },
        { k: '累计（吨）', v: String(d.sumW || '0.000').replace(/^(\d+)/, m => m.replace(/\B(?=(\d{3})+(?!\d))/g, ',')) },
        { k: '进行中（张）', v: String(d.cntLive || 0) }]
    });
  },
  // 2026-10-05 E13：搜索入口 → 分包搜索页
  goSearch() { go('navigateTo', '/pages/search/index', { what: '搜索' }); },
  goProfile() { go('navigateTo', '/pages/register/index?mode=edit', { what: '账号资料', hard: true }); },
  openStaff() {
    if (!this.data.co || !this.data.co.isOwner) return;   // 员工的卡不可点
    this.setData({ staffOpen: true });
    this._tabHide(true);   // 弹层开着页签条退场（preflight【二十一】）
    // 第一次打开员工管理时顺带请求订阅「有人申请加入时提醒我」，不在注册时一次要两个（规格 §三）
    if (!this._askedSub) { this._askedSub = true; askNotice().catch(() => {}); }
  },
  closeStaff() { this.setData({ staffOpen: false }); this._tabHide(false); },
  _tabHide(on) {
    // 挂在外壳页槽里时没有 #tabbar，用宿主页的真页签条（pagecomp 给的 getTabBar；同 customer）
    const tb = this.selectComponent('#tabbar') || (typeof this.getTabBar === 'function' && this.getTabBar());
    if (tb) tb.setData({ hide: !!on });
  },
  passJoin(e) {
    if (this._joinBusy) return;   // 防连点：上一笔还在路上
    this._joinBusy = true;
    submitFlow('reviewCompanyJoin', { id: e.currentTarget.dataset.id, pass: true })
      .then(() => { this._joinBusy = false; wx.showToast({ title: '已同意', icon: 'success' }); this.loadCo(); })
      .catch(err => { this._joinBusy = false; alert('没能同意', err); });
  },
  rejectJoin(e) {
    const id = idOf(e), n = e.currentTarget.dataset.n || '';
    // 2026-09-23 占位字统一（§85-3）：本文件 placeholder 只写字段名，不写举例 / 样例值 / 必填选填 / 规则说明
    modal({ title: '不同意 ' + n + ' 加入？', editable: true, placeholderText: '原因', confirmText: '不同意', success: m => {
      if (!m.confirm) return;
      if (this._joinBusy) return;
      this._joinBusy = true;
      submitFlow('reviewCompanyJoin', { id: id, pass: false, note: String(m.content || '').trim() })
        .then(() => { this._joinBusy = false; wx.showToast({ title: '已拒绝', icon: 'none' }); this.loadCo(); })
        .catch(err => { this._joinBusy = false; alert('没能拒绝', err); });
    } });
  },
  removeStaff(e) {
    const id = idOf(e), n = e.currentTarget.dataset.n || '';
    // 「之前提的计划不受影响」是真话：公司范围含已移除的人（服务端 loadCoIds），d154 验过
    modal({ title: '移除 ' + n + '？', content: '移除后' + n + '马上看不到公司的计划和存货。他之前提的计划不受影响。', confirmText: '移除', danger: true, success: m => {
      if (!m.confirm) return;
      if (this._joinBusy) return;
      this._joinBusy = true;
      submitFlow('removeCompanyStaff', { id: id })
        .then(() => { this._joinBusy = false; wx.showToast({ title: '已移除', icon: 'none' }); this.loadCo(); })
        .catch(err => { this._joinBusy = false; alert('没能移除', err); });
    } });
  },
  onHide() { live.stop(this._live); this._live = null; },
  onUnload() { live.stop(this._live); this._live = null; },
  onPullDownRefresh() { dropCache(); this.load(() => wx.stopPullDownRefresh()); },

  // 上次看到的内容，存本地给下次进页秒开（只存渲染要的字段）
  snapShow() {
    if (this._shown || this._hasData) return;
    let snap = null;
    try { const sk = require('../../utils/draft.js').snapKey('guestPlanSnap'); snap = sk ? wx.getStorageSync(sk) : null; } catch (e) { snap = null; }   // 返修 9：快照按身份存取
    if (!snap || !snap.d || !snap.t || Date.now() - snap.t > 12 * 3600 * 1000) return;
    this._shown = true;
    const plans = snap.d.plans || [];
    this.setData(Object.assign({}, snap.d, { loading: false, staleTip: '正在更新…',
      shown: plans.filter(x => this.data.seg === 'done' ? !x.live : x.live) }), () => this._cardStats());
  },
  snapSave() {
    try {
      const d = this.data, o = {};
      ['plans', 'cntAll', 'sumW', 'cntLive'].forEach(function (k) { o[k] = d[k]; });
      const sk = require('../../utils/draft.js').snapKey('guestPlanSnap'); if (sk) wx.setStorageSync(sk, { t: Date.now(), d: o });   // 返修 9
    } catch (e) { /* 存不下就只是没有秒开，不影响用 */ }
  },

  load(done) {
    // 2026-09-18 闪屏排查 · 嫌疑 3：原来每次 onShow 都先 loading:true 把内容清掉，
    // 切过来、30 秒轮询各闪一次。照看板 showSnap() 的做法：有快照先把上次的内容铺上，
    // 新数回来自然替换；只有第一次真没数时才亮加载态。**快照只拿来看，动账一律走服务端。**
    this.snapShow();
    this.setData({ loading: !this._hasData, error: '' });
    call('myPlans').then(list => {
      this._loaded = true;
      // 重建列表时沿用上一次的展开态（2026-09-20）。依据：微信官方《设计指南》2.1
      //「导航需要告诉用户……如何回去」——返回后还在原来那一屏，才谈得上"回得去"。
      // （"大厂列表返回停在原位"是行业通行惯例，未能对实物核验，不作依据。）
      // onShow 会无条件 load()，写死 open:false 的话，从计划页返回、或实时推送刷新一次，
      // 客户展开的卡全部合上——他正看着的那张就没了。
      const openWas = {};
      (this.data.plans || []).forEach(x => { if (x.open) openWas[x._id] = 1; });
      const shaped = (list || []).map(p => {
        const st = p.status || 'pending';
        const exp = p.exported === true;
        let stText = STV.label(p.st);
        // 客户动线错位④：锁价满 3 天系统自动退回，客户没做过任何动作，标成「已撤回」等于把
        // 系统的动作说成他的动作（官方 2.3「杜绝用户莫名其妙」）。分开说：到期是到期，撤回是撤回。
        if (st === 'canceled' && p.lockExpired) stText = STV.label(p.st) + '　锁价已到期';
        // 问734：先锁量后补价——待定价／待确认价各一个状态，补价的人只看到「补价」
        const pPend = st === 'locked' && p.lockMode === true && p.priceState === 'pending';
        const pConf = st === 'locked' && p.lockMode === true && p.priceState === 'confirming';
        if (pPend) stText = '待定价'; else if (pConf) stText = '待确认价';
        // 车辆明细：单车放 trucks[0]，多车逐辆；价格已被服务端剥掉，这里也不显示
        const trucks = (p.trucks && p.trucks.length ? p.trucks : [{
          truckNo: p.truckNo || '', driver: p.driver || '', driverPhone: p.driverPhone || '',
          rows: p.rows || []
        }]).map(t => ({
          plate: t.truckNo || ((t.prov || '') + (t.plateBody || '')),
          driver: t.driver || '', driverPhone: t.driverPhone || '', phoneText: groupPhone(t.driverPhone),   // 走查 P5
          rows: (t.rows || []).map(r => ({
            disp: specShort(r.spec), grade: r.grade || '',
            pieces: Math.max(0, Math.round(Number(r.pieces || 0))),
            wText: Number(r.weight || 0).toFixed(3)
          }))
        }));
        return {
          _id: p._id, rev: p.rev,   // 2026-09-24 第 1-2 批 F12：带上版本号，抢先类提交时回传 seenRev
          code: p.code || p.schemeCode || '', schemeCode: p.schemeCode || '',
          st: st, stText: stText, tone: STV.tone(p.st),
          w: Number(p.totalWeight || 0).toFixed(3),
          submitText: fmtTime(p.createTime),
          note: st === 'rejected' ? (p.reviewNote || '已退回')
            : (st === 'canceled' && p.lockExpired) ? '满 3 天未出提货申请单'
            : (st === 'approved' && exp && p.code ? ('提货申请单 ' + p.code) : ''),
          // 客户动线错位⑤：客户卡住时得有"找谁"的出口。业务经理是这张计划上他自己选的那位。
          // 依据：微信官方《设计指南》2.3「杜绝用户莫名其妙又无处可去」；C 端异常态给客服/联系入口惯例。
          // 服务端还没下发 salesName/salesPhone 时整条入口不出现（优雅降级，不显示空的或「未知」）。
          salesName: p.salesName || '',
          salesPhone: p.salesPhone || '',
          canCall: !!p.salesPhone,
          // 这几种态是客户最会卡住、最需要找人的：被退回、锁价到期、已结算不给撤
          needHelp: st === 'rejected' || !!p.lockExpired || !!p.saleSettled,
          canCancel: st === 'customer_submitted',
          // 锁价档（2026-09-20 N1）：他在这一页原来被警告「满 3 天未提货自动退回」（2026-09-26 72 已取消期限），
          // 而这一页原来三个按钮是「去修改 / 撤回 / 申请撤回」——**没有一个是「去提货」**。
          // 解法藏在「提计划」页签里某张卡的 actionsheet 里，而那个页签名完全不提示能对已锁的单动手。
          // 最坏的一种：他以为唯一出路是「撤回」——而撤回恰恰是他最不想要的结果。
          // 这里补上同一个动作的近路（复用 fillLockTrucks / issuePickup，不新造接口）；
          // pages/plan 那份列表一条不删——这是加近路，不是搬走。
          canLockAct: st === 'locked' && !pPend && !pConf,   // 问734：没定价的不能补司机、不能提货
          canFillPrice: pPend,
          priceRows: pPend ? (function () { const by = {}, out = []; (p.rows || []).forEach(function (r) { if (!r.spec) return; if (!by[r.spec]) { by[r.spec] = { spec: r.spec, disp: specShort(r.spec), wn: 0 }; out.push(by[r.spec]); } by[r.spec].wn += Number(r.weight) || 0; }); return out.map(function (r) { return { spec: r.spec, disp: r.disp, w: r.wn.toFixed(3) }; }); })() : [],
          // 司机四项齐不齐：服务端出提货申请单时本来就拦（plan:316 口径），
          // 不齐就把按钮压灰、原因写在按钮上，别让他点一次才知道（§0.26）。
          lockReady: (function () {
            const ts = Array.isArray(p.trucks) && p.trucks.length
              ? p.trucks
              : [{ truckNo: p.truckNo, driver: p.driver, driverPhone: p.driverPhone, driverIdNo: p.driverIdNo }];
            return ts.every(function (t) {
              return String((t && t.truckNo) || '').trim() && String((t && t.driver) || '').trim()
                && String((t && t.driverPhone) || '').trim() && String((t && t.driverIdNo) || '').trim();
            });
          })(),
          // 规格① 第七节：业务经理确认之前直接撤；**确认之后**货可能已经在备了，撤回要领导批。
          // 已开结算的连申请都不给提——钱已经结了，撤回等于把一笔已结算的账凭空抹掉。
          canAskWithdraw: ['pending', 'approved', 'locked'].indexOf(st) >= 0 && !p.saleSettled,
          settledNoWithdraw: !!p.saleSettled,
          withdrawReq: p.withdrawReq || null,
          // 2026-09-10 已导出提货申请单的计划算完成，不再计入"进行中"
          live: st === 'customer_submitted' || st === 'pending' || (st === 'approved' && !exp),
          open: !!openWas[p._id],
          trucks: trucks,
          nextText: nextText(st, exp),
          chain: (pPend || pConf) ? ['提交', '领导批', '补价', '确认价', '提货'].map(function (k, i) { return { k: k, s: i < (pPend ? 2 : 3) ? 'done' : (i === (pPend ? 2 : 3) ? 'now' : '') }; }) : buildChainMy({ st: st, exported: exp }).steps,
          action: buildChainMy({ st: st, exported: exp }).action
        };
      });
      this.setData({
        loading: false, staleTip: '',
        plans: shaped,
        shown: shaped.filter(x => this.data.seg === 'done' ? !x.live : x.live),
        cntAll: shaped.length,
        sumW: shaped.reduce((s, p) => s + Number(p.w), 0).toFixed(3),
        cntLive: shaped.filter(p => p.live).length
      }, () => this._cardStats());
      this.applyTodoLocate();
      this._hasData = true; live.ok(this);
      this.snapSave();
      done && done();
    }).catch(err => {
      this.setData({ loading: false, error: this._hasData ? '' : String((err && err.message) || err), staleTip: (this.data.plans || []).length ? '缓存中' : '' });   // 待改清单 #5：旧内容还在屏上就标缓存中
      done && done();
    });
  },

  retry() { this.load(); },

  // 点一条：展开/收起车辆货物明细
  toggle(e) {
    const id = idOf(e);
    const plans = this.data.plans.map(p => p._id === id ? Object.assign({}, p, { open: !p.open }) : p);
    // 2026-09-20 修：界面渲染的是 shown（wxml:23），原来只 setData(plans)，
    // shown 里还是旧对象——**点卡展开根本没反应**。两个一起更新（shown 由 plans 按当前分段过滤而来）。
    this.setData({ plans: plans, shown: plans.filter(x => this.data.seg === 'done' ? !x.live : x.live) });
  },

  // 2026-09-23 待办 C1：撤回 / 申请撤回 / 撤回申请 / 改后重提 挪进计划详情钉底栏（utils/planActs.js），卡上不再办
  // 走查 H23：进行中 / 已完成 分段
  pickSeg(e) {
    const seg = e.currentTarget.dataset.s || 'live';
    this.setData({ seg: seg, shown: (this.data.plans || []).filter(x => seg === 'done' ? !x.live : x.live) });
  },

  // 错位⑤：一键联系这张计划的业务经理。没有电话时入口本身不渲染，走不到这里。
  callSales(e) {
    const ph = String(e.currentTarget.dataset.ph || '').trim();
    if (!ph) return;
    wx.makePhoneCall({ phoneNumber: ph, fail: () => {} });
  },

  // 去改：业务经理确认前可改，跳提计划页（那页带「我的计划」可编辑）
  onCardAction() {},
  // 补司机车牌：落到**那一张单**的补司机态（plan:139 已就绪，带 edit=<id>&mode=lockfill）。
  // 措辞和 plan 那边一个字不差——同一个动作在两个地方出现，名字不一样他会以为是两件事。
  goLockFill(e) {
    const id = idOf(e);
    if (!id) return;
    try { getApp().globalData.planEdit = { id: id, mode: 'lockfill' }; } catch (e) {}   // 2026-09-24 C13-5（审核定）：改哪张用一次性暂存参数，提计划按页签进
    goTab0();
  },
  // 去提货（锁货单出提货申请单）：就地弹确认，不跳页。
  // 2026-09-23 待办 C1：动作搬进 utils/planActs.js（详情钉底栏同一个函数）。四项不齐的卡按钮是灰的、点不动，服务端那道拦一条没减
  // 问734：补价半屏（待定价的锁货单；提交走 fillPlanPrice，办完刷新）
  openPrice(e) {
    const id = idOf(e);
    const p = planOf(this, id);
    if (!p || !p.priceRows || !p.priceRows.length) return;
    this._priceId = id;
    this.setData({ priceOpen: true, priceRows: p.priceRows, priceCode: p.code }); this._tabHide(true);   // 问1168-03：补价半屏开时藏页签条（d478）
  },
  closePrice() { this.setData({ priceOpen: false }); this._tabHide(false); },
  onPriceSubmit(e) {
    const id = this._priceId;
    const p = planOf(this, id);
    this.setData({ priceOpen: false }); this._tabHide(false);
    if (p) PA.submitPrice({ _id: id, schemeCode: p.schemeCode || '' }, (e.detail && e.detail.prices) || {}, PA.hostOf(this));
  },
  issuePickupHere(e) {
    const id = idOf(e);
    const p = planOf(this, id);
    if (!id) return;
    PA.issuePickup({ _id: id, schemeCode: (p && p.code) || '' }, PA.hostOf(this));
  },
  // N2（2026-09-20）：点某一张具体的单的「去修改」，原来只 navigateTo 到计划页顶部、
  // 他得自己在列表里再找一遍那一张。目标端已就绪（plan:139 接 edit/mode），这里把 id 传上去就行。
  goEdit(e) {
    const id = e && e.currentTarget && e.currentTarget.dataset.id;
    try { getApp().globalData.planEdit = id ? { id: id, mode: 'mine' } : null; } catch (e) {}   // 2026-09-24 C13-5（审核定）：改哪张用一次性暂存参数，提计划按页签进
    goTab0();
  },
  // 去提新计划
  goPlan() { goTab0(); },   // 2026-09-24 C13-5：提计划是客户页签，按页签进
  okSign(text) {
    const c = this.selectComponent('#ok');
    if (c) c.play(text); else wx.showToast({ title: text, icon: 'success' });
  },
  // 走查 R4：运维预览成客户时，给一条退回自己视角的出口
  exitPreview() {
    setPreview(false);
    setRole('admin');
    go('reLaunch', '/pages/mine/index', { what: '我的', hard: true });
  },
  logout() { require('../../utils/user.js').askLogout(); }
}; };
