// 人员注册：填真实姓名与岗位，提交后等负责人审批
// 身份与写入一律走云函数 api（服务端按 openid 认人、用管理端权限判第一位/查重），
// 前端不再直接读写 users 集合——那样在「所有用户可读」下会读到别人、判错第一位。
const { fetchMe, clearCache, setLocalName, signedIn, needPhone, login } = require('../../utils/user.js');
const { go } = require('../../utils/go.js');   // 跳转兜底：失败不许静默（全项目一份）
const { setRole } = require('../../utils/role.js');
const { modal, askNotice, call } = require('../../utils/api.js');   // 2026-09-24 F11：alert 认结果未明
// 2026-10-10 Pa 路（Codex 0003 二-5，P067）：按结果类型定标题——在等运维核实弹共用「已转运维核实」，不叫「没能提交」；其余照共用 alert（结果未明走三条出路、明确拒绝「没能提交」＋原话）
const AP = require('../../utils/api.js');
const alert = (t, e, o) => (e && e.verify && AP.verifyModal) ? AP.verifyModal(e.actName) : AP.alert(t, e, o);
const draft = require('../../utils/draft.js');   // 2026-09-24 第 1-2 批 F4：账号资料 / 补资料编辑态接草稿
const DB = require('../../utils/draftbar.js');
const { submitFlow } = require('../../utils/submitFlow.js');   // 2026-09-24 C2 F11：写动作走三态（提交编号、连点、结果未明、提交时）

// 先选岗位，再按岗位显示公司/所属单位；最终是否启用仍由领导或运维审批。
const ROLE_PICK = [
  { key: 'keeper',   name: '库管',     desc: '登记入库、导提货单、上传库房出库单' },
  { key: 'purchase', name: '物采',     desc: '对建龙：提货申请、指导价、结算与进项票' },
  { key: 'sales',    name: '业务经理', desc: '对客户：计划单、出库直发、报价、销售结算与销项票' },
  { key: 'boss',     name: '领导',     desc: '审批业务、查看经营信息与审批记录' },
  { key: 'guest',    name: '客户',     desc: '只看各规格现货结存，不涉及金额、流水与单据' },
];
// 走查 P7：打码走 fmt 公共函数；号码不合规就不显示
const fmtMaskPhone = require('../../utils/fmt.js').maskPhone;
function maskPhone(p) { return /^1\d{10}$/.test(String(p || '')) ? fmtMaskPhone(p) : ''; }
const ROLE_LABEL = { keeper: '库管', purchase: '物采', sales: '业务经理', boss: '领导', guest: '客户', wenxi: '闻喜库' };
// 2026-09-23 待办 1.5⑤：公司全称、所属单位 27 项、统一提示语全项目一份（utils/orgunits.js，云函数里逐字镜像）
const { REG_UNITS, WUMAO_UNIT, ORG_MSG, INTERNAL_COMPANY } = require('../../utils/orgunits.js');   // 2026-10-23 问091-1：选项只取注册可选的单位表
const INTERNAL = ['sales', 'purchase', 'keeper', 'boss'];
// 账号资料页头像球按岗位染色（定稿 24 方向 A：s 运维 / w 领导 / g 业务经理 / n 客户；库管 k、物采 p 定稿未画，同一套低饱和玻璃色外推）
const AVATAR_TONE = { admin: 's', boss: 'w', sales: 'g', keeper: 'k', purchase: 'p', guest: 'n', wenxi: 's' };
function toneOf(role) { return AVATAR_TONE[role] || 'g'; }
function firstChar(name, fb) { const a = Array.from(String(name || '').trim()); return a.length ? a[0] : (Array.from(String(fb || ''))[0] || ''); }

Page({
  data: {
    lite: false,
    // 光斑跟手机倾斜（L7），由 app.js 的 Page 包装统一喂
    gx: 0, gy: 0,

    loading: true,
    me: null,
    bindOpen: false, bindCode: '', bindBusy: false,   // 2026-09-26 审核 5bq 第 53 条：已有账号换了微信，拿绑定码找运维绑
    // 规格③C：重申时表单顶上常显上次驳回原因；待审时可订阅结果提醒
    lastReject: '', subOn: false,
    // 规格②：账号资料编辑态（从「我的」进来，?mode=edit）
    editMode: false, orgMode: false, roleName: '', nameChanged: false, reason: '', tone: 'g', avatarChar: '',
    draftBar: '', undoBar: false,   // 2026-09-24 第 1-2 批 F4
    name: '', phone: '',   // 账号密码已取消（2026-09-16）：只用手机号，身份仍由微信 openid 认
    phoneVerified: false,
    phoneSig: '',          // 服务端给的核验凭据，注册时原样带回（2026-09-17）
    needPhone: false,      // 已启用的老账号还没补验手机号
    company: '',
    internalCompany: INTERNAL_COMPANY, orgMsg: ORG_MSG,
    orgUnit: '', orgIndex: 0, orgUnits: REG_UNITS,
    // 2026-09-23 待办 1.5①：岗位默认不选——先选岗位再出下面的字段（C 方案 13 节注册交互规则）
    role: '', internalPick: false,
    roles: ROLE_PICK,
    saving: false,
    first: false,
    agreed: false,
    ferr: {}               // 走查 L24：各字段下方的红字
  },

  toggleAgree() { this.setData({ agreed: !this.data.agreed, 'ferr.agree': '' }); },
  openService() { go('navigateTo', '/pages/agreement/index?type=service', { what: '协议页' }); },
  openPrivacy() { go('navigateTo', '/pages/agreement/index?type=privacy', { what: '协议页' }); },

  // 2026-09-26 审核 5bq 第 53 条（规格 §一路②）：已有账号、换了微信——拿一张 6 位绑定码给运维，运维在在册人员那一行输码绑定。面板上不出任何账号信息
  openBind() { this.setData({ bindOpen: true }); this.newBindCode(); },
  closeBind() { this.setData({ bindOpen: false }); },
  newBindCode() {
    if (this.data.bindBusy) return;
    this.setData({ bindBusy: true });
    wx.cloud.callFunction({ name: 'api', data: { action: 'bindTicket', _fv: 2 } }).then(res => {
      const r = res && res.result;
      this.setData({ bindBusy: false, bindCode: r && r.ok ? String(r.data.code) : '' });
      if (!r || !r.ok) modal({ title: (r && r.msg) || '绑定码没拿到，再试一次', content: '', showCancel: false });
    }).catch(() => { this.setData({ bindBusy: false }); modal({ title: '绑定码没拿到，再试一次', content: '', showCancel: false }); });
  },
  bindDone() {
    clearCache();
    fetchMe(true).then(me => {
      if (signedIn(me)) {
        this.setData({ bindOpen: false, me: me, needPhone: needPhone(me), maskPhone: maskPhone(me && me.phone) });
        setLocalName(me.name); setRole(me.role || 'keeper');
        this.enter();
        return;
      }
      modal({ title: '还没绑上，找运维', content: '', showCancel: false });
    });
  },

  // 微信一键获取手机号
  onPhone(e) {
    if (!e.detail.code) {
      if (e.detail.errMsg && e.detail.errMsg.indexOf('deny') >= 0) return;
      wx.showToast({ title: '未能获取手机号', icon: 'none' });
      return;
    }
    wx.showLoading({ title: '验证中', mask: true });
    wx.cloud.callFunction({
      name: 'api',
      data: { action: 'bindPhone', code: e.detail.code }
    }).then(res => {
      wx.hideLoading();
      const r = res && res.result;
      if (!r || !r.ok) {
        modal({ title: '验证失败', content: (r && r.msg) || '获取手机号失败', showCancel: false });
        return;
      }
      // 已有账号补验成功：重新取身份，直接进（2026-09-26 5bq 53：手机号不再接回老账号，回包没有 claimed）
      if (r.data.verified) {
        clearCache();
        fetchMe(true).then(me => {
          this.setData({ me: me || null, needPhone: needPhone(me), maskPhone: maskPhone(me && me.phone) });
          if (signedIn(me)) {
            setLocalName(me.name);
            setRole(me.role || 'keeper');
            wx.showToast({ title: '已验证', icon: 'success' });
            setTimeout(() => this.enter(), 600);
          }
        });
        return;
      }
      this.setData({ phone: r.data.phone, phoneVerified: true, phoneSig: r.data.phoneSig || '', 'ferr.phone': '' });
      wx.showToast({ title: '已验证', icon: 'success' });
    }).catch(err => {
      wx.hideLoading();
      modal({ title: '验证失败', content: String((err && err.errMsg) || err), showCancel: false });
    });
  },

  // 走查 L29：标题跟着状态走
  // 定时器只有一处撤，别在三个分支各写一遍（写多遍必漏一条，漏的那条会把已经好了的页面打回错误态）
  _clearLoadTimer() { if (this._loadTimer) { clearTimeout(this._loadTimer); this._loadTimer = null; } },
  onHide() { this._readSeq = (this._readSeq || 0) + 1; this._clearLoadTimer(); this.saveDraft(); },
  onUnload() { this._readSeq = (this._readSeq || 0) + 1; this._clearLoadTimer(); this.saveDraft(); },
  _draftKeys: ['name', 'reason', 'company', 'orgUnit', 'orgIndex'],
  saveDraft() {   // 2026-09-24 第 1-2 批 F4：只编辑态、只存动过手的
    if (!this.data.editMode || !this.__db || !this.__db.dirty || !this._dkey) return;
    draft.save(this._dkey, draft.pick(this.data, this._draftKeys));
    DB.saved(this);
  },
  _draftDone() { if (this._dkey) draft.clear(this._dkey); if (this._dt) { clearTimeout(this._dt); this._dt = null; } DB.saved(this); },   // 交上了，草稿没用了
  _draftEdit() {   // 2026-09-24 第 1-2 批 F4：草稿那几项一变 → 停 1 秒自动存
    if (this._dt) clearTimeout(this._dt);
    this._dt = setTimeout(this.saveDraft.bind(this), 1000);
    DB.edit(this);
  },
  draftClear() { DB.clear(this); },
  undoClear() { DB.undo(this); },
  canLeave(done) { return DB.canLeave(this, done); },


  navTitle(me) {
    const t = !me ? '人员注册' : (me.status === 'active' && me.loggedOut ? '登录' : '注册进度');
    wx.setNavigationBarTitle({ title: t });
  },

  // 规格②：从「我的 → 用户卡」带 ?mode=edit 进来 = 账号资料编辑态
  onLoad(q) {
    this.setData({ lite: require('../../utils/lite.js').lite() });
    if (q && q.mode === 'edit') this.setData({ editMode: true, orgMode: q.org === '1' });
  },

  onShow() {
    const seq = this._readSeq = (this._readSeq || 0) + 1;
    this.setData({ loading: true, netErr: false });
    // ★ 载入超时（2026-09-20）：**不许一直转下去**。
    // 白屏那件事查下来，最危险的不是某一条路出错，是「某条路没把 loading 关掉」——
    // 那时屏幕上只剩一个载入层，他没有任何字、任何按钮，连自救都做不到。
    // 8 秒还没结果就转成 netErr 那一档：现成那块有一句话、有「点此重试」。
    if (this._loadTimer) clearTimeout(this._loadTimer);
    this._loadTimer = setTimeout(() => {
      if (seq === this._readSeq && this.data.loading) this.setData({ loading: false, netErr: true });
    }, 8000);
    // 有没有一条自己的资料修改申请在等审批（2026-09-20）。
    // 不读的话，按钮照常亮着、他填完才被服务端挡回来——**点了才被拒**，今晚拆过三次的形状。
    // 而且旧的拒绝话术只说「等结果出来再提」，**没说他其实能去「我的」撤回那条再提**：
    // 只说不行、不说出路。这两条今晚各修过三次，这是最后一个。
    // 只有改资料那一档才需要它（唯一有用的场景）。原来无条件发 ——
    // 还没注册的人打开登录页也会白发一次注定失败的请求，**查日志的人会被它带偏**。
    const profile = this.data.editMode ? call('myProfileReq') : Promise.resolve(null);
    clearCache();
    Promise.all([fetchMe(), profile])
      .then(results => {
        if (seq !== this._readSeq) return;
        let me = results[0];
        if (this.data.editMode) {
          const d = results[1];
          if (!d || !Object.prototype.hasOwnProperty.call(d, 'req')) throw new Error('资料申请没读完整');
          this.setData({ profReq: d.req || null });
        }
        // 走查 V9：undefined = 网络不通、判不出身份，别给已注册的人看注册表单
        this._clearLoadTimer();
        if (me === undefined) { this.setData({ netErr: true, loading: false }); return; }
        // 2026-09-23 待办 1.4 K2：自己撤回了加入申请的，直接回空表单（可改公司名重填）
        if (me && me.status === 'canceled' && !this.data.editMode) me = null;
        this.navTitle(me);
        if (me) {
          this.setData({ me: me, loading: false, maskPhone: maskPhone(me.phone), needPhone: needPhone(me) });
          // 编辑态：把现有资料填进表单（姓名可改、手机号走重验、公司和岗位只读）
          if (this.data.editMode) {
            wx.setNavigationBarTitle({ title: '账号资料' });
            DB.quiet(this, {   // 2026-09-24 第 1-2 批 F4：把现有资料填进表单不算动手改
              name: me.name || '', phone: me.phone || '', phoneVerified: me.phoneVerified === true,
              company: me.company || '', role: me.role || '',
              orgUnit: me.orgUnit || '', orgIndex: Math.max(0, REG_UNITS.indexOf(me.orgUnit || '')),
              roleName: (ROLE_PICK.filter(function (o) { return o.key === me.role; })[0] || {}).name || me.position || '—',
              internalRole: ['sales', 'purchase', 'keeper', 'boss'].indexOf(me.role) >= 0,   // 2026-09-23 待办 0.7 R10
              nameChanged: false, reason: '',
              tone: toneOf(me.role),
              avatarChar: firstChar(me.name, (ROLE_PICK.filter(function (o) { return o.key === me.role; })[0] || {}).name || me.position)
            });
            // 2026-09-24 第 1-2 批 F4：现有资料就是「空白表单」（清掉回到它）；上次没交的改动接回来
            if (!this.__db) {
              this._dkey = 'profile' + (this.data.orgMode ? '_org' : '');
              DB.attach(this, this._dkey, this._draftKeys, {});
              draft.ready(() => { const dd = draft.load(this._dkey); if (dd) DB.show(this, dd); });
            }
          }
          if (signedIn(me)) {
            setLocalName(me.name);
            setRole(me.role || 'keeper');
          }
          return;
        }
        // 是否第一位由服务端在提交时判定，这里不再前端 count()（客户端数不到别人）
        this.setData({ me: null, first: false, loading: false });
      })
      .catch(() => { if (seq !== this._readSeq) return; this._clearLoadTimer(); this.setData({ loading: false, netErr: true }); });
  },

  onInput(e) {
    const f = e.currentTarget.dataset.field;
    this.setData({ [f]: e.detail.value, ['ferr.' + f]: '' }, () => {
      if (this.data.editMode) {
        const me = this.data.me || {};
        this.setData({ nameChanged: String(this.data.name || '').trim() !== String(me.name || '') });
      }
    });
  },
  onReason(e) { this.setData({ reason: e.detail.value }); },

  // 规格②：提交资料修改。**只提姓名**——手机号在重新验证那一刻就已经生效了（走的是 bindPhone 那条路），
  // 公司和岗位根本不给改。
  // 点锁定字段才说"谁能改"（2026-09-19 d94 裁定：规则触发时说，不做常驻小字）
  whyLocked(e) {
    const what = e.currentTarget.dataset.what;
    // 2026-09-24 灰字复扫 #220：内部四岗公司行那句规则解释弹窗删，原「留」（09-23 待办 1.5 K7）作废；wxml 那一行的点击也撤了，这里留个兜底
    if (what === 'internal') return;
    const msg = what === 'company'
      ? '公司名由业务经理修改。换公司等于换客户身份，名下的流水、额度、往来单位都挂在这个名字上。'
      : '岗位由运维修改。岗位决定你能看什么、能做什么，不能自己改。';
    modal({ title: what === 'company' ? '公司名不可自己改' : '岗位不可自己改', content: msg, showCancel: false, confirmText: '知道了' });
  },

  saveProfile() {
    if (this.data.loading || this.data.netErr || this.data.saving) return;
    if (this.data.orgMode) {
      const me = this.data.me || {};
      const internal = ['sales','purchase','keeper','boss'].indexOf(me.role) >= 0;
      const company = String(this.data.company || '').trim();
      const orgUnit = internal ? String(this.data.orgUnit || '').trim() : '';   // 2026-10-16 用户令：客户不选建投物贸的科室，只填自己单位
      if (internal && (REG_UNITS.indexOf(orgUnit) < 0 || orgUnit === WUMAO_UNIT)) { this.setData({ 'ferr.orgUnit': ORG_MSG }); return; }   // 2026-09-23 待办 1.5 K8
      if (!internal && company.replace(/\s/g, '').length < 4) { this.setData({ 'ferr.company': '请填写公司全称（至少 4 字）' }); return; }
      // 2026-09-23 待办 0.7 R11：资料已齐、单位也没换，就不提交（同姓名那支「姓名没有改动」）
      if (!me.needsOrgProfile && (!internal || orgUnit === String(me.orgUnit || '')) && (internal || company === String(me.company || '').trim())) { wx.showToast({ title: internal ? '所属单位没有改动' : '公司全称没有改动', icon: 'none' }); return; }
      if (this.data.profReq) { wx.showToast({ title: '已有申请在审批中', icon: 'none' }); return; }
      this.setData({ saving: true });
      submitFlow('applyOrgProfile', { company: company, orgUnit: orgUnit }).then(r => {
        this.setData({ saving: false, profReq: { _id: (r && r.id) || '', type: 'org' } });
        this._draftDone();   // 2026-09-24 第 1-2 批 F4
        // 2026-09-23 待办 0.7 R7：按锁不锁分两支——被锁的新注册照旧；老账号照常能用，原话「通过后才能继续使用」对他是假话
        if (me.orgProfileBlocked) {
          modal({ title: '已提交审批', content: '资料审批通过后才能继续使用小程序。', showCancel: false, confirmText: '知道了' });
        } else {
          modal({ title: '已提交', content: '等领导批。审批期间照常使用。', showCancel: false, confirmText: '知道了',
            success: () => wx.navigateBack({ fail: () => go('reLaunch', '/pages/welcome/index', { what: '首页', hard: true }) }) });
        }
      }).catch(err => { this.setData({ saving: false }); alert('提交失败', err, { form: true }); });
      return;
    }
    // 有待审申请时按钮本就不亮（wxml 的 .off），这里再兜一道：
    // 说「在哪儿撤」，不说「等」——「撤回」两个字与 mine 那颗按钮一个字不差（三处同名）。
    if (this.data.profReq) {
      modal({ title: '有一条在等审批', showCancel: false, confirmText: '知道了',
        content: '你有一条资料修改申请在等审批。要改成别的名字，先去「我的」撤回那条申请。' });
      return;
    }
    const me = this.data.me || {};
    const name = String(this.data.name || '').trim();
    if (name === String(me.name || '')) { wx.showToast({ title: '姓名没有改动', icon: 'none' }); return; }
    if (name.length < 2 || name.length > 10) { this.setData({ 'ferr.name': '姓名 2 到 10 个字' }); return; }
    this.setData({ saving: true });
    submitFlow('applyProfile', { name: name, reason: String(this.data.reason || '').trim() })
      .then(() => {
        this.setData({ saving: false });
        this._draftDone();   // 2026-09-24 第 1-2 批 F4
        modal({
          title: '已提交，等领导批准', showCancel: false, confirmText: '知道了',   // 2026-09-24 F11 话术⑤：状态句，不写解释
          content: '',
          success: () => wx.navigateBack({ fail: () => go('reLaunch', '/pages/welcome/index', { what: '首页', hard: true }) })   // 2026-09-27 U10（第十一轮落实单；Codex E12）
        });
      })
      .catch(err => { this.setData({ saving: false }); alert('提交失败', err, { form: true }); });
  },

  pickRole(e) {
    const r = e.currentTarget.dataset.r;
    this.setData({ role: r, internalPick: INTERNAL.indexOf(r) >= 0 });
  },
  // 2026-09-23 待办 0.7 R8：补资料在等批时就地撤回（同「我的」那颗，不让他去别处找）
  cancelOrgReq() {
    const q = this.data.profReq;
    if (!q || !q._id) return;
    require('../../utils/orgask.js').cancelReq(q._id, () => this.setData({ profReq: null }));
  },
  onOrgUnit(e) { const i = Number(e.detail.value) || 0; this.setData({ orgIndex: i, orgUnit: REG_UNITS[i] || '', 'ferr.orgUnit': '' }); },
  // 2026-09-23 待办 0.4：走 go()，跳转失败有兜底提示（原来裸 wx.navigateTo 失败会静默）
  // 问092-7 R10：账号资料页里内部四岗点「所属单位」在本页升半屏；其余（客户岗、被锁新注册的「补全资料」钮）照旧整页跳
  editOrg() {
    if (this.openOrgSheet()) return;
    go('navigateTo', '/pages/register/index?mode=edit&org=1', { what: '补全资料' });
  },
  openOrgSheet() {
    const d = this.data;
    if (!d.editMode || d.orgMode || !d.internalRole) return false;
    this.setData({ orgShow: true });
    return true;
  },
  orgClose() { this.setData({ orgShow: false }); },
  orgDone(e) { this.setData({ profReq: { _id: (e && e.detail && e.detail.id) || '', type: 'org' } }); },

  submit() {
    const d = this.data;
    const name = (d.name || '').trim();

    // 走查 L24：按页面从上到下的顺序校验：姓名 → 手机号 → 公司 → 协议，错在哪就在哪下面标红
    const company = (d.company || '').trim();
    const phone = (d.phone || '').trim();
    const ferr = {};
    if (!d.role) { wx.showToast({ title: '请先选择岗位', icon: 'none' }); return; }   // 2026-09-23 待办 1.5①
    if (name.length < 2) ferr.name = '请填写真实姓名';
    // 只用手机号：必须先一键验证（2026-09-16）
    else if (!d.phoneVerified || !/^1\d{10}$/.test(phone)) ferr.phone = '请先一键验证手机号';
    else if (d.role === 'guest' && company.replace(/\s/g, '').length < 4) ferr.company = '客户须填公司全称（至少 4 字）';
    else if (INTERNAL.indexOf(d.role) >= 0 && REG_UNITS.indexOf(d.orgUnit) < 0) ferr.orgUnit = ORG_MSG;   // 2026-09-23 待办 1.5 K8：文案统一
    else if (!d.agreed) ferr.agree = '请先阅读并勾选同意协议';
    this.setData({ ferr: ferr });
    const firstErr = ferr.name || ferr.phone || ferr.company || ferr.orgUnit || ferr.agree;
    if (firstErr) { wx.showToast({ title: firstErr, icon: 'none' }); return; }
    if (d.saving) return;

    const role = d.role;   // 是否第一位、能否越级由服务端定夺
    this.setData({ saving: true });

    modal({
      title: '确认提交',
      content: '姓名：' + name + '\n岗位：' + (ROLE_LABEL[role] || '库管员')
        + '\n\n姓名提交后不能自行修改，需管理员处理。',
      confirmText: '提交',
      success: m => {
        if (!m.confirm) { this.setData({ saving: false }); return; }
        wx.showLoading({ title: '提交中', mask: true });

        this._regArgs = {
            action: 'register',
            name: name,
            phone: (d.phone || '').trim(),
            phoneSig: d.phoneSig || '',
            role: role,
            company: (d.company || '').trim(), orgUnit: role === 'guest' ? '' : (d.orgUnit || '')
        };
        this._submitReg(this._regArgs);
      },
      fail: () => this.setData({ saving: false })
    });
  },

  // 2026-09-23 待办 1.4 K2：注册提交抽出来——公司名撞上已开通公司时，确认后带 join:true 再提交一次
  _submitReg(args) {
        const name = args.name;
        // 2026-10-05 wfc 五：原来裸调 wx.cloud.callFunction——网络断、云函数超时都弹「提交失败」，人再填一遍；
        // 改走 submitFlow（同本页 applyOrgProfile / applyProfile / cancelJoin）：连点只发一次、结果未明走共用三条出路（alert 认 unknown），_fv 由 api.call 统一带
        const data = Object.assign({}, args); delete data.action;
        submitFlow('register', data)
        .then(d0 => {
          wx.hideLoading();
          this.setData({ saving: false });
          const r = { data: d0 };
          if (r.data && r.data.companyExists) {
            this.setData({ joinOpen: true, joinCompany: r.data.company || args.company, joinPending: !!r.data.companyPending });
            return;
          }
          clearCache();
          const user = (r.data && r.data.user) || null;
          const isFirst = !!(r.data && r.data.first);
          if (isFirst) {
            setLocalName(name);
            setRole((user && user.role) || 'boss');
            modal({
              title: '注册成功',
              content: '你是第一位注册人员，已自动设为负责人。后续人员注册需要你审批。',
              showCancel: false,
              success: () => this._go('switchTab', '/pages/stock/index')
            });
          } else if (signedIn(user)) {
            // 已启用（含重复提交返回的既有账号）：直接进
            setLocalName(user.name);
            setRole(user.role || 'keeper');
            this.onShow();
          } else {
            // 待审批：刷新成「等待审批」态
            this.onShow();
          }
        })
        .catch(err => {
          wx.hideLoading();
          this.setData({ saving: false });
          alert('提交失败', err, { form: true });   // 结果未明 → 共用三条出路（不说成失败）；明确失败照原话
        });
  },
  doJoin() {
    if (!this._regArgs || this.data.saving) return;
    this.setData({ joinOpen: false, saving: true });
    wx.showLoading({ title: '提交中', mask: true });
    this._submitReg(Object.assign({}, this._regArgs, { join: true }));
  },
  closeJoin() { this.setData({ joinOpen: false }); },
  // 撤回加入申请：撤回后回到空表单，可改公司名重填（服务端 cancelJoin）
  cancelJoin() {
    modal({ title: '撤回加入申请', content: '撤回后可以改公司名重新填。', confirmText: '撤回', success: m => {
      if (!m.confirm) return;
      if (this._cjBusy) return;   // 防连点：上一次撤回还在路上
      this._cjBusy = true;
      submitFlow('cancelJoin').then(() => { this._cjBusy = false; clearCache(); wx.showToast({ title: '已撤回', icon: 'success' }); this.onShow(); })
        .catch(err => { this._cjBusy = false; alert('没能撤回', err); });
    } });
  },
  logoutHere() { require('../../utils/user.js').askLogout(); },

  // 退出过的账号重新登录：身份仍是本微信号，服务端清掉退出标记即可（不再验手机号——那是按次计费的）
  doLogin() {
    wx.showLoading({ title: '登录中', mask: true });
    login().then(me => {
      wx.hideLoading();
      setLocalName(me.name);
      setRole(me.role || 'keeper');
      // 登录回来若手机号还没补验，先停在本页验证，不往里进（进去也会被服务端拦回来）
      this.setData({ me: me, needPhone: needPhone(me) });
      if (needPhone(me)) return;
      this.enter();
    }).catch(err => {
      wx.hideLoading();
      alert('登录失败', err);
    });
  },

  // ★ 2026-09-20 加 fail 兜底。这是**登录那条线的最后一跳**：验完身份该进去了，
  // 跳不过去就停在注册表单上 —— 他刚填完、刚验完手机号，屏幕却还是那张表，
  // 只会以为"没提交成功"，于是再填一遍。**登录线上一处静默，人就进不来。**
  _go(fn, url) {
    wx[fn]({
      url: url,
      fail: function (err) {
        console.error('[register] ' + fn + ' 失败', url, err);
        modal({
          title: '身份已通过，但没能进入',
          content: '不用重新填表，已经登记好了。请退出小程序重新进入即可。还是不行就联系运维。',
          showCancel: false, confirmText: '知道了', warn: true
        });
      }
    });
  },

  enter() {
    const role = (this.data.me && this.data.me.role) || 'keeper';
    if (role === 'guest') { this._go('reLaunch', require('../../utils/slot.js').slotOf('/pages/customer/index', 'guest')); return; }   // 2026-09-24 C2
    if (role === 'wenxi') { this._go('reLaunch', '/pages/wxtask/index'); return; }
    this._go('switchTab', '/pages/stock/index');
  },

  // 待审批时手动刷新：被通过后不用重开小程序
  refresh() {
    wx.showLoading({ title: '刷新中', mask: true });
    clearCache();
    fetchMe(true).then(me => {
      wx.hideLoading();
      this.setData({ me: me || null, needPhone: needPhone(me) });
      if (signedIn(me)) { setLocalName(me.name); setRole(me.role || 'keeper'); }
    }).catch(() => wx.hideLoading());
  },

  // 被驳回后重新申请：预填原信息、回到表单（提交后端会把驳回记录覆盖为待审批）
  // 规格③C：待审时可以订阅「审批有结果就提醒我」。用现成的审批模板，不另开一个。
  subApprove() {
    askNotice().then(okd => {
      this.setData({ subOn: !!okd });   // 2026-09-24 灰字复扫 #220：原 toast「没开通知也不影响审批，回来点刷新就行」删
    });
  },

  reapply() {
    const me = this.data.me || {};
    this.setData({
      me: null,
      // 重申时把上次驳回原因带进表单顶部常显：改的时候看得见要改什么（规格③C）
      lastReject: String(me.rejectNote || ''),
      name: me.name || '',
      phone: me.phone || '',
      // 只有原记录里核验过的号才免验（服务端同口径）；手填的老号要重新一键验证
      phoneVerified: !!(me.phoneVerified === true && me.phone && /^1\d{10}$/.test(me.phone)),
      phoneSig: '',
      // 注册可选岗只剩库管/客户；老记录若是 boss，重申时退回 keeper（领导岗由现任领导改派）
      // 保留他原来申请的岗位。原来白名单只有 keeper/guest，申请物采或业务经理被驳回后
      // 点「重新申请」，表单里静默变回库管，界面上一个字提示都没有（2026-08-30 巡检抓到）。
      role: ROLE_PICK.some(o => o.key === me.role) ? me.role : '',
      internalPick: INTERNAL.indexOf(me.role) >= 0
    });
  }
});
