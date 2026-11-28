// 申请修改 / 申请作废：库管填「改成什么」，领导批准后系统自动应用
const { SPEC_NAMES } = require('../../utils/specs.js');
const { isCoil } = require('../../utils/speckey.js');   // 问139：盘螺不设件数
const { call, alert, modal } = require('../../utils/api.js');
const { money } = require('../../utils/fmt.js');   // 问1021-08/09：元 2 位千分位
const t3 = n => Number(n).toFixed(3).replace(/\B(?=(\d{3})+(?!\d))/g, ',');   // 吨 3 位千分位
const { submitFlow } = require('../../utils/submitFlow.js');   // 2026-09-24 C2 F11：写动作走三态（提交编号、连点、结果未明、提交时）
// 2026-09-27 第 69 条：删掉没人用的数据库句柄（小程序端不直接读库）

// 标签按单据类型取（utils/doclabel.js 那一份，三页共用）：同一张入库单在登记页叫「供货单位」，
// 到这里却写死成「往来单位」——同一个字段两种叫法，库管看了会懵（2026-09-18 规格③B）。
const { labelsOf } = require('../../utils/doclabel.js');
// 2026-09-25 审核 5i 4-1e：司机电话、证件号也能在这里申请改（服务端 EDITABLE 本来就收）——库管退给业务经理补资料就落这一页
const LABELS = {
  truck: '车牌号', driver: '司机', driverPhone: '司机电话', driverIdNo: '证件号', ticketNo: '提货申请单号', party: '往来单位',
  warehouse: '提货仓库', date: '业务日期', opTime: '装卸时间', remark: '备注'
};
function labelsFor(mode) {
  const m = labelsOf(mode);
  return Object.assign({}, LABELS, { party: m.party, date: m.dateLabel, opTime: m.timeLabel, ticketNo: m.ticketLabel, ticketLabel: m.ticketLabel });
}

const MODE_TEXT = { in: '入库', out: '出库', direct: '直发' };

const R = require('../../utils/role.js');
const { settleFrozen } = require('../../utils/settlelock.js');
const draft = require('../../utils/draft.js');   // 2026-09-24 第 1-2 批 F4：改单申请接草稿（按单号分开存）
const DB = require('../../utils/draftbar.js');

Page({
  data: {
    lite: false,
    // 光斑跟手机倾斜（L7），由 app.js 的 Page 包装统一喂
    gx: 0, gy: 0,

    id: '', type: 'edit', typeText: '申请修改', submitText: '提交修改申请', ready: false, error: '',
    okDone: false,  // 提交成功：原地出结果 + 一颗「完成」，他点了才退（2026-09-20 撤自动跳）
    sumDiffs: [],   // 提交前的「本次改动」汇总（2026-09-18 规格①）
    was: {},        // 改过的字段才显示「原 xxx」，没改的不摆出来（会把页面撑成对照表）
    code: '', modeText: '', isIn: true,
    specNames: SPEC_NAMES,
    f: {},                 // 可改字段的当前值
    items: [], pcsOn: true, itemsLocked: false,
    channel: '', payStatus: '',
    totalWeight: '0.000', totalPieces: 0,
    reason: '', saving: false,
    draftBar: '', undoBar: false   // 2026-09-24 第 1-2 批 F4
  },

  // T3 提交成功：把系统那个灰底小方块换成本页玻璃上描出来的对勾。
  // 组件没挂上（旧版基础库、或页面还没渲染完）就退回 toast，不能因为动效丢了反馈。
  // 2026-09-27 T7（61 §五-6）：「‹ 返回单据」——有没存的改动先问（代码调 navigateBack 不走 enableAlertBeforeUnload）；回不去（通知冷启动直进、栈深 1）走 backToParent，父页给流水（§七-10 业务经理落流水；不带父页会落第一页签看板）
  goBack() {
    const f = () => wx.navigateBack({ fail: () => require('../../utils/go.js').backToParent('order', { parent: '/pages/list/index' }) });
    if (DB.canLeave(this, f)) f();
  },

  okSign(text) {
    const c = this.selectComponent('#ok');
    if (c) c.play(text); else wx.showToast({ title: text, icon: 'success' });
  },

  // 提交成功后原地留在这一页，他点「完成」才退（版面细节等设计规格，这里先把那条路接通）
  doneBack() { wx.navigateBack({ fail: () => wx.switchTab({ url: '/pages/mine/index' }) }); },   // 2026-09-23 待办 2.2：回不去就去「我的」页签——真页签只许 switchTab

  onLoad(q) {
    this.setData({ lite: require('../../utils/lite.js').lite() });
    // 走查 ⑫-1：非页签页也自己判一次岗位（分享卡片、小程序码、手打 URL 都能绕过入口）
    // 运维也能进：替业务经理代行提申请（服务端记「马芸超（代李杰）」，2026-09-18）
    if (!R.guardPage(['keeper', 'purchase', 'sales', 'admin'])) return;
    const _t = ['edit', 'void', 'unsettle', 'unseal'].indexOf(q.type) >= 0 ? q.type : 'edit';
    const _n = { edit: '申请修改', void: '申请作废', unsettle: '申请撤销结算', unseal: '申请解封' }[_t];
    const _s = { edit: '提交修改申请', void: '提交作废申请', unsettle: '提交撤销结算申请', unseal: '提交解封申请' }[_t];   // 问1001：按钮不再拼「提交{{typeText}}申请」（typeText 已含「申请」会叠成「提交申请修改申请」）
    // 2026-09-25 审核 5i 4-1e：从「补资料」待办进来（fix=1）只摆司机那几格，库管点名缺的标出来
    this.setData({ id: q.id || '', type: _t, typeText: _n, submitText: _s, fixOnly: q.fix === '1' && _t === 'edit' });
    wx.setNavigationBarTitle({ title: _n });
    if (this.data.id) this.load();
    else this.setData({ ready: true, error: '缺少单据标识，请从单据详情进来' });
  },

  load() {
    this.setData({ ready: false, error: '' });
    call('qOrderDoc', { id: this.data.id })
      .then(res => {
        const d = res && res.order;
        if (!d || !Array.isArray(d.items)) throw new Error('单据没读完整，请重新进入');
        if (d.voided) { this.setData({ error: '该单据已作废', ready: true }); return; }
        this._origin = d;
        DB.quiet(this, {   // 2026-09-24 第 1-2 批 F4：读出来填表不算动手改
          code: d.code || '',
          modeText: MODE_TEXT[d.mode] || '',
          isIn: d.mode === 'in',
          m: labelsFor(d.mode),   // 本单该用的叫法：供货单位/客户名称、到货日期/发货日期、卸车/装车时间
          channel: d.channel || 'internal',
          payStatus: d.payStatus || 'unpaid',
          f: {
            truck: d.truck || '', driver: d.driver || '', driverPhone: d.driverPhone || '', driverIdNo: d.driverIdNo || '', ticketNo: d.ticketNo || '',
            party: d.party || '', warehouse: d.warehouse || '',
            date: d.date || '', opTime: d.opTime || '', remark: d.remark || ''
          },
          items: (d.items || []).map((i, ix) => ({
            uid: 'it' + ix,   // 稳定唯一键，删行不串行
            specIndex: SPEC_NAMES.indexOf(i.spec),
            spec: i.spec || '',
            coil: isCoil(i.spec),
            pieces: isCoil(i.spec) ? '' : String(i.pieces || ''),
            weight: String(i.weight || ''),
            heat: i.heat || '',
            salePrice: i.salePrice ? String(i.salePrice) : '',
            settled: i.settled === true
          })),
          // 结算回填过的单，成本按行位置挂着，动明细会对错行
          itemsLocked: (d.items || []).some(i => i.settled === true),
          // 封账且没解封：只能改不动账的字段（司机、车牌、单号、仓库、装卸时间、备注），
          // 吨数/价格/客户名/日期先申请解封。服务端 applyRequest 同口径再卡一道。
          sealedOnly: settleFrozen(d) && d.unsealed !== true,
          fixMiss: ((d.salesFix && d.salesFix.fields) || []).reduce((a, k) => { a[k] = true; return a; }, {}),
          ready: true
        }, () => this.calc());
        // 2026-09-24 第 1-2 批 F4：单子读出来的样子就是「空白表单」（清掉回到原单）；再把这张单上次没交的改动接回来
        if (!this.__db) {
          this._dkey = 'req_' + this.data.type + '_' + this.data.id;
          DB.attach(this, this._dkey, this._draftKeys, { after: () => this.calc(), stamp: () => ({ _rev: this._docRev === undefined ? null : this._docRev }) });
          // 2026-09-24 返修 5（审核 5a-5）：草稿带存的时候那张单的 rev；单子已经被改过（版本不一样）就不恢复、恢复条也不出，旧底稿删掉
          this._docRev = d.rev === undefined ? null : Number(d.rev);
          draft.ready(() => {
            const dd = draft.load(this._dkey); if (!dd) return;
            const rv = dd._rev === undefined ? null : dd._rev; delete dd._rev;
            if (rv !== this._docRev) { draft.clear(this._dkey); return; }
            DB.show(this, dd);
          });
        }
      })
      .catch(err => this.setData({ error: '加载失败：' + ((err && err.message) || err), ready: true }));
  },

  _draftKeys: ['f', 'items', 'channel', 'payStatus', 'reason'],
  saveDraft() {   // 2026-09-24 第 1-2 批 F4：只存动过手的（刚打开没改的不存）；交上了不存
    if (!this.__db || !this.__db.dirty || this.data.okDone || !this._dkey) return;
    draft.save(this._dkey, Object.assign(draft.pick(this.data, this._draftKeys), { _rev: this._docRev === undefined ? null : this._docRev }));   // 2026-09-24 返修 5：带上单子的 rev
    DB.saved(this);
  },
  _draftEdit() {   // 2026-09-24 第 1-2 批 F4：草稿那几项一变 → 停 1 秒自动存
    if (this._dt) clearTimeout(this._dt);
    this._dt = setTimeout(this.saveDraft.bind(this), 1000);
    DB.edit(this);
  },
  draftClear() { DB.clear(this); },
  undoClear() { DB.undo(this); },
  canLeave(done) { return DB.canLeave(this, done); },
  onHide() { this.saveDraft(); },
  onUnload() { this.saveDraft(); },
  onField(e) {
    this.setData({ ['f.' + e.currentTarget.dataset.field]: e.detail.value }, () => this.refreshSum());
  },
  onDateChange(e) { this.setData({ 'f.date': e.detail.value }, () => this.refreshSum()); },
  onTimeChange(e) { this.setData({ 'f.opTime': e.detail.value }, () => this.refreshSum()); },
  setChannel(e) { this.setData({ channel: e.currentTarget.dataset.c }, () => this.refreshSum()); },
  setPay(e) { this.setData({ payStatus: e.currentTarget.dataset.p }, () => this.refreshSum()); },
  onReason(e) { this.setData({ reason: e.detail.value }); },

  onSpecChange(e) {
    const i = e.currentTarget.dataset.i;
    const idx = Number(e.detail.value);
    this.setData({
      ['items[' + i + '].specIndex']: idx,
      ['items[' + i + '].spec']: SPEC_NAMES[idx],
      ['items[' + i + '].coil']: isCoil(SPEC_NAMES[idx]),
      ['items[' + i + '].pieces']: isCoil(SPEC_NAMES[idx]) ? '' : ((this.data.items[i] || {}).pieces || '')
    }, () => { this.calc(); this.refreshSum(); });
  },

  onItemInput(e) {
    const { i, field } = e.currentTarget.dataset;
    this.setData({ ['items[' + i + '].' + field]: e.detail.value }, () => { this.calc(); this.refreshSum(); });
  },

  addItem() {
    this._uidSeq = (this._uidSeq || 0) + 1;
    this.setData({
      items: this.data.items.concat([{ uid: 'new' + this._uidSeq, specIndex: -1, spec: '', coil: false, pieces: '', weight: '', heat: '', salePrice: '', settled: false }])
    });
  },

  delItem(e) {
    const i = e.currentTarget.dataset.i;
    if (this.data.items.length <= 1) { wx.showToast({ title: '至少保留一项', icon: 'none' }); return; }
    if (this.data.items[i].settled) {
      wx.showToast({ title: '已结算的行不能删', icon: 'none' });
      return;
    }
    const items = this.data.items.slice();
    items.splice(i, 1);
    this.setData({ items }, () => { this.calc(); this.refreshSum(); });
  },

  // 每次输入后重算「本次改动」。buildChanges 已经把 diffs 算好了，这里只借它的结果，
  // 不另写一套（另写必然和提交时的口径分叉）。它内部的 showToast 在这里要静音。
  refreshSum() {
    if (this.data.type !== 'edit') return;
    this._quiet = true;
    let built = null;
    try { built = this.buildChanges(); } catch (e) { built = null; }
    this._quiet = false;
    const diffs = (built && built.diffs) || [];
    // 逐字段的「原值」：只给真改了的那几项
    const o = this._origin || {};
    const was = {};
    ['truck', 'ticketNo', 'party', 'driver', 'warehouse', 'remark'].forEach(k => {
      const now = String(this.data.f[k] || '').trim();
      const old0 = String(o[k] || '').trim();
      if (now !== old0) was[k] = old0 || '空';
    });
    this.setData({ was: was });
    this.setData({ sumDiffs: diffs.map(d => Object.assign({}, d, {
      money: /单价|金额|吨数|第 \d+ 行|货物明细/.test(String(d.label || '')),
      down: /减少|下调/.test(String(d.note || ''))
    })) });
  },

  calc() {
    let w = 0, p = 0;
    const cp = {};
    this.data.items.forEach((it, i) => {
      const coil = isCoil(it.spec);   // 问139：盘螺不设件数，合计件数只算非盘螺
      if (!!it.coil !== coil) cp['items[' + i + '].coil'] = coil;
      // 1.2.3 这类粘进来的脏输入 Number() 得 NaN，一路传染到 toFixed，
      // 明细头就印出「NaN 吨」。当 0 计，让下面的必填校验去拦，别把 NaN 摆到人眼前。
      const wi = Number(it.weight); w += Number.isFinite(wi) ? wi : 0;
      const pi = Number(it.pieces); if (!coil) p += Number.isFinite(pi) ? pi : 0;
    });
    this.setData(Object.assign(cp, { totalWeight: w.toFixed(3), totalPieces: p, pcsOn: this.data.items.some(it => !isCoil(it.spec)) }));
  },

  // 只把真改过的东西交上去
  buildChanges() {
    const o = this._origin;
    // 单据还没 load 回来就有人（真机上手快、或压力测试）动了输入——o 是 undefined，
    // 下面 o[k] 直接崩。没有原始单据就没法算改了什么，静默返回（x_tapfuzz 抓到）。
    if (!o) return null;
    const fields = {};
    const diffs = [];

    Object.keys(LABELS).forEach(k => {
      const now = String(this.data.f[k] || '').trim();
      const was = String(o[k] || '').trim();
      if (now !== was) {
        fields[k] = now;
        diffs.push({ label: (this.data.m || LABELS)[k], from: was || '空', to: now || '空' });
      }
    });

    if (o.mode !== 'in') {
      if (this.data.channel !== (o.channel || 'internal')) {   // 基线与 load 默认(internal)一致，
        fields.channel = this.data.channel;
        diffs.push({
          label: '结算方式',
          from: o.channel === 'external' ? '对外销售' : '对内保供',
          to: this.data.channel === 'external' ? '对外销售' : '对内保供'
        });
      }
      // 只要动了「结算方式」，就把界面上选着的回款状态一并交上去 —— 哪怕它没变。
      // 不交的话服务端会认为「用户没意见」，按建单口径自动改：转对外销售自动置「已回款」、
      // 转对内保供自动复位「未回款」。可用户在界面上是明明白白选着的，等于被悄悄翻面。
      // 更糟的是转对内那一支，审批页的差异清单里连这行都没有，领导看不见就批了，
      // 一笔实际未收的款从应收里消失，看板资金占用和额度占用率跟着错。
      if (fields.channel !== undefined) fields.payStatus = this.data.payStatus;
      if (this.data.payStatus !== (o.payStatus || 'unpaid')) {
        fields.payStatus = this.data.payStatus;
        diffs.push({
          label: '回款状态',
          from: o.payStatus === 'paid' ? '已回款' : '未回款',
          to: this.data.payStatus === 'paid' ? '已回款' : '未回款'
        });
      }
    }

    if (this.data.itemsLocked) {
      if (!Object.keys(fields).length) {
        if (!this._quiet) wx.showToast({ title: '还未检测到任何修改', icon: 'none' });
        return null;
      }
      return { changes: { fields: fields, items: null }, diffs: diffs };
    }

    const items = [];
    for (let i = 0; i < this.data.items.length; i++) {
      const it = this.data.items[i];
      if (!it.spec && !it.weight && !(isCoil(it.spec) ? 0 : it.pieces)) continue;
      if (!it.spec) { wx.showToast({ title: '第 ' + (i + 1) + ' 项未选规格', icon: 'none' }); return null; }
      const w = Number(it.weight);
      if (!Number.isFinite(w) || w <= 0) { wx.showToast({ title: '第 ' + (i + 1) + ' 项未填重量', icon: 'none' }); return null; }
      const pieces = isCoil(it.spec) ? 0 : Number(it.pieces || 0), salePrice = Number(it.salePrice || 0);
      if (!Number.isSafeInteger(pieces) || pieces < 0) { wx.showToast({ title: '第 ' + (i + 1) + ' 项件数不正确', icon: 'none' }); return null; }
      if (!Number.isFinite(salePrice) || salePrice < 0) { wx.showToast({ title: '第 ' + (i + 1) + ' 项销售单价不正确', icon: 'none' }); return null; }
      items.push({
        heat: (it.heat || '').trim(),
        grade: this._origin.grade,
        spec: it.spec,
        pieces: pieces,
        weight: w,
        salePrice: salePrice
      });
    }
    if (!items.length) { if (!this._quiet) wx.showToast({ title: '至少保留一项货物', icon: 'none' }); return null; }

    const same = JSON.stringify(items.map(x => [x.spec, x.pieces, x.weight, x.heat, x.salePrice]))
      === JSON.stringify((o.items || []).map(x => [x.spec, isCoil(x.spec) ? 0 : Number(x.pieces || 0), Number(x.weight || 0), x.heat || '', Number(x.salePrice || 0)]));

    let changedItems = null;
    if (!same) {
      changedItems = items;
      const ow = (o.items || []).reduce((s, x) => s + Number(x.weight || 0), 0);
      const nw = items.reduce((s, x) => s + x.weight, 0);
      diffs.push({
        label: '货物明细',
        from: (o.items || []).length + ' 项 / ' + ow.toFixed(3) + ' 吨',
        to: items.length + ' 项 / ' + nw.toFixed(3) + ' 吨'
      });
      // 逐行摆出来，跟服务端 buildServerDiffs 同一份口径。
      // 原来只有这一条「N 项 / X 吨」：改单价、或两行互换吨数而总吨不变，
      // 发起人自己的确认弹窗看上去什么都没改，领导那头却看得见（2026-09-03 抓到）。
      const oi = o.items || [];
      const n = Math.max(oi.length, items.length);
      for (let k = 0; k < n; k++) {
        const a = oi[k] || {}, b = items[k] || {};
        const aw = Number(a.weight || 0), bw = Number(b.weight || 0);
        const ap = Number(a.salePrice || 0), bp = Number(b.salePrice || 0);
        const asp = String(a.spec || ''), bsp = String(b.spec || '');
        if (asp !== bsp || Math.abs(aw - bw) > 0.0005 || Math.abs(ap - bp) > 0.005) {
          diffs.push({
            label: '第 ' + (k + 1) + ' 行',
            from: asp ? (asp + ' ' + t3(aw) + ' 吨' + (ap > 0 ? ' × ' + money(ap) : '')) : '（无）',
            to: bsp ? (bsp + ' ' + t3(bw) + ' 吨' + (bp > 0 ? ' × ' + money(bp) : '')) : '（删）',
            // 问1269-03：明细行吨数不折行——规格、吨数、单价分三段各占一行（from／to 整串仍留给确认弹窗文本）
            fp: asp ? [asp, t3(aw) + ' 吨'].concat(ap > 0 ? ['× ' + money(ap)] : []) : null,
            tp: bsp ? [bsp, t3(bw) + ' 吨'].concat(bp > 0 ? ['× ' + money(bp)] : []) : null
          });
        }
      }
      // 已开销售结算单的，改数会把结算和销项发票一并复位——这条副作用发起人也得看见
      const sigOf = function (arr) {
        return (arr || []).map(function (x) {
          return Number(x.salePrice || 0) + '@' + Number(x.weight || 0).toFixed(3);
        }).join(',');
      };
      if (o.saleSettleStatus === 'settled' && sigOf(o.items) !== sigOf(items)) {
        diffs.push({ label: '销售结算',
          from: '已开单' + (o.saleSettleNo ? '（' + o.saleSettleNo + '）' : ''),
          to: '批准后复位为未结算，须重新开单' });
      }
    }

    if (this.data.sealedOnly) {
      // 封账未解封：只交不动账的字段。明细和客户名/日期在页面上本来就不给改，这里再兜一次
      delete fields.party; delete fields.date; changedItems = null;
      for (let k = diffs.length - 1; k >= 0; k--) {
        if (['往来单位', '业务日期', '货物明细', '销售结算'].indexOf(diffs[k].label) >= 0 || /^第 \d+ 行$/.test(diffs[k].label)) diffs.splice(k, 1);
      }
    }
    if (!Object.keys(fields).length && !changedItems) {
      if (!this._quiet) wx.showToast({ title: '还未检测到任何修改', icon: 'none' });
      return null;
    }
    return { changes: { fields: fields, items: changedItems }, diffs: diffs };
  },

  // 2026-09-25 审核 5i 4-1c：业务经理补不了——写原因，回库管（服务端 cannotFixSales 只认这张单的业务经理 / 休假代办人）
  cannotFix() {
    if (this._cfBusy || !this.data.id) return;
    this._cfBusy = true;
    modal({ title: '补不了', editable: true, placeholderText: '原因', confirmText: '交给库管',
      fail: () => { this._cfBusy = false; },
      success: m => {
        const why = String((m && m.content) || '').trim();
        if (!m.confirm || why.length < 2) { this._cfBusy = false; return; }
        this._cfBusy = true;
        submitFlow('cannotFixSales', { id: this.data.id, reason: why }).then(() => { this._cfBusy = false; wx.navigateBack({ fail: () => require('../../utils/go.js').backToParent('order', { parent: '/pages/list/index' }) }); }   /* 2026-09-27 T7：栈深 1 回不去不再没反应 */, err => { this._cfBusy = false; alert('没能交回库管', err); });
      } });
  },
  submit() {
    const d = this.data;
    if (d.saving || this._busy || !d.ready || d.error || d.okDone) return;
    const reason = d.reason.trim();
    if (reason.length < 2) { wx.showToast({ title: '请填写申请原因', icon: 'none' }); return; }

    let payload = { orderId: d.id, type: d.type, reason: reason };
    let preview = '';

    if (d.type === 'edit') {
      const built = this.buildChanges();
      if (!built) return;
      payload.changes = built.changes;
      payload.diffs = built.diffs;
      preview = built.diffs.map(x => x.label + '：' + x.from + ' → ' + x.to).join('\n');
    } else if (d.type === 'unsettle') {
      preview = '撤销后这张单的结算金额清空，回到「按当日指导价暂估」，可重新结算。发票核销也一并撤掉。';
    } else if (d.type === 'unseal') {
      preview = '领导批准后就能改吨数和价格';
    } else {
      preview = '作废后这张单不计入库存与资金，记录保留并划掉。';
    }

    // 锁在弹框前同步置位，防双击排队两个确认框、发两条申请。
    // 走查 L38：锁用实例字段，按钮转圈等用户点了确认再开
    this._busy = true;
    modal({
      title: '提交' + (d.typeText || '申请').replace('申请', '') + '申请',
      content: preview + '\n\n原因：' + reason + '\n\n提交后等领导审批，批准即生效。',
      confirmText: '提交申请',
      cancelText: '再看看',
      fail: () => { this._busy = false; },
      success: m => {
        if (!m.confirm) { this._busy = false; return; }
        this.setData({ saving: true, unk: false });
        wx.showLoading({ title: '提交中', mask: true });
        submitFlow('applyRequest', payload)
          .then(() => {
            wx.hideLoading();
            this._busy = false;
            this.setData({ saving: false });
            this.okSign(require('../../utils/stview.js').doneLine('已提交审批', this.data.code || '', 'request', { status: 'pending' }));   // 2026-09-24 F11 话术（设计复核 202，审核定）④
            // 2026-09-20：原来是 setTimeout 1250ms 自动 navigateBack（「等对勾演完再退」）。
            // 原意是好的，但**解法是「让他点」，不是「替他掐表」**——掐表永远会撞上
            // 他正在看、正在划、手机卡了这三种情况，而那正是用户说的「莫名奇妙就弹出一个页面」。
            // 改成原地出结果、他点「完成」才退（§0.5：setTimeout + 跳页一律禁止，preflight 第二十二条有闸）。
            this.setData({ okDone: true });
            if (this._dkey) draft.clear(this._dkey); if (this._dt) { clearTimeout(this._dt); this._dt = null; } DB.saved(this);   // 2026-09-24 第 1-2 批 F4：交上了，草稿没用了
          })
          .catch(err => {
            wx.hideLoading();
            this._busy = false;
            this.setData({ saving: false, unk: !!(err && err.unknown) });
            alert('提交失败', err, { form: true });
          });
      }
    });
  }
});
