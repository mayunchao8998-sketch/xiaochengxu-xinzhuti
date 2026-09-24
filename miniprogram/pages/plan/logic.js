// ★ 本文件由 lab/pgmod.py 从 index.js 生成，别手改——改 index.js 后重跑 `python3 lab/pgmod.py`（preflight【四十九】核一致）
// 客户 · 需用计划：单车/多车 → 一车一卡（车牌+司机+这辆车装的货）→ 提交审批 → 看状态
// 2026-09-06 改版（马拍板）：取消 Excel 导入与「识别结果逐行分派」，改成一车一卡、货嵌在车卡里；
// 选规格（下拉自带米数）→ 填件数（吨数按件重自动算，不碰吨数）→ 填单价；每车 车牌+司机三项全必填。
// 2026-09-06 真机反馈补：车牌 = 省份下拉 + 车牌号（按大陆规则校验，不许乱填）；每车最多 40 吨（09-09 由 38 改）；车数不限。
const { call, dropCache, alert, askNotice, modal } = require('../../utils/api.js');
const { submitFlow } = require('../../utils/submitFlow.js');   // 2026-09-24 C2 F11：写动作走三态（提交编号、连点、结果未明、提交时）
const { go } = require('../../utils/go.js');   // 2026-09-23 待办 C4
const PA = require('../../utils/planActs.js');   // 2026-09-23 C1 返修：计划动作全项目一份（详情钉底栏同一个函数）
const { FREIGHT } = require('../../utils/freight.js');
const { dayOf, maskPhone, maskId } = require('../../utils/fmt.js');
const { SPEC_NAMES, pieceTons, tonsPieces } = require('../../utils/specs.js');
const { getRole } = require('../../utils/role.js');
const live = require('../../utils/live.js');
const kbd = require('../../utils/kbd.js');   // 2026-09-23 返修 B2：键盘弹起浮条让位（高度事件 + 输入框焦点两路）
const AI = require('../../utils/ai.js');
const draft = require('../../utils/draft.js');   // 切出去再回来，填过的别丢（2026-09-18 用户反馈）
const DB = require('../../utils/draftbar.js');   // 2026-09-24 第 1-2 批 F4：恢复条、清掉撤销、离开提醒
const { takeLocate } = require('../../utils/todolocate.js');
const AI_DRAFT_TTL = 30 * 60 * 1000;   // 助手草稿 30 分钟内有效

// 大陆 31 个省级行政区车牌简称
const PROVINCES = ['京','津','冀','晋','蒙','辽','吉','黑','沪','苏','浙','皖','闽','赣','鲁','豫','鄂','湘','粤','桂','琼','渝','川','贵','云','藏','陕','甘','青','宁','新'];
// 省份后的车牌号：1 位发牌机关字母 + 5 位（普通）或 6 位（新能源），字母数字
const PLATE_BODY_RE = /^[A-Z][A-Z0-9]{5,6}$/;
const MAX_CAR_TONS = require('../../utils/specs.js').MAX_CAR_TONS;   // 单车上限统一在 utils/specs.js（2026-09-18）

function todayYMD() {
  const d = new Date(Date.now() + 8 * 3600 * 1000);
  return d.toISOString().slice(0, 10);
}
function money(v) { return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

const LEN_OPTS = ['9 米', '12 米'];
function dispSpec(cat, dia, lengthM) {
  if (!dia) return '';
  if (cat === '螺纹钢') return lengthM ? ('Φ' + dia + '×' + lengthM + '米') : ('Φ' + dia);
  return cat + ' Φ' + dia;
}
// 2026-09-24 C6（清单 A2）：原来自写 ST_TEXT——「待提交」写成「待业务经理确认」、「已取消」写成「已作废」。改读服务端 st（state12），
// 颜色点按 st 的档（stview.tone）换成本页的点样式
const STV = require('../../utils/stview.js');
const TONE_DOT = { amber: 'da', green: 'dg', red: 'dr', gray: 'dv' };

let _seq = 0;
function uid() { _seq += 1; return 'r' + Date.now() + '_' + _seq; }

function fmtRow(r) {
  return Object.assign({}, r, {
    disp: dispSpec(r.cat, r.dia, r.lengthM),
    wText: r.weight > 0 ? Number(r.weight).toFixed(3) : '',
    quoteText: r.quotePrice > 0 ? String(r.quotePrice) : '',
    needSpec: !r.cat || !r.dia || (r.cat === '螺纹钢' && !r.lengthM),
    // 盘螺/高线按吨走、没有捆重概念：不要件数，只要吨数（2026-09-09 第 12 条）
    noPiece: r.cat === '盘螺' || r.cat === '高线',
    needPieces: !(r.cat === '盘螺' || r.cat === '高线') && !(Number(r.pieces) > 0),
    ok: !!r.cat && !!r.dia && !(r.cat === '螺纹钢' && !r.lengthM)
        && ((r.cat === '盘螺' || r.cat === '高线') ? true : Number(r.pieces) > 0) && Number(r.weight) > 0
  });
}
function emptyRow() {
  return fmtRow({ line: uid(), cat: '', dia: 0, lengthM: 0, spec: '', pieces: 0, weight: 0, quotePrice: 0, grade: '' });
}
function emptyCar() {
  return { prov: '晋', plateBody: '', driver: '', driverPhone: '', driverIdNo: '', rows: [emptyRow()] };
}
function carTons(car) {
  return (car.rows || []).reduce(function (s, x) { return s + Number(x.weight || 0); }, 0);
}

function rowFromPlan(r) {
  const m = /^(盘螺|高线)?Φ(\d+(?:\.\d+)?)(?:×(\d{4,5}))?$/.exec(String(r.spec || ''));
  const dia = m ? Number(m[2]) : 0;
  const lengthM = m && m[3] ? Number(m[3]) / 1000 : 0;
  const cat = r.cat || '螺纹钢';
  return fmtRow({
    line: uid(), cat: cat, dia: dia, lengthM: lengthM,
    spec: cat === '螺纹钢' ? String(r.spec || '') : ('Φ' + dia),
    weight: Number(r.weight || 0), quotePrice: Number(r.quotePrice || 0), pieces: Number(r.pieces || 0),
    grade: r.grade || '', projectName: r.projectName || '', address: r.address || ''
  });
}
// 计划里车牌是整串（晋LC4355）→ 拆成 省 + 号 回显
function carFromTruck(t) {
  const tn = String(t.truckNo || '').trim();
  const prov = tn.slice(0, 1);
  const known = PROVINCES.indexOf(prov) >= 0;
  return {
    prov: known ? prov : '晋',
    plateBody: known ? tn.slice(1) : '',
    driver: t.driver || '', driverPhone: t.driverPhone || '', driverIdNo: t.driverIdNo || '',
    rows: (t.rows || []).map(rowFromPlan)
  };
}

module.exports = function () { return {
  data: {
    capTons: MAX_CAR_TONS,   // 文案里的单车上限取常量：逻辑改了文案没改会骗人（2026-09-18）
    summary: null, summaryShow: false,   // 2026-09-24 第 7 批 F3：新提计划的核对摘要
    gx: 0, gy: 0,
    mode: '', carCount: 0, countOpts: [2, 3, 4, 5, 6, 7, 8], carCountInput: '',
    lenOpts: LEN_OPTS, specNames: SPEC_NAMES, provinces: PROVINCES,
    cars: [], carTally: [],
    sumW: '0.000', sumAmt: '',
    freightAmt: '', freightNote: '', sumAll: '',   // 走查 H18：运费单列一行，别混进「单价 × 吨数」
    schemeCode: '', submitting: false, perr: '', stockErr: '',
    deliver: '', freightLabels: FREIGHT.map(f => f.label), fri: 0,
    region: FREIGHT[0].label, freight: FREIGHT[0].v,
    plans: [], loading: true, error: false, imgErr: {},
    kb: false,   // 键盘弹起：底部浮层让位（同 detail 的 .actbar/.kbhide）
    isStaff: false, customerName: '', noQuoteN: 0,
    // 项目名称 / 项目地点（09-09 第 8/9/10 条）：地点 = 省市区（微信原生 region 选择器）+ 详细地址
    projectName: '', addrRegion: [], addrDetail: '',
    salesManager: '', mruMgr: [],
    salesNames: [], salesIdx: -1,   // 客户提计划时选业务经理（09-09 用户定：提交时就要写找哪位）
    // 输过就有备选（2026-09-11）：drvFocus 是正在填哪辆车（-1 不弹）；列表只放打码后的显示串
    drvFocus: -1, drvField: '', drvList: [], custList: [],
    isSalesRole: false,
    payMode: 'prepay',
    lockMode: false,   // 锁货锁价：款到、暂不提货，只锁货锁价（审批通过不建单，等出提货单）
    // editMode 初值必须是空串，**不能是 'change'**（2026-09-20 修）：
    // 'change' 的意思是「在给一张已有计划提修改申请」，那一档锁货锁价是只读的（wxml:213）。
    // 写成初值之后 **新建计划也被当成"申请修改"**：锁货锁价那一行永远渲染成「否（不可改）」，
    // 于是这个开关自打有它那天起就没人拨得动过。editMode 只在 startEdit 里才该有值。
    editPlanId: '', editCode: '', editMode: '',
    planType: 'out',   // out 出库 / direct 直发（直发不入库、不影响结存，但记流水、扣预付额度）
    channel: 'external', planDate: '',
    payProofs: [], payUploading: false,   // 客户提交时的银行流水照片（只上传给业务经理看款到，不识别）
    inbox: [], focusCode: '',
    okDone: false, doneCode: '', doneText: '',
    draftBar: '', undoBar: false   // 2026-09-24 第 1-2 批 F4：「接着填 · HH:MM 存的，N 车」/「已清掉 · 撤销」
  },

  okSign(text) {
    const c = this.selectComponent('#ok');
    if (c) c.play(text); else wx.showToast({ title: text, icon: 'success' });
  },

  // 草稿要留的字段（图片、列表、加载态不留）
  _draftKeys: ['mode', 'carCount', 'carCountInput', 'cars', 'planType', 'customerName', 'projectName',
    'addrRegion', 'addrDetail', 'deliver', 'payMode', 'lockMode', 'channel', 'planDate',
    'salesManager', 'region', 'freight', 'fri', 'schemeCode'],
  saveDraft() {
    // 正在改已有计划时不存：那是从库里读出来的，不是手填的草稿
    if (this.data.editPlanId) return;
    draft.save('plan', draft.pick(this.data, this._draftKeys));
    DB.saved(this);   // 2026-09-24 第 1-2 批 F4：存好了，关原生返回提醒
  },
  // 2026-09-24 第 1-2 批 F4 3-2：草稿那几项一变（draft.watch）→ 停 1 秒自动存；onHide / onUnload 的立即存照旧兜底
  _draftEdit() {
    if (this._dt) clearTimeout(this._dt);
    this._dt = setTimeout(this.saveDraft.bind(this), 1000);
    DB.edit(this);
  },
  draftClear() { DB.clear(this); },   // 「清掉」：不二次确认，3 秒内可撤销
  undoClear() { DB.undo(this); },
  canLeave(done) { return DB.canLeave(this, done); },   // 切页签前底栏来问
  restoreDraft() {
    const d = draft.load('plan');
    if (!d || !d.cars || !d.cars.length) return;
    // ★ 2026-09-20 修「从『锁货锁价』点进去还是普通提货」：`lockMode` 在 _draftKeys 里，
    // 而 onLoad 先按入口参数 lock=1 置了 true、onShow 紧接着 restoreDraft 把上次草稿的 false 盖回来。
    // **他明明是从那个入口进来的，页面却按普通提货走** —— 入口说的话被草稿吃掉了。
    // 规矩：**入口参数是他这一次的意图，草稿是他上一次的；这一次压上一次。**
    // 这里把这个键从草稿里摘掉、根本不写进去，而不是"先写错再改回来"——
    // 后者会闪一帧（车辆信息那块的 wx:if 跟着 lockMode 走，:67），而且多一条时序要维护。
    if (this._lockFromEntry) delete d.lockMode;
    DB.show(this, d);   // 2026-09-24 第 1-2 批 F4（规格-F3F4 §81）：照样恢复，表单顶出恢复条，不弹 toast
  },

  // 2026-09-23 返修 B2：没挂焦点事件的输入框用这两个
  kbFocus() { kbd.focus(this); },
  kbBlur() { kbd.blur(this); },
  onLoad(options) {
    wx.setNavigationBarTitle({ title: '提计划' });   // 2026-09-24 C2 批 B（施工单 3-1 / 3-3 / 3-5、导航地图定稿标题）：标题由逻辑页自己设（外壳页 json 标题为空，挂在别的槽里也对）
    require('../../utils/todolocate.js').locateFromQuery('plan', options);   // 2026-09-23 待办 2.3：服务通知 ?locate=单号 直达那一张
    // 键盘弹起时藏起底部浮层（照 pages/detail:114-118 那套，不新造）。
    // **这一页必须有**：车牌/司机/电话/证件号/件数/吨数/单价/项目名/地址全是输入框，
    // 键盘一弹，浮层正好盖住他在填的那一格。
    kbd.attach(this);   // 2026-09-23 返修 B2：原来只挂高度事件一路，有的机型不来；现在高度事件 + 输入框焦点两路
    // 客户从「锁货锁价」入口进来：预先打开锁货开关（2026-09-06）
    if (options && options.lock === '1') { this.setData({ lockMode: true }); this._lockFromEntry = true; }
    // 从「计划池」入口进来：池就是页顶那张「客户提交 · 待确认」卡，滚到顶、池空了就提示（09-09）
    this._fromPool = !!(options && options.pool === '1');
    // 从 AI 助手「去核对并提交」跳来：onShow 里读一次草稿（只预填、不提交）
    this._aiDraft = !!(options && options.ai === '1');
    // 精确落点（2026-09-20，跳转总则第 2 条）：别处指过来要改某一张计划时带 edit=<id>&mode=<下面白名单里的值>，
    // 进来直接进那张的编辑态，不用人再在列表里找一遍。**只记下来**——计划还没拉回来，
    // 真正 startEdit 在 loadPlans 拿到数据之后（见 loadPlans 尾部）。
    // 白名单就在下一行，**不在注释里抄一份副本**——抄的那份会过期，
    // 下一个人照注释干活就出错（同 list:155 那条写错角色的注释，今天不出错、明天出错）。
    const em = options && String(options.mode || '');
    this._editWant = (options && options.edit)
      ? { id: String(options.edit), mode: (em === 'confirm' || em === 'lockfill' || em === 'mine' || em === 'resubmit') ? em : 'change' }
      : null;
    // 2026-09-23 待办 C1：从计划详情钉底栏进来（填报价再报 / 改了重提）——办完 navigateBack 回到那张详情（详情 onShow 就地刷新）
    this._backToDoc = !!(options && options.from === 'detail');
    // 2026-09-24 第 1-2 批 F4：入口参数按进来以后的样子就是「空白表单」（清掉回到它）；草稿那几项一变就走 _draftEdit
    // 2026-09-24 返修 4：清掉后把入口意图（锁货入口）和默认日期再按一遍
    DB.attach(this, 'plan', this._draftKeys, { count: d => ((d.cars || []).length || 1) + ' 车', after: () => this.calcSum(),
      entry: () => Object.assign({ planDate: todayYMD() }, this._lockFromEntry ? { lockMode: true } : {}) });
  },
  // 2026-09-23 待办 C1：办完回详情；不是从详情来的照旧留在本页。
  // 对勾交给详情页描（它 onShow 取走 docOk）——这里不 setTimeout 等动画（preflight【二十二】不许延时跳页）
  backToDoc(text) {
    if (!this._backToDoc) return false;
    this._backToDoc = false;
    try { getApp().globalData.docOk = text || ''; } catch (e) {}
    wx.navigateBack({ fail: () => {} });
    return true;
  },

  onShow() {
    // 2026-09-24 C13-5（审核定）：「我的计划」改单 / 补司机、客户现货锁货从页签进，要改哪张挂在 app.globalData.planEdit，读完即清
    try {
      const pe = getApp().globalData.planEdit;
      if (pe) {
        getApp().globalData.planEdit = null;
        if (pe.id) this._editWant = { id: String(pe.id), mode: (pe.mode === 'lockfill' || pe.mode === 'mine' || pe.mode === 'resubmit' || pe.mode === 'confirm') ? pe.mode : 'change' };
        if (pe.lock) { DB.quiet(this, { lockMode: true }); this._lockFromEntry = true; }   // 2026-09-24 第 1-2 批 F4：入口定的，不算动手改
      }
    } catch (e) {}
    var tb = this.selectComponent('#tabbar'); if (tb && tb.refresh) tb.refresh();
    // isSalesRole：客户计划池（确认/驳回）只有业务经理和运维能操作（服务端 confirmPlan/rejectCustomerPlan 同口径）
    DB.quiet(this, { isStaff: getRole() !== 'guest', isSalesRole: getRole() === 'sales' || getRole() === 'admin',
                   planDate: this.data.planDate || todayYMD() });   // 2026-09-24 第 1-2 批 F4：进页默认日期不算动手改（不收恢复条）
    this.loadMru();
    this.loadSalesNames();
    this.loadSuggest();
    this._loc = takeLocate('plan') || this._loc;
    this.loadPlans();
    this.loadInbox();
    live.stop(this._live);
    this._live = live.start(() => { this.loadPlans(); this.loadInbox(); });
    if (this._aiDraft) { this._aiDraft = false; this.takeAiDraft(); }
    // 被微信回收后重进：把上次填到一半的内容接回来（只接一次，AI 草稿优先）
    if (!this._restored) { this._restored = true; if (!this._aiDraft) draft.ready(() => this.restoreDraft()); }   // 返修 4：身份取到再恢复
  },

  // AI 助手草稿 → 预填单车表单。读一次就删；过期、没有、AI 关着、正在改别的计划 → 什么都不做
  takeAiDraft() {
    let box = null;
    try { box = wx.getStorageSync('aiPlanDraft'); wx.removeStorageSync('aiPlanDraft'); } catch (e) { box = null; }
    const age = box && Date.now() - Number(box.at);
    if (!box || !box.draft || !(age >= -60000 && age <= AI_DRAFT_TTL)) return;
    AI.on().then(on => {
      if (!on || this.data.editPlanId || this.data.mode) return;
      this.applyAiDraft(box.draft);
    });
  },
  applyAiDraft(d) {
    const rows = (Array.isArray(d.rows) ? d.rows : []).filter(x => x && SPEC_NAMES.indexOf(x.spec) >= 0).slice(0, 20).map(x => {
      const cat = /^盘螺/.test(x.spec) ? '盘螺' : (/^高线/.test(x.spec) ? '高线' : '螺纹钢');
      let pieces = 0, weight = Number(x.weight) > 0 ? Number(x.weight) : 0;
      if (pieceTons(x.spec, 1) > 0) {
        // 螺纹钢按件走：有件数按件算吨；只有吨数就折成整捆（至少一捆）
        pieces = Number(x.pieces) > 0 ? Math.round(Number(x.pieces)) : (weight > 0 ? Math.max(1, tonsPieces(x.spec, weight)) : 0);
        weight = pieces > 0 ? pieceTons(x.spec, pieces) : 0;
      }
      return rowFromPlan({ cat: cat, spec: x.spec, pieces: pieces, weight: Number(weight.toFixed(3)) });
    });
    const car = carFromTruck({ truckNo: d.truckNo || '', driver: d.driver || '', driverPhone: d.driverPhone || '', rows: [] });
    if (!/^1\d{10}$/.test(car.driverPhone)) car.driverPhone = '';
    car.rows = rows.length ? rows : [emptyRow()];
    const tons = carTons(car);
    const addr = this.splitAddress(d.address || '');
    const upd = {
      mode: 'single', carCount: 1, cars: [car], stockErr: '',
      perr: tons > MAX_CAR_TONS + 0.0005 ? 'AI 草稿共 ' + tons.toFixed(3) + ' 吨，超过每车 ' + MAX_CAR_TONS + ' 吨，请改成多车或减量后再提交。' : ''
    };
    if (d.projectName) upd.projectName = String(d.projectName).slice(0, 30);
    // 业务经理代客户录：客户名照草稿填，人核对（客户本人的表单没有这一栏）
    if (this.data.isStaff && d.customerName) upd.customerName = String(d.customerName).trim().slice(0, 40);
    if (d.address) { upd.addrRegion = addr.addrRegion; upd.addrDetail = addr.addrDetail; }
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(d.planDate || '')) && d.planDate >= todayYMD()) upd.planDate = d.planDate;
    this.setData(upd, () => this.calcSum());
    wx.showToast({ title: '已按 AI 草稿预填，请核对后提交', icon: 'none' });
  },
  onHide() { this.saveDraft(); live.stop(this._live); this._live = null; },
  onUnload() { this.saveDraft(); live.stop(this._live); this._live = null;
    kbd.detach(this); },

  loadMru() {
    let m = [];
    try { m = wx.getStorageSync('mruSalesManager') || []; } catch (e) { m = []; }
    this.setData({ mruMgr: Array.isArray(m) ? m.slice(0, 5) : [] });
  },
  rememberMgr(name) {
    const n = String(name || '').trim();
    if (!n) return;
    const cur = (this.data.mruMgr || []).filter(x => x !== n);
    cur.unshift(n);
    const next = cur.slice(0, 5);
    try { wx.setStorageSync('mruSalesManager', next); } catch (e) {}
    this.setData({ mruMgr: next });
  },
  onManager(e) { this.setData({ salesManager: String(e.detail.value || '').trim().slice(0, 20) }); },
  // 客户和内部人员都从这份在职业务经理名单里选（2026-09-11 起内部人员也不许手填）
  loadSalesNames() {
    call('qSalesNames').then(names => {
      const list = Array.isArray(names) ? names : [];
      const i = list.indexOf(this.data.salesManager);
      this.setData({ salesNames: list, salesIdx: i });
    }).catch(() => this.setData({ salesNames: [] }));
  },
  onPickSales(e) {
    const i = Number(e.detail.value);
    const n = (this.data.salesNames || [])[i] || '';
    this.setData({ salesIdx: i, salesManager: n });
  },
  pickMgr(e) {
    // 2026-09-23 返修 B2 追加：同页候选一律 touchstart 选中（preflight【四十】）
    if (wx.hideKeyboard) wx.hideKeyboard();
    const n = e.currentTarget.dataset.n || '';
    const i = (this.data.salesNames || []).indexOf(n);   // 同步 picker 选中项，避免「最近用过」选完 picker 还显示旧值
    this.setData({ salesManager: n, salesIdx: i });
  },
  setPlanType(e) { this.setData({ planType: e.currentTarget.dataset.t === 'direct' ? 'direct' : 'out' }); },
  setPayMode(e) { this.setData({ payMode: e.currentTarget.dataset.m === 'credit' ? 'credit' : 'prepay' }); },
  setLock(e) { this.setData({ lockMode: !!e.detail.value }); },
  setChannel(e) {
    const c = e.currentTarget.dataset.c === 'internal' ? 'internal' : 'external';
    this.setData({ channel: c, payMode: c === 'internal' ? this.data.payMode : 'prepay' });
  },
  onPlanDate(e) { this.setData({ planDate: e.detail.value }); },
  onDeliver(e) { this.setData({ deliver: e.currentTarget.dataset.d || '' }, () => this.calcSum()); },
  onRegion(e) {
    const i = Number(e.detail.value) || 0;
    this.setData({ fri: i, region: FREIGHT[i].label, freight: FREIGHT[i].v }, () => this.calcSum());
  },
  onCustomerName(e) { this.setData({ customerName: e.detail.value }); },
  // 2026-09-23 返修 B1：边输边存（原样），失焦再去首尾空格——键盘弹着直接点提交也不丢
  onProjectNameInput(e) { this.setData({ projectName: String(e.detail.value || '') }); },
  onProjectName(e) { kbd.blur(this); this.setData({ projectName: String(e.detail.value || '').trim() }); },
  onAddrRegion(e) { this.setData({ addrRegion: Array.isArray(e.detail.value) ? e.detail.value : [] }); },
  onAddrDetailInput(e) { this.setData({ addrDetail: String(e.detail.value || '') }); },   // 返修 B1
  onAddrDetail(e) { kbd.blur(this); this.setData({ addrDetail: String(e.detail.value || '').trim() }); },
  // 落库地址 = 省市区连写 + 详细地址（省直辖市「北京市北京市」这种重复只留一个）
  fullAddress() {
    const r = (this.data.addrRegion || []).filter(Boolean);
    const seg = r.filter(function (x, i) { return i === 0 || x !== r[i - 1]; }).join('');
    return (seg + (this.data.addrDetail || '')).trim();
  },
  // 老计划只有一串地址：回显时把省市区拆出来，拆不出就整串放进详细地址
  splitAddress(addr) {
    const a = String(addr || '').trim();
    const m = /^(.+?(?:省|自治区|市))((?:.+?(?:市|地区|自治州|盟))?)((?:.+?(?:区|县|市|旗))?)(.*)$/.exec(a);
    if (!m || !m[1]) return { addrRegion: [], addrDetail: a };
    return { addrRegion: [m[1], m[2] || m[1], m[3] || ''].map(function (x) { return x || ''; }), addrDetail: m[4] || '' };
  },
  onPullDownRefresh() { dropCache(); this.loadPlans(() => wx.stopPullDownRefresh()); },

  loadPlans(done) {
    call('myPlans').then(list => {
      this._plansRaw = list || [];
      this.setData({
        loading: false, error: false,
        plans: (list || []).map(p => ({
          _id: p._id, rev: p.rev,   // 2026-09-24 第 1-2 批 F12：带上版本号，抢先类提交时回传 seenRev
          schemeCode: p.schemeCode || '（无编号）',
          st: p.status, stText: STV.label(p.st), dot: TONE_DOT[STV.tone(p.st)] || 'da',
          canChange: p.status === 'pending' || p.status === 'approved' || p.status === 'customer_submitted' || p.status === 'locked',
          w: Number(p.totalWeight || 0).toFixed(3),
          // 状态词读 st.label，后面只拼事实（日期、单号、驳回原因、谁取消的）
          meta: [STV.label(p.st), p.status === 'approved' ? ('提货申请单 ' + (p.code || ''))
              : p.status === 'rejected' ? (p.reviewNote || '')
              : p.status === 'canceled' ? (p.cancelBy || '')
              : p.status === 'locked' ? ''
              : (dayOf(p.createTime) + ' 提交')].filter(Boolean).join(' · ')
        }))
      });
      this.applyTodoLocate();
      // 带 edit=<id> 进来的：数据到了才认得出那张单，这时候再进编辑态（只做一次）
      if (this._editWant) {
        const want = this._editWant; this._editWant = null;
        const hit = (this._plansRaw || []).filter(function (x) { return String(x._id) === want.id; })[0];
        // 2026-09-23 待办 C1：待确认的客户计划不在 myPlans 里（在客户计划池）——留给 loadInbox 接
        if (!hit && want.mode === 'confirm' && this.data.isSalesRole) this._editWant = want;
        else if (hit) this.startEdit(hit, want.mode);
        else wx.showToast({ title: '这张计划不在列表里（可能已处理）', icon: 'none' });
      }
      done && done();
    }).catch(err => { this._editWant = null; this.setData({ loading: false, error: true, errMsg: String((err && err.message) || err || '') }); alert('读取失败', err); done && done(); });   // 走查 V8；09-24 审核 B：记下原因（维护开关）
  },
  retryPlans() { this.loadPlans(); },
  applyTodoLocate() {
    var loc = this._loc; if (!loc) return; this._loc = null;
    var set = {}; loc.codes.forEach(function (c) { set[c] = 1; });
    var plans = this.data.plans || [];
    var matched = plans.filter(function (p) { return set[p.schemeCode]; });
    if (!matched.length) return;
    if (loc.n === 1) {
      this.setData({ focusCode: loc.codes[0] });
      wx.nextTick(function () { wx.pageScrollTo({ selector: '.todofocus-wrap', duration: 300 }); });
    }
  },
  // 走查 W32：远程图片加载失败时显示文字，别留透明块
  onImgErr(e) { this.setData({ ['imgErr.' + e.currentTarget.dataset.k]: true }); },

  onPlanTap(e) {
    const id = e.currentTarget.dataset.id;
    const p = (this._plansRaw || []).filter(x => x._id === id)[0];
    if (!p) return;
    // 2026-09-23 返修 B4 追加：被退回的计划（含库存不够一键退回）——提交这一方改吨数后重提。退回原因（差多少）先给他看一眼
    if (p.status === 'rejected') {
      modal({ title: '已退回 · ' + (p.schemeCode || ''), content: String(p.reviewNote || '领导退回了这张计划'), confirmText: '改后重提', cancelText: '先不改',
        success: m => { if (m.confirm) this.startEdit(p, 'resubmit'); } });
      return;
    }
    // 锁价单（09-09 晚定）：谁提的谁能动——补司机、去提货；去提货前司机四项必须齐，服务端拦。
    // 2026-09-23 C1 返修（审核）：去提货走 utils/planActs.js 同一份（防连点、确认框、回执都在那里），叫法统一「去提货」
    if (p.status === 'locked') {
      wx.showActionSheet({
        itemList: ['补司机车牌', '去提货'],
        success: r => {
          if (r.tapIndex === 0) this.startEdit(p, 'lockfill');
          else if (r.tapIndex === 1) PA.issuePickup(p, this._actHost());
        }
      });
      return;
    }
    if (!this.data.isStaff) {
      if (p.status !== 'customer_submitted') {
        if (p.status === 'pending' || p.status === 'approved') wx.showToast({ title: '业务经理已确认，改动请联系业务经理', icon: 'none' });
        return;
      }
      wx.showActionSheet({
        itemList: ['修改', '撤回'],
        success: r => {
          if (r.tapIndex === 0) this.startEdit(p, 'mine');
          else if (r.tapIndex === 1) PA.cancelMine(p, this._actHost());   // 2026-09-23 C1 返修：撤回走 utils/planActs.js 同一份
        }
      });
      return;
    }
    if (!(p.status === 'pending' || p.status === 'approved')) return;
    // 2026-09-24 C10（审核定 ②）：计划的「申请作废」和「申请撤回」是同一件事（取消这张计划）——合成一个，按钮叫「申请撤回」，
    // 走已进权限表的 applyPlanWithdraw（utils/planActs.js，详情页钉底栏同一个函数）。出入库单的「申请作废」另算
    wx.showActionSheet({
      itemList: ['申请修改', '申请撤回'],
      success: r => {
        if (r.tapIndex === 0) this.startEdit(p, 'change');
        else if (r.tapIndex === 1) PA.applyWithdraw(p, this._actHost());
      }
    });
  },

  loadInbox() {
    if (!this.data.isSalesRole) { this.setData({ inbox: [] }); return; }
    call('qPlans', { status: 'customer_submitted' }).then(list => {
      this._inboxRaw = list || [];
      if (this._editWant && this._editWant.mode === 'confirm') {   // 2026-09-23 待办 C1：详情「填报价再报」落到那一张
        const want = this._editWant, hit = this._inboxRaw.filter(x => String(x._id) === want.id)[0];
        if (hit) { this._editWant = null; this.startEdit(hit, 'confirm'); }
      }
      if (this._fromPool) { this._fromPool = false; if (!(list || []).length) wx.showToast({ title: '暂无待确认的客户计划', icon: 'none' }); wx.pageScrollTo({ scrollTop: 0, duration: 0 }); }
      this.setData({ inbox: (list || []).map(p => ({
        _id: p._id, rev: p.rev, schemeCode: p.schemeCode || '（无编号）', customerName: p.customerName || '',   // 2026-09-24 第 1-2 批 F12：带上版本号，抢先类提交时回传 seenRev
        w: Number(p.totalWeight || 0).toFixed(3),
        payProof: Array.isArray(p.payProof) ? p.payProof : [],
        meta: (p.channel === 'internal' ? '对内保供' : '对外销售') + ' · ' + dayOf(p.createTime) + ' 提交'
              + (p.trucks && p.trucks.length ? ' · ' + p.trucks.length + ' 辆车' : '')
              + (p.salesManager ? ' · 找 ' + p.salesManager : '')
      })) });
    }).catch(() => this.setData({ inbox: [] }));
  },
  onInboxTap(e) {
    const id = e.currentTarget.dataset.id;
    const p = (this._inboxRaw || []).filter(x => x._id === id)[0];
    if (!p) return;
    // 09-09 晚定：客户已经把单价、司机、项目填齐了，业务经理这一步只是审——通过就直接提交领导，不再进编辑页回填；
    // 要改价/改车才点「修改后提交」；不通过直接驳回。
    // 2026-09-23 C1 返修（审核）：确认报领导 / 退回客户走 utils/planActs.js 同一份，叫法与详情钉底栏、业务经理计划卡一致
    wx.showActionSheet({
      itemList: ['确认报领导', '修改后提交', '退回客户'],
      success: r => {
        if (r.tapIndex === 0) PA.confirm(p, this._actHost());
        else if (r.tapIndex === 1) this.startEdit(p, 'confirm');
        else if (r.tapIndex === 2) PA.rejectCustomer(p, this._actHost());
      }
    });
  },
  // 2026-09-23 C1 返修：planActs 的 host——防连点用本页原来那个 submitting（同一个，不另起），办完两张列表都刷
  _actHost() {
    return { busy: id => { this.setData({ submitting: !!id }); if (id) wx.showLoading({ title: '处理中', mask: true }); else wx.hideLoading(); },
      isBusy: () => !!this.data.submitting, ok: t => this.okSign(t), reload: () => { this.loadPlans(); this.loadInbox(); } };
  },
  askReason(title, cb, opt) {
    modal(Object.assign({
      // 2026-09-23 占位字统一（§85-3）：本文件 placeholder 只写字段名，不写举例 / 样例值 / 必填选填 / 规则说明
      title: title, editable: true, placeholderText: '原因',
      success: r => {
        if (!r.confirm) return;
        const reason = String(r.content || '').trim();
        if (reason.length < 2) { wx.showToast({ title: '请填写原因', icon: 'none' }); return; }
        cb(reason);
      }
    }, opt || {}));
  },
  // ═══ 录入模式 ═══
  setMode(e) {
    const m = e.currentTarget.dataset.m;
    if (m === 'single') {
      this.setData({ mode: 'single', carCount: 1, cars: [emptyCar()], perr: '', stockErr: '' }, () => this.calcSum());
    } else {
      this.setData({ mode: 'multi', carCount: 0, cars: [], carCountInput: '', perr: '', stockErr: '' }, () => this.calcSum());
    }
  },
  // 多车车数：点 chip 或手输都行，不限 8 辆（马 2026-09-06 定：几辆都行）
  setCarCount(e) {
    // 2026-09-23 返修 B2 追加（用户真机：候选一个都点不上）：改 touchstart 选中——早于输入框失焦和页面回弹，选完主动收键盘
    if (wx.hideKeyboard) wx.hideKeyboard(); this._applyCount(Number(e.currentTarget.dataset.n)); },
  // 返修 B1：车数框边输边只记下文字；**按车数增减车辆仍在失焦时做**——每敲一个字就套用会把已填好的车截掉（输「12」先经过「1」）
  onCarCountTyping(e) { this.setData({ carCountInput: String(e.detail.value || '') }); },
  onCarCountInput(e) { kbd.blur(this);
    const n = Math.round(Number(e.detail.value) || 0);
    if (n >= 1) this._applyCount(n); else this.setData({ carCountInput: '' });
  },
  _applyCount(n) {
    n = Math.max(1, Math.min(99, n || 0));
    const cur = this.data.cars.slice();
    const next = [];
    for (let i = 0; i < n; i++) next.push(cur[i] || emptyCar());
    this.setData({ carCount: n, cars: next, carCountInput: String(n), perr: '', stockErr: '' }, () => this.calcSum());
  },
  addCar() {
    if (this.data.cars.length >= 99) { this.setData({ perr: '车数太多了' }); return; }
    const cars = this.data.cars.slice(); cars.push(emptyCar());
    this.setData({ cars: cars, carCount: cars.length, carCountInput: String(cars.length), perr: '' }, () => this.calcSum());
  },
  delCar(e) {
    const ci = Number(e.currentTarget.dataset.ci);
    const cars = this.data.cars.slice();
    if (cars.length <= 1) { this.setData({ perr: '至少要有一辆车' }); return; }
    cars.splice(ci, 1);
    this.setData({ cars: cars, carCount: cars.length, carCountInput: String(cars.length), stockErr: '' }, () => this.calcSum());
  },
  // 车牌：省份下拉 + 车牌号输入（大陆规则，不许乱填）
  onCarProv(e) {
    const ci = Number(e.currentTarget.dataset.ci);
    const prov = this.data.provinces[Number(e.detail.value)] || '晋';
    const cars = this.data.cars.slice();
    if (!cars[ci]) return;
    cars[ci] = Object.assign({}, cars[ci], { prov: prov });
    this.setData({ cars: cars });
  },
  onCarPlate(e) {
    const ci = Number(e.currentTarget.dataset.ci);
    const v = String(e.detail.value || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 7);
    if (!this.data.cars[ci]) return;
    // 2026-09-23 返修 B1：按路径只改这一格，不整份重设 cars（整份 setData 会把同卡别的输入框整块重渲）
    this.setData({ ['cars[' + ci + '].plateBody']: v, drvFocus: ci, drvField: 'plate', drvList: this._drvMatch(v) });
    // 2026-09-23 待办 5.3：车牌输完整后给「这辆车上次」的建议（每辆车各一行）；点「带入」才填司机和电话
    const prov = this.data.cars[ci].prov || '';
    require('../../utils/truckhint.js').fetch('plan' + ci, prov + v, h => { if (this.data.cars[ci]) this.setData({ ['cars[' + ci + '].hint']: h }); });
  },
  useTruckHint(e) {
    // 2026-09-23 返修 B2 追加（用户真机：候选一个都点不上）：改 touchstart 选中——早于输入框失焦和页面回弹，选完主动收键盘
    if (wx.hideKeyboard) wx.hideKeyboard();
    const ci = Number(e.currentTarget.dataset.ci);
    const h = this.data.cars[ci] && this.data.cars[ci].hint;
    if (!h) return;
    const d = { ['cars[' + ci + '].hint']: null };
    if (h.driver) d['cars[' + ci + '].driver'] = h.driver;
    if (h.phone) d['cars[' + ci + '].driverPhone'] = h.phone;
    this.setData(d);
  },
  // 2026-09-23 返修 B1（用户真机报：锁价补司机输不进去，得输一栏保存一次）：
  // 原来值只在失焦时存——键盘弹着直接点「保存」，tap 先于 blur，正在输的那一栏丢。改成边输边按路径存，失焦只做位数校验。
  onCarInput(e) {
    const ci = Number(e.currentTarget.dataset.ci), f = e.currentTarget.dataset.f;
    if (!this.data.cars[ci]) return;
    this.setData({ ['cars[' + ci + '].' + f]: String(e.detail.value || '') });
  },
  onCarBlur(e) { kbd.blur(this);
    const ci = Number(e.currentTarget.dataset.ci);
    const c = this.data.cars[ci];
    if (!c) return;
    const errs = [];
    const ph = String(c.driverPhone || '').trim();
    const idn = String(c.driverIdNo || '').trim();
    // 2026-09-24 §四 B（审核定）：选了备选司机带进来的是打码号（沿用上次，提交时服务端代填全号）——这两种写法也算填好了
    if (ph && !/^1\d{10}$/.test(ph) && !/^1\d{2}\*{4}\d{4}$/.test(ph)) errs.push('电话要 11 位');
    if (idn && !/^\d{17}[\dXx]$/.test(idn) && !/^\d{6}\*{8}\d{3}[\dXx]$/.test(idn)) errs.push('证件号要 18 位');
    const err = errs.join('，');
    if (err !== (c.err || '')) this.setData({ ['cars[' + ci + '].err']: err });
  },


  // 2026-09-23 待办 1.13 F1：联系电话、身份证号聚焦时车卡那一格香槟描边——**只管界面**：设 drvFocus / drvField 给 wxml 认高亮，
  // 不走 onDrvFocus（那个会把这两栏当车牌栏弹车牌备选）；失焦照旧走 onCarBlur 校验，再把高亮收掉。值的存法（B1 边输边存）不碰
  onFieldFocus(e) {
    kbd.focus(this);
    this.setData({ drvFocus: Number(e.currentTarget.dataset.ci), drvField: String(e.currentTarget.dataset.f || '') });
  },
  onFieldBlur(e) {
    this.onCarBlur(e);
    const f = String(e.currentTarget.dataset.f || '');
    if (this.data.drvField === f && this.data.drvFocus === Number(e.currentTarget.dataset.ci)) this.setData({ drvField: '', drvFocus: -1 });
  },

  // ═══ 输过就有备选（2026-09-11 马超定）═══
  // 司机：在车牌或司机姓名框里打字就弹以前用过的，选一条把车牌（省份+号码）、姓名、电话、证件号一次带齐。
  // 列表里电话打码、证件只露尾号 4 位，填进表单的是完整号码。数据来自服务端 qPlanSuggest
  // （以往计划与出库单汇总）；客户账号只拿到自己用过的司机，内部岗看全部。客户名只给内部岗。
  loadSuggest() {
    call('qPlanSuggest').then(d => {
      this._sugDrivers = (d && d.drivers) || [];
      this._sugCustomers = (d && d.customers) || [];
    }).catch(() => { this._sugDrivers = []; this._sugCustomers = []; });
  },
  _drvMatch(q) {
    const k = String(q || '').toUpperCase().replace(/\s/g, '');
    const all = this._sugDrivers || [];
    const hit = k ? all.filter(x => String(x.truck).indexOf(k) >= 0 || String(x.driver).indexOf(k) >= 0 || String(x.phone).indexOf(k) >= 0) : all;
    return hit.slice(0, 8).map(x => {
      // 走查 P7：打码走 fmt 公共函数
      return Object.assign({}, x, { label: [x.truck, x.driver, maskPhone(x.phone), maskId(x.idNo)].filter(Boolean).join(' · ') });
    });
  },
  onDrvFocus(e) { kbd.focus(this);
    clearTimeout(this._drvHide);
    const ci = Number(e.currentTarget.dataset.ci);
    const c = this.data.cars[ci] || {};
    const f = e.currentTarget.dataset.f === 'driver' ? 'driver' : 'plate';
    const q = f === 'driver' ? c.driver : c.plateBody;
    // 记下聚焦的是哪一栏：备选列表出在那一栏正下方（设计 09-17 K2）
    this.setData({ drvFocus: ci, drvField: f, drvList: this._drvMatch(q) });
  },
  onDrvType(e) {
    const ci = Number(e.currentTarget.dataset.ci);
    // 返修 B1：姓名也边输边存（原来这里只拿去匹配备选、不存值，失焦才存）
    this.setData({ ['cars[' + ci + '].driver']: String(e.detail.value || ''), drvFocus: ci, drvField: 'driver', drvList: this._drvMatch(e.detail.value) });
  },
  // 失焦稍等再收：点备选时先触发失焦，立刻收掉就点不到了
  onDrvBlur(e) { kbd.blur(this);
    if (e.currentTarget.dataset.f === 'driver') this.onCarBlur(e);   // 返修 B1：值已边输边存，失焦只校验
    clearTimeout(this._drvHide);
    this._drvHide = setTimeout(() => this.setData({ drvFocus: -1 }), 300);
  },
  pickDriver(e) {
    // 2026-09-23 返修 B2 追加（用户真机：候选一个都点不上）：改 touchstart 选中——早于输入框失焦和页面回弹，选完主动收键盘
    if (wx.hideKeyboard) wx.hideKeyboard();
    clearTimeout(this._drvHide);
    const ci = Number(e.currentTarget.dataset.ci);
    const x = (this.data.drvList || [])[Number(e.currentTarget.dataset.i)];
    const cars = this.data.cars.slice();
    if (!cars[ci] || !x) return;
    const t = String(x.truck || '').replace(/\s/g, '');
    const hasProv = PROVINCES.indexOf(t.charAt(0)) >= 0;
    cars[ci] = Object.assign({}, cars[ci], {
      prov: hasProv ? t.charAt(0) : (cars[ci].prov || '晋'),
      plateBody: (hasProv ? t.slice(1) : t).toUpperCase().slice(0, 7),
      // 2026-09-24 §四 选 B（审核定，替代口径审查 4 的「本公司全号回填」）：客户拿到的备选是打码号，照样一点就带齐；提交时服务端按车牌代填全号
      driver: x.driver || '', driverPhone: x.phone || '', driverIdNo: x.idNo || ''
    });
    this.setData({ cars: cars, drvFocus: -1, drvList: [] });
  },
  _custMatch(q) {
    const k = String(q || '').replace(/\s/g, '');
    const all = this._sugCustomers || [];
    return (k ? all.filter(n => n.indexOf(k) >= 0 && n !== k) : all).slice(0, 8);
  },
  onCustFocus() { kbd.focus(this);
    clearTimeout(this._custHide);
    this.setData({ custList: this._custMatch(this.data.customerName) });
  },
  // 2026-09-23 返修 B2（用户真机连报两次「客户名称输不进去」）：原来只存候选、不存 customerName——候选一变整页重渲，
  // 输入框 value="{{customerName}}" 还是旧值，刚输的字被冲回去。现在边输边存（和 B1 同一个毛病、同一种修法）
  onCustType(e) {
    const v = String((e.detail && e.detail.value) || '');
    this.setData({ customerName: v, custList: this._custMatch(v) });
  },
  onCustBlur(e) { kbd.blur(this);
    // 2026-09-23 返修 B2 追加：值已边输边存（onCustType），失焦只去首尾空格——**不再拿 blur 事件里的值回写**：
    // 候选改 touchstart 选中后，选中在前、失焦在后，blur 里还是半截的「山西」，回写就把刚选的整名盖掉了
    this.setData({ customerName: String(this.data.customerName || '').trim() });
    clearTimeout(this._custHide);
    this._custHide = setTimeout(() => this.setData({ custList: [] }), 300);
  },
  pickCust(e) {
    // 2026-09-23 返修 B2 追加（用户真机：候选一个都点不上）：改 touchstart 选中——早于输入框失焦和页面回弹，选完主动收键盘
    if (wx.hideKeyboard) wx.hideKeyboard();
    clearTimeout(this._custHide);
    this.setData({ customerName: e.currentTarget.dataset.n || '', custList: [] });
  },

  // ═══ 车内货物行 ═══
  addCarRow(e) {
    const ci = Number(e.currentTarget.dataset.ci);
    const cars = this.data.cars.slice();
    if (!cars[ci]) return;
    if (carTons(cars[ci]) >= MAX_CAR_TONS - 0.0005) {
      this.setData({ perr: '第 ' + (ci + 1) + ' 车已 ' + carTons(cars[ci]).toFixed(3) + ' 吨（' + MAX_CAR_TONS + ' 吨上限），装不下了，另开一辆车' });
      return;
    }
    const car = Object.assign({}, cars[ci]);
    car.rows = car.rows.concat([emptyRow()]);
    cars[ci] = car;
    this.setData({ cars: cars, perr: '' });
  },
  delCarRow(e) {
    const ci = Number(e.currentTarget.dataset.ci), ri = Number(e.currentTarget.dataset.ri);
    const cars = this.data.cars.slice();
    if (!cars[ci]) return;
    const car = Object.assign({}, cars[ci]);
    if (car.rows.length <= 1) { this.setData({ perr: '一辆车至少留一行货' }); return; }
    car.rows = car.rows.slice(); car.rows.splice(ri, 1);
    cars[ci] = car;
    this.setData({ cars: cars, stockErr: '' }, () => this.calcSum());
  },
  onCarRowSpec(e) {
    const ci = Number(e.currentTarget.dataset.ci), ri = Number(e.currentTarget.dataset.ri);
    const name = SPEC_NAMES[Number(e.detail.value)] || '';
    const m = /^(盘螺|高线)?Φ(\d+(?:\.\d+)?)(?:×(\d{4,5}))?$/.exec(name);
    if (!m) return;
    const cars = this.data.cars.slice();
    const car = Object.assign({}, cars[ci]); const rows = car.rows.slice();
    const cat = m[1] || '螺纹钢';
    const r = Object.assign({}, rows[ri], {
      cat: cat, dia: Number(m[2]), lengthM: m[3] ? Number(m[3]) / 1000 : 0,
      spec: cat === '螺纹钢' ? name : ('Φ' + m[2]), grade: cat === '螺纹钢' ? 'HRB400E' : ''
    });
    if (r.pieces > 0) {
      const capped = this._capPieces(rows, ri, r.spec, r.pieces);
      r.pieces = capped.n; if (capped.msg) wx.showToast({ title: capped.msg, icon: 'none' });
      const t = pieceTons(r.spec, r.pieces); r.weight = t > 0 ? t : 0;
    }
    rows[ri] = fmtRow(r); car.rows = rows; cars[ci] = car;
    this.setData({ cars: cars, stockErr: '' }, () => this.calcSum());
  },
  // 件数封顶：本车总吨不超上限（超了就把件数卡到刚好上限，并提示）
  _capPieces(rows, ri, spec, n) {
    const perPiece = spec ? pieceTons(spec, 1) : 0;
    if (!(perPiece > 0) || !(n > 0)) return { n: n, msg: '' };
    let otherW = 0;
    rows.forEach(function (x, i) { if (i !== ri) otherW += Number(x.weight || 0); });
    const maxW = MAX_CAR_TONS - otherW;
    const maxPc = Math.max(0, Math.floor((maxW + 0.0005) / perPiece));
    if (n > maxPc) {
      return { n: maxPc, msg: maxPc > 0 ? ('本车最多再装 ' + maxPc + ' 件就到 ' + MAX_CAR_TONS + ' 吨了') : ('本车已满 ' + MAX_CAR_TONS + ' 吨，另开一辆车') };
    }
    return { n: n, msg: '' };
  },
  // 边打边带（2026-09-11 马超定）：件数是整数、一两位就打完，实时把吨数带出来。
  // 原来只有 bindblur，人在框里打完 5、眼睛看吨数还是空的，很自然以为没生效就动手自己填 ——
  // 「又得填吨数又得填件数」的观感就是这么来的，功能其实一直是通的。
  // 这里**不做封顶、不弹提示**：每敲一下弹个 toast 太吵，那些留给失焦时的 onCarPieces。
  // 吨数那头不改，仍是失焦再算 —— 小数中间会经过「24.」这种状态，实时重算会跟光标打架。
  onCarPiecesLive(e) {
    const ci = Number(e.currentTarget.dataset.ci), ri = Number(e.currentTarget.dataset.ri);
    const n = Math.max(0, Math.round(Number(e.detail.value) || 0));
    const cars = this.data.cars.slice();
    const car = Object.assign({}, cars[ci]); const rows = car.rows.slice();
    const r = Object.assign({}, rows[ri]);
    if (Number(r.pieces || 0) === n) return;      // 没变就不 setData，免得动光标
    r.pieces = n;
    const t = r.spec ? pieceTons(r.spec, n) : 0;
    r.weight = t > 0 ? t : 0;
    rows[ri] = fmtRow(r); car.rows = rows; cars[ci] = car;
    this.setData({ cars: cars, stockErr: '' }, () => this.calcSum());
  },
  onCarPieces(e) { kbd.blur(this);
    const ci = Number(e.currentTarget.dataset.ci), ri = Number(e.currentTarget.dataset.ri);
    let n = Math.max(0, Math.round(Number(e.detail.value) || 0));
    const cars = this.data.cars.slice();
    const car = Object.assign({}, cars[ci]); const rows = car.rows.slice();
    const r = Object.assign({}, rows[ri]);
    const capped = this._capPieces(rows, ri, r.spec, n);
    n = capped.n; if (capped.msg) wx.showToast({ title: capped.msg, icon: 'none' });
    r.pieces = n;
    const t = r.spec ? pieceTons(r.spec, n) : 0;
    r.weight = t > 0 ? t : 0;
    rows[ri] = fmtRow(r); car.rows = rows; cars[ci] = car;
    this.setData({ cars: cars, stockErr: '' }, () => this.calcSum());
  },
  // 吨数也能填（2026-09-09 第 11 条：件数⇄吨数双向互带）。
  // 螺纹钢按整捆装：填的吨数折成件数，吨数回贴成整捆实重；盘螺/高线没有捆重，填多少算多少、件数落 0。
  // 两头进来的最终都是「整件数 + 对应吨数」，封顶逻辑与件数那头同一份。
  // 返修 B1：吨数边输边存到这一行（件数互算仍在失焦做），键盘弹着直接点提交也不丢
  onCarWeightLive(e) {
    const ci = Number(e.currentTarget.dataset.ci), ri = Number(e.currentTarget.dataset.ri);
    if (!this.data.cars[ci] || !this.data.cars[ci].rows[ri]) return;
    const v = String(e.detail.value || '');
    this.setData({ ['cars[' + ci + '].rows[' + ri + '].wText']: v, ['cars[' + ci + '].rows[' + ri + '].weight']: Math.max(0, Number(v) || 0) });
  },
  onCarWeight(e) { kbd.blur(this);
    const ci = Number(e.currentTarget.dataset.ci), ri = Number(e.currentTarget.dataset.ri);
    let t = Math.max(0, Number(e.detail.value) || 0);
    const cars = this.data.cars.slice();
    const car = Object.assign({}, cars[ci]); const rows = car.rows.slice();
    const r = Object.assign({}, rows[ri]);
    const perPiece = r.spec ? pieceTons(r.spec, 1) : 0;
    if (perPiece > 0) {
      let n = tonsPieces(r.spec, t);
      if (t > 0 && n === 0) n = 1;                       // 不足半捆也至少一捆，别让人填了没反应
      const capped = this._capPieces(rows, ri, r.spec, n);
      n = capped.n;
      const snapped = n > 0 ? pieceTons(r.spec, n) : 0;
      if (capped.msg) wx.showToast({ title: capped.msg, icon: 'none' });
      else if (t > 0 && Math.abs(snapped - t) > 0.0005) wx.showToast({ title: '按整捆折成 ' + n + ' 件 ' + snapped.toFixed(3) + ' 吨', icon: 'none' });
      r.pieces = n; r.weight = snapped;
    } else {
      // 无捆重（盘螺/高线/未选规格）：吨数直填，只做本车上限封顶
      let otherW = 0;
      rows.forEach(function (x, i) { if (i !== ri) otherW += Number(x.weight || 0); });
      const maxW = Math.max(0, MAX_CAR_TONS - otherW);
      if (t > maxW + 0.0005) { t = Number(maxW.toFixed(3)); wx.showToast({ title: '本车最多再装 ' + t.toFixed(3) + ' 吨就到 ' + MAX_CAR_TONS + ' 吨了', icon: 'none' }); }
      r.pieces = 0; r.weight = Number(t.toFixed(3));
    }
    rows[ri] = fmtRow(r); car.rows = rows; cars[ci] = car;
    this.setData({ cars: cars, stockErr: '' }, () => this.calcSum());
  },
  onCarQuote(e) {
    const ci = Number(e.currentTarget.dataset.ci), ri = Number(e.currentTarget.dataset.ri);
    const v = Math.max(0, Number(e.detail.value) || 0);
    const cars = this.data.cars.slice();
    const car = Object.assign({}, cars[ci]); const rows = car.rows.slice();
    rows[ri] = Object.assign({}, rows[ri], { quotePrice: v, quoteText: v > 0 ? String(v) : '' });
    car.rows = rows; cars[ci] = car;
    this.setData({ cars: cars, stockErr: '' }, () => this.calcSum());
  },

  markShortRows(msg) {
    const m = String(msg || '');
    const cars = this.data.cars.map(c => Object.assign({}, c, {
      rows: c.rows.map(r => {
        const spec = r.cat === '螺纹钢' ? (r.spec || '') : ('Φ' + (r.dia || ''));
        const hit = !!spec && m.indexOf(spec) >= 0;
        return hit === !!r.short ? r : Object.assign({}, r, { short: hit });
      })
    }));
    this.setData({ cars: cars });
  },

  calcSum() {
    let w = 0, amt = 0, priced = 0, noQuoteN = 0;
    const tally = [];
    (this.data.cars || []).forEach(c => {
      let cw = 0, camt = 0, cpriced = 0;
      (c.rows || []).forEach(r => {
        const t = Number(r.weight) || 0; const q = Number(r.quotePrice) || 0;
        w += t; cw += t;
        if (q > 0) { amt += t * q; camt += t * q; priced++; cpriced++; }
        else if (t > 0) noQuoteN++;
      });
      tally.push({ w: cw.toFixed(3), amt: cpriced > 0 ? money(Math.round(camt)) : '', over: cw > MAX_CAR_TONS + 0.0005 });
    });
    // 走查 H18：我方送货时运费是要收的钱，合计里不带它、也不标一句，
    // 客户看到的合计就比实收**少一笔运费**，业务经理照着这个数报价就少收（每吨几十块 × 几十吨）。
    // 这里不把运费混进 sumAmt（那会让「单价 × 吨数」对不上），而是单列一行说清楚。
    const fr = Number(this.data.freight) || 0;
    const ship = !!this.data.deliver;   // 这一页的 deliver：空＝自提，'1'＝我方送货（见 wxml 的 data-d）
    const freightAmt = (ship && fr > 0 && w > 0) ? Math.round(fr * w) : 0;
    this.setData({
      carTally: tally,
      sumW: w.toFixed(3),
      sumAmt: priced > 0 ? money(Math.round(amt)) : '',
      freightAmt: freightAmt ? money(freightAmt) : '',
      freightNote: freightAmt ? ('运费另计 +' + fr + ' 元/吨 · ' + money(freightAmt) + ' 元') : '',
      sumAll: (priced > 0 && freightAmt) ? money(Math.round(amt) + freightAmt) : '',
      noQuoteN: noQuoteN   // 客户也填单价（09-09 晚定）
    });
  },

  startEdit(p, mode) {
    const multi = Array.isArray(p.trucks) && p.trucks.length > 0;
    let cars;
    if (multi) {
      cars = p.trucks.map(carFromTruck);
    } else {
      const tn = String(p.truckNo || '');
      const prov = tn.slice(0, 1); const known = PROVINCES.indexOf(prov) >= 0;
      // 老式单车计划：单头上有司机就带出来，别让人改单时重填（2026-09-11 审计）
      cars = [{ prov: known ? prov : '晋', plateBody: known ? tn.slice(1) : '',
                driver: p.driver || '', driverPhone: p.driverPhone || '', driverIdNo: p.driverIdNo || '',
                rows: (p.rows || []).map(rowFromPlan) }];
    }
    if (!cars.length) cars = [emptyCar()];
    const fi = Math.max(0, FREIGHT.findIndex(f => f.label === p.region));
    this.setData({
      mode: cars.length > 1 ? 'multi' : 'single', carCount: cars.length, carCountInput: String(cars.length),
      editPlanId: p._id, editCode: p.schemeCode || (p.customerName ? p.customerName + ' 的计划' : '（无编号）'),
      editMode: mode || 'change',
      channel: p.channel === 'internal' ? 'internal' : 'external', planDate: p.planDate || todayYMD(),
      cars: cars, schemeCode: p.schemeCode || '', customerName: p.customerName || '',
      projectName: p.projectName || '', addrRegion: this.splitAddress(p.address).addrRegion, addrDetail: this.splitAddress(p.address).addrDetail,
      planType: p.mode === 'direct' ? 'direct' : 'out',
      salesManager: p.salesManager || '', payMode: p.payMode === 'credit' ? 'credit' : 'prepay', lockMode: !!p.lockMode,
      deliver: p.delivery === 'ship' ? 'ship' : '', fri: fi, region: p.region || FREIGHT[fi].label,
      freight: p.delivery === 'ship' ? Number(p.freight || FREIGHT[fi].v) : FREIGHT[fi].v,
      perr: '', stockErr: ''
    }, () => this.calcSum());
    wx.pageScrollTo({ scrollTop: 0, duration: 200 });
  },
  cancelEdit() {
    draft.clear('plan');   // 提交成功或主动取消，草稿就没用了
    if (this._dt) { clearTimeout(this._dt); this._dt = null; }   // 2026-09-24 第 1-2 批 F4：还没落地的自动存也作废
    DB.saved(this);
    DB.quiet(this, {   // 2026-09-24 第 1-2 批 F4：重置不算动手改（不再触发自动存）
      // 提交成功后都走这里收尾：submitting 必须一起放掉，否则按钮一直「提交中…」，
      // 客户提第二张、业务经理在计划池接着确认下一张都点不动（2026-09-17 点击演练抓到）
      submitting: false,
      mode: '', carCount: 0, carCountInput: '', cars: [], carTally: [],
      editPlanId: '', editCode: '', editMode: '',   // 放弃编辑＝回到新建态，同上：不能留 'change'
      planType: 'out', schemeCode: '', customerName: '', projectName: '', addrRegion: [], addrDetail: '', deliver: '', payMode: 'prepay', lockMode: false,
      channel: 'external', planDate: todayYMD(), sumW: '0.000', sumAmt: '', perr: '', stockErr: ''
    });
  },

  doneBack() { this.setData({ okDone: false, doneCode: '', doneText: '', doneId: '' }); },
  // 2026-09-23 待办 C4（Codex §3.1「新建单据成功后进入新单详情」）：navigateTo 详情，返回回到本页（完成卡还在）
  doneOpen() {
    const id = this.data.doneId;
    if (!id) return;
    go('navigateTo', '/pages/detail/index?plan=' + id + '&from=plan', { what: '这张计划', hard: true });
  },
  doneAgain() {
    var snap = this._doneSnap || {};
    this.setData({
      okDone: false, doneCode: '', doneText: '',
      customerName: snap.customerName || '', projectName: snap.projectName || '',
      addrRegion: snap.addrRegion || [], addrDetail: snap.addrDetail || '',
      salesManager: snap.salesManager || '', payMode: snap.payMode || 'prepay',
      channel: snap.channel || 'external', deliver: snap.deliver || '',
      region: snap.region || '', freight: snap.freight || 0, fri: snap.fri || 0,
      planDate: snap.planDate || todayYMD(),
      mode: '', carCount: 0, cars: [], carTally: [], sumW: '0.000', sumAmt: '',
      schemeCode: '', planType: 'out', lockMode: false
    });
    this._doneSnap = null;
  },

  // 银行流水照片：只上传到云存储、记 fileID，业务经理确认时看款到没到；不识别、不参与账
  pickPayProof() {
    if (this.data.payUploading) return;
    const left = 9 - (this.data.payProofs || []).length;
    if (left <= 0) { wx.showToast({ title: '最多 9 张', icon: 'none' }); return; }
    wx.chooseMedia({
      count: left, mediaType: ['image'], sizeType: ['compressed'],
      success: res => {
        const files = (res.tempFiles || []).map(f => f.tempFilePath);
        if (!files.length) return;
        this.setData({ payUploading: true });
        wx.showLoading({ title: '上传中', mask: true });
        const ups = files.map((fp, i) => wx.cloud.uploadFile({
          cloudPath: 'payproof/' + Date.now() + '-' + i + '.jpg', filePath: fp
        }));
        Promise.all(ups).then(rs => {
          wx.hideLoading();
          this.setData({ payProofs: (this.data.payProofs || []).concat(rs.map(r => r.fileID)), payUploading: false });
        }).catch(err => {
          wx.hideLoading(); this.setData({ payUploading: false });
          modal({ title: '上传失败', content: String((err && err.errMsg) || err), showCancel: false });
        });
      }, fail: () => {}
    });
  },
  removePayProof(e) {
    const i = Number(e.currentTarget.dataset.i);
    const arr = (this.data.payProofs || []).slice(); arr.splice(i, 1);
    this.setData({ payProofs: arr });
  },
  previewPayProof(e) {
    const urls = this.data.payProofs || [];
    if (urls.length) wx.previewImage({ urls: urls, current: urls[Number(e.currentTarget.dataset.i)] });
  },
  // 业务经理在待确认里看客户传的银行流水
  previewInboxPay(e) {
    const urls = e.currentTarget.dataset.urls || [];
    if (urls.length) wx.previewImage({ urls: urls, current: urls[0] });
  },

  submit() {
    if (this.data.submitting) return;
    if (wx.hideKeyboard) wx.hideKeyboard();   // 返修 B1：先收键盘（值已由 bindinput 存好，这里只是别让键盘挡着结果）
    const cars = this.data.cars || [];
    if (!cars.length) { this.setData({ perr: '请先选择单车或多车，并录入车与货' }); return; }

    const trucks = [];
    for (let ci = 0; ci < cars.length; ci++) {
      const c = cars[ci]; const tag = '第 ' + (ci + 1) + ' 辆车';
      const prov = String(c.prov || '').trim();
      const body = String(c.plateBody || '').trim().toUpperCase();
      // 车牌、司机四项提计划时选填（2026-09-09 第 14/15 条）：客户多半还没派车、锁价更用不着；
      // 批准后由业务经理在待导出页补齐，库管导出前那道必填闸不变。填了车牌就按规则校验。
      let truckNo = '';
      if (body) {
        if (!prov) { this.setData({ perr: tag + '没选车牌省份' }); return; }
        if (!PLATE_BODY_RE.test(body)) { this.setData({ perr: tag + '车牌号不对：省份后应为 1 位字母＋5~6 位（如 ' + prov + 'A12345）' }); return; }
        truckNo = prov + body;
      }
      // 2026-09-09 晚定：谁提计划谁填齐司机四项；锁价例外（出提货单前再补，lockfill 那一步必填）
      const needDriver = this.data.editMode === 'lockfill' || !this.data.lockMode;
      if (needDriver) {
        if (!truckNo) { this.setData({ perr: tag + '没填车牌' }); return; }
        if (!String(c.driver || '').trim()) { this.setData({ perr: tag + '没填司机姓名' }); return; }
        if (!String(c.driverPhone || '').trim()) { this.setData({ perr: tag + '没填司机电话' }); return; }
        if (!String(c.driverIdNo || '').trim()) { this.setData({ perr: tag + '没填司机证件号' }); return; }
      }
      const good = (c.rows || []).filter(r => r.ok);
      const half = (c.rows || []).filter(r => (r.cat || r.dia || r.pieces > 0) && !r.ok);
      if (half.length) { this.setData({ perr: tag + '有 ' + half.length + ' 行没补齐（规格 / 件数或吨数）' }); return; }
      if (!good.length) { this.setData({ perr: tag + '还没有货，选规格填件数或吨数' }); return; }
      const ctons = good.reduce((s, r) => s + Number(r.weight || 0), 0);
      if (ctons > MAX_CAR_TONS + 0.0005) { this.setData({ perr: tag + '装了 ' + ctons.toFixed(3) + ' 吨，超 ' + MAX_CAR_TONS + ' 吨上限，减一点或另开一辆' }); return; }
      // 客户、业务经理都必须每行有价（09-09 晚定：客户自己填单价，业务经理认领后可改、不再填一遍）
      if (this.data.editMode !== 'lockfill') {
        const nq = good.filter(r => !(Number(r.quotePrice) > 0));
        if (nq.length) { this.setData({ perr: tag + '有 ' + nq.length + ' 行没填单价，没单价不能出单' }); return; }
      }
      trucks.push({
        truckNo: truckNo,
        driver: String(c.driver || '').trim(),
        driverPhone: String(c.driverPhone || '').trim(),
        driverIdNo: String(c.driverIdNo || '').trim(),
        rows: good.map(r => ({
          cat: r.cat,
          spec: r.cat === '螺纹钢' ? r.spec : ('Φ' + r.dia),
          weight: r.weight, pieces: Number(r.pieces) || 0,
          quotePrice: Number(r.quotePrice) || 0,
          grade: r.grade || '', projectName: r.projectName || '', address: r.address || ''
        }))
      });
    }
    if (this.data.isStaff && !this.data.customerName.trim()) {
      this.setData({ perr: '请填写客户名称' }); return;
    }
    // 2026-09-11 马超定：业务经理名字必填，业务经理自己录的也要填
    if (!String(this.data.salesManager || '').trim()) { this.setData({ perr: this.data.isStaff ? '请填写业务经理姓名' : '请选择您的业务经理' }); return; }
    // 项目名称、项目地点必填：提货申请单要印，库房照它发货（09-09 第 8/9/10 条）
    if (!String(this.data.projectName || '').trim()) { this.setData({ perr: '请填写项目名称' }); return; }
    if ((this.data.addrRegion || []).filter(Boolean).length < 3) { this.setData({ perr: '请选择项目地点（省 / 市 / 区县）' }); return; }

    const first = (trucks[0] && trucks[0].rows[0]) || {};
    const payload = {
      trucks: trucks,
      mode: this.data.planType === 'direct' ? 'direct' : 'out',
      delivery: this.data.deliver ? 'ship' : 'self',
      region: this.data.deliver ? this.data.region : '',
      freight: this.data.deliver ? Number(this.data.freight) || 0 : 0,
      schemeCode: this.data.schemeCode,
      customerName: this.data.isStaff ? this.data.customerName.trim() : '',
      // 单头项目/地址取页面填的；行级项目（Excel 导入的多项目计划）没有就跟单头
      projectName: String(this.data.projectName || '').trim() || first.projectName || '',
      address: this.fullAddress() || first.address || '',
      salesManager: this.data.salesManager,
      payMode: this.data.payMode,
      channel: this.data.channel,
      lockMode: this.data.lockMode,
      planDate: this.data.planDate || todayYMD(),
      payProof: this.data.isStaff ? [] : (this.data.payProofs || [])
    };

    const onStockErr = (err) => {
      this.setData({ submitting: false });
      const msg = String((err && (err.msg || err.errMsg)) || err || '');
      if (/库存|现货/.test(msg)) {
        // 走查 H20：库存不足的横幅在页顶，而提交按钮在 20 行明细之后——人在底下点，
        // 看不到任何反馈，以为没点上。所以按钮旁也给一句，并把页面滚到顶上那条横幅。
        this.setData({ stockErr: msg, perr: '库存不足，见上方标红的规格' });
        this.markShortRows(msg);
        try { if (wx.pageScrollTo) wx.pageScrollTo({ scrollTop: 0, duration: 250 }); } catch (e) {}
        return true;
      }
      return false;
    };

    // 2026-09-24 第 7 批 F3（规格-F3F4、预览 F3 客户核对）：新提计划先出核对摘要（确认报领导、改单、补司机这些节点不出）；
    // 「确认提交」再走下面原来那条提交（操作 ID 在那时才由 submitFlow 生成）
    if (!this.data.editPlanId && !this._sumGo) { this._showSummary(trucks, payload); return; }
    this._sumGo = false;
    this.setData({ submitting: true, perr: '', stockErr: '' });

    if (this.data.editPlanId && this.data.editMode === 'lockfill') {
      submitFlow('fillLockTrucks', { planId: this.data.editPlanId, trucks: trucks }).then(() => {
        this.cancelEdit(); this.okSign('司机已补齐，可以去提货了'); this.loadPlans();
      }).catch(err => { this.setData({ submitting: false }); alert('保存失败', err); });
      return;
    }
    if (this.data.editPlanId && this.data.editMode === 'resubmit') {   // 2026-09-23 返修 B4 追加
      askNotice().then(() => submitFlow('resubmitPlan', Object.assign({ planId: this.data.editPlanId }, payload))).then(() => {
        this.cancelEdit(); if (!this.backToDoc('已重新提交')) { this.okSign('已重新提交'); this.loadPlans(); }
      }).catch(err => { if (!onStockErr(err)) alert('重提失败', err); });
      return;
    }
    if (this.data.editPlanId && this.data.editMode === 'mine') {
      const code0 = this.data.editCode;
      submitFlow('updateMyPlan', Object.assign({ planId: this.data.editPlanId }, payload)).then(res => {
        this.cancelEdit(); this.okSign(require('../../utils/stview.js').doneLine('已修改', (res && res.schemeCode) || code0, 'plan', { status: (res && res.status) || 'customer_submitted' })); this.loadPlans();   // 2026-09-24 F11 话术（设计复核 202，审核定）④
      }).catch(err => { if (!onStockErr(err)) alert('修改失败', err); });
      return;
    }
    if (this.data.editPlanId && this.data.editMode === 'confirm') {
      askNotice().then(() => submitFlow('confirmPlan', Object.assign({ planId: this.data.editPlanId }, payload))).then(() => {
        this.rememberMgr(this.data.salesManager);
        this.cancelEdit(); if (!this.backToDoc('已提交领导审批')) { this.okSign('已提交领导审批'); this.loadPlans(); this.loadInbox(); }
      }).catch(err => { if (!onStockErr(err)) alert('提交失败', err); });
      return;
    }
    if (this.data.editPlanId) {
      this.setData({ submitting: false });
      this.askReason('申请修改 ' + this.data.editCode, reason => {
        this.setData({ submitting: true });
        const changes = {
          head: { schemeCode: payload.schemeCode, customerName: payload.customerName || this.data.customerName,
                  projectName: payload.projectName, address: payload.address,
                  salesManager: payload.salesManager, payMode: payload.payMode,
                  delivery: payload.delivery, region: payload.region, freight: payload.freight,
                  channel: payload.channel, planDate: payload.planDate },
          trucks: payload.trucks
        };
        askNotice().then(() => submitFlow('applyPlanChange', { planId: this.data.editPlanId, type: 'edit', reason: reason, changes: changes }))
          .then(() => { this.cancelEdit(); this.okSign('修改申请已提交，等待领导审批'); this.loadPlans(); })
          .catch(err => { if (!onStockErr(err)) alert('提交失败', err); });
      });
      return;
    }
    askNotice().then(() => submitFlow('submitPlan', payload)).then(res => {
      this.rememberMgr(this.data.salesManager);
      this._doneSnap = {
        customerName: this.data.customerName, projectName: this.data.projectName,
        addrRegion: this.data.addrRegion, addrDetail: this.data.addrDetail,
        salesManager: this.data.salesManager, payMode: this.data.payMode,
        channel: this.data.channel, deliver: this.data.deliver,
        region: this.data.region, freight: this.data.freight, fri: this.data.fri,
        planDate: this.data.planDate
      };
      this.cancelEdit();
      this.setData({
        okDone: true,
        doneCode: (res && res.schemeCode) || '',
        doneId: (res && res.id) || '',   // 2026-09-23 待办 C4：完成卡「看这一单」直达这张计划的详情
        doneText: this.data.isStaff ? '已提交，等领导审批' : '已提交，等业务经理确认'   // 2026-09-24 F11 话术⑤：说明句删掉，只留状态句
      });
      this.loadPlans();
    }).catch(err => { if (!onStockErr(err) && !this.noCompany(err)) alert('提交失败', err); });
  },

  // F3 摘要：货主（客户看自己公司全称；业务经理录的看填的客户名）、计划时间、每车小卡（车牌、司机、电话 / 证件号打码、同规格合一行「N 行合并」）、合计；
  // 本公司没用过的车「新车」、这辆车上次不是这个司机「换了司机」（qTruckHint 服务端按岗位范围取）。没有说明句
  _showSummary(trucks, payload) {
    const PII = require('../../utils/pii.js');
    const me = require('../../utils/user.js').peekMe() || {};
    Promise.all(trucks.map(t => t.truckNo ? call('qTruckHint', { truck: t.truckNo }).catch(() => undefined) : Promise.resolve(undefined))).then(hs => {
      let tw = 0;
      const cards = trucks.map((t, i) => {
        const h = hs[i], by = {};
        t.rows.forEach(r => { const k = r.spec + '|' + (r.quotePrice || 0); const b = by[k] || (by[k] = { spec: r.spec, pieces: 0, weight: 0, n: 0 }); b.pieces += Number(r.pieces || 0); b.weight += Number(r.weight || 0); b.n++; });
        const rows = Object.keys(by).map(k => ({ spec: by[k].spec, pieces: by[k].pieces, weight: by[k].weight.toFixed(3), merged: by[k].n > 1 ? by[k].n + ' 行合并' : '' }));
        const w = t.rows.reduce((a, r) => a + Number(r.weight || 0), 0); tw += w;
        const tags = [];
        if (t.truckNo && h !== undefined && (!h || h.used === false)) tags.push('新车');
        else if (h && h.driver && t.driver && h.driver !== t.driver) tags.push('换了司机');
        return { truck: t.truckNo || '车牌待补', driver: t.driver, phone: PII.maskPhone(t.driverPhone || ''), idNo: t.driverIdNo ? PII.maskId(t.driverIdNo) : '', tags: tags, rows: rows, total: w.toFixed(3) };
      });
      this._tabHide(true);   // 页签条压在弹层底部按钮上（preflight【二十一】）
      this.setData({ summaryShow: true, summary: { owner: this.data.isStaff ? String(payload.customerName || '') : String(me.company || ''), planDate: payload.planDate, project: payload.projectName,
        trucks: cards, cars: cards.length, total: tw.toFixed(3) } });
    });
  },
  backToEdit() { if (!this.data.submitting) { this.setData({ summaryShow: false }); this._tabHide(false); } },
  confirmSummary() {
    if (this.data.submitting || !this.data.summaryShow) return;
    this._sumGo = true; this.setData({ summaryShow: false }); this._tabHide(false);
    this.submit();
  },
  _tabHide(on) { const tb = this.selectComponent && this.selectComponent('#tabbar'); if (tb && tb.setData) tb.setData({ hide: !!on }); },

  // 2026-09-23 待办 0.7 R9：客户没公司名撞上服务端拒（api submitPlan「还没填公司全称…」）时，就地给路：
  // 没提过 → 弹窗带「去补全」；已有一条在等批 → 只说批了就能提。返回 true 表示接住了
  noCompany(err) {
    const msg = String((err && err.message) || err || '');
    if (!/还没填公司全称/.test(msg)) return false;
    call('myProfileReq').then(d => d && d.req).catch(() => null).then(pending => {
      if (pending) {
        modal({ title: '还不能提计划', content: '公司全称在等领导批，批了就能提。', showCancel: false, confirmText: '知道了' });
        return;
      }
      modal({ title: '还不能提计划', content: '还没填公司全称，领导批准后才能提计划。', confirmText: '去补全', cancelText: '稍后',
        success: m => { if (m.confirm) require('../../utils/orgask.js').goFix(); } });
    });
    return true;
  }
}; };
