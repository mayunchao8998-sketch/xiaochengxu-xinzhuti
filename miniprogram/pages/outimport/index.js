const kbd = require('../../utils/kbd.js');   // 2026-09-23 返修 B2：键盘弹起时页底浮条让位
// 出库清单导入：选 Excel → 通用识别 → 逐条核对（规格可改）→ 确认提交出库计划
// 2026-09-10 改版：不再直接建提货单/直发单，而是提交出库计划，审批后再建单。
const { SPEC_NAMES } = require('../../utils/specs.js');
const { isCoil } = require('../../utils/speckey.js');   // 问139：盘螺不设件数
const { go } = require('../../utils/go.js');   // 跳转兜底：失败不许静默（全项目一份）
const { okSize } = require('../../utils/filesize.js');   // 选文件后、上传前的大小闸
const { call, dropCache, modal, alert } = require('../../utils/api.js');
const { submitFlow } = require('../../utils/submitFlow.js');   // 2026-09-24 C2 F11：写动作走三态（提交编号、连点、结果未明、提交时）

function fx(n, d) { return Number(n || 0).toFixed(d === undefined ? 3 : d); }
const { today: fmtToday } = require('../../utils/fmt.js');
function today() { return fmtToday(); }
// 问085 e2：数格输入框宽随字数（单位紧贴数字）；wxml 表达式不支持对括号结果取 .length，故在这里算
const cw = v => ((String(v == null ? '' : v).length || 1) * 20 + 16);
function fit(r) { const coil = isCoil(r.spec); return Object.assign({}, r, coil ? { pieces: '' } : {}, { coil: coil, wp: cw(r.pieces), wsp: cw(r.salePrice), ww: cw(r.weight) }); }

// 问139：初始统计的件数只累加非盘螺、纯盘螺批不出件数格
function statPcs(rows) {
  let p = 0;
  rows.forEach(r => { if (!r.coil) { const n = Number(r.pieces); p += Number.isFinite(n) ? n : 0; } });
  return { pieces: Number.isSafeInteger(p) ? p : '—', pcsOn: rows.some(r => !r.coil) };
}

// 从完整规格名提取品类和纯规格
function specCat(name) {
  if (name.indexOf('盘螺') === 0) return '盘螺';
  if (name.indexOf('高线') === 0) return '高线';
  return '螺纹钢';
}
function stripCat(name) {
  var cat = specCat(name);
  return cat === '螺纹钢' ? name : name.slice(cat.length);
}

const R = require('../../utils/role.js');

Page({
  data: {
    // 光斑跟手机倾斜（L7），由 app.js 的 Page 包装统一喂
    gx: 0, gy: 0,
    lite: false,

    step: 'pick',            // pick | preview | done
    fileName: '', busy: false, error: '',
    mode: 'out',             // out 出库 / direct 直发
    channel: 'internal',     // internal 对内保供 / external 对外销售
    sjOnly: false,           // 问1297-04：山晋国贸（岗位所属单位不带付款方式）回款方式只先款后货、不出选项
    payMode: 'prepay',       // prepay 先款后货 / credit 先货后款
    trucks: [], trucksText: '',
    head: { party: '', date: '', ticket: '' },
    projectName: '',
    address: '',
    rows: [], stat: null, result: null,
    specNames: SPEC_NAMES,
    // 业务经理（2026-09-11 马超定：必填、且只能从在职业务经理里选，不许手填）
    salesNames: [], salesIdx: -1, salesManager: ''
  },

  // 2026-09-23 返修 B2：输入框焦点兜底（高度事件有的机型不来）
  kbFocus() { kbd.focus(this); },
  kbBlur() { kbd.blur(this); },
  onUnload() { kbd.detach(this); },
  onLoad() {
    kbd.attach(this);
    this.setData({ lite: require('../../utils/lite.js').lite() });   // 降级帧，同 aitrade/list
    // 走查 ⑫-1：非页签页也自己判一次岗位（分享卡片、小程序码、手打 URL 都能绕过入口）
    if (!R.guardPage(['sales'])) return;
    // 在职业务经理名单；录单人自己就是业务经理的，默认选上他自己
    // 问1173-02：导入出库单没有选账这一步，按录单人自己的账取（owner 空串＝自营账；集采／本部经理服务端按本单位算），不再回全员
    Promise.all([call('qSalesNames', { owner: '' }).catch(() => []), call('me').catch(() => null)]).then(([names, me]) => {
      const list = Array.isArray(names) ? names : [];
      const myName = String((me && me.user && me.user.name) || '');
      this.setData({ sjOnly: !require('../../utils/orgunits.js').unitPayTerm(String((me && me.user && me.user.orgUnit) || '')) });
      // 问1297-16：集采、本部经理的货源只能是本单位，提交必须带本单位 stockOwner（服务端问199 闸），其余岗位不带（自营照旧）
      { const ou = String((me && me.user && me.user.orgUnit) || ''); this._ownUnit = require('../../utils/orgunits.js').isConsignUnit(ou) ? ou : ''; }
      const i = (me && me.user && me.user.role === 'sales') ? list.indexOf(myName) : -1;
      this.setData({ salesNames: list, salesIdx: i, salesManager: i >= 0 ? list[i] : '' });
    });
  },
  onPickSales(e) {
    const i = Number(e.detail.value);
    this.setData({ salesIdx: i, salesManager: (this.data.salesNames || [])[i] || '' });
  },

  // T3 提交成功：把系统那个灰底小方块换成本页玻璃上描出来的对勾。
  okSign(text) {
    const c = this.selectComponent('#ok');
    if (c) c.play(text); else wx.showToast({ title: text, icon: 'success' });
  },

  choose() {
    if (this.data.busy) return;
    wx.chooseMessageFile({
      count: 1, type: 'file', extension: ['xlsx', 'xls', 'csv'],
      success: res => {
        const f = res.tempFiles[0];
        if (!okSize(f, '出库导入表')) return;   // 大小闸（2026-09-20，utils/filesize.js 全项目一份）
        this.setData({ fileName: f.name, error: '' });
        this.upload(f);
      },
      fail: () => {}
    });
  },

  upload(f) {
    this.setData({ busy: true });
    wx.showLoading({ title: '上传中', mask: true });
    const ext = (String(f.name || '').split('.').pop() || 'xlsx').toLowerCase().replace(/[^a-z0-9]/g, '');
    wx.cloud.uploadFile({ cloudPath: 'outdoc/' + Date.now() + '.' + (ext || 'xlsx'), filePath: f.path })
      .then(r => { wx.showLoading({ title: '识别中', mask: true }); return this.fnSettle({ action: 'outParse', fileID: r.fileID }); })
      .then(d => {
        if (!d || !Array.isArray(d.rows) || !d.head || !Array.isArray(d.trucks) || !d.stat) throw new Error('清单没识别完整，请重新选择');
        wx.hideLoading();
        const rows = (d.rows || []).map((x, i) => ({
          uid: 'r' + i,
          raw: x.raw, spec: x.spec, matched: !!x.matched,
          specIndex: SPEC_NAMES.indexOf(x.spec),
          pieces: x.pieces, weight: fx(x.weight), heat: x.heat || '', salePrice: '',
          truck: x.truck || ''
        }));
        const h = d.head || {};
        this.setData({
          busy: false, step: 'preview',
          head: {
            party: h.party || '',
            date: /^\d{4}-\d{2}-\d{2}$/.test(h.date) ? h.date : today(),
            ticket: h.ticket || ''
          },
          rows: rows.map(fit), stat: Object.assign({}, d.stat, statPcs(rows.map(fit))),
          trucks: d.trucks || [],
          trucksText: (d.trucks || []).join('、')
        });
      })
      .catch(err => { wx.hideLoading(); this.setData({ busy: false, error: String((err && err.message) || err) }); });
  },

  // settle 云函数（仅用于 outParse 识别，提交走 api 的 submitPlan）
  fnSettle(data) {
    return wx.cloud.callFunction({ name: 'settle', data: data }).then(r => {
      const res = r.result || {};
      if (!res.ok) return Promise.reject(new Error(res.msg || '操作失败'));
      return res;
    }, err => {
      const m = String(err.errMsg || err);
      if (m.indexOf('FUNCTION_NOT_FOUND') >= 0 || m.indexOf('not found') >= 0) {
        console.error('settle 云函数不可用', m);   // 走查 L22：原始错误只打日志
        return Promise.reject(new Error('服务暂不可用，请稍后再试或联系管理员'));
      }
      return Promise.reject(new Error(m));
    });
  },

  setMode(e) { this.setData({ mode: e.currentTarget.dataset.m }); },

  onHead(e) { this.setData({ ['head.' + e.currentTarget.dataset.k]: e.detail.value }); },
  onHeadDate(e) { this.setData({ 'head.date': e.detail.value }); },
  onProjectName(e) { this.setData({ projectName: e.detail.value }); },
  onAddress(e) { this.setData({ address: e.detail.value }); },

  onRowSpec(e) {
    const i = Number(e.currentTarget.dataset.i);
    const idx = Number(e.detail.value);
    const rows = this.data.rows.slice();
    rows[i] = fit(Object.assign({}, rows[i], { specIndex: idx, spec: SPEC_NAMES[idx], matched: true }));
    this.setData({ rows: rows });
    this.recalcStat();
  },

  onRowField(e) {
    const i = Number(e.currentTarget.dataset.i);
    const k = e.currentTarget.dataset.k;
    const rows = this.data.rows.slice();
    rows[i] = fit(Object.assign({}, rows[i], { [k]: e.detail.value }));
    this.setData({ rows: rows });
    this.recalcStat();
  },

  delRow(e) {
    const i = Number(e.currentTarget.dataset.i);
    const rows = this.data.rows.slice();
    rows.splice(i, 1);
    this.setData({ rows: rows });
    this.recalcStat();
  },

  recalcStat() {
    const rows = this.data.rows || [];
    let pieces = 0, weight = 0, unmatched = 0, noWeight = 0;
    rows.forEach(r => {
      const rp = Number(r.pieces), rw = Number(r.weight);
      if (!isCoil(r.spec)) pieces += Number.isFinite(rp) ? rp : 0;   // 问139：件数只累加非盘螺
      weight += Number.isFinite(rw) ? rw : 0;
      if (SPEC_NAMES.indexOf(r.spec) < 0) unmatched++;
      if (!(Number(r.weight) > 0)) noWeight++;
    });
    this.setData({ stat: { total: rows.length, matched: rows.length - unmatched, unmatched: unmatched,
      noWeight: noWeight, weight: Number.isFinite(weight) ? weight.toFixed(3) : '—', pieces: Number.isSafeInteger(pieces) ? pieces : '—', pcsOn: rows.some(r => !isCoil(r.spec)) } });
  },

  confirm() {
    if (this.data.busy) return;
    const d = this.data;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.head.date)) { this.setData({ error: '请先选好出库日期' }); return; }
    if (!d.head.party.trim()) { this.setData({ error: '请填写客户名称' }); return; }
    if (!d.projectName.trim()) { this.setData({ error: '请填写项目名称' }); return; }
    if (!d.address.trim()) { this.setData({ error: '请填写项目地址' }); return; }
    if (!d.salesManager) { this.setData({ error: '请选择业务经理' }); return; }
    const invalid = d.rows.some(r => !Number.isFinite(Number(r.weight || 0)) || !Number.isFinite(Number(r.salePrice || 0))
      || (!isCoil(r.spec) && (!Number.isSafeInteger(Number(r.pieces || 0)) || Number(r.pieces || 0) < 0)));
    if (invalid) { this.setData({ error: '清单有不正确的重量、件数或销售单价，请核对后再提交' }); return; }
    const bad = d.rows.filter(r => SPEC_NAMES.indexOf(r.spec) < 0);
    if (bad.length) { this.setData({ error: '还有 ' + bad.length + ' 行规格没选，红色那几行点一下规格选一个' }); return; }
    const valid = d.rows.filter(r => Number(r.weight) > 0);
    if (!valid.length) { this.setData({ error: '没有可导入的行（重量都为空）' }); return; }
    const np = valid.filter(r => !(Number(r.salePrice) > 0));
    if (np.length) { this.setData({ error: '还有 ' + np.length + ' 行没填销售单价，没单价不能出单' }); return; }

    // 转成计划行格式：拆品类、单价改名、炉批号进备注
    const planRows = valid.map(r => {
      const cat = specCat(r.spec);
      const spec = stripCat(r.spec);
      const row = {
        cat: cat, spec: spec,
        weight: Number(r.weight) || 0,
        pieces: isCoil(r.spec) ? 0 : (Number(r.pieces) || 0),   // 问139：盘螺不设件数
        quotePrice: Number(r.salePrice) || 0,
        projectName: d.projectName.trim(),
        address: d.address.trim()
      };
      if (r.heat) row.note = '炉批号：' + r.heat;
      return row;
    });

    this.setData({ error: '', busy: true });
    wx.showLoading({ title: '提交中', mask: true });
    dropCache();

    // 2026-09-27 第 64 条（规格 §3.1）：一次导入一个业务意图；近似提示弹「仍要新建」
    const body = {
      rows: planRows,
      mode: d.mode,
      channel: d.channel,
      payMode: d.payMode,
      customerName: d.head.party.trim(),
      salesManager: d.salesManager,
      projectName: d.projectName.trim(),
      address: d.address.trim(),
      planDate: d.head.date,
      schemeCode: d.head.ticket || undefined,
      status: 'pending'
    };
    if (this._ownUnit) body.stockOwner = this._ownUnit;   // 问1297-16
    const withIt = () => this._intentId ? Promise.resolve(this._intentId) : call('openIntent', { kind: 'plan' }).then(x => { this._intentId = String((x && x.intentId) || ''); return this._intentId; });
    const sendIt = extra => withIt().then(id => submitFlow('submitPlan', Object.assign({}, body, { intentId: id }, extra || {})));
    sendIt().catch(err => {
      if (!(err && err.nearDup)) throw err;
      wx.hideLoading();
      return new Promise((resolve, reject) => modal({ title: '', content: String(err.message || ''), cancelText: '先不提', confirmText: '仍要新建',
        success: m => { if (m.confirm) { wx.showLoading({ title: '提交中', mask: true }); sendIt({ dupOk: true }).then(resolve, reject); } else reject(new Error(String(err.message || ''))); } }));
    }).then(res => {
      this._intentId = '';   // 64：提上了，下一次导入开新意图
      wx.hideLoading();
      this.setData({
        busy: false, step: 'done',
        // schemeCode（2026-09-20 服务端补回下发）：结果卡第一段就是单号，
        // 原来 res.id 存了却一行都没渲染——**有数据没渲染**，比缺功能更隐蔽
        result: { id: res.id, status: res.status, mode: d.mode, code: res.schemeCode || '' }
      });
      this.okSign('计划已提交');
    }).catch(err => {
      wx.hideLoading();
      this.setData({ busy: false });
      if (err && err.unknown) { alert('', err, { form: true }); return; }   // 2026-09-24 F11 话术（设计复核 202，审核定）③：表单类
      modal({ title: '提交失败', content: String((err && err.message) || err), showCancel: false });
    });
  },

  reset() {
    if (this.data.busy) return;
    // 走查 L3：已填过单价就先确认，别一点全清空
    if ((this.data.rows || []).some(r => String(r.salePrice || '').trim())) {
      modal({
        title: '重新选文件？', content: '已填的单价和改动会清空。', confirmText: '清空重选', danger: true,
        success: m => { if (m.confirm) this._reset(); }
      });
      return;
    }
    this._reset();
  },
  _reset() {
    this._intentId = '';
    this.setData({
      step: 'pick', fileName: '', rows: [], stat: null, result: null, error: '',
      head: { party: '', date: '', ticket: '' },
      projectName: '', address: ''
    });
  },

  // 对外销售一律先款后货（服务端 actSubmitPlan 同口径），切到对外就把回款方式归位，别让页面说挂应收、库里却存成先款
  setChannel(e) {
    const c = e.currentTarget.dataset.c === 'external' ? 'external' : 'internal';
    this.setData({ channel: c, payMode: c === 'internal' ? this.data.payMode : 'prepay' });
  },
  setPayMode(e) { this.setData({ payMode: e.currentTarget.dataset.m === 'credit' && !this.data.sjOnly ? 'credit' : 'prepay' }); },

  goInventory() { go('navigateTo', '/pages/inventory/index', { what: '库存' }); },
  // 走查 L2：提交后去计划列表（业务经理页签），不是填计划的表单页。
  // 2026-09-23 待办 2.1（C 方案六「完成后替换当前页用 redirectTo」）：原来 reLaunch 清栈；导入已提交、这张表单作废了，
  // 用 redirectTo 把它换成计划列表——返回还能回到进来前那一页，也不会退回到一张已提交的表单
  goPlan() { go('redirectTo', '/pages/salesplan/index', { what: '计划页', hard: true }); },
  goList() { go('navigateTo', '/pages/list-tool/index', { what: '流水页', hard: true }); }   // 问837
});
