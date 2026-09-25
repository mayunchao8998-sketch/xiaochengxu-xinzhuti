// 客户存货（Codex 09-22 新增；2026-09-23 待办 0.7 起为二级页）。C 方案十五节六项：
//   用途：客户看自己寄存在库的货、申请入库/出库、看办到哪；领导/库管/运维在这页办审批、导通知单、确认入账
//   进入来源：客户——现货页「我的存货」卡（navigateTo）；库管/领导/运维——「我的」业务工具、订阅消息
//   返回路径：原生返回箭头回来源页（navigateTo 保留来源滚动位置）；本页不带页签条
//   当前角色：guest / keeper / boss / admin（服务端 actCustStockList 同一份）
//   当前状态：读服务端 st（state12：待审批 / 待库管导出 / 待现场核实 / 待库管确认 / 已完成 / 已驳回 / 已取消 / 异常），见 utils/stview.js
//   下一节点：读服务端 st.next（state12 现算；2026-09-24 C9 起客户不再下发旧字段 nextNode / currentRole）
const { call, alert, modal, submit, newReqId } = require('../../utils/api.js');
const { submitFlow } = require('../../utils/submitFlow.js');   // 2026-09-24 C2 F11：写动作走三态（提交编号、连点、结果未明、提交时）
const { getRole } = require('../../utils/role.js');
const CUSTN = require('../../utils/custname.js');   // 2026-09-23 待办 1.8

// 2026-09-24 C6（清单 A3，审核：最急的 4 处之②）：原来自写 STATUS——说法和 state12 不一样，表里还没有 canceled / exception，
// 撤单、异常的单直接显示英文。改读服务端 st（custStockList 已下发），「等谁」和详情页同一个拼法
const STV = require('../../utils/stview.js');
const draft = require('../../utils/draft.js');   // 2026-09-24 第 1-2 批 F4：客户存货申请接草稿（切出去再回来，填过的别丢）
const DB = require('../../utils/draftbar.js');

Page({
  data: {
    role: '', loading: true, jobs: [], doneFrom: -1, balance: [],
    busyId: '', busyText: '',   // 2026-09-24 C5：批准 / 导出 / 确认点下去当场置灰，结果回来再恢复（连点只发一次）
    direction: 'in', truck: '', driver: '', driverPhone: '', rows: [{ spec: '', pieces: '', weight: '' }], saving: false,
    redoOf: '', redoCode: '',   // 2026-09-23 返修 Q1：改了重提的是哪一张
    truckHint: null,   // 2026-09-23 待办 5.3：输车号带出
    draftBar: '', undoBar: false,   // 2026-09-24 第 1-2 批 F4
    cars: [],   // 2026-09-24 第 6 批 D2：「再加一辆车」——第 2 辆起（第 1 辆就是上面那组车号、司机、电话、规格）
    summary: null, summaryShow: false,   // 2026-09-24 第 7 批 F3：点「提交」先出核对摘要，「确认提交」才生成操作 ID、才调接口
    sum: null, ledOpen: false, ledger: [],   // 2026-09-24 第 7 批 D7：三格汇总、台账流水
    counts: null, cell: '',   // 2026-09-24 第 7 批 D4：库管七格、点哪格只看哪格
    d1Open: false, d1Mode: 'sugg', d1Sugg: [], d1Opts: [], d1Why: '', d1Other: ''   // 2026-09-24 第 6 批 D1：出库确认半屏
  },
  onLoad(q) {
    this.setData({ role: getRole() });
    // 2026-09-23 返修 W4：客户从「我的存货」进来，页标题也叫「我的存货」；领导 / 库管进来仍是「客户存货」
    if (getRole() === 'guest') wx.setNavigationBarTitle({ title: '我的存货' });
    require('../../utils/todolocate.js').locateFromQuery('custstock', q);   // 2026-09-23 待办 2.3：服务通知 ?locate=业务编号
    this._redoId = (q && q.redo) || '';   // 2026-09-23 第五类：详情页「改了重提」带过来，取到列表后填回表单
    // 2026-09-24 第 1-2 批 F4：只客户提申请的那张表存草稿；「改了重提」带进来的那次不恢复草稿（这一次的意图压上一次的）
    DB.attach(this, 'custstock', this._draftKeys, {});
    if (getRole() === 'guest' && !this._redoId) draft.ready(() => { const d = draft.load('custstock'); if (d) DB.show(this, d); });
  },
  _draftKeys: ['direction', 'truck', 'driver', 'driverPhone', 'rows', 'cars'],
  saveDraft() {
    if (getRole() !== 'guest' || this.data.redoOf) return;   // 改了重提那张是从被驳回的单填回来的，不是手填草稿
    const d = draft.pick(this.data, this._draftKeys);
    const typed = !!d.truck || (d.rows || []).some(x => x && (String(x.spec || '').trim() || Number(x.weight) > 0));
    if (!typed) return;
    draft.save('custstock', d);
    DB.saved(this);
  },
  _draftEdit() {   // 草稿那几项一变 → 停 1 秒自动存
    // 2026-09-24 返修 8（审核 5a-8）：不存草稿的那几支（改了重提、非客户）不开原生返回提醒、不标「有改动」——提醒了却没存，是空话
    if (getRole() !== 'guest' || this.data.redoOf) return;
    if (this._dt) clearTimeout(this._dt);
    this._dt = setTimeout(this.saveDraft.bind(this), 1000);
    DB.edit(this);
  },
  draftClear() { DB.clear(this); },
  undoClear() { DB.undo(this); },
  canLeave(done) { return DB.canLeave(this, done); },
  onHide() { this.saveDraft(); },
  onUnload() { this.saveDraft(); },
  onShow() { this._loc = require('../../utils/todolocate.js').takeLocate('custstock') || this._loc; this.load(); },
  onPullDownRefresh() { this.load(() => wx.stopPullDownRefresh()); },
  load(done) {
    if (!this._silent) this.setData({ loading: true });
    call('custStockList').then(d => {
      const jobs = ((d && d.jobs) || []).map(j => Object.assign({}, j, {
        statusText: STV.label(j.st),
        coLabel: CUSTN.whoLabel('', 'guest', j.company),   // 2026-09-23 待办 1.8：只显示公司名，不带客户姓名
        // 2026-09-23 待办 5.1：提交后看得到「等谁」（统一状态，客户只写岗位）
        waitText: STV.wait(j.st),
        nextText: j.st && !j.st.done && j.st.next ? j.st.next : '',   // 2026-09-24 C9：下一步读 st（客户不再下发 nextNode）
        canRedo: !!(j.st && j.st.code === 'rejected' && j.st.role === 'guest'),   // C9：还等客户动手的驳回单，按 st 认（不再读 currentRole）
        canReview: (j.acts || []).indexOf('reviewCustStock') >= 0, canExport: (j.acts || []).indexOf('exportCustStock') >= 0, canConfirm: (j.acts || []).indexOf('confirmCustStock') >= 0,   // 2026-09-23 待办 3.4：按钮取自服务端给的 acts（权限状态表），页面不自己判谁能点
        dirText: j.direction === 'in' ? '入库' : '出库',
        totalWeight: (j.actualRows && j.actualRows.length ? j.actualRows : j.rows || []).reduce((s, x) => s + Number(x.weight || 0), 0).toFixed(3)
      }));
      // 2026-09-23 审核定（用户原话「立马刷新」）：库管 / 领导一侧，还要自己动手的排前面，办完的当场落到「已处理」下面
      let doneFrom = -1;
      if (this.data.role !== 'guest') {
        const mineTodo = j => j.canReview || j.canExport || j.canConfirm;
        const todo = jobs.filter(mineTodo), rest = jobs.filter(j => !mineTodo(j));
        jobs.length = 0; Array.prototype.push.apply(jobs, todo.concat(rest));
        doneFrom = rest.length ? todo.length : -1;
      }
      // 2026-09-24 第 7 批 D7：每规格账面 / 可用（可用 < 账面琥珀）、N 个批次；老服务端没给账面的按可用显示
      const bal = Object.keys((d && d.balance) || {}).map(k => { const x = d.balance[k] || {}; const book = x.book !== undefined ? Number(x.book) : Number(x.weight || 0);
        return { spec: k, weight: Number(x.weight || 0).toFixed(3), pieces: x.pieces || 0, book: book.toFixed(3), lock: x.lock === true, batches: Number(x.batches || 0) }; })
        .filter(x => Number(x.weight) > 0 || Number(x.book) > 0);
      const cellTxt = c => c && c.cars ? Number(c.weight || 0).toFixed(3) + ' 吨 · ' + c.cars + ' 车' : '没有';
      const sum = d && d.sum ? { inbound: cellTxt(d.sum.inbound), toExport: cellTxt(d.sum.toExport), inTransit: cellTxt(d.sum.inTransit) } : null;
      const last = jobs[0] || {};
      this._focus(jobs);
      if (this._redoId) { const i = jobs.findIndex(j => j._id === this._redoId); this._redoId = ''; if (i >= 0 && jobs[i].status === 'rejected') setTimeout(() => this.redo({ currentTarget: { dataset: { i: i } } }), 0); }
      this._allJobs = jobs.slice();
      this.setData({ loading: false, jobs: this._cellJobs(jobs, this.data.cell), doneFrom: this.data.cell ? -1 : doneFrom, balance: bal, sum: sum, counts: (d && d.counts) || null,
        truck: this.data.truck || last.truck || '', driver: this.data.driver || last.driver || '', driverPhone: this.data.driverPhone || last.driverPhone || '' });
      done && done();
    }).catch(err => { this.setData({ loading: false }); alert('客户存货没加载出来', err); done && done(); });
  },
  // 2026-09-23 待办 2.3：定位到通知里那一张——滚过去、柔光高亮；已经不在列表里就说一声
  _focus(jobs) {
    const loc = this._loc; if (!loc) return; this._loc = null;
    if (!(jobs || []).some(j => j.code === loc.codes[0])) { wx.showToast({ title: '这一笔已处理或不在列表里', icon: 'none' }); return; }
    this.setData({ focusCode: loc.codes[0] });
    wx.nextTick(() => wx.pageScrollTo({ selector: '.todofocus-wrap', duration: 300 }));
  },
  // 2026-09-24 第 7 批 D4：库管七格——点哪格只看哪格（再点一次回全部）；办完当场挪格（_moved 后静默重取，计数跟着变）
  _cellJobs(jobs, cell) {
    if (!cell) return jobs;
    const C7 = { inExport: ['in', 'keeper_export'], inWenxi: ['in', 'wenxi_pending'], inConfirm: ['in', 'keeper_confirm'], outExport: ['out', 'keeper_export'], outWenxi: ['out', 'wenxi_pending'], outConfirm: ['out', 'keeper_confirm'] };
    return jobs.filter(j => cell === 'exception' ? j.status === 'exception' : (C7[cell] && j.direction === C7[cell][0] && j.status === C7[cell][1]));
  },
  pickCell(e) {
    const c = e.currentTarget.dataset.c === this.data.cell ? '' : e.currentTarget.dataset.c;
    this.setData({ cell: c, jobs: this._cellJobs(this._allJobs || [], c), doneFrom: -1 });
  },
  // 2026-09-24 第 7 批 D7：台账流水（本公司，按规格筛；不出批次号）
  openLedger(e) {
    const spec = (e && e.currentTarget && e.currentTarget.dataset.spec) || '';
    if (this.data.ledOpen && this._ledSpec === spec) { this.setData({ ledOpen: false }); return; }
    this._ledSpec = spec;
    call('custStockLedger', spec ? { spec: spec } : {}).then(list => this.setData({ ledOpen: true, ledSpec: spec,
      ledger: (list || []).slice(0, 100).map(x => ({ date: x.date, dir: x.dir, spec: x.spec, slot: x.slot, w: (x.weight > 0 ? '+' : '') + Number(x.weight || 0).toFixed(3), truck: x.truck, code: x.code, neg: !!x.neg })) }))
      .catch(err => alert('台账流水没加载出来', err));
  },
  // 2026-09-24 第 6 批 D2：再加一辆车（每辆车自己的车号、司机、电话、规格件数吨数）
  addCar() { this.setData({ cars: (this.data.cars || []).concat([{ truck: '', driver: '', driverPhone: '', rows: [{ spec: '', pieces: '', weight: '' }] }]) }); this._draftEdit(); },
  delCar(e) { const cs = (this.data.cars || []).slice(); cs.splice(Number(e.currentTarget.dataset.c), 1); this.setData({ cars: cs }); this._draftEdit(); },
  carInput(e) { const d = e.currentTarget.dataset; if (!(this.data.cars || [])[d.c]) return; this.setData({ ['cars[' + d.c + '].' + d.f]: e.detail.value }); this._draftEdit(); },
  carRowInput(e) { const d = e.currentTarget.dataset; if (!((this.data.cars || [])[d.c] || { rows: [] }).rows[d.i]) return; this.setData({ ['cars[' + d.c + '].rows[' + d.i + '].' + d.f]: e.detail.value }); this._draftEdit(); },
  carAddRow(e) { const c = Number(e.currentTarget.dataset.c); const car = (this.data.cars || [])[c]; if (!car) return; this.setData({ ['cars[' + c + '].rows']: car.rows.concat([{ spec: '', pieces: '', weight: '' }]) }); },
  carDelRow(e) { const d = e.currentTarget.dataset; const car = (this.data.cars || [])[d.c]; if (!car || car.rows.length <= 1) return; const rs = car.rows.slice(); rs.splice(Number(d.i), 1); this.setData({ ['cars[' + d.c + '].rows']: rs }); },
  pickDir(e) { this.setData({ direction: e.currentTarget.dataset.d }); },
  input(e) {
    this.setData({ [e.currentTarget.dataset.f]: e.detail.value });
    // 2026-09-23 待办 5.3：车牌输完整之后给「这辆车上次」的建议（不自动填；与「按我上次」自动沿用并存，点「带入」才以这辆车为准）
    if (e.currentTarget.dataset.f === 'truck') require('../../utils/truckhint.js').fetch('cs', e.detail.value, h => this.setData({ truckHint: h }));
  },
  useTruckHint() {
    // 2026-09-23 返修 B2 追加（用户真机：候选一个都点不上）：改 touchstart 选中——早于输入框失焦和页面回弹，选完主动收键盘
    if (wx.hideKeyboard) wx.hideKeyboard();
    const h = this.data.truckHint;
    if (!h) return;
    this.setData(Object.assign({ truckHint: null }, h.driver ? { driver: h.driver } : {}, h.phone ? { driverPhone: h.phone } : {}));
  },
  rowInput(e) {
    const rows = this.data.rows.slice(), i = Number(e.currentTarget.dataset.i), f = e.currentTarget.dataset.f;
    rows[i] = Object.assign({}, rows[i], { [f]: e.detail.value }); this.setData({ rows: rows });
  },
  addRow() { this.setData({ rows: this.data.rows.concat([{ spec: '', pieces: '', weight: '' }]) }); },
  delRow(e) {
    const rows = this.data.rows.slice(); if (rows.length <= 1) return;
    rows.splice(Number(e.currentTarget.dataset.i), 1); this.setData({ rows: rows });
  },
  // 2026-09-24 第 7 批 F3（规格-F3F4、预览 F3 客户核对）：点「提交」先出核对摘要——方向、货主全称、每车小卡（车牌、司机、电话打码、规格件数吨数、合计；
  // 同规格合一行「N 行合并」；本公司没用过的车「新车」、这辆车上次不是这个司机「换了司机」）；「返回修改」内容都在；「确认提交」才生成操作 ID、只调一次
  _carsOf() {
    const clean = rs => (rs || []).map(x => ({ spec: String(x.spec || '').trim(), pieces: Number(x.pieces || 0), weight: Number(x.weight || 0) }));
    return [{ truck: this.data.truck, driver: this.data.driver, driverPhone: this.data.driverPhone, rows: clean(this.data.rows) }]
      .concat((this.data.cars || []).map(c => ({ truck: c.truck, driver: c.driver, driverPhone: c.driverPhone, rows: clean(c.rows) })));
  },
  submit() {
    if (this.data.saving || this.data.summaryShow) return;
    const cars = this._carsOf();
    if (cars.some(c => !c.truck || c.rows.some(x => !x.spec || !(x.weight > 0)))) { wx.showToast({ title: '请填车号、每行规格和吨数', icon: 'none' }); return; }
    const me = require('../../utils/user.js').peekMe() || {};
    const PII = require('../../utils/pii.js');
    Promise.all(cars.map(c => call('qTruckHint', { truck: String(c.truck || '').replace(/[\s·.．\-]/g, '').toUpperCase() }).catch(() => undefined))).then(hs => {
      let tw = 0;
      const trucks = cars.map((c, i) => {
        const h = hs[i], by = {};
        c.rows.forEach(x => { const b = by[x.spec] || (by[x.spec] = { spec: x.spec, pieces: 0, weight: 0, n: 0 }); b.pieces += x.pieces; b.weight += x.weight; b.n++; });
        const rows = Object.keys(by).map(k => ({ spec: k, pieces: by[k].pieces, weight: by[k].weight.toFixed(3), merged: by[k].n > 1 ? by[k].n + ' 行合并' : '' }));
        const w = c.rows.reduce((a, x) => a + x.weight, 0); tw += w;
        const tags = [];
        if (h !== undefined && (!h || h.used === false)) tags.push('新车');
        else if (h && h.driver && c.driver && h.driver !== c.driver) tags.push('换了司机');
        return { truck: c.truck, driver: c.driver, phone: PII.maskPhone(c.driverPhone || ''), tags: tags, rows: rows, total: w.toFixed(3) };
      });
      this.setData({ summaryShow: true, summary: { direction: this.data.direction === 'in' ? '入库' : '出库', owner: String(me.company || ''), trucks: trucks, total: tw.toFixed(3), cars: trucks.length } });
    });
  },
  backToEdit() { if (!this.data.saving) this.setData({ summaryShow: false }); },
  confirmSummary() {
    if (this.data.saving || !this.data.summaryShow) return;
    this._doSubmit();
  },
  _doSubmit() {
    if (this.data.saving) return;
    const cars = this._carsOf();
    const rows = cars[0].rows;
    this.setData({ saving: true });
    // 2026-09-23 F2 → 2026-09-24 F11 新口径：reqId 是用户点「提交」时生成的不可猜随机 ID（api.newReqId，wx.getRandomValues）；
    // 结果未明的同一轮再点复用同一个；内容改了、或服务端已明确回了结果（成功 / 拒绝）就换新 ID
    const body = cars.length > 1 ? { direction: this.data.direction, trucks: cars }   // D2：多车一张申请
      : { direction: this.data.direction, truck: this.data.truck, driver: this.data.driver, driverPhone: this.data.driverPhone, rows: rows, redoOf: this.data.redoOf || undefined };
    const bodyKey = JSON.stringify(body);
    if (this._reqKey !== bodyKey) { this._reqId = ''; this._reqKey = bodyKey; }
    (this._reqId ? Promise.resolve(this._reqId) : newReqId()).then(id => {
      this._reqId = id;
      return submit('submitCustStock', Object.assign({ reqId: id }, body));
    }).then(res => {
      if (res.unknown) { this.setData({ saving: false, summaryShow: false }); alert('', { unknown: true }, { form: true }); return; }   // 2026-09-24 F11 话术（设计复核 202，审核定）③
      this._reqId = ''; this._reqKey = '';
      if (!res.ok) { this.setData({ saving: false, summaryShow: false }); alert('没能提交', res.msg); return; }
      const r = res.data || {};
      DB.quiet(this, { saving: false, summaryShow: false, rows: [{ spec: '', pieces: '', weight: '' }], cars: [], redoOf: '', redoCode: '' });
      draft.clear('custstock'); if (this._dt) { clearTimeout(this._dt); this._dt = null; } DB.saved(this);   // 2026-09-24 第 1-2 批 F4：交上了，草稿没用了
      // 2026-09-24 F11 F-9：查到其实交上了——写「提交时：…」（服务端 orig，首次提交时拍下的），不拿单子现在的状态顶
      if (r.orig) modal({ title: '已提交上', content: require('../../utils/submitFlow.js').origLine(r.orig), showCancel: false });
      else wx.showToast({ title: '已提交 ' + (r.code || ''), icon: 'none' });
      this.load();
      // 2026-09-23 待办 C4（Codex §3.1）：新建成功进新单详情，返回回到「我的存货」（栈 = [我的存货, 详情]）
      if (r && r.id) require('../../utils/go.js').go('navigateTo', '/pages/detail/index?cs=' + r.id + '&from=custstock', { what: '这笔存货业务' });
    }).catch(err => { this.setData({ saving: false, summaryShow: false }); alert('没能提交', err); });
  },
  // 2026-09-23 返修 Q1：改了重提——把被驳回那张的方向、车、货填回表单，滚到顶上；提交时带 redoOf，服务端把旧的那张收掉
  redo(e) {
    const j = (this.data.jobs || [])[Number(e.currentTarget.dataset.i)];
    if (!j) return;
    const rows = (j.rows || []).map(x => ({ spec: x.spec || '', pieces: x.pieces ? String(x.pieces) : '', weight: x.weight ? String(x.weight) : '' }));
    DB.quiet(this, { direction: j.direction || 'in', truck: j.truck || '', driver: j.driver || '', driverPhone: j.driverPhone || '',
      rows: rows.length ? rows : [{ spec: '', pieces: '', weight: '' }], redoOf: j._id, redoCode: j.code || '' });   // 2026-09-24 返修 8：程序填回的，不算动手改
    DB.saved(this);
    wx.pageScrollTo({ scrollTop: 0, duration: 300 });
  },
  // 2026-09-23 待办 3.3 第五类（规格 §六之二同一个样子）：卡片最底进详情页的客户存货这一版
  openFullDoc(e) {
    const id = e.currentTarget.dataset.id;
    if (id) require('../../utils/go.js').go('navigateTo', '/pages/detail/index?cs=' + id + '&from=custstock', { what: '单据详情', hard: true });
  },
  cancelRedo() { this.setData({ redoOf: '', redoCode: '', rows: [{ spec: '', pieces: '', weight: '' }] }); },
  // 2026-09-23 审核定：办完当场移出待办，说一句；2026-09-24 口径审查（审核定 6）：写真实结果——「已批准 / 已驳回 / 已转闻喜库 / 已入账 / 已出账 · 已转到已处理」
  // 2026-09-24 C5（清单-C5C9C10C11）：办完——① 对勾动画（oksign，同审批页 T3）；② 这张卡当场挪到「已处理」段首、按钮收起（不等重取）；
  // ③ 后台静默重取对账。原来 toast 一行灰字 + 整页重取，卡先消失再出现，中间一闪
  _moved(what, id) {
    const msg = (what ? what + ' · ' : '') + '已转到已处理';
    const ok = this.selectComponent && this.selectComponent('#ok');
    if (ok) ok.play(msg); else wx.showToast({ title: msg, icon: 'none' });
    const jobs = (this.data.jobs || []).slice();
    const i = jobs.findIndex(j => j._id === id);
    if (i >= 0) {
      const j = Object.assign({}, jobs[i], { canReview: false, canExport: false, canConfirm: false, waitText: '' });
      jobs.splice(i, 1);
      const df = this.data.doneFrom >= 0 ? this.data.doneFrom - (i < this.data.doneFrom ? 1 : 0) : jobs.length;
      jobs.splice(df, 0, j);
      this.setData({ jobs: jobs, doneFrom: df });
    }
    this._silent = true; this.load(() => { this._silent = false; });
  },
  // 忙态：同一时间只办一张；点下去当场置灰、换字，结果回来（成败都一样）恢复
  _busy(id, text, p) {
    if (this.data.busyId) return Promise.resolve();
    this.setData({ busyId: id, busyText: text });
    return Promise.resolve().then(p).then(() => this.setData({ busyId: '', busyText: '' }), err => { this.setData({ busyId: '', busyText: '' }); throw err; });
  },
  review(e) {
    const id = e.currentTarget.dataset.id, pass = e.currentTarget.dataset.pass !== '0';
    const go2 = note => this._busy(id, pass ? '批准中…' : '驳回中…', () => submitFlow('reviewCustStock', { id: id, pass: pass, note: note || '' }).then(() => this._moved(pass ? '已批准' : '已驳回', id))).catch(err => alert('审批失败', err));
    if (pass) { go2(); return; }
    // 2026-09-23 返修 Q1：驳回要写原因（客户看得到，才知道改什么）；服务端同样拦空原因
    // 2026-09-23 占位字统一（§85-3）：本文件 placeholder 只写字段名，不写举例 / 样例值 / 必填选填 / 规则说明
    wx.showModal({ title: '驳回原因', editable: true, placeholderText: '驳回原因', confirmText: '驳回',
      success: m => {
        if (!m.confirm) return;
        const note = String(m.content || '').trim();
        if (note.length < 2) { wx.showToast({ title: '写一句原因再驳回', icon: 'none' }); return; }
        go2(note);
      } });
  },
  exportNotice(e) {
    const id = e.currentTarget.dataset.id;
    if (this.data.busyId) return;
    this.setData({ busyId: id, busyText: '导出中…' });
    wx.showLoading({ title: '生成通知单', mask: true });
    // 2026-09-25 审核 5f F6：生成也带所见版本；生成会加 rev，「转闻喜库」用生成回来的新版本号
    let rv = Number(((this.data.jobs || []).find(x => x._id === id) || {}).rev) || 0;
    wx.cloud.callFunction({ name: 'export', data: { type: 'custstocknotice', jobId: id, seenRev: Number(rv) || 0 } }).then(r => {
      const d = r && r.result; if (!d || !d.ok) throw new Error((d && d.msg) || '生成失败');
      rv = Number(d.rev) || 0;
      const ji = (this.data.jobs || []).findIndex(x => x._id === id);
      if (ji >= 0) this.setData({ ['jobs[' + ji + '].rev']: rv });
      return wx.cloud.downloadFile({ fileID: d.fileID }).then(f => ({ f: f, name: d.fileName }));
    }).then(x => new Promise((resolve, reject) => {
      wx.hideLoading(); wx.openDocument({ filePath: x.f.tempFilePath, fileType: 'xlsx', showMenu: true, success: resolve, fail: reject });
    })).then(() => submitFlow('exportCustStock', { id: id, seenRev: Number(rv) || 0 })).then(() => {   /* 2026-09-24 第 1-2 批 F12：回传所见版本；老单没 rev 按 0 传（undefined 会被序列化丢掉，服务端当成没带版本拒） */ this.setData({ busyId: '', busyText: '' }); this._moved('已转闻喜库', id); })
      .catch(err => { wx.hideLoading(); this.setData({ busyId: '', busyText: '' }); alert('通知单没能导出', err); });
  },
  confirm(e) {
    const id = e.currentTarget.dataset.id;
    const j = (this.data.jobs || []).filter(x => x._id === id)[0] || {};
    // 2026-09-23 F1：现场与申请不一致的，先问一句说明（选填，不拦入账——F1 返修）
    if (j.mismatch === true && !this._csNote) {
      modal({ title: '现场与申请不一致', content: '', editable: true, placeholderText: '说明', confirmText: '下一步',
        success: m => {
          if (!m.confirm) return;
          const note = String(m.content || '').trim();
          // F1 返修（审核，用户铁律 §12.y 事后只能记）：说明选填，空着也照现场数入账
          this._csNote = note || ' '; this.confirm(e);
        } });
      return;
    }
    const cNote = String(this._csNote || '').trim(); this._csNote = '';
    // 2026-09-24 口径审查 1：办完提示按方向写（入库「已入账」、出库「已出账」）
    const go2 = zone => this._busy(id, '确认中…', () => submitFlow('confirmCustStock', { id: id, zone: zone || '', note: cNote }).then(() => this._moved(j.direction === 'out' ? '已出账' : '已入账', id))).catch(err => alert('确认失败', err));
    // 2026-09-23 待办 5.4（L4）：入库确认时库管填库区（货放哪儿），落进台账；出库照旧
    if (j.direction === 'in') {
      wx.showModal({ title: '确认入账 · 放在哪个库区', editable: true, placeholderText: '库区', confirmText: '确认',
        success: m => {
          if (!m.confirm) return;
          const zone = String(m.content || '').trim();
          // 2026-09-23 5.4 返修（审核）：到货是已发生的事，不能因少填库区拦入账——库区选填，没填的显示「未填库区」、可事后「改库区」补
          go2(zone);
        } });
      return;
    }
    // 2026-09-24 第 6 批 D1（规格 §1.3 / 1.4、审核 #249）：出库确认半屏——默认带出此刻的建议批次（照建议一个字不用填）；
    // 和现场不同「改批次」（每个批次填实取吨数，原因选填）；认不出「批次不明」；确认按钮任何时候都不置灰
    this._d1Note = cNote;
    call('qCustStockDoc', { id: id }).then(d => {
      const x = (d && d.job) || {};
      const sugg = (x.batchSuggest || []).map(b => ({ spec: b.spec, batch: b.batch, slot: b.slot, w: Number(b.weight || 0).toFixed(3) }));
      const opts = [];
      Object.keys(x.batchOptions || {}).forEach(sp => (x.batchOptions[sp] || []).forEach(b => {
        const hit = sugg.find(y => y.spec === sp && y.batch === b.batch && y.slot === b.slot);
        opts.push({ spec: sp, batch: b.batch, slot: b.slot, have: Number(b.weight || 0).toFixed(3), w: hit ? hit.w : '' });
      }));
      this.setData({ d1Open: true, d1Id: id, d1Code: x.code || j.code || '', d1Sugg: sugg, d1Opts: opts, d1Mode: 'sugg', d1Why: '', d1Other: '' });
    }).catch(err => alert('没取到这张单', err));
  },
  d1Close() { if (!this.data.busyId) this.setData({ d1Open: false }); },
  d1Pick(e) { this.setData({ d1Mode: e.currentTarget.dataset.m }); },
  d1Why(e) { this.setData({ d1Why: this.data.d1Why === e.currentTarget.dataset.t ? '' : e.currentTarget.dataset.t }); },
  onD1Other(e) { this.setData({ d1Other: e.detail.value }); },
  onD1W(e) { const i = Number(e.currentTarget.dataset.i); if (!(this.data.d1Opts || [])[i]) return; this.setData({ ['d1Opts[' + i + '].w']: e.detail.value }); },
  d1Submit() {
    const d = this.data, id = d.d1Id, j = (d.jobs || []).filter(x => x._id === id)[0] || {};
    if (!id || d.busyId) return;
    const ev = { id: id, note: this._d1Note || '' };
    if (d.d1Mode === 'unknown') ev.batchUnknown = true;
    if (d.d1Mode === 'edit') {
      ev.batches = (d.d1Opts || []).filter(o => Number(o.w) > 0).map(o => ({ spec: o.spec, batch: o.batch, slot: o.slot, weight: Number(o.w) }));
      const why = d.d1Why === '其他' ? ('其他' + (String(d.d1Other || '').trim() ? '：' + String(d.d1Other).trim() : '')) : d.d1Why;
      if (why) ev.batchReason = why;
    }
    this.setData({ d1Open: false });
    this._busy(id, '确认中…', () => submitFlow('confirmCustStock', ev).then(() => this._moved('已出账', id))).catch(err => alert('确认失败', err));
  }
});
