// 审批中心：注册申请、单据修改与作废申请、需用计划，领导要审的都在这一页
// （需用计划的逐行补齐/批准仍在 planapprove 页做，这里只做汇总入口，不重复实现批准逻辑）
const { fetchMe, isBoss } = require('../../utils/user.js');
const { go } = require('../../utils/go.js');   // 跳转兜底：失败不许静默（全项目一份）
const { call, dropCache, alert, modal } = require('../../utils/api.js');
const HAPTIC = require('../../utils/haptic.js');   // 2026-10-18 问068 轻触感
const { submitFlow } = require('../../utils/submitFlow.js');   // 2026-09-24 C2 F11：写动作走三态（提交编号、连点、结果未明、提交时）
const RA = require('./reqActs.js');   // 2026-09-23 待办 C1：改单申请的批准 / 驳回全项目一份（单据详情同一个函数）
const { stamp, groupPhone, maskText, piiField, piiVal } = require('../../utils/fmt.js');
const { ROLE_NAME, getRole } = require('../../utils/role.js');
const { takeLocate } = require('../../utils/todolocate.js');
const { REG_UNITS, WUMAO_UNIT, ORG_MSG } = require('../../utils/orgunits.js');
const RS_UNITS = REG_UNITS.filter(function (x) { return x !== WUMAO_UNIT; });   // 2026-10-23 问091-1：改岗位只能改到现存的内部单位   // 2026-09-23 待办 1.5⑥：改岗位用注册页同一张单位表
const CUSTN = require('../../utils/custname.js');   // 2026-09-23 待办 1.8：客户只显示公司名，全项目一份

// correct（2026-09-20 追加式订正）：不加进来的话，领导看到的会是「修改」——
// 而它根本不改原单，是另记一笔。名字说错 = 他按错的东西批。
const TYPE_TEXT = { edit: '修改', void: '作废', unsettle: '撤销结算', unseal: '解封', correct: '追加订正' };
const MODE_TEXT = { in: '入库', out: '出库', direct: '直发' };
// 2026-09-24 C6（清单 A6 / A7，审核：最急的 4 处之④）：申请的「已撤回」应是「已取消」、批了应是「已完成」——改读服务端 st（state12）
const STV = require('../../utils/stview.js');

Page({
  data: {
    // 光斑跟手机倾斜（L7），由 app.js 的 Page 包装统一喂
    gx: 0, gy: 0,

    actsOpen: false,
    boss: false, admin: false, canRemove: false, loading: true, loadErr: false,
    tab: 'todo',                 // todo 待办 / done 已处理
    users: [], reqs: [], aiSum: null, history: [], planHistory: [], userHistory: [], actives: [], plans: [],
    total: 0, focusCode: '', focusId: '', sug: null
  },

  // T3 提交成功：把系统那个灰底小方块换成本页玻璃上描出来的对勾。
  // 组件没挂上（旧版基础库、或页面还没渲染完）就退回 toast，不能因为动效丢了反馈。
  okSign(text) {
    if (/已批准|已通过/.test(String(text))) HAPTIC.medium();   // 2026-10-18 问068：审批通过，服务端成功返回后
    const c = this.selectComponent('#ok');
    if (c) c.play(text); else wx.showToast({ title: text, icon: 'success' });
  },

  // 2026-09-23 待办 2.3：服务通知 ?locate=单号 → 同待办卡那把钥匙，onShow 接住定位
  // 2026-10-05 wr1（直达）：服务通知带 bizType=request&bizId= 的，按申请 _id 定位（同一张单挂几条申请也不串；资料修改没有单号也能定位）
  onLoad(q) {
    const TL = require('../../utils/todolocate.js');
    if (q && q.bizType === 'request' && q.bizId) TL.dropLocate('approve', [{ code: 'req:' + decodeURIComponent(String(q.bizId)) }], 1, true);
    else TL.locateFromQuery('approve', q);
  },
  // 2026-10-05 wr1：已在栈里被复用（go.reuseInStack）时取一次性定位钥匙重定位；onShow 已取走的（退回这一层）就不再重载
  relocate() { const l = takeLocate('approve'); if (!l) return; this._loc = l; this.load(); },
  onShow() { require('../../utils/route.js').restoreCtx(this, '/pages/approve/index'); this._loc = takeLocate('approve') || this._loc; this.load(); },   // 2026-10-04 乙组 E10：父页被重建时恢复筛选 / 滚动 / 定位（一次性钥匙）
  // 2026-09-28 C3 验收（审核定）：focusCode 只在用户主动刷新时清（下拉刷新、点重试、切分段）；onShow 自动重载、办完刷新都不清
  onPullDownRefresh() { this.setData({ focusCode: '', focusId: '' }); dropCache(); this.load(true); },

  load(pull) {
    this.setData({ loadErr: false });
    fetchMe().then(me => {
      const boss = isBoss(me);
      this._meOid = (me && me._openid) || '';
      // 重置密码只给运维，比改角色更严一档，所以单独记一个标志
      // 走查 R17：显示按本机视角（运维预览成库管时按库管显示），能不能批仍由服务端认
      const view = getRole();
      this.setData({ boss: boss && (view === 'boss' || view === 'admin'), admin: (me && me.role) === 'admin' && view === 'admin',
        // 2026-09-24 渲染复核第五批 5-2：「删除」按权限表出（公司领导、运维），分公司领导前端就不出，不等点了被服务端拒
        canRemove: require('../../utils/permtable.js').userActOk(me, 'removeUser') });
      this._meFull = me; this._markDel();   // §98 复核 1：逐行按对象再判（领导 / 闻喜库那几行只运维看得到「删除」）

      // 领导和运维看全部待办；库管、结算只看自己提的，看结果，不能自批
      // 注意：这里绝不能对 call 加 .catch(()=>[])——那会把"加载失败"伪装成"暂无待办"，
      // 领导以为没有待办、真实的注册/作废申请被无限期耽误。让失败浮出来给重试。
      Promise.all([
        boss ? call('pendingUsers') : Promise.resolve([]),
        call('listRequests', { status: 'pending' }),
        boss ? call('activeUsers') : Promise.resolve([]),
        // 计划这条单独兜底：plans 集合可能还没建，取不到就当没有，
        // 不能因为它让整页变成「读取失败」，把注册/作废申请一起挡住。
        boss ? call('qPlans', { status: 'pending' }).catch(() => []) : Promise.resolve([]),
        // 2026-09-25 审核 5f F10：临时接管在我这儿的单（按单转派入口）；取不到当没有，不挡整页
        boss ? call('qTempGrants').catch(() => null) : Promise.resolve(null)
      ]).then(([users, reqs, actives, plans, rg]) => {
        const list = this.fmtReqs(reqs);
        const meId = me && me._id;
        this.setData({
          users: (users || []).map(u => ({
            _id: u._id, name: u.name, position: u.position,
            roleName: ROLE_NAME[u.role] || u.role,
            // 批的是客户账号却看不到是哪家公司——那正是判断该不该批的核心信息（规格③C）
            company: u.role === 'guest' ? (u.company || '') : '',
            orgUnit: u.role !== 'guest' ? (u.orgUnit || '') : '',
            // 第几次申请 + 上次为什么没过：领导要知道他上回被驳过什么，才判得了这次改没改
            times: Number(u.applyTimes || 1),
            lastReject: String(u.lastRejectNote || ''),
            phone: groupPhone(u.phone), t: stamp(u.applyTime)   // 走查 P4
          })),
          // 在册人员：给负责人改角色用。自己和运维账号锁住不给改。
          actives: (actives || []).map(u => ({
            _id: u._id, name: u.name, role: u.role,
            roleName: ROLE_NAME[u.role] || u.role,
            // 2026-09-24 审核（D13）：在册人员每行「所属单位 · 姓名 · 岗位」（客户照旧「公司 · 姓名」）——公司领导看各单位的人混在一起、同名分不清
            who: CUSTN.whoLabel(u.name, u.role, u.company, u.orgUnit),
            // 谁批准入册、谁调整过岗位，人员卡片上要看得见
            approveText: [
              u.approveBy ? (u.approveBy + ' 批准入册' + (u.approveTime ? '　' + stamp(u.approveTime) : '')) : '',
              u.roleChangeBy ? (u.roleChangeBy + ' 调整岗位' + (u.roleChangeAt ? '　' + stamp(u.roleChangeAt) : '')) : ''
            ].filter(Boolean).join('；'),
            editable: u._id !== meId && u.role !== 'admin',
            unclaimed: u.unclaimed === true,   // 2026-09-26 审核 5bq 第 53 条：待认领（服务端只给布尔，不给 openid）
            auditPending: u.auditPending === true,   // 2026-09-26 审核 5dy 53e Q2：审计待补（服务端只给运维）
            // 2026-09-24 第 3-4 批 F10：内部岗位的人每行「交接 ›」（领导、运维；分公司领导服务端只认本单位，别单位的点了回统一句）
            canHand: u._id !== meId && u.role !== 'admin' && u.role !== 'guest'
          })),
          reqs: list,
          plans: (plans || []).map(pl => ({
            _id: pl._id,
            schemeCode: pl.schemeCode || '（无编号）',
            customerName: CUSTN.custOf(pl),
            w: Number(pl.totalWeight || 0).toFixed(3),
            t: stamp(pl.createTime)
          })),
          rgItems: (rg && rg.items) || [], rgCands: (rg && rg.cands) || [], rgCandNames: ((rg && rg.cands) || []).map(c => c.who),
          total: (users || []).length + list.length + (plans || []).length + ((rg && rg.items) || []).length,
          loading: false, loadErr: false
        });
        this.applyTodoLocate();
        this._markDel();
        if (pull) wx.stopPullDownRefresh();
      }).catch(err => {
        // 加载失败：显式错误态 + 重试，不再静默当空
        this.setData({ loading: false, loadErr: true });
        if (pull) wx.stopPullDownRefresh();
        alert('待办读取失败', err);
      });
    }).catch(err => {
      // ★ 2026-09-20：里面那个 Promise.all 早有 catch，**但 fetchMe 本身失败时没人接** ——
      // loading 不置 false、loadErr 不置 true，整页就永远停在「加载中」，
      // 连下面那颗「没加载出来，点此重试」都不会出来，**一条出路都没有**。
      // 网络抖一下就是这个下场，而这一页是领导批人批单的地方。
      console.error('[approve] fetchMe 失败', err);
      if (pull) wx.stopPullDownRefresh();
      this.setData({ loading: false, loadErr: true });
    });
  },

  retry() { this.setData({ loading: true, focusCode: '', focusId: '' }); this.load(); },
  applyTodoLocate() {
    var loc = this._loc; if (!loc) return; this._loc = null;
    var set = {}; loc.codes.forEach(function (c) { set[c] = 1; });
    var reqs = this.data.reqs || [], plans = this.data.plans || [], users = this.data.users || [];
    // 2026-10-05 E14 返修第 6 项（wyi-a）：通知点进来的审批申请按申请 _id 落钥匙（单号会重、资料修改没有单号），先认单号、再认 _id；认到 _id 的高亮按它的显示单号
    // 2026-10-05 wr1（直达）：待办卡 / 服务通知 / 详情 ?req= / 启动页意图落的是 req:<申请 _id>、user:<注册人 _id>，同样按对象本身认
    var rqId = reqs.filter(function (r) { return set['req:' + r._id]; })[0], us = users.filter(function (u) { return set['user:' + u._id]; })[0];
    var rq = rqId || reqs.filter(function (r) { return set[r.code]; })[0] || reqs.filter(function (r) { return set[r._id]; })[0], pl = plans.filter(function (p) { return set[p.schemeCode]; })[0];
    var NOTE = require('../../utils/notice.js');
    if (loc.n === 1 && us) {
      this.setData({ focusCode: '', focusId: us._id });
      wx.nextTick(function () { wx.pageScrollTo({ selector: '.todofocus-wrap', duration: 300 }); });
      return;
    }
    if (!rq && !pl) {
      // 通知等着的那一条已不在待审批列表（列表是读成功了的）：明说，不标已读、不当成办完
      if (loc.codes.some(function (c) { return NOTE.wanted('request|' + c); })) { NOTE.cancel(); wx.showToast({ title: '这条申请已不在待审批', icon: 'none', duration: 2500 }); return; }
      if (loc.n === 1) this._locMiss(loc.codes[0]);   // wr1：req: / user: 钥匙不在待办里，问 resolveBiz 给明确结果
      return;
    }
    if (rq && NOTE.wanted('request|' + rq._id)) NOTE.ack('request|' + rq._id);   // 2026-10-05 E14 返修 C1：那一条摆上屏了才标已读
    if (loc.n === 1) {
      var byId = rq && (rqId || !set[rq.code]);
      this.setData({ focusCode: byId ? rq.code : loc.codes[0], focusId: byId ? rq._id : '' });   // 按 _id 认到的只亮那一张（资料修改同一人几条显示名相同）
      wx.nextTick(function () { wx.pageScrollTo({ selector: '.todofocus-wrap', duration: 300 }); });
      // C3：计划进计划版详情；申请进它挂的那张单（同 openOrder，没挂单的只高亮）
      require('../../utils/todolocate.js').openAfterFocus('approve', loc, loc.codes[0], pl ? '/pages/detail/index?plan=' + pl._id + '&from=approve' : (rq.orderId ? '/pages/detail/index?id=' + rq.orderId + '&from=approve' : ''));
    }
  },

  // 2026-10-05 wr1：要定位的那一条不在待办里——问 resolveBiz（原读口径）：看不到 / 不存在同一句；
  //   申请看得到 = 已不在待审批（措辞同 wyi-a 通知那一路），切到「已处理」把那一条高亮出来（只读卡，没有批准 / 驳回按钮）；
  //   注册人看得到说已办理；问不到说网络不通。不静默落列表顶部
  _locMiss(code) {
    const m = /^(req|user):(.+)$/.exec(String(code || ''));
    if (!m) return;
    const t = m[1] === 'req' ? 'request' : 'user', id = m[2], GONE = '这条申请已不在待审批';
    call('resolveBiz', { bizType: t, bizId: id }).then(r => {
      if (!(r && r.ok)) { wx.showToast({ title: (r && r.reason) || '无权限或不存在', icon: 'none' }); return; }
      if (t === 'user') { wx.showToast({ title: '这件事已办理', icon: 'none' }); return; }
      this.setData({ tab: 'done', focusCode: '', focusId: '' });
      return this.loadHistory().then(() => {
        const hit = (this.data.history || []).filter(x => x._id === id)[0];
        if (hit) {
          this.setData({ focusId: id });
          wx.nextTick(function () { wx.pageScrollTo({ selector: '.todofocus-wrap', duration: 300 }); });
        }
        wx.showToast({ title: GONE, icon: 'none', duration: 2500 });
      });
    }, () => wx.showToast({ title: '网络不通，请重试', icon: 'none' }));
  },

  fmtReqs(list) {
    const meOid = this._meOid || '';
    return (list || []).map(r => {
      const signers = r.signers || [];
      const signed = r.signed || [];
      const iSigned = !!meOid && signed.some(s => s.openid === meOid);
      return {
        _id: r._id, rev: r.rev,   // 2026-09-24 第 1-2 批 F12：带上版本号，抢先类提交时回传 seenRev
        orderId: r.orderId,
        aiHint: r.aiHint && typeof r.aiHint === 'object' ? r.aiHint : null,   // 2026-10-25 问088补 L411：服务端只给有权看的人，没有就不显示这一块
        // 计划类申请（kind:'plan'，2026-09-05）：编号显示计划编号，类型前面带「计划」二字
        // 资料修改（2026-09-18 规格②）：申请挂在账号上，没有单号，标题写本人姓名
        code: r.kind === 'profile' ? (r.byName || '账号资料')
          : (r.kind === 'plan' ? (r.planCode || r.orderCode || '（无编号）') : (r.orderCode || '（无编号）')),
        modeText: r.kind === 'profile' ? '账号' : (r.kind === 'plan' ? '计划' : (MODE_TEXT[r.orderMode] || '')),
        typeText: r.kind === 'profile' ? '资料修改'
          : ((r.kind === 'plan' ? '计划' : '') + (TYPE_TEXT[r.type] || r.type)),
        isVoid: r.type === 'void',
        isUnseal: r.type === 'unseal',
        // 封账单上的申请、运维代行的申请，领导批时要看得见（2026-09-18）
        sealed: r.sealed === true,
        reason: r.reason || '',
        // 2026-09-23 待办 1.8：撤回类申请客户显示公司名（byLabel 由服务端给）；资料申请是账号管理类，保留姓名、客户再带上公司
        byName: (r.kind === 'profile'
            ? (r.byName || '') + (r.byRole === 'guest' && r.byLabel && r.byLabel !== r.byName ? '（' + r.byLabel + '）' : '')
            : (r.byLabel || r.byName || ''))
          + (r.onBehalfOf && r.onBehalfOf.name ? '（代' + r.onBehalfOf.name + '）' : ''),
        t: stamp(r.createTime),
        // 走查 P2：改单对比里的电话、证件号前端兜底打码（服务端也会打）
        // 动钱的行排在前面：领导扫一眼先看到钱，不按字段顺序混排（2026-09-18 规格① 3.4）。
        // 价差注默认中性灰，只有影响金额为负才琥珀——涨价也是改，整行报警会让每条价格改动都像出事。
        diffs: (r.diffs || []).map(x => Object.assign({}, x, {
          from: piiField(x.label) ? piiVal(x.label, x.from) : x.from, to: piiField(x.label) ? piiVal(x.label, x.to) : x.to,   // 口径审查 6：只打电话 / 证件号字段；§101 复查 72：按字段类型打（座机也打）
          down: /减少|下调/.test(String(x.note || ''))
        })).sort((a, b) => (b.money ? 1 : 0) - (a.money ? 1 : 0)),
        // 运维替业务经理提的，卡上单挂一枚「代行」标（沿用 .tag 基础样式，不新造颜色）
        onBehalf: !!(r.onBehalfOf && r.onBehalfOf.name),
        // 需要 2 人及以上会签时，显示进度；已批的人名也带上
        iSigned: iSigned,
        signText: signers.length > 1 ? ('会签 ' + signed.length + '/' + signers.length) : '',
        signedNames: signed.map(s => s.name).join('、'),
        statusText: STV.label(r.st),
        stK: { green: 'ok', red: 'no' }[STV.tone(r.st)] || '',   // 2026-10-10 Pd P009（规格 06 §1#9）：已处理结果字带 ✓/✕ 图标位，颜色档只读服务端 st
        reviewBy: r.reviewBy || '',
        reviewNote: r.reviewNote || ''
      };
    });
  },

  // 问838：AI 建议卡已挪到审批首页（pages/planapprove），这里不留一份

  goPlanApprove() {
    // 2026-09-24 C2 口径审核第二轮：运维页签里没有「审批」，goTab 会 reLaunch 清栈——运维 navigateTo 进审批页，领导照旧按页签进
    if (require('../../utils/role.js').getRole() === 'admin') { go('navigateTo', '/pages/planapprove/index?from=approve', { what: '审批页', hard: true }); return; }
    require('../../utils/go.js').goTab('/pages/planapprove/index');   // 2026-09-24 C2（存疑定，地图 R11）：「审批」是领导自己的页签——按页签进（挂在 planexport 槽）
  },

  switchTab(e) {
    const tab = e.currentTarget.dataset.t;
    this.setData({ tab: tab, focusCode: '', focusId: '' });
    // 每次切过去都重取：查询走 utils/api 的 12 秒缓存，不会真打云端；
    // 原来是「已有数据就不再取」，在别处批了计划再回来，这一页永远是旧的
    if (tab === 'done') this.loadHistory();
  },

  loadHistory() {
    // 已处理不能只看「单据修改/作废申请」——需用计划（出库申请）批完也属于已处理，
    // 原来这里漏了 qPlans，领导批过一批计划，这一页照样显示「暂无已处理申请」。
    return Promise.all([   // 2026-10-05 wr1：回 promise，定位「已被办理」那一条要等它取完
      call('listRequests', { status: 'approved' }).catch(() => []),
      call('listRequests', { status: 'rejected' }).catch(() => []),
      // 计划的可见范围与待办一致：只给领导/运维，库管那边不变
      this.data.boss ? call('qPlans', { status: 'approved' }).catch(() => []) : Promise.resolve([]),
      this.data.boss ? call('qPlans', { status: 'rejected' }).catch(() => []) : Promise.resolve([]),
      // 2026-09-24 C6（清单 A7）：锁货批准（locked）也是「已处理」——原来不在这张表里，和审批页「已处理」对不上
      this.data.boss ? call('qPlans', { status: 'locked' }).catch(() => []) : Promise.resolve([]),
      // 2026-10-04 缺陷 L-13：注册申请批完 / 驳完也是「已处理」，原来这一页没有；可见范围同待办里的注册申请（领导/运维）
      this.data.boss ? call('qReviewedUsers').catch(() => []) : Promise.resolve([])
    ]).then(([a, b, pa, pb, pc, ru]) => {
      const hist = this.fmtReqs((a || []).concat(b || []));
      const hn = hist.filter(x => x.aiHint), ha = hn.filter(x => x.aiHint.adopted).length;
      this.setData({
        aiSum: hn.length ? { n: hn.length, a: ha, b: hn.length - ha } : null,   // 问088补 L411：页顶汇总数格（条）
        history: hist,
        planHistory: this.fmtPlanHistory((pa || []).concat(pb || [], pc || [])),
        userHistory: this.fmtUserHistory(ru)
      });
    });
  },

  // 2026-10-04 L-13：已处理的注册申请——字段同待办注册卡（姓名 · 职务、申请岗位、公司 / 所属单位），加结果、审批人、批注
  fmtUserHistory(list) {
    return (Array.isArray(list) ? list : []).map(u => ({
      _id: u._id, name: u.name, position: u.position,
      roleName: ROLE_NAME[u.role] || u.role,
      company: u.role === 'guest' ? (u.company || '') : '',
      orgUnit: u.orgUnit || '',
      ok: !!u.reviewPass, statusText: u.reviewPass ? '已批准' : '已驳回',
      reviewBy: u.reviewBy || '', reviewNote: u.reviewNote || '',
      t: u.reviewAt ? stamp(u.reviewAt) : ''
    }));
  },

  fmtPlanHistory(list) {
    return (list || []).map(pl => {
      const at = pl.reviewTime || pl.createTime;
      return {
        _id: pl._id,
        schemeCode: pl.schemeCode || '（无编号）',
        customerName: CUSTN.custOf(pl),
        // 2026-09-20：这里原来是 toFixed(2)，而待审那份（:85）是 toFixed(3) ——
        // **同一张计划批前批后精度不一样**，36.358 批完变成 36.36，他会以为吨数被改过。
        // 全系统吨数一律三位（结算、台账、导出都是），这里跟上。
        w: Number(pl.totalWeight || 0).toFixed(3),
        orderId: pl.orderId || '',
        code: pl.code || '',
        ok: pl.status === 'approved' || pl.status === 'locked',
        statusText: STV.label(pl.st),
        reviewBy: CUSTN.opLabel(pl.reviewBy, pl.customerName),   // 2026-09-23 待办 1.8：老数据「客户自助（姓名）」→「公司（客户自助）」
        reviewNote: pl.reviewNote || '',
        // 排序用原始时间，显示用格式化后的，别拿格式化字符串比大小
        at: new Date(at || 0).getTime() || 0,
        t: stamp(at)
      };
    }).sort((x, y) => y.at - x.at);
  },

  openOrder(e) {
    // 驳回的计划没有生成提货单，id 是空的，跳过去只会是一张空详情
    const id = e.currentTarget.dataset.id;
    if (!id) return;
    go('navigateTo', '/pages/detail/index?id=' + id + '&from=approve', { what: '单据详情', hard: true });   // 2026-09-24 C13-2：进详情带 from=（地图 R4）
  },

  // ---- 改角色 ----

  changeRole(e) {
    const u = this.data.actives[e.currentTarget.dataset.i];
    if (!u || !u.editable || !this.data.admin) return;   // 岗位只有运维能改
    const opts = [
      { key: 'keeper',   name: '库管' },
      { key: 'purchase', name: '物采' },
      { key: 'sales',    name: '业务经理' },
      { key: 'boss',     name: '领导' },
      { key: 'guest',    name: '客户' },
      { key: 'wenxi',    name: '闻喜库' }
    ].filter(o => o.key !== u.role);
    wx.showActionSheet({
      itemList: opts.map(o => '改为 ' + o.name),
      success: res => {
        const target = opts[res.tapIndex];
        // 2026-09-23 待办 1.5⑥（审核定）：改成内部四岗要同时选所属单位（复用注册页的单位选择器）；改成客户要填公司全称
        if (['keeper', 'purchase', 'sales', 'boss'].indexOf(target.key) >= 0) {
          const i = RS_UNITS.indexOf(u.orgUnit || '');
          this.setData({ rsOpen: true, rsUser: u, rsTarget: target, rsUnits: RS_UNITS, rsIdx: i >= 0 ? i : 0, rsUnit: i >= 0 ? RS_UNITS[i] : '', rsErr: '' });
          return;
        }
        if (target.key === 'guest') {
          // 2026-10-04 审核派（预览 五页预览-20261005/审批-改为客户-所属单位.png；用户 10-03 令：全员必选单位，客户也选）：
          // 原来是系统弹窗只填公司全称；改成同「改为内部四岗」那张半屏——公司全称下加一行「所属单位」，不预选，没选点「确定改」报 ORG_MSG
          this.setData({ rsOpen: true, rsUser: u, rsTarget: target, rsUnits: RS_UNITS, rsIdx: 0, rsUnit: '', rsCo: '', rsErr: '' });
          return;
        }
        modal({
          title: '改角色',
          content: u.name + '：' + u.roleName + ' → ' + target.name,
          confirmText: '确定改',
          success: m => {
            if (!m.confirm) return;
            wx.showLoading({ title: '处理中', mask: true });
            submitFlow('setUserRole', { id: u._id, role: target.key })
              .then(() => { wx.hideLoading(); wx.showToast({ title: '已改为' + target.name, icon: 'none' }); this.load(); })
              .catch(err => { wx.hideLoading(); alert('操作失败', err); });
          }
        });
      }
    });
  },

  onRsUnit(e) { const i = Number(e.detail.value) || 0; this.setData({ rsIdx: i, rsUnit: RS_UNITS[i] || '', rsErr: '' }); },
  onRsCo(e) { this.setData({ rsCo: e.detail.value }); },   // 2026-10-04：改为客户的公司全称
  closeRs() { this.setData({ rsOpen: false }); },
  confirmRs() {
    const d = this.data;
    if (!d.rsOpen || !d.rsUser || !d.rsTarget) return;   // 弹层没开（tapfuzz 直调）就什么都不做
    if (d.rsTarget.key !== 'guest' && RS_UNITS.indexOf(d.rsUnit) < 0) { this.setData({ rsErr: ORG_MSG }); return; }   // 2026-10-16：改为客户不选内部单位
    this.setData({ rsOpen: false });
    // 2026-10-04：改为客户同一套——带公司全称和所属单位（服务端 actSetUserRole 同样校验单位在 RS_UNITS 内）
    const extra = d.rsTarget.key === 'guest' ? { company: String(d.rsCo || '').trim() } : { orgUnit: d.rsUnit };
    this._doSetRole(d.rsUser, d.rsTarget, extra);
  },
  _doSetRole(u, target, extra) {
    wx.showLoading({ title: '处理中', mask: true });
    submitFlow('setUserRole', Object.assign({ id: u._id, role: target.key }, extra || {}))
      .then(() => { wx.hideLoading(); wx.showToast({ title: '已改为' + target.name, icon: 'none' }); this.load(); })
      .catch(err => { wx.hideLoading(); alert('操作失败', err); });
  },

  // 2026-09-24 §98 复核 1：每一行「删除」按权限表 userActOk(我, removeUser, 这个人) 出——和服务端同一个判定
  _markDel() {
    if (!this._meFull || !(this.data.actives || []).length) return;
    const PT = require('../../utils/permtable.js'), me = this._meFull;
    this.setData({ actives: this.data.actives.map(u => Object.assign({}, u, { canDel: PT.userActOk(me, 'removeUser', u) })) });
  },
  // ── 2026-09-24 第 3-4 批 F10（预览 20260924-预览-F10交接与强制停用.png）：交接半屏 ──
  // 分段选情形（休假 / 换岗 / 换单位 / 离职，运维和公司领导多「强制停用」）；列名下在途；选接手人（同岗位在职，服务端给的名单）；原因必填，没填按钮置灰；
  // 强制停用先弹二次确认写明后果
  // ── 2026-09-26 审核 5y / 5bq 第 53 条（规格-53 §一路②）：运维给在册人员绑定 / 换绑 / 解除微信 ──
  // 待认领行只有「绑定微信」；已绑定行「换绑微信」「解除绑定」。绑定码 + 核对方式（当面 / 电话）；提交前弹后果警示；解除要写原因
  wxOpen(e) {
    const u = this.data.actives[e.currentTarget.dataset.i];
    if (!u || !this.data.admin) return;
    const items = u.unclaimed ? ['绑定微信'] : ['换绑微信', '解除绑定'];
    wx.showActionSheet({ itemList: items, success: r => {
      const k = u.unclaimed ? 'bind' : (r.tapIndex === 0 ? 'rebind' : 'unbind');
      this.setData({ wxOpen: true, wxUser: u, wxMode: k, wxTitle: items[r.tapIndex], wxCode: '', wxBasis: '', wxKind: '', wxWhy: '', wxBusy: false,
        wxWarn: k === 'unbind' ? '这台微信立刻登不上' + u.name + '，账号回到待认领；这个微信以后只能绑回本账号。' : '' });   // 2026-09-26 审核 5dp ⑤ 53d：规格-53 原文
    } });
  },
  wxClose() { if (!this.data.wxBusy) this.setData({ wxOpen: false }); },
  onWxCode(e) { this.setData({ wxCode: String(e.detail.value || '').replace(/\D/g, '').slice(0, 6) }); },
  onWxWhy(e) { this.setData({ wxWhy: e.detail.value }); },
  wxPick(e) { this.setData({ wxBasis: e.currentTarget.dataset.t }); },
  wxPickKind(e) { this.setData({ wxKind: e.currentTarget.dataset.k }); },   // 2026-09-26 53c ④
  wxSubmit() {
    const d = this.data, u = d.wxUser, k = d.wxMode;
    if (!u || d.wxBusy) return;
    if (k !== 'unbind' && (!/^\d{6}$/.test(d.wxCode) || !d.wxBasis)) return;
    if (k === 'rebind' && d.wxKind !== 'self' && d.wxKind !== 'wrong') return;
    if (k === 'unbind' && !String(d.wxWhy || '').trim()) return;
    if (k === 'unbind' && d.wxKind !== 'unbind' && d.wxKind !== 'wrong') return;   // 2026-09-26 审核 5dz ⑥：解除原因必选
    const W = { bind: ['绑定微信', '绑定后这台微信就是' + u.name + '，能看' + u.roleName + '的全部数据。', '确认绑定'],
      // 2026-09-26 审核 5cz 53c ④：换绑按原因出两种后果句（规格原文）
      rebind: d.wxKind === 'wrong' ? ['纠正错绑', '原来那台微信永久失效，它提过的单不算' + u.name + '的。', '确认纠正'] : ['换绑微信', u.name + '原来的微信立刻登不上，换成这台；旧微信提过的单仍算' + u.name + '的。', '确认换绑'],
      // 2026-09-26 审核 5dz ⑥：按解除原因出后果句（规格-53 §一原文）
      unbind: ['解除绑定', d.wxKind === 'wrong' ? '这台微信立刻登不上' + u.name + '，账号回到待认领；这个微信永远不能再绑定。' : d.wxWarn, '确认解除'] }[k];
    modal({ title: W[0], content: W[1], confirmText: W[2], danger: k !== 'bind', success: m => {
      if (!m.confirm) return;
      this.setData({ wxBusy: true });
      const act = k === 'unbind' ? 'adminUnbindUser' : 'adminBindUser';
      const ev = k === 'unbind' ? { id: u._id, basis: String(d.wxWhy).trim(), unbindKind: d.wxKind } : Object.assign({ id: u._id, code: d.wxCode, basis: d.wxBasis }, k === 'rebind' ? { rebind: true, rebindKind: d.wxKind } : {});
      submitFlow(act, ev).then(() => { this.setData({ wxBusy: false, wxOpen: false }); wx.showToast({ title: k === 'unbind' ? '已解除' : '已绑定', icon: 'success' }); this.load && this.load(); },
        err => { this.setData({ wxBusy: false }); alert('没有办成', err); });
    } });
  },
  toggleActs() { this.setData({ actsOpen: !this.data.actsOpen }); },

  handOpen(e) {
    const u = this.data.actives[e.currentTarget.dataset.i];
    if (!u || this._handBusy) return;
    this._handBusy = true;
    call('qHandoverInfo', { id: u._id }).then(d => {
      this._handBusy = false;
      const t0 = require('../../utils/fmt.js').today();
      // 2026-09-24 返修 20：默认落在第一个能办的段（分公司领导没有「离职」）
      const k0 = d.canHand && d.canLeave ? 'leave' : (d.canHand ? 'role' : (d.canAway ? 'away' : 'force'));
      this.setData({ hoOpen: true, ho: d, hoKind: k0, hoTo: -1, hoWhy: '', hoFrom: t0, hoUntil: t0, hoBusy: false,
        hoCandNames: (d.cands || []).map(c => c.who) });
    }).catch(err => { this._handBusy = false; alert('没取到', err); });
  },
  hoClose() { if (!this.data.hoBusy) this.setData({ hoOpen: false }); },
  // 2026-09-25 审核 5f F10：临时接管的单按单「转派给…」（服务端 reassignOne 核：临时接管人 / 运维 / 公司领导，接手人同岗在职、分公司领导只本单位）
  rgPick(e) {
    const it = (this.data.rgItems || [])[Number(e.currentTarget.dataset.i)], to = (this.data.rgCands || [])[Number(e.detail && e.detail.value)];
    if (!it || !to || this._rgBusy) return;
    modal({ title: '转给 ' + to.who + '？', content: (it.kind === 'plan' ? '计划单 ' : '出库单 ') + it.code, confirmText: '转派',
      success: m => {
        if (!m.confirm) return;
        this._rgBusy = true;
        submitFlow('reassignOne', { kind: it.kind, id: it.id, to: to._id }).then(() => { this._rgBusy = false; this.okSign('已转派'); this.load(); }, err => { this._rgBusy = false; alert('没能转派', err); });
      } });
  },
  hoSeg(e) { this.setData({ hoKind: e.currentTarget.dataset.k }); },
  hoPickTo(e) { this.setData({ hoTo: Number(e.detail.value) }); },
  hoPickFrom(e) { this.setData({ hoFrom: e.detail.value }); },
  hoPickUntil(e) { this.setData({ hoUntil: e.detail.value }); },
  onHoWhy(e) { this.setData({ hoWhy: e.detail.value }); },
  hoSubmit() {
    const d = this.data, ho = d.ho, k = d.hoKind, why = String(d.hoWhy || '').trim();
    if (!ho || d.hoBusy || why.length < 2) return;
    const to = (ho.cands || [])[d.hoTo];
    if (k !== 'force' && !to) return;
    const run = (act, ev, ok) => {
      this.setData({ hoBusy: true });
      submitFlow(act, ev).then(() => { this.setData({ hoBusy: false, hoOpen: false }); this.okSign(ok); this.load(); })
        .catch(err => { this.setData({ hoBusy: false }); alert('没办成', err); });
    };
    if (k === 'force') {
      modal({ title: '强制停用 ' + ho.who + '？', content: '停用后立刻不能登录。\n名下 ' + ho.total + ' 项在途转本单位领导逐单接管。', confirmText: '强制停用', danger: true,
        success: m => { if (m.confirm) run('forceRetire', { id: ho.id, reason: why }, '已停用'); } });
      return;
    }
    if (k === 'away') { if (!d.hoFrom || !d.hoUntil || d.hoUntil < d.hoFrom) return; run('setAway', { id: ho.id, cover: to._id, from: d.hoFrom, to: d.hoUntil, reason: why }, '已设代办'); return; }
    run('handoverUser', { id: ho.id, kind: k, to: to._id, reason: why }, k === 'leave' ? '已交接并停用' : '已交接');
  },
  removeUser(e) {
    const u = this.data.actives[e.currentTarget.dataset.i];
    if (!u || !u.editable) return;
    modal({
      title: '删除在册人员',
      content: u.name + '（' + u.roleName + '）\n\n删除后此人立即无法使用，需重新注册并审批。确定删除？',
      confirmText: '删除',
      danger: true,
      success: m => {
        if (!m.confirm) return;
        wx.showLoading({ title: '处理中', mask: true });
        submitFlow('removeUser', { id: u._id })
          .then(() => { wx.hideLoading(); wx.showToast({ title: '已删除', icon: 'none' }); this.load(); })
          .catch(err => { wx.hideLoading(); alert('操作失败', err); });
      }
    });
  },

  // 重置某人的登录密码（只有运维能点，服务端 actResetPwd 还会再拦一道）。
  // 系统原来没有任何找回密码的入口，谁忘了就只能进云开发控制台手改哈希。
  resetPwd(e) {
    const u = this.data.actives[e.currentTarget.dataset.i];
    if (!u || !u.editable) return;
    modal({
      title: '重置登录密码',
      editable: true,
      placeholderText: '新密码',
      success: m => {
        if (!m.confirm) return;
        const pwd = String(m.content || '').trim();
        // 前端先挡一道，省得白跑一趟云函数；服务端那道才算数
        if (pwd.length < 6) { wx.showToast({ title: '新密码至少 6 位', icon: 'none' }); return; }
        wx.showLoading({ title: '处理中', mask: true });
        submitFlow('resetPwd', { id: u._id, pwd: pwd })
          .then(() => {
            wx.hideLoading();
            wx.showToast({ title: '修改成功', icon: 'none' });
            this.load();
          })
          .catch(err => { wx.hideLoading(); alert('重置失败', err); });
      }
    });
  },

  // ---- 注册申请 ----

  passUser(e) { this.reviewUser(e.currentTarget.dataset.i, true); },
  denyUser(e) { this.reviewUser(e.currentTarget.dataset.i, false); },

  // 公司全称长按复制：领导常要拿它去工商查一下（规格③C）
  copyCompany(e) {
    const c = String(e.currentTarget.dataset.c || '');
    if (!c) return;
    wx.setClipboardData({ data: c, success: () => wx.showToast({ title: '公司名已复制', icon: 'none' }) });
  },

  reviewUser(i, pass) {
    const u = this.data.users[i];
    if (!u) return;   // 同上：列表刷新后下标可能失效
    // 驳回必须写原因（规格③C）：不写的话申请人只看到「注册申请未通过」，
    // 不知道哪里不对、重申也不知道改什么——新人被驳一次就卡死在门外，只能去问人。
    // 口径：凡是告诉用户「有问题」的文案，都要说清该谁做什么。
    modal({
      title: pass ? '通过注册申请' : '驳回注册申请',
      content: pass
        ? u.name + '　' + u.position + '\n岗位：' + u.roleName + (u.company ? '\n公司：' + u.company : '') + (u.orgUnit ? '\n所属单位：' + u.orgUnit : '')
        : '写一句原因，' + u.name + '能看到，照着改了可以重新申请。',
      editable: !pass,
      placeholderText: !pass ? '驳回原因' : '',
      confirmText: pass ? '通过' : '驳回',
      ok: pass, danger: !pass,
      success: m => {
        if (!m.confirm) return;
        const note = String((m.content === undefined ? '' : m.content) || '').trim();
        if (!pass && note.length < 2) { wx.showToast({ title: '请写明驳回原因', icon: 'none' }); return; }
        wx.showLoading({ title: '处理中', mask: true });
        submitFlow('reviewUser', { id: u._id, pass: pass, note: note })
          .then(() => { wx.hideLoading(); this.okSign((pass ? '已批准' : '已驳回') + '　已转到已处理'); this.load(); })   // 走查 C7 / C19；2026-09-23 审核定：办完当场移出「待审」并说一句
          .catch(err => { wx.hideLoading(); alert('操作失败', err); });
      }
    });
  },

  // ---- 单据申请 ----

  // 2026-09-23 待办 C1（规格-C1 §四）：批准 / 驳回改单申请搬进 utils/reqActs.js——单据详情「批准修改 / 驳回」同一个函数
  _reqHost() { return { busy: id => { if (id) wx.showLoading({ title: '处理中', mask: true }); else wx.hideLoading(); }, isBusy: () => false, ok: t => this.okSign((t ? t + '　' : '') + '已转到已处理'),   // 2026-09-23 审核定：办完当场移出「待审」并说一句   // 原来就是 showLoading 蒙层防连点
    reload: () => { this.setData({ history: [], planHistory: [], userHistory: [] }); this.load(); } }; },
  passReq(e) {
    const r = this.data.reqs[e.currentTarget.dataset.i];
    if (!r) return;   // 列表刚刷新过，下标可能已经对不上（走查：这里原来会整页报错）
    if (r.orderId) { this._goDetailAct(r.orderId, 'approve'); return; }   // 2026-10-04 V2 06（规格 06 §3，审核 10-02 定）：挂单据的申请批准进详情办，没有 orderId 的（资料修改类）照旧卡上直接办
    RA.approveReq(r, this._reqHost());
  },

  denyReq(e) {
    const r = this.data.reqs[e.currentTarget.dataset.i];
    if (!r) return;   // 列表刚刷新过，下标可能已经对不上（走查：这里原来会整页报错）
    if (r.orderId) { this._goDetailAct(r.orderId, 'reject'); return; }
    RA.denyReq(r, this._reqHost());
  },
  _goDetailAct(id, act) {
    go('navigateTo', '/pages/detail/index?id=' + id + '&from=approve&act=' + act, { what: '单据详情', hard: true });
  }
});
