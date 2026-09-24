const { fetchMe, peekMe, isBoss } = require('../../utils/user.js');
const { go } = require('../../utils/go.js');   // 跳转兜底：失败不许静默（全项目一份）
const { getRole, setRole, setPreview, ROLE_NAME, ROLE_DESC, tabsOf, canVisit,
        isPurchase, isSales, todoArg } = require('../../utils/role.js');
const { call, askNotice, alert } = require('../../utils/api.js');
const { submitFlow } = require('../../utils/submitFlow.js');   // 2026-09-24 C2 F11：写动作走三态（提交编号、连点、结果未明、提交时）
const modal = require('../../utils/api.js').modal || (o => wx.showModal(o));   // 走查 E7（桩里没有 modal 时退回系统弹窗）
const { specShort } = require('../../utils/specs.js');
const { loadPriced, fundUsed } = require('../../utils/price.js');
const { monthRange } = require('../../utils/fmt.js');   // 本月按北京时间
const { goTodo: goTodoNav } = require('../../utils/todonav.js');   // 待办跳转：全项目一份
const live = require('../../utils/live.js');   // 待办红点跟着别的手机的动作走（2026-09-09 第 21 条）
const orgask = require('../../utils/orgask.js');   // 2026-09-23 待办 0.7 R4：补资料提示条四态

const ORDER = ['boss', 'keeper', 'purchase', 'sales', 'admin', 'guest', 'wenxi'];
const thou = v => String(v).replace(/^(-?\d+)/, m => m.replace(/\B(?=(\d{3})+(?!\d))/g, ','));   // 2026-09-23 待办 1.11：面板数字千分位（规矩 6）

// 2026-09-23 待办 1.6 M8：「我的」页各入口按本机视角的开关，**全页只此一份**。
// 原来 render 和 pickRole 各写一遍，pickRole 漏了 canSettle / canSaleBill / canCustStock / bossOnly——
// 运维切成库管，卡上还挂着「结算」「开销售结算单」；切成领导，「经营报告」不出、「收发存」不消失，
// 预览看到的不是那个岗位真实看到的。两处都改成调它。
function roleFlags(role, me) {
  return {
    // 九宫格三个入口各归各岗（2026-08-30 拆岗）：指导价 → 物采；出库定价 → 业务经理；预付额度除客户外都能看
    canPrice: isPurchase(role),
    canQuote: isSales(role),
    // 2026-09-10 结算页从页签移为子页面，入口放这里（走查 R11：物采有「结算」页签，这里不再重复）
    canSettle: isSales(role),
    // 开销售结算单只给业务经理：定价、开单、四种导出都是他的活
    canSaleBill: isSales(role),
    // 预付额度页对三个业务岗只读——改额度是领导的事，页里那个保存按钮按 canFundEdit 显示
    canFund: role !== 'guest',
    canSfc: role === 'keeper' || role === 'boss' || role === 'admin',   // 收发存报表（马超 09-18：库管填）
    // 2026-09-23 待办 1.7 U9（审核定）：客户存货归公司领导范围，分公司/科室领导点进去永远是空的——这一行不给他
    // 2026-09-23 1.11 口径对齐（审核第 8 条）：改按权限表推（permtable.entryOk），不再单写「有单位标签就藏」；闻喜库走提货任务页、客户走自己的「我的存货」
    canCustStock: role !== 'guest' && role !== 'wenxi' && require('../../utils/permtable.js').entryOk({ role: role, orgUnit: (me && me.orgUnit) || '' }, 'custstock'),
    // 领导专属入口跟着**本机视角**走，运维切成库管预览时看到的就是库管真实看到的；服务端按 openid 认岗位，藏不藏都拦得住越权
    isBoss: role === 'boss' || role === 'admin',
    bossOnly: role === 'boss',
    isPurchaseView: role === 'purchase'   // 走查 R9：运维要看到「当前岗位」卡
  };
}

Page({
  data: {
    // 全局动效字段，由 app.js 的 Page 包装统一喂（utils/motion.js）：
    // gx/gy = 光斑跟手机倾斜的位移（L7）；pin = 切页签的进页转场（T1）
    gx: 0, gy: 0, pin: '',

    me: null, name: '', position: '', company: '',
    profReq: null,   // 规格②：自己那条待审的资料修改（姓名要领导批）
    role: '', roleName: '', roleDesc: '', roles: [], tabs: '', ustat: '',
    // 2026-09-23 待办 1.11 G3：工牌卡——单位行（内部岗 = 所属单位；运维 / 缺时空）、本人手机号打码、运维预览中、面板三格（null = 整块不出）
    orgLine: '', maskPhone: '', previewing: false, stats: null,
    // bossOnly：**只有领导**（不含运维）。2026-09-20 用户要「领导『我的』页精简」——
    // 要藏的那几项对运维仍然全留（运维顶班排查，看得越全越好）。
    // 为什么另起一个标而不改 isBoss：isBoss 是 `boss || admin`，待办红点那条链在用它（:88 :308），
    // 动它会连带改掉别的行为。**加一个标比改一个标安全。**
    bossOnly: false,
    isBoss: false, isAdmin: false, canPrice: false, canQuote: false, canFund: false, canSfc: false, todo: 0, todoUser: 0, todoReq: 0,
    canSaleBill: false, canCustStock: false,
    // 我的待办：mine 是卡在自己这儿的，others 只有领导/运维有（全链，每条标着卡在谁那儿）
    tdLoad: true, tdErr: false, tdMine: [], tdOthers: [], tdTotal: 0, tdMaxDays: 0,   // tdErr：走查 V8，接口失败不能显示成「暂无待办」
    // 销项发票导入弹层（2026-09-19 弹层化）：从待办「销项票没开」当场在本页开，零跳转
    siOpen: false, siWrite: false,
    // 进项发票核销弹层（2026-09-19 弹层化）：待办「进项票没核销」当场在本页开
    ivOpen: false, ivWrite: false,
    // 结算对账弹层（2026-09-20）：进项票弹层里「去导入结算单」就地开这个，不跳结算整页
    seOpen: false, seWrite: false,
    // 到货通知单弹层（2026-09-20）：内容在 components/arrival-sheet，这里只留开关和日期跨度
    arrOpen: false, arrFrom: '', arrTo: '',
    // 核实到货弹层（2026-09-20）：内容在 components/verify-sheet
    vfOpen: false, vfList: [],
    setOpen: false,   // 设置弹层（2026-09-20）：点开、改一下、关掉
    // 批量封账关闭（2026-09-20）：逐笔列出来看一眼再确认，不做"一键关掉全部"
    sealOpen: false, sealRows: [], sealWhy: '', sealErr: '', sealBusy: false, sealLoading: false,
    // ── 物采视角（C-26）──
    isPurchaseView: false,
    purchaseRecent: [],
    pHeroTons: '0.000',
    pHeroCars: 0,
    pHeroFund: '—',
    _firstShow: true
  },


  onHide() { this.setData({ pin: '' }); live.stop(this._live); this._live = null; },
  onUnload() { live.stop(this._live); this._live = null; },

  onShow() {
    this.loadProfReq();   // 规格②：有没有待审的资料修改
    if (this.data._firstShow) { this.setData({ pin: 'pagein', _firstShow: false }); }
    if (typeof this.getTabBar === 'function' && this.getTabBar()) this.getTabBar().refresh();
    // 从审批页批完一批返回时必须重算红点，不能被 8 秒节流挡着还显示旧数
    this._todoAt = 0;
    this.load();
    live.stop(this._live);
    this._live = live.start(() => { this._todoAt = 0; this.loadTodo(); this.loadBadge(); if (isPurchase(getRole())) this.loadPurchaseView(); });
  },

  load() {
    // 先用缓存画一版（零延迟），再一次 qPageBoot 全量刷新（09-10 性能优化）
    const cached = peekMe();
    if (cached) this.render(cached);

    call('qPageBoot', { page: 'mine' }).then(d => {
      if (!d) return;
      // 身份
      if (d.me !== undefined) this.render(d.me);
      // 待办卡片
      if (d.todo) {
        this.setData({
          tdLoad: false, tdErr: false,
          tdMine: (d.todo.mine) || [],
          tdOthers: (d.todo.others) || [],
          tdTotal: (d.todo.total) || 0,
          tdMaxDays: (d.todo.maxDays) || 0
        });
      } else {
        this.setData({ tdLoad: false });
      }
      // 红点（2026-09-23 待办 1.12 G5：服务端已按新口径算——运维分两块，其余只数本人提交的待审申请）
      if (d.badge !== undefined) {
        this._todoAt = Date.now();
        this._todoBoss = this.data.isBoss;
        this.setData({ todo: d.badge, todoUser: d.badgeUser || 0, todoReq: d.badgeReq || 0 });
      }
      // 2026-09-23 待办 1.11 G6：面板三格（物采用下面 p-hero 那组数，不走这里）
      // 2026-09-23 1.11 返修（隔离审查员）：运维预览别的岗时，服务端算的是**运维自己**的数——预览中面板三格不出
      if (!isPurchase(getRole())) this.setData({ stats: !this.data.previewing && Array.isArray(d.stats) && d.stats.length ? d.stats : null });
      // 物采视角
      if (d.purchaseFlow || d.config) {
        this._renderPurchaseView(d.purchaseFlow, d.config);
      }
    }).catch(() => {
      this.setData({ tdLoad: false, tdErr: true });
    });
  },

  // 从 qPageBoot 返回的数据渲染物采视角（09-10）
  _renderPurchaseView(flowData, configData) {
    // qPageBoot 的 purchaseFlow 就是 qFlow 的第一页数组（2026-09-11 审计：原来读 .list，永远是空）
    const all = Array.isArray(flowData) ? flowData : ((flowData && flowData.list) || []);
    const ins = all.filter(o => o.mode === 'in');
    let tons = 0, cars = 0;
    ins.forEach(o => {
      tons += (o.totalWeight || 0);
      cars += (o.items ? o.items.length : 1);
    });
    const recent = ins.slice(0, 5).map(o => ({
      _id: o._id,   // 走查 G20：点一行进单据详情
      code: o.code || '',
      weight: (o.totalWeight || 0).toFixed(3),
      specLine: (o.items || []).map(it => specShort(it.spec)).filter(Boolean).join('、') || '—',
      date: (o.date || '').slice(5) || ''
    }));
    const patch = {
      isPurchaseView: getRole() === 'purchase',   // 走查 R9：运维不按物采显示
      purchaseRecent: recent,
      pHeroTons: tons.toFixed(3),
      pHeroCars: cars
    };
    this.setData(patch);
    // 首屏那一页只有最近 20 条、也不带指导价：整月合计与预付额度一律交给 loadPurchaseView
    // 按全量单据 + 指导价重算（原来这里 fundUsed(all) 没传价格表，可用额度虚高）
    this.loadPurchaseView();
  },

  // 待办单独取：它要全量扫单据和计划，比身份慢，不该拖住整页
  loadTodo() {
    call('qTodo', todoArg()).then(d => {
      this.setData({
        tdLoad: false, tdErr: false,
        tdMine: (d && d.mine) || [],
        tdOthers: (d && d.others) || [],
        tdTotal: (d && d.total) || 0,
        tdMaxDays: (d && d.maxDays) || 0
      });
    }).catch(() => this.setData({ tdLoad: false, tdErr: true }));
  },
  // 走查 V8：待办没加载出来，点一下重取
  retryTodo() {
    this.setData({ tdLoad: true, tdErr: false });
    this.loadTodo();
  },

  // ── 待办卡片滑动：WXS 渲染层处理手势，回调同步索引 ──
  // 滑动后若一直没点，标记要自己过期：否则滑一下切卡（不产生 tap），
  auditDupCode() {
    wx.showLoading({ title: '扫描全量单据…' });
    submitFlow('auditDupCode').then(d => {
      wx.hideLoading();
      var lines = [];
      var cs = d && d.counters;
      lines.push('【counters 集合】' + (cs ? (cs.collection === true ? '存在' : cs.collection === false ? '⚠️ 不存在' : '未知') : '未知'));
      if (cs && cs.keys) cs.keys.forEach(function (k) { var hint = /^(RK|ZF)-/.test(k.key) ? '今日首单前正常' : '本月首单前正常'; lines.push('  ' + k.key + ' seq=' + (k.seq === null ? '无' : k.seq) + (k.docExists ? '' : ' ⚠️(' + hint + ')')); });
      lines.push('扫描：单据 ' + (d.totalOrders || 0) + ' / 计划 ' + (d.totalPlans || 0));
      var g1 = d.group1_dupCode || [], g2 = d.group2_dupTicket || [];
      var g3 = d.group3_codeTicketMismatch || [], g4 = d.group4_planOrderMismatch || [];
      var pdup = d.dupPlanCodes || [];
      lines.push('');
      var fmt = function (r) { return '  ' + r.date + ' ' + r.truck + ' ' + r.weight + '吨 ' + r.party + (r.voided ? ' 已废' : r.sealed ? ' 已封' : '') + (r.settle === 'settled' ? ' 已结' : ''); };
      lines.push('【1】code 重复：' + g1.length + ' 组');
      g1.forEach(function (g) { lines.push('⚠️ ' + g.tag + ' ×' + g.rows.length); g.rows.forEach(function (r) { lines.push(fmt(r)); }); });
      lines.push('【2】ticketNo 重复：' + g2.length + ' 组');
      g2.forEach(function (g) { lines.push('⚠️ ' + g.tag + ' ×' + g.rows.length); g.rows.forEach(function (r) { lines.push(fmt(r)); }); });
      lines.push('【3】code≠ticketNo：' + g3.length + ' 条');
      g3.slice(0, 20).forEach(function (r) { lines.push('  code=' + r.code + ' ticket=' + r.ticketNo + ' show=' + r.showCode + ' ' + r.date + ' ' + r.truck); });
      if (g3.length > 20) lines.push('  …共 ' + g3.length + ' 条，完整列表见导出');
      lines.push('【4】计划号≠单据号：' + g4.length + ' 条');
      g4.slice(0, 20).forEach(function (r) { lines.push('  单=' + r.showCode + ' 计划存=' + r.planOrderCode + ' ' + r.date + ' ' + r.truck); });
      if (g4.length > 20) lines.push('  …共 ' + g4.length + ' 条');
      var g5 = d.group5_exportOrphans || [];
      var g6 = d.group6_noPickupCode || [];
      lines.push('【5】exports 孤儿号：' + g5.length + ' 条');
      if (g5.length && g5[0] && g5[0].error) { lines.push('  ⚠️ ' + g5[0].error); }
      else { g5.slice(0, 20).forEach(function (r) { lines.push('  ' + r.code + ' ← ' + r.fileName + ' (' + r.by + ')'); }); }
      if (g5.length > 20) lines.push('  …共 ' + g5.length + ' 条，完整列表见导出');
      lines.push('【6】导不出提货申请单（无合法SJTH号）：' + g6.length + ' 条');
      g6.slice(0, 20).forEach(function (r) { lines.push('  ' + r.code + ' ' + r.date + ' ' + r.truck + ' ' + r.weight + '吨'); });
      if (g6.length > 20) lines.push('  …共 ' + g6.length + ' 条');
      if (pdup.length) {
        lines.push('【7】计划号重复：' + pdup.length + ' 组');
        pdup.forEach(function (g) { lines.push('⚠️ ' + g.code + ' ×' + g.plans.length); g.plans.forEach(function (p) { lines.push('  ' + p.status + ' → ' + (p.orderCode || '无')); }); });
      }
      var g8 = d.group8_closeAllLeak || [];
      lines.push('【8】closeAll 漏闭环（09-06 快照 bug）：' + g8.length + ' 条');
      g8.forEach(function (r) {
        var st = r.orderStatus ? ('wb=' + (r.orderStatus.wbConfirmed ? 'Y' : 'N') + ' wx=' + (r.orderStatus.wxStatus || '-') + ' settle=' + (r.orderStatus.settle || '-')) : '单据不存在';
        var line = '  计划=' + r.planCode + ' → order=' + (r.orderExists ? r.orderCode + ' ' + r.orderWeight + '吨 ' + st : r.orderId.slice(0, 8) + '… 不存在');
        if (r.relink && r.relink.status === 'auto') line += ' ✦可重挂→' + r.relink.targetCode;
        else if (r.relink && r.relink.status === 'manual') line += ' ⊘' + r.relink.reason;
        lines.push(line);
      });
      this._g8Data = g8;
      var autoLinks = g8.filter(function (r) { return r.relink && r.relink.status === 'auto'; });
      if (autoLinks.length) lines.push('\n✦ ' + autoLinks.length + ' 条可自动重挂（点"重挂"试跑）');
      var hasIssue = g1.length || g2.length || g3.length || g4.length || g5.length || g6.length || pdup.length || g8.length;
      if (!hasIssue) lines.push('\n✓ 未发现异常');
      this._auditData = d;
      var self = this;
      var role = getRole();
      var showRelink = autoLinks.length && (role === 'admin');
      // 2026-09-21 审核派：JH-202609-003 一次性确定性修复。第 8 组还列着它（孤儿）才给，运维才给。
      // 系统弹窗按钮最多 4 个字，写不下单号，所以在正文末尾点明这颗「修复」修的是哪一张。
      var showFix003 = role === 'admin' && g8.some(function (r) { return r.planCode === 'JH-202609-003' && !r.orderExists; });
      if (showFix003) lines.push('\n点「修复」＝把 JH-202609-003 挂到 SJTH-202609-007（盖章纸+库房台账+自检导出已确认同一车）');
      if (hasIssue) {
        modal({ title: '单号自检', content: lines.join('\n'), confirmText: showFix003 ? '修复' : showRelink ? '重挂' : '导出明细', cancelText: '关闭', success: function (res) {
          if (res.confirm && showFix003) self._fixJH003();
          else if (res.confirm && showRelink) self._relinkG8();
          else if (res.confirm) self._exportAudit();
        } });
      } else { alert(lines.join('\n')); }
    }).catch(function (err) { wx.hideLoading(); alert(String((err && err.message) || err)); });
  },
  _exportAudit() {
    var d = this._auditData;
    if (!d || !d.allRows) return;
    var hdr = 'code\tticketNo\t界面显示号\t日期\t车牌\t客户\t件数\t吨数\t状态\t结算\t计划号\t计划存的单号';
    var stat = function (r) { return r.voided ? '已废' : r.sealed ? '已封' : '在用'; };
    var tsvRows = [hdr];
    (d.allRows || []).forEach(function (r) {
      tsvRows.push([r.code, r.ticketNo, r.showCode, r.date, r.truck, r.party, r.pieces, r.weight,
        stat(r), r.settle || '', r.planCode, r.planOrderCode].join('\t'));
    });
    var content = tsvRows.join('\n');
    var fs = wx.getFileSystemManager();
    var fp = wx.env.USER_DATA_PATH + '/audit_codes.txt';
    fs.writeFileSync(fp, content, 'utf8');
    wx.shareFileMessage({ filePath: fp, fileName: '单号自检明细.txt',
      success: function () {},
      fail: function () { wx.setClipboardData({ data: content }); alert('已复制到剪贴板（分享失败）'); }
    });
  },
  // 身份已三方确认，点一下直接写，不再弹试跑（审核定）。写完重跑自检，第 8 组这条应当消失。
  _fixJH003() {
    var self = this;
    wx.showLoading({ title: '修复中…' });
    call('fixJH003', {}).then(function () {
      wx.hideLoading();
      alert('JH-202609-003 已挂到 SJTH-202609-007，重新运行自检');
      self.auditDupCode();
    }).catch(function (err) { wx.hideLoading(); alert('修复失败：' + String((err && err.message) || err)); });
  },
  _relinkG8() {
    var g8 = this._g8Data || [];
    var autos = g8.filter(function (r) { return r.relink && r.relink.status === 'auto'; });
    if (!autos.length) { alert('没有可自动重挂的条目'); return; }
    var first = autos[0];
    var desc = '计划 ' + first.planCode + ' → ' + first.relink.targetCode + '\n\n先试跑，确认无误再执行写入。';
    var self = this;
    modal({ title: '重挂试跑', content: desc, confirmText: '试跑', cancelText: '取消', success: function (res) {
      if (!res.confirm) return;
      wx.showLoading({ title: '试跑中…' });
      submitFlow('relinkPlan', { plan: first.planCode, target: first.relink.targetId }).then(function (d) {
        wx.hideLoading();
        var info = '试跑通过\n客户：' + d.match.party + '\n日期：' + d.match.planDate + '→' + d.match.orderDate + '\n吨数：' + d.match.weight + '\n规格：' + d.match.specs + '\n\n确认执行写入？';
        modal({ title: '确认重挂', content: info, confirmText: '执行', cancelText: '取消', success: function (r2) {
          if (!r2.confirm) return;
          wx.showLoading({ title: '写入中…' });
          submitFlow('relinkPlan', { plan: first.planCode, target: first.relink.targetId, apply: 'RELINK-GO' }).then(function () {
            wx.hideLoading();
            alert('重挂完成，重新运行自检');
            self.auditDupCode();
          }).catch(function (err) { wx.hideLoading(); alert('写入失败：' + String((err && err.message) || err)); });
        } });
      }).catch(function (err) { wx.hideLoading(); alert('试跑失败：' + String((err && err.message) || err)); });
    } });
  },
  logout() { require('../../utils/user.js').askLogout(); },
  // 设置弹层（2026-09-20）：两个纯显示态方法。上面那四个（goProfile/openNotice/pickRole/logout）一个没改。
  openSeal() {
    this.setData({ sealOpen: true, sealRows: [], sealWhy: '', sealErr: '', sealLoading: true });
    this._tabHide(true);
    call('qSealable', { kind: 'inNoPhoto' })
      .then(d => this.setData({ sealRows: (d && d.rows) || [], sealLoading: false }))
      .catch(err => this.setData({ sealLoading: false, sealErr: String((err && err.message) || err) }));
  },
  closeSeal() { if (this.data.sealBusy) return; this.setData({ sealOpen: false }); this._tabHide(false); },
  onSealWhy(e) { this.setData({ sealWhy: e.detail.value, sealErr: '' }); },
  doSeal() {
    const d = this.data;
    if (d.sealBusy || !d.sealRows.length) return;
    const why = String(d.sealWhy || '').trim();
    if (why.length < 2) { this.setData({ sealErr: '写一句为什么关掉（半年后翻账要靠它）' }); return; }
    this.setData({ sealBusy: true, sealErr: '' });
    submitFlow('sealTodo', { ids: d.sealRows.map(x => x.id), why: why })
      .then(r => {
        const n = ((r && r.done) || []).length;
        this.setData({ sealBusy: false, sealOpen: false });
        this._tabHide(false);
        modal({ title: '已关闭 ' + n + ' 笔', showCancel: false,
          content: '它们不再出现在待办里。账上的数一个没动；要放回来，在那张单的详情页点「重新打开」。' });
        this.loadTodo && this.loadTodo();
      })
      .catch(err => this.setData({ sealBusy: false, sealErr: String((err && err.message) || err) }));
  },

  openSettings() { this.setData({ setOpen: true }); this._tabHide(true); },
  closeSettings() { this.setData({ setOpen: false }); this._tabHide(false); },
  // 2026-09-23 待办 1.6 M4/M5：设置弹层里的两件运维专属，先关设置弹层再去——不许弹层叠弹层，返回时也不留开着的弹层
  setSeal() { this.closeSettings(); this.openSeal(); },
  setAiStats() { this.closeSettings(); this.goAiStats(); },
  // 协议两条照 pages/register:46 现成的一行，不另写
  openService() { go('navigateTo', '/pages/agreement/index?type=service', { what: '协议页' }); },
  openPrivacy() { go('navigateTo', '/pages/agreement/index?type=privacy', { what: '协议页' }); },

  // 每条待办点进去直达该干活的那一页：跳转表收在 utils/todonav.js，全项目一份
  // （2026-09-19 改横滑后无需再防「滑动误触发点击」：原生 scroll-view 滚动中不派发 tap）
  goTodo(e) {
    const ds = e.currentTarget.dataset;
    // 弹层化（2026-09-19）：销项票没开这条不跳走，就在「我的」页当场开弹层——业务经理没有 settle 页签，
    // 跳走反而绕远；在原页弹才是零跳转。can-write 按当前视角算，写权限服务端还会再拦一道。
    if (ds.go === 'saleinvoice') { this.setData({ siOpen: true, siWrite: isSales(getRole()) }); this._tabHide(true); return; }
    if (ds.go === 'invoice') { this.setData({ ivOpen: true, ivWrite: isPurchase(getRole()) }); this._tabHide(true); return; }
    // 到货通知单（2026-09-20）：库管的这条待办也出现在「我的」，就地开，不跳流水页
    if (ds.go === 'arrival') {
      this.setData({ arrOpen: true, arrFrom: ds.from || '', arrTo: ds.to || '' });
      this._tabHide(true); return;
    }
    // 核实到货（2026-09-20）：点开就是这一张单，不再把他送去流水页自己找
    if (ds.go === 'verify') {
      this.setData({ vfOpen: true, vfList: ds.items || [] }); this._tabHide(true); return;
    }
    goTodoNav(ds.go, ds);
  },
  // 弹层关闭：清开关（reset 在组件内 observers.show 里做）
  closeSi() { this.setData({ siOpen: false }); this._tabHide(false); },
  closeIv() { this.setData({ ivOpen: false }); this._tabHide(false); },
  // 进项票弹层里「去导入结算单」：就地换开结算对账弹层（2026-09-20 A 第一段）。
  // 原来那条是 reLaunch 去结算整页——清栈、回不来，人还得自己摸回来。
  onIvGoSettle() { this.setData({ ivOpen: false, seOpen: true, seWrite: isPurchase(getRole()) }); this._tabHide(true); },
  closeSe() { this.setData({ seOpen: false }); this._tabHide(false); },
  onSeDone() { this.setData({ seOpen: false }); this._tabHide(false); },
  closeArrival() { this.setData({ arrOpen: false }); this._tabHide(false); },
  closeVerify() { this.setData({ vfOpen: false }); this._tabHide(false); },
  onVerifyDone() { this._todoAt = 0; this.loadTodo(); },
  onArrivalDone() { this.setData({ arrOpen: false }); this._tabHide(false); this._todoAt = 0; this.loadTodo(); },
  // 弹层开着把悬浮页签条藏掉：页签条 z-index 900 高于弹层 801，不藏会盖住弹层底部按钮（同流水页 _tabHide）
  _tabHide(on) {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) this.getTabBar().setData({ hide: !!on });
  },
  // 回填/核销成功：待办和红点都要跟着更新（审核验收点③：关掉后待办数字要变）
  onSiDone() { this._refreshTodo(); },
  onIvDone() { this._refreshTodo(); },
  _refreshTodo() {
    this.setData({ tdLoad: true });
    this.loadTodo();
    this.loadBadge();
    if (typeof this.getTabBar === 'function' && this.getTabBar()) this.getTabBar().refresh();
  },


  render(me) {
      const boss = isBoss(me);
      const admin = !!(me && me.role === 'admin');
      // 自愈：页签视图开关现在只给运维。非运维若此前切过视角，本机会卡在错的页签上
      // 且没处切回来——每次进「我的」把本机视角对回服务端认的岗位。
      if (!admin && me && me.role && getRole() !== me.role) {
        setPreview(false);
        require('../../utils/intent.js').clearAll(); require('../../utils/submitFlow.js').clearFlow();   // 2026-09-24 C2 2-1：换身份视角，旧身份的本机意图、提交编号全清（路由表 §3.7）
        setRole(me.role);
        // 改成客户要立刻送去现货页：客户没有任何页签（tabsOf('guest') 返回空数组），
        // 只 refresh 的话页签栏整条变空白，人还停在「我的」这个 tab 页上，一个出口都没有。
        if (me.role === 'guest') { go('reLaunch', require('../../utils/slot.js').slotOf('/pages/customer/index', 'guest'), { what: '现货页', hard: true }); return; }   // 2026-09-24 C2
        if (me.role === 'wenxi') { go('reLaunch', '/pages/wxtask/index', { what: '提货任务页', hard: true }); return; }
        if (typeof this.getTabBar === 'function' && this.getTabBar()) this.getTabBar().refresh();
      }
      // 运维不强制补验手机号（验证额度用完时还得能进后台），但本次启动提醒一次（2026-09-17）
      if (admin && me && me.phoneVerified !== true && !getApp()._phoneAsked) {
        getApp()._phoneAsked = true;
        modal({
          title: '验证手机号', content: '用微信验证本人手机号。',   // 2026-09-24 灰字复扫：删理由
          confirmText: '去验证', cancelText: '稍后',
          success: m => { if (m.confirm) go('navigateTo', '/pages/register/index', { what: '注册页', hard: true }); }
        });
      }
      const role = getRole();
      this.setData(Object.assign({
        me: me,
        name: (me && me.name) || '未注册',
        position: (me && me.position) || '',
        company: (me && me.company) || '',
        // 客户看公司名；内部岗只在「职务」和岗位标不同名时才显示，避免出现两行「库管」
        ustat: role === 'wenxi' ? '闻喜库'
          : (role === 'guest' ? ((me && me.company) || '')
          : ((me && me.orgUnit) || (((me && me.position) && me.position !== ROLE_NAME[role]) ? me.position : ''))),
        role: role,
        roleName: ROLE_NAME[role],
        roleDesc: ROLE_DESC[role],
        // 2026-09-23 待办 1.11 G3：卡上「姓名一行、单位一行」读下来就是别人看到的称呼（D13）；运维不写单位
        orgLine: (me && me.role !== 'admin' && me.role !== 'guest') ? String(me.orgUnit || '') : '',
        maskPhone: (function (p) { p = String(p || ''); return /^\d{11}$/.test(p) ? p.slice(0, 3) + '****' + p.slice(7) : ''; })(me && me.phone),
        previewing: admin && role !== 'admin',
        // 各入口开关见 roleFlags()（2026-09-23 待办 1.6 M8：和 pickRole 共用一份），在下面 Object.assign 里并进来
        roles: ORDER.map(r => ({ key: r, name: ROLE_NAME[r], desc: ROLE_DESC[r], on: r === role,
          // ★ 2026-09-20：每一行带上这个角色的页签串。**「切换页签视图」原来一个页签都没显示** ——
          // 数据本来就现成（tabsOf），只是没画。不用 desc：那是注册页的长描述，50+ 字会把弹层撑爆。
          tabs: tabsOf(r).map(t => t.text).join(' · ') })),
        tabs: tabsOf(role).map(t => t.text).join(' · '),
        // 页签视图切换只给运维（技术岗预览用）。判定用服务端认的岗位，不能用本机角色——
        // 否则运维切成别的视角后，开关跟着消失，就再也切不回来了。
        isAdmin: admin
      }, roleFlags(role, me)));
      // 这里要的是红点：它按刚 setData 的 isBoss 决定拉不拉「待通过的人/待审计划」。
      // 卡片在 load() 里已经拉过一次，不必跟着 render 重拉（它要全量扫单据和计划，很贵）。
      this.loadBadge();
  },

  // 九宫格红点数：领导是全部，库管是自己提的；计划单待办分别给领导(待审批)和库管(待导出)
  //
  // 2026-09-02：这个方法原来也叫 loadTodo，跟上面那个「待办卡片」的重名。
  // 对象字面量里同名键后者覆盖前者，于是卡片那个 loadTodo 从来没被调用过——
  // tdLoad 永远是 true，卡片永远停在「正在看这条链上还有什么没走完…」。
  // node --check 不报、方法齐全性 grep 也不报（两个都 grep 得到 ≥1），只有人打开页面才看得见。
  loadBadge() {
    // 页签栏也在拉同样两个待办数，缓存优先渲染后这里一进页就会被叫两次；
    // 加与页签栏同一档的节流，重复的直接跳过。
    // **但节流只在「视角没变」时才算数**：冷启动没有身份缓存时，load() 里这一次
    // isBoss 还是初值 false（只统计改单申请），等 fetchMe 回来 render 里按真实身份
    // 再叫一次——那一次要是被节流吃掉，领导的「审批」红点就少算待通过的人和待审计划，
    // 得等 8 秒后再 onShow 一次才对（2026-09-03 补跑那一片抓到）。
    const boss = this.data.isBoss;
    const now = Date.now();
    if (this._todoAt && now - this._todoAt < 8000 && this._todoBoss === boss) return;
    this._todoAt = now;
    this._todoBoss = boss;
    // 红点与卡片同口径，都按本机视角算，预览成库管时不会出现「卡片没了红点还在」。
    // 「计划单·待导出」已移到 出入库 → 出库 页；「审批·计划单」已并进「审批」页，
    // 所以待审计划数直接计入「审批」那一个红点，口径与 approve 页的待办总数一致。
    // 2026-09-23 待办 1.12 G5：只有运维（isBoss && !bossOnly）分「注册申请 / 改单申请」两块、数全部；
    // 领导和其余岗「我的申请」只数本人提交的待审申请（mine: true），待通过的人、待审计划不算（审批页签自己有角标）
    const two = boss && !this.data.bossOnly;
    Promise.all([
      two ? call('pendingUsers').catch(() => []) : Promise.resolve([]),
      call('listRequests', { status: 'pending', mine: !two }).catch(() => []),
      two ? call('qPlans', { status: 'pending' }).catch(() => []) : Promise.resolve([])
    ]).then(([u, r, pp]) => {
      // 规格③C：注册和改单**拆成两行**，不并成一个数——批人和批单是两种事，
      // 并在一起看不出到底哪种在等；而且"有人进不来"和"有单要改"急迫程度不一样。
      const nUser = (u || []).length;
      const nReq = (r || []).length + (pp || []).length;
      this.setData({ todo: nUser + nReq, todoUser: nUser, todoReq: nReq });
    });
  },





  // 「开启通知提醒」：一次性订阅，点一次攒一条额度。谁收不到服务通知谁来这儿多点几下（2026-09-09 第 1/4 条）。
  // 按钮样式归 UI 线，这里只管逻辑；wxml 接上 bindtap="openNotice" 即生效。
  openNotice() {
    askNotice().then(ok => {
      wx.showToast({ title: ok ? '已开启，可收 1 条提醒' : '未开启（要在弹窗里点允许）', icon: 'none' });
    });
  },
  goPrices() { go('navigateTo', '/pages/prices/index', { what: '指导价' }); },
  goAiStats() { go('navigateTo', '/pages/aistats/index', { what: 'AI 统计' }); },
  goSettle() { go('navigateTo', '/pages/settle/index', { what: '结算页', hard: true }); },
  // 提货页一页两半：库管一半（核对/补车/导提货申请单/传盖章单），
  // 业务经理一半（定价开单 + 四种导出）。业务经理没有「提货」页签，从这儿进。
  goSaleBill() {
    // 2026-09-24 C2 R12（地图 G10）：业务经理进非页签工具页 pickup-tool（返回落回「我的」）；库管的「提货」是自己的页签，照旧 switchTab
    if (getRole() === 'sales') { go('navigateTo', '/pages/pickup-tool/index?from=mine', { what: '提货开单页', hard: true }); return; }
    go('switchTab', '/pages/planexport/index', { what: '提货开单页', hard: true });
  },
  // 出库定价已并入原盈亏测算那一页，路径是 profit
  goQuote() { go('navigateTo', '/pages/profit/index', { what: '出库定价' }); },
  goClimit() { go('navigateTo', '/pages/climit/index', { what: '预付额度页', hard: true }); },
  goCustStock() { go('navigateTo', '/pages/custstock/index', { what: '客户存货', hard: true }); },
  // 规格②：账号资料自助改。复用注册页那套表单，带 mode=edit
  goProfile() { go('navigateTo', '/pages/register/index?mode=edit', { what: '注册页', hard: true }); },
  // 自己那条待审的资料修改：显示在用户卡下面，可撤回
  // 2026-09-23 待办 0.7 R4：用户卡下这一条改成四态互斥（没补 / 等审批 / 被驳回 / 已通过不显示），
  // 判定在 utils/orgask.js 一份，客户现货页顶用同一份。改姓名那条待审照旧显示。
  loadProfReq() {
    Promise.all([fetchMe(), call('myProfileReq')]).then(([me, d]) => {
      this.setData({ profReq: orgask.bar(me, d) });
    }).catch(() => this.setData({ profReq: null }));
  },
  profAct() {
    const q = this.data.profReq;
    if (!q) return;
    if (q.act === 'cancel') orgask.cancelReq(q.id, () => this.loadProfReq());   // 2026-09-23 返修 F1：bar() 给的字段叫 id（原传 q._id 恒 undefined，「撤回」点了没反应）
    else orgask.goFix();
  },
  // 2026-09-20 三步走第二步：收发存已并进装订清单页做弹层，能力在那边，入口指过去（pages/sfc 整页仅备回退）。
  // ★ 当天用户实机报「点收发存报表跳到装订清单」——**指对了页，但没落到那件事上**：
  // 原来带的是 `?from=mine`，而 binder 的 onLoad 从头到尾**没读过这个参数**（全项目搜零命中），
  // 于是他落在装订清单的列表上，收发存那张弹层根本没开，看着就是"点错地方了"。
  // 改成 `?sfc=1`（说的是"要办哪件事"，不是"我从哪来"），binder 那头接住它就地开弹层。
  // 这是跳转总则第 2 条：**必须跳的，要落到他要看的那一条上。**
  goSfc() { go('navigateTo', '/pages/binder/index?sfc=1', { what: '装订清单页', hard: true }); },
  goBinder() { go('navigateTo', '/pages/binder/index', { what: '装订清单页', hard: true }); },
  // 经营报告：看板那页 goReport 同款（stock/index.js），不另造
  goReport() { go('navigateTo', '/pages/report/index', { what: '经营报告' }); },

  goApprove() {
    go('navigateTo', '/pages/approve/index', { what: '审批页', hard: true });
  },

  // 2026-09-23 待办 1.11 G3：物采面板三格＝原 p-hero 那组数（规格 §四「已有」）；拉不回来的格子整块不出、下面给重试行
  _purchaseStats() {
    const d = this.data;
    if (!d.isPurchaseView) return;
    if (d.previewing) { this.setData({ stats: null }); return; }   // 1.11 返修：物采预览同理，预览中不出三格
    const okT = d.pHeroTons && d.pHeroTons !== '—', okF = d.pHeroFundN && !d.pFundErr;
    this.setData({ stats: (okT && okF) ? [{ k: '本月入库（吨）', v: thou(d.pHeroTons) }, { k: '入库车数（车）', v: String(d.pHeroCars) }, { k: '可用额度（万元）', v: d.pHeroFundN }] : null });
  },
  // ── 物采视角数据（C-26）──
  loadPurchaseView() {
    // 本月入库流水（最近 5 条）+ 预付额度可用余额
    const { start, end } = monthRange();   // 本月（北京时间，不看设备时区）

    // 入库流水
    // qFlow 回数组、页码从 0 起、每页 20 条：翻完整月再算（原来只取 page:1，漏最新 20 条、整月也不全）
    const fetchAll = (pg, acc) => call('qFlow', { start, end, page: pg }).then(res => {
      const list = Array.isArray(res) ? res : ((res && res.list) || []);
      const next = acc.concat(list);
      return (list.length < 20 || pg >= 50) ? next : fetchAll(pg + 1, next);
    });
    fetchAll(0, []).then(all => {
      const ins = all.filter(o => o.mode === 'in');
      let tons = 0; let cars = 0;
      ins.forEach(o => {
        tons += (o.totalWeight || 0);
        cars += (o.items ? o.items.length : 1);
      });
      const recent = ins.slice(0, 5).map(o => {
        const specs = (o.items || []).map(it => specShort(it.spec)).filter(Boolean);
        return {
          code: o.code || '',
          weight: (o.totalWeight || 0).toFixed(3),
          specLine: specs.length ? specs.join('、') : '—',
          date: (o.date || '').slice(5) || ''
        };
      });
      this.setData({
        pHeroTons: tons.toFixed(3),
        pHeroCars: cars,
        purchaseRecent: recent,
        pErr: ''
      }, () => this._purchaseStats());
      // 2026-09-20：原来 catch 是空的 —— 拉不回来时那两个大数字停在初值，
      // **他看到的是一个像真数的数**（本月入库 0.000 吨），而不是「没拉到」。
      // 数字位不适合塞长句，所以数字清空、另给一行能点的重试。
    }).catch(() => this.setData({ pHeroTons: '—', pHeroCars: 0, purchaseRecent: [], pErr: '本月入库没加载出来，点此重试' }));

    // 预付额度
    // 2026-09-20：外层 catch 原来是空的，**内层 loadPriced 连 catch 都没有** ——
    // 任一步失败，可用额度就停在初值，看着像「额度没用过」。额度是他最看重的那个数，不能瞎显示。
    call('getConfig').then(cfg => {
      const fl = (cfg && cfg.fundLimit) || 4800000;
      return loadPriced({}).then(({ orders, prices }) => {
        const used = fundUsed(orders, prices);
        const avail = fl - used;
        // 2026-09-23 待办 1.11 面板三格：单位写进标签「可用额度（万元）」，数字格只放数（规格 §三）
        this.setData({ pHeroFund: (avail < 0 ? '−' : '') + (Math.abs(avail) / 10000).toFixed(3) + ' 万元', pHeroFundN: (avail < 0 ? '−' : '') + thou((Math.abs(avail) / 10000).toFixed(3)), pFundErr: '' }, () => this._purchaseStats());   // 走查 W3/T9
      });
    }).catch(() => this.setData({ pHeroFund: '—', pFundErr: '可用额度没算出来，点此重试' }));
  },

  goAllInbound() {
    go('switchTab', '/pages/list/index', { what: '流水页', hard: true });
  },
  // 走查 G20：最近入库行点进单据详情
  openInbound(e) {
    const id = e.currentTarget.dataset.id;
    if (id) go('navigateTo', '/pages/detail/index?id=' + id + '&from=mine', { what: '单据详情', hard: true });   // 2026-09-24 C13-2：进详情带 from=（地图 R4）
  },

  pickRole(e) {
    const r = e.currentTarget.dataset.r;
    // 2026-09-11 删掉了 guest / wenxi 两个特例。原来它们是 navigateTo 打开页面、
    // **不改本机角色**，理由写的是「客户没有页签，tabsOf('guest') 返回空数组」——
    // 那句话现在不成立了：客户有 3 个页签（现货·提计划·我的计划），
    // 闻喜库有 2 个（提货任务·库存）。前提没了，特例却还拦着，
    // 结果就是马超说的「点一下还是运维那个角色，到首页是客户」：
    // 页面开了、角色没换、页签栏也没变。现在让它们和其他角色走同一条路。
    if (!this.data.isAdmin || r === this.data.role) return;   // 只有运维能切视角
    if (!Object.prototype.hasOwnProperty.call(ROLE_NAME, r)) return;   // 2026-09-23 1.11 返修：认不出的岗位不切（tapfuzz 抓到）；返修三：用 hasOwnProperty（'toString' 之类原型上的名字不算认得出）
    modal({
      title: '切换页签视图',
      content: '切成「' + ROLE_NAME[r] + '」只改本机看到的页签，不改你的实际权限。'
        + '能不能审批、能不能建单，由云端认你的岗位说了算。',
      confirmText: '切换',
      success: m => {
        if (!m.confirm) return;
        setRole(r);
        require('../../utils/intent.js').clearAll(); require('../../utils/submitFlow.js').clearFlow();   // 2026-09-24 C2 2-1：进 / 退出预览都清本机意图、提交编号（路由表 §3.7）
        // 打上预览标记，app.js 才知道这是运维在有意预览、不该被纠正回 admin
        setPreview(r !== 'admin');
        this.setData(Object.assign({
          role: r,
          roleName: ROLE_NAME[r],
          roleDesc: ROLE_DESC[r],
          // ★ 这是**第二处**构造 roles（pickRole 切完角色又重建一遍）。
          // **两处必须一样** —— 只改上面那处的话，切一次角色这串页签就没了。
          // 今晚 d117 已经因为「两份要一致的地方只改了一份」抓过两次，这里不再犯第三次。
          roles: ORDER.map(x => ({ key: x, name: ROLE_NAME[x], desc: ROLE_DESC[x], on: x === r,
          // ★ 2026-09-20：每一行带上这个角色的页签串。**「切换页签视图」原来一个页签都没显示** ——
          // 数据本来就现成（tabsOf），只是没画。不用 desc：那是注册页的长描述，50+ 字会把弹层撑爆。
          tabs: tabsOf(x).map(t => t.text).join(' · ') })),
          tabs: tabsOf(r).map(t => t.text).join(' · '),
          // 2026-09-23 待办 1.11 返修（隔离审查员）：切预览当场置 previewing、清掉面板三格——原来要等下次 onShow，
          // 这中间工牌卡上还挂着运维本人的三格数，顶着别的岗位名
          previewing: r !== 'admin', stats: r !== 'admin' ? null : this.data.stats,
          // 各入口开关跟着本机视角走，切完当场更新（isAdmin 是服务端岗位，不跟视角变）。
          // 2026-09-23 待办 1.6 M8：和 render 共用 roleFlags()，原来这里漏了四个开关
        }, roleFlags(r, this.data.me)));
        if (isPurchase(r)) this.loadPurchaseView();
        if (typeof this.getTabBar === 'function' && this.getTabBar()) this.getTabBar().refresh();
        // 新角色没有「我的」这个页签时，人就停在一个不属于他的页上了（客户和闻喜库都没有）。
        // 送去他自己的第一个页签。这两个角色的页签都不在 app.json 的 tabBar.list 里，
        // switchTab 打不开，只能 reLaunch —— 这是 C-19 页面重排之后的既定走法。
        const mine = tabsOf(r).some(function (t) { return t.path === '/pages/mine/index'; });
        if (!mine) {
          const first = (tabsOf(r)[0] || {}).path;
          // 目标是变量（按岗位算出来的第一个页签），所以上面那次批量替换没认出它 —— 这里手工补。
          // **这一处必须是 hard**：切完视角他已经不在自己的页上了，跳不过去就卡在一个不属于他的页面上。
          if (first) { go('reLaunch', first, { what: '你的首页', hard: true }); return; }
        }
        // 切完角色，待办也要按新视角重拉——否则徽章/图标都变了，待办还是切换前那一份
        //（运维切成业务经理，却还看见物采的「进项发票没核销」）。必须放在 setRole/setPreview 之后：
        // todoArg() 依赖 isPreview()/getRole()，早拉还是旧角色。reLaunch 早退那条路不拉（人已离开这页）。走查 2026-09-19。
        this.setData({ tdLoad: true });
        this.loadTodo();
        if (r === 'admin') this.load();   // 1.11 返修三：切回运维当场重拉本人三格（原来要等下次 onShow）
        wx.showToast({ title: '已切换', icon: 'success' });
      }
    });
  }
});
