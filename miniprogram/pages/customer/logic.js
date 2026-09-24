// 2026-09-24 C2（路由表-C2-v2 §一-④）：原 pages/customer/index.js 的全部逻辑搬到这里，一份两用——
// 原页 Page(require('./logic.js')())；stock 槽里的 components/pg-spot 用 pagecomp(require(...)(), ...)。导出工厂：每次给一份新对象（app.js 会就地包 Page 选项，不能共享）
// 客户·现货一览：各规格现货结存（吨）+ 按型号查余量，无金额/流水/客户信息
const { call, dropCache, modal, alert } = require('../../utils/api.js');
const { submitFlow } = require('../../utils/submitFlow.js');   // 2026-09-24 C2 F11：写动作走三态（提交编号、连点、结果未明、提交时）
const { go } = require('../../utils/go.js');   // 跳转兜底：失败不许静默（全项目一份）
const live = require('../../utils/live.js');
const { SPEC_NAMES, specShort } = require('../../utils/specs.js');
const orgask = require('../../utils/orgask.js');   // 2026-09-23 待办 0.7 R5：页顶补资料提示条
const { fetchMe } = require('../../utils/user.js');
const { FREIGHT } = require('../../utils/freight.js');   // 2026-09-23 待办 1.14（D15）：今日报价的地区列表（运费由服务端按它算）
const DQ_KEY = 'dqRegion';   // 客户自己改过的送货地区，记在本机

// 「我的存货」卡副行（2026-09-23 待办 0.7 S4，规格-客户存货入口 §二）：按状态只说最要紧的一件，驳回优先
const CS_WAIT = { pending_approval: '等领导审批', keeper_export: '等库管导出通知单', wenxi_pending: '等闻喜库核实', keeper_confirm: '等库管确认' };
function mineLine(d) {
  const jobs = (d && d.jobs) || [];
  const bal = (d && d.balance) || {};
  const avail = Object.keys(bal).reduce(function (s, k) { return s + Math.max(0, Number((bal[k] || {}).weight || 0)); }, 0);
  const rej = jobs.filter(function (j) { return j.st && j.st.code === 'rejected' && j.st.role === 'guest'; });   // 2026-09-24 C9：客户不再下发 currentRole，按 st 认
  if (rej.length) return { text: rej.length + ' 张被驳回，要改了重提', dot: true };
  const open = jobs.filter(function (j) { return !!CS_WAIT[j.status]; });
  if (open.length === 1) return { text: (open[0].code || '') + ' 等' + CS_WAIT[open[0].status].slice(1), dot: false };
  if (open.length >= 2) return { text: '可用 ' + avail.toFixed(3) + ' 吨 · ' + open.length + ' 张在办理', dot: false };
  if (avail > 0.0005) return { text: '可用 ' + avail.toFixed(3) + ' 吨', dot: false };
  return { text: MINE_EMPTY, dot: false };
}
const MINE_EMPTY = '寄存在库的货，可申请入库、出库';

module.exports = function () { return {
  data: {
    dq: null, dqCat: 0, dqRegions: [], dqRegionIdx: 0,   // 2026-09-23 待办 1.14：今日报价
    // 光斑跟手机倾斜（L7），由 app.js 的 Page 包装统一喂
    gx: 0, gy: 0,

    loading: true, error: '',
    total: '0.000', kinds: 0, lockedTotal: '0.000',
    kw: '', shown: [],
    broadcasts: [], asOf: '',
    // 行情详情弹层（2026-09-19 弹层化）：原来 navigateTo 去 pages/market 整页，客户点一条行情被甩走、还得自己退回来。
    // 现在就地开弹层，数据直接用现成的 broadcasts[qIdx]，不新增字段。pages/market 保留不删，回退＝改回 navigateTo。
    qOpen: false, qIdx: -1,
    // 2026-09-23 待办 0.7：页顶补资料提示条（R5）、「我的存货」卡副行（S4）；取不到时副行用空态文案，不显示 0 吨
    profReq: null, mineText: MINE_EMPTY, mineDot: false
  },

  // 2026-09-23 待办 0.7 R6：撤掉 onLoad 里的 checkCompany()——它每进一次现货页就弹输入框、走 setCompany 直接绑定不经审批；
  // 客户四个页签间是 reLaunch 切换，等于每切一次都弹。现由页顶提示条 + app.js 限频弹窗（utils/orgask.js）接管，
  // 服务端 setCompany 入口也已断。下面两个函数留着不调，回退＝把 checkCompany() 加回 onLoad（服务端也要放回白名单）。
  onLoad() { this.load(); },

  // 老客户账号补公司全称：注册须填公司了，历史 guest 账号还没绑定的，进店时补一次。
  // 用原生可编辑弹窗，不占页面、无需样式（.wxss 归 UI 线）。绑定一次即锁定，改要找管理员。
  checkCompany() {
    call('me').then(d => {
      const u = d && d.user;
      if (!u || u.role !== 'guest' || String(u.company || '').trim()) return;
      this._promptCompany();
    }).catch(() => {});
  },
  _promptCompany() {
    modal({
      title: '请补全公司全称',
      editable: true,
      // 2026-09-23 占位字统一（§85-3）：本文件 placeholder 只写字段名，不写举例 / 样例值 / 必填选填 / 规则说明
      placeholderText: '公司全称',
      confirmText: '绑定', cancelText: '稍后',
      success: m => {
        if (!m.confirm) return;
        const company = String(m.content || '').trim();
        if (company.replace(/\s/g, '').length < 4) {
          wx.showToast({ title: '公司全称至少 4 个字', icon: 'none' });
          setTimeout(() => this._promptCompany(), 900); return;
        }
        wx.showLoading({ title: '绑定中', mask: true });
        submitFlow('setCompany', { company }).then(() => {
          wx.hideLoading(); wx.showToast({ title: '已绑定', icon: 'success' });
        }).catch(err => {
          wx.hideLoading();
          if (err && err.unknown) { alert('', err, { form: true }); return; }   // 2026-09-24 F11 话术（设计复核 202，审核定）①：结果未明不说「绑定失败」
          modal({ title: '绑定失败', content: String((err && err.message) || err),
            showCancel: false, success: () => this._promptCompany() });
        });
      }
    });
  },
  // 实时库存（2026-09-05）：单据一变自动重取
  onShow() {
    var tb = this.selectComponent('#tabbar') || (typeof this.getTabBar === 'function' && this.getTabBar()); if (tb && tb.refresh) tb.refresh(); live.stop(this._live); this._live = live.start(() => this.load());
    this.loadMine(); },
  // 2026-09-23 待办 0.7：提示条和「我的存货」卡各取各的，取失败互不影响、也不影响现货
  loadMine() {
    Promise.all([fetchMe(), call('myProfileReq')]).then(([me, d]) => this.setData({ profReq: orgask.bar(me, d) }))
      .catch(() => this.setData({ profReq: null }));
    call('custStockList').then(d => { const m = mineLine(d); this.setData({ mineText: m.text, mineDot: m.dot }); })
      .catch(() => this.setData({ mineText: MINE_EMPTY, mineDot: false }));
  },
  profAct() {
    const q = this.data.profReq;
    if (!q) return;
    if (q.act === 'cancel') orgask.cancelReq(q.id, () => this.loadMine());   // 2026-09-23 返修 F1：bar() 给的字段叫 id
    else orgask.goFix();
  },
  goMine() { go('navigateTo', '/pages/custstock/index', { what: '我的存货', hard: true }); },
  onHide() { live.stop(this._live); this._live = null; },
  onUnload() { live.stop(this._live); this._live = null; },
  retry() { this.load(); },   // 2026-09-24 审核 A：出错态那一行点了重试
  onPullDownRefresh() { dropCache(); this.load(() => wx.stopPullDownRefresh()); },

  // 上次看到的内容，存本地给下次进页秒开（只存渲染要的字段）
  snapShow() {
    if (this._shown || this._hasData) return;
    let snap = null;
    try { const sk = require('../../utils/draft.js').snapKey('guestSpotSnap'); snap = sk ? wx.getStorageSync(sk) : null; } catch (e) { snap = null; }   // 返修 9：快照按身份存取
    if (!snap || !snap.d || !snap.t || Date.now() - snap.t > 12 * 3600 * 1000) return;
    this._shown = true;
    this.setData(Object.assign({}, snap.d, { loading: false }));
  },
  snapSave() {
    try {
      const d = this.data, o = {};
      ['shown', 'kinds', 'total', 'lockedTotal', 'broadcasts', 'asOf'].forEach(function (k) { o[k] = d[k]; });
      const sk = require('../../utils/draft.js').snapKey('guestSpotSnap'); if (sk) wx.setStorageSync(sk, { t: Date.now(), d: o });   // 返修 9
    } catch (e) { /* 存不下就只是没有秒开，不影响用 */ }
  },

  // 2026-09-23 待办 1.14（D15）：今日报价块
  _setDq(dq) {
    const labels = FREIGHT.map(x => x.label);
    const cats = (dq && dq.cats) || [];
    this.setData({ dq: dq || null, dqRegions: labels, dqRegionIdx: Math.max(0, labels.indexOf((dq && dq.region) || '')),
      dqCat: Math.min(this.data.dqCat || 0, Math.max(0, cats.length - 1)) });
  },
  onDqCat(e) { this.setData({ dqCat: Number(e.currentTarget.dataset.i) || 0 }); },
  onDqRegion(e) {
    const label = this.data.dqRegions[Number(e.detail.value)];
    if (!label) return;
    try { wx.setStorageSync(DQ_KEY, label); } catch (err) {}
    call('qGuestQuotes', { region: label }).then(q => this._setDq(q && q.dq)).catch(() => wx.showToast({ title: '报价没刷新出来，稍后再试', icon: 'none' }));
  },
  load(done) {
    // 2026-09-18 闪屏排查 · 嫌疑 3：原来每次 onShow 都先 loading:true 把内容清掉，
    // 切过来、30 秒轮询各闪一次。照看板 showSnap() 的做法：有快照先把上次的内容铺上，
    // 新数回来自然替换；只有第一次真没数时才亮加载态。**快照只拿来看，动账一律走服务端。**
    this.snapShow();
    this.setData({ loading: !this._hasData, error: '' });
    let _rg = ''; try { _rg = wx.getStorageSync(DQ_KEY) || ''; } catch (e) {}
    Promise.all([call('qGuestStock'), call('qGuestQuotes', _rg ? { region: _rg } : {}).catch(() => ({ items: [], asOf: '' }))])
      .then(([d, q]) => {
        const specs = (d.specs || [])
          .filter(s => Number(s.left) > 0.0005)
          .map(s => ({
            spec: s.spec,
            sshort: specShort(s.spec),
            left: Number(s.left),
            leftText: Number(s.left).toFixed(3),
            // 件数（2026-09-05 用户要求客户页也显示件数）：服务端 qGuestStock 一直带着 pieces，只是没显示
            pieces: Math.max(0, Math.round(Number(s.pieces || 0))),
            bar: 0
          }));
        const maxLeft = Math.max.apply(null, specs.map(s => s.left).concat([1]));
        specs.forEach(s => { s.bar = Math.round(s.left / maxLeft * 100); });
        specs.sort((a, b) => {
          const ia = SPEC_NAMES.indexOf(a.spec), ib = SPEC_NAMES.indexOf(b.spec);
          return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
        });
        const total = specs.reduce((s, r) => s + r.left, 0);
        const lockedTotal = (d.locked || []).reduce((a, x) => a + Number(x.weight || 0), 0);
        this._all = specs;
        this.setData({ loading: false, kinds: specs.length, total: total.toFixed(3), lockedTotal: lockedTotal.toFixed(3) });
        this.applyFilter();
        this.buildBroadcast((q && q.items) || [], (q && q.asOf) || '');
        this._setDq(q && q.dq);   // 2026-09-23 待办 1.14（D15）
        this._hasData = true;
        this.snapSave();
        done && done();
      })
      .catch(err => {
        // 2026-09-24 审核 A：取不到（含读开关关着「系统维护中」）时大数字和规格数都换「—」，别让人以为库里没货；原因显示在大数字下面
        this.setData({ loading: false, error: String((err && err.message) || err), total: '—', kinds: '—' });
        done && done();
      });
  },

  goPlan() {
    require('../../utils/go.js').goTab('/pages/plan/index');   // 2026-09-24 C13-4：提计划是客户的页签，按页签进（R11）
  },

  goLock() {
    try { getApp().globalData.planEdit = { lock: true }; } catch (e) {}   // 2026-09-24 C13-4：锁货入口用一次性暂存参数带过去
    require('../../utils/go.js').goTab('/pages/plan/index');
  },

  // 底部切换：去「我的」（已提计划流水）

  onSearch(e) {
    this.setData({ kw: e.detail.value });
    this.applyFilter();
  },
  clearKw() {
    this.setData({ kw: '' });
    this.applyFilter();
  },

  applyFilter() {
    const all = this._all || [];
    const raw = String(this.data.kw || '').trim();
    // 拉丁 f/F 是手机上最顺手的打法（键盘上就有），也归一到 Φ
    const kw = raw.replace(/^[fF]/, 'Φ')
      .replace(/[ФΦφфΦ]/g, 'Φ').replace(/[×xXхХ*]/g, '×').toUpperCase();
    if (!kw) { this.setData({ shown: all }); return; }
    // 纯数字（客户按占位符提示输「14」）当直径匹配，不能拿去裸串查找 ——
    // 那样「12」会把 Φ14×12000、Φ22×12000 这些定尺里带 12 的全捞出来，
    // 客户看到一堆不相干的规格，还以为库里就这些。
    const pureNum = /^\d{1,2}$/.test(kw);
    const diaOf = t => { const m = String(t || '').match(/(\d+(?:\.\d+)?)/); return m ? Number(m[1]) : 0; };
    const shown = all.filter(s => {
      if (pureNum) return diaOf(s.spec) === Number(kw);
      const t = String(s.spec).toUpperCase();
      const short = String(s.sshort).toUpperCase();
      return t.indexOf(kw) >= 0 || short.indexOf(kw) >= 0;
    });
    this.setData({ shown: shown });
  },

  // 行情播报：只用挂牌价的「涨跌」（差值、公开行情），绝不含绝对挂牌价/底价/成本。紧俏播报已下线（见下方 buildBroadcast）
  buildBroadcast(items, asOf) {
    const bc = [];
    const seen = {};
    // 涨跌：价格按「品类+直径」（不分长度），同一档只播一条
    items.forEach(it => {
      const key = it.cat + '|' + it.dia;
      if (it.chg && !seen[key]) {
        seen[key] = 1;
        const name = it.cat + ' Φ' + it.dia;   // 2026-09-19 文案(设计)：品类+直径当标题，撤「市场价上调/回调」——跟 ▲/▼ 重复
        const up = it.chg > 0;
        const av = Math.abs(it.chg);
        // 2026-09-19：只留涨跌(公开行情)，不带绝对价 mill —— 服务端也已不下发 mill，抓包也看不到。
        // sub「挂牌 xxx 元/吨」整条撤掉。版面/文案由设计处理，这里只保证数据里没有绝对价。
        bc.push({
          id: 'p' + key, tone: up ? 'up' : 'down',
          title: name,
          chgArrow: up ? '▲' : '▼',
          chgSign: up ? '+' : '−',
          chgDigits: String(av).split(''),
          spec: it.spec, dia: it.dia, cat: it.cat, chg: it.chg
        });
      }
    });
    // 紧俏播报已下线：现货吨数、近 7 天走货是内部信息，不对客户播（服务端也不再下发这些字段）。
    // 涨跌幅大的靠前
    bc.sort((a, b) => (Math.abs(b.chg || 0)) - (Math.abs(a.chg || 0)));
    this.setData({ broadcasts: bc.slice(0, 8), asOf: asOf });
  },

  openQuote(e) {
    const i = Number(e.currentTarget.dataset.i);
    if (!this.data.broadcasts[i]) return;
    this.setData({ qIdx: i, qOpen: true });
    this._tabHide(true);
  },
  // qIdx 不清：关闭动画还要渲染这一条，清了会闪成空壳
  closeQuote() { this.setData({ qOpen: false }); this._tabHide(false); },
  // 弹层开着把页签条藏掉：页签条 z-index 900 高于弹层 801，不藏会盖住弹层底部。
  // 本页的页签条是以组件形式嵌在 wxml 里（#tabbar），不是 getTabBar()，所以走 selectComponent。
  _tabHide(on) {
    // 2026-09-24 C2：挂在 stock 槽里时没有 #tabbar，用宿主页的真底栏（pagecomp 给的 getTabBar）
    const tb = this.selectComponent('#tabbar') || (typeof this.getTabBar === 'function' && this.getTabBar());
    if (tb) tb.setData({ hide: !!on });
  }
}; };
