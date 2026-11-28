// 闻喜库·提货任务：库管把提货申请单发给库房后，这里收到任务；按车上传四组照片
// （盖章提货单 / 盖章图片 / 车头 / 车尾）+ 填每规格实发件数（吨数按件重自动算，不填吨数）。
// 系统比 实发件数 vs 计划件数：一致→到业务经理；不符→转库管核实。不涉及价格、金额。
const AI = require('../../utils/ai.js');   // 只用来在后台发起车牌/凭证核对，这一页不显示任何 AI 结果（2026-09-18）
const { go } = require('../../utils/go.js');   // 跳转兜底：失败不许静默（全项目一份）
const { call, dropCache, alert, askNotice, newReqId } = require('../../utils/api.js');
const { submitFlow } = require('../../utils/submitFlow.js');   // 2026-09-24 C2 F11：写动作走三态（提交编号、连点、结果未明、提交时）
const submitReq = require('../../utils/api.js').submit;   // 2026-09-24 F11 / D19
const modal = require('../../utils/api.js').modal || (o => wx.showModal(o));   // 走查 E7：弹窗统一配色
const { specShort } = require('../../utils/specs.js');
const live = require('../../utils/live.js');
const { stampShort, groupPhone } = require('../../utils/fmt.js');
const { isPreview, setPreview, setRole } = require('../../utils/role.js');
const { peekMe } = require('../../utils/user.js');

// 问1017：出货单位圆点色（贸易 / 物贸 / 集采），只显示用
function shipDotOf(u) { u = String(u || ''); return u.indexOf('集采') >= 0 ? 'wt-dot-jc' : (u.indexOf('贸易分公司') >= 0 ? 'wt-dot-ty' : 'wt-dot-wm'); }
var CHAIN_KEYS_WX = ['接收', '上传', '确认', '完成'];
function buildChainWx(t) {
  var allUp = t.truckCount > 0 && t.doneCount >= t.truckCount;
  var confirmed = !!t.locked || t.wxStatus === 'done';
  var phase = 1;
  if (confirmed) phase = 4;
  else if (allUp) phase = 2;
  else phase = 1;
  var steps = CHAIN_KEYS_WX.map(function (k, i) {
    return { k: k, s: i < phase ? 'done' : (i === phase ? 'now' : '') };
  });
  return { steps: steps, action: '' };
}

const GROUPS = [
  { key: 'bill',  label: '盖章提货单' },
  { key: 'stamp', label: '盖章出库单' },
  { key: 'head',  label: '车头照片' },
  { key: 'tail',  label: '车尾照片' }
];

// 走查 T14：日期统一走 fmt.stampShort（北京时间 MM-DD HH:MM）
function fmtTime(t) { return stampShort(t); }

Page({
  data: {
    gx: 0, gy: 0,
    loading: true, error: '',
    tab: 'pending',            // pending 待上传 / done 已完成 / stock 库存（09-09）
    stock: [], stockLoading: false, stockErr: false,
    pending: [], done: [],
    newCount: 0,          // 待上传里「新到·一辆都没传」的任务数，页顶通知条用
    list: [],
    groups: GROUPS,
    // 正在上传的那辆车：{ oid, code, truck, rows:[实发件数行], files:{ bill,stamp,head,tail } }
    cur: null, busy: false
  },

  onLoad(q) {
    // 2026-09-24 第 8 批 D16（闻喜库冻结页的已批例外：只多认一个参数）：扫通知单二维码进来带 scene——列表取回后问一次服务端定位，
    // 切到那一段、滚到这一车、柔光一次；下拉、切走切回不再滚。无权 / 失效只说一句，列表照常
    this._scene = q && q.scene ? decodeURIComponent(String(q.scene)) : '';
    this.setData({ previewing: isPreview() && ((peekMe() || {}).role || 'admin') === 'admin' }); this.load(() => this._locate()); },
  _locate() {
    const sc = this._scene; this._scene = '';
    if (!sc) return;
    call('qWenxiLocate', { scene: sc }).then(r => {
      const tab = r && r.seg === 'done' ? 'done' : 'pending';
      this.setData({ tab: tab, list: tab === 'done' ? this.data.done : this.data.pending, hl: String((r && r.taskId) || '') });
      wx.nextTick(() => wx.pageScrollTo({ selector: '.todofocus-wrap', duration: 300 }));
    }).catch(err => wx.showToast({ title: String((err && err.message) || err || '无权限或不存在').slice(0, 20), icon: 'none' }));
  },
  onShow() {
    var tb = this.selectComponent('#tabbar'); if (tb && tb.refresh) tb.refresh();
    if (this._loaded) this.load(null, true);
    live.stop(this._live);
    this._live = live.start(() => this.load(null, true));
  },
  onHide() { this._tabHide(false); live.stop(this._live); this._live = null; },   // 走查 P1：离开页面别把页签条留在隐藏态
  onUnload() { live.stop(this._live); this._live = null; },
  onPullDownRefresh() { dropCache(); this.load(() => wx.stopPullDownRefresh()); },

  // silent=true：列表已在屏上时静默重取，不再盖一层载入动画（09-09 第 5 条：上传成功后全屏动画 + 提示叠着像卡死）
  load(cb, silent) {
    this.setData(silent && this._loaded ? { error: '' } : { loading: true, error: '' });
    call('qWenxiTasks')
      .then(list => {
        this._loaded = true;
        // Codex 09-22 透传 taskLabel / sourceType（客户存货任务标识）。2026-09-23 审核认可：闻喜库冻结的例外，仅加标识不改操作
        const shaped = (list || []).map(t => ({
          _id: t._id, code: t.code, party: t.party, taskLabel: t.taskLabel || '', sourceType: t.sourceType || '',
          projectName: t.projectName, projectAddress: t.projectAddress,
          shipUnit: String(t.shipUnit || ''), shipDot: shipDotOf(t.shipUnit),   // 问1017：出货单位一行，只显示
          date: t.date, exportText: fmtTime(t.exportTime),
          wxStatus: t.wxStatus, locked: !!t.locked,
          stopped: !!t.stopped, lockText: String(t.lockText || ''),   // 2026-09-24 第 5 批 F6 2-12（闻喜库冻结的已批例外：锁定行只文字）：本车已停用，等库管新通知单
          trucks: (t.trucks || []).map(tr => ({
            truck: tr.truck, done: tr.done, mismatch: !!tr.mismatch, by: tr.by, atText: fmtTime(tr.at),
            rows: (tr.rows || []).map(r => ({
              spec: r.spec,                 // 真规格，上传实发件数时按它对回
              disp: specShort(r.spec), grade: r.grade, cat: r.cat || '',   // 2026-09-24 待办 D23：品类，判盘螺先认它
              pieces: r.pieces, wText: Number(r.weight || 0).toFixed(3),
              driver: r.driver, driverPhone: r.driverPhone
            })),
            pieces: (tr.rows || []).reduce((s, r) => s + Number(r.pieces || 0), 0),
            wText: (tr.rows || []).reduce((s, r) => s + Number(r.weight || 0), 0).toFixed(3),
            driver: ((tr.rows || [])[0] || {}).driver || '',
            driverPhone: ((tr.rows || [])[0] || {}).driverPhone || '',
            phoneText: groupPhone(((tr.rows || [])[0] || {}).driverPhone),   // 走查 P5：显示分组，拨号仍用原号
            bill: tr.bill || [], stamp: tr.stamp || [], head: tr.head || [], tail: tr.tail || [],
            // 规格②：这辆车的重传申请走到哪一步了（待处理 / 库管不同意 / 已同意要重拍哪组）
            retake: tr.retake || null
          })),
          doneCount: (t.trucks || []).filter(x => x.done).length,
          truckCount: (t.trucks || []).length,
          // 新到通知：一辆都还没传的任务算「新任务·待接收」，一传就转成进度卡
          isNew: (t.trucks || []).filter(x => x.done).length === 0
        })).map(x => {
          var ch = buildChainWx(x);
          x.chain = ch.steps; x.action = ch.action;
          return x;
        });
        // 2026-09-23 D17 / I9（用户直接下令，冻结页例外，只改这一处分段判定）：全部车传齐（kconfirm / 老数据 recheck）就归「已完成」，
        // 不再等库管确认；只有库管同意了某车重拍才回「待上传」。已完成段照旧能补传、更换、申请重传。判据在 utils/wxdone.js（底栏角标同一份）
        const isDone = require('../../utils/wxdone.js').isDone;
        const pending = shaped.filter(t => !isDone(t));
        const done = shaped.filter(isDone);
        this.setData({ loading: false, pending: pending, done: done,
                       newCount: pending.filter(x => x.isNew).length,
                       list: this.data.tab === 'done' ? done : pending });
        cb && cb();
      })
      .catch(err => {
        this.setData({ loading: false, error: String((err && err.message) || err) });
        cb && cb();
      });
  },

  retry() { this.load(); },
  // 走查 R4：运维预览成闻喜库时，给一条退回自己视角的出口
  exitPreview() {
    setPreview(false);
    setRole('admin');
    go('reLaunch', '/pages/mine/index', { what: '我的', hard: true });
  },
  noop() {},   // 走查 V3：弹层挡住背后页面滚动

  switchTab(e) {
    const tab = e.currentTarget.dataset.t;
    this.setData({ tab: tab, list: tab === 'done' ? this.data.done : (tab === 'stock' ? [] : this.data.pending) });
    if (tab === 'stock') this.loadStock();
  },
  // 库存（09-09 马超加）：装车时看每个规格还剩多少。只读、无价格；跟库管看的物理结存是同一份数。
  loadStock() {
    this.setData({ stockLoading: true, stockErr: false });
    call('qWenxiStock').then(list => {
      this.setData({ stockLoading: false, stockErr: false, stock: (list || []).map(x => ({
        spec: x.spec, w: Number(x.weight || 0).toFixed(3), p: x.pieces || 0, neg: Number(x.weight || 0) < 0
      })) });
    }).catch(err => { this.setData({ stockLoading: false, stockErr: true }); alert('读取库存失败', err); });   // 走查 V8：失败绝不显示成「没有货」
  },

  // 点某辆车的「上传凭证」：展开 实发件数 + 四组上传位
  // 规格②：锁定的车要重传，先申请，库管撤销确认后才解锁。原因必填——
  // 库管要照着这句话判断该不该解锁，也要知道重拍哪一张。
  applyRetake(e) {
    const { oid, truck } = e.currentTarget.dataset;
    if (!oid || !truck) return;
    modal({
      title: '申请重传',
      content: '库管已确认这车的凭证。申请后由库管撤销确认，才能重新上传。',
      editable: true,
      placeholderText: '哪张照片要重拍，为什么',
      confirmText: '提交申请',
      success: m => {
        if (!m.confirm) return;
        const reason = String((m.content === undefined ? '' : m.content) || '').trim();
        if (reason.length < 2) { wx.showToast({ title: '请写原因', icon: 'none' }); return; }
        wx.showLoading({ title: '提交中', mask: true });
        askNotice().then(() => submitFlow('applyRetake', { id: oid, truck: truck, reason: reason }))
          .then(() => { wx.hideLoading(); dropCache('qWenxiTasks'); this.load(); wx.showToast({ title: '已提交，等库管处理', icon: 'none' }); })
          .catch(err => { wx.hideLoading(); alert('没能提交', err); });
      }
    });
  },
  cancelRetake(e) {
    const { oid, truck } = e.currentTarget.dataset;
    if (!oid || !truck) return;
    modal({
      title: '撤回申请',
      content: '撤回后这车凭证还是锁定的，之后可以再申请。',
      confirmText: '撤回',
      success: m => {
        if (!m.confirm) return;
        wx.showLoading({ title: '撤回中', mask: true });
        submitFlow('cancelRetake', { id: oid, truck: truck })
          .then(() => { wx.hideLoading(); dropCache('qWenxiTasks'); this.load(); })
          .catch(err => { wx.hideLoading(); alert('没能撤回', err); });
      }
    });
  },

  openTruck(e) {
    const { oid, truck } = e.currentTarget.dataset;
    const t = this.data.list.filter(x => x._id === oid)[0];
    if (!t || t.stopped) return;   // 2026-09-24 第 5 批 F6：停用的车上传弹层打不开（服务端不拒，真传进来按旧版提交留存）
    const tr = (t.trucks || []).filter(x => x.truck === truck)[0];
    if (!tr) return;
    // 实发件数逐规格填。件重 = 计划吨 ÷ 计划件，用来把实发件数换算成实发吨数（只作展示，最终以服务端算的为准）
    // 2026-09-24 待办 D23 · 用户原话（闻喜库冻结的例外，只动这一处）：「盘螺 6 闻喜库核对时，要用吨，不是件。盘螺是过磅」——
    // 按品类判：盘螺一律填过磅吨数（计划里填了件数也不要件数），实发吨数 = 过磅吨数；高线照旧（计划没件数按吨，不用填）
    const rows = (tr.rows || []).map(r => {
      const planPieces = Number(r.pieces || 0);
      const planW = Number(r.wText || 0);
      const perPiece = planPieces > 0 ? planW / planPieces : 0;
      const coil = r.cat ? r.cat === '盘螺' : String(r.spec || '').indexOf('盘螺') >= 0;   // 2026-09-24 待办 D23：先认 cat，没有再看规格文字
      // 计划没有件数（高线按吨走）：不用填，吨数按计划
      const byTon = !coil && !(planPieces > 0);
      return {
        spec: r.spec, disp: r.disp, grade: r.grade,
        planPieces: planPieces, planW: planW.toFixed(3), perPiece: perPiece,
        actText: byTon ? '0' : '', actW: byTon ? planW.toFixed(3) : '', diff: false, byTon: byTon, coil: coil
      };
    });
    this.setData({ cur: {
      oid: oid, code: t.code, party: t.party, truck: truck,
      isCs: String(oid || '').indexOf('cs_') === 0, note: '',   // 2026-09-24 第 1-2 批 D10：客户存货任务多一栏「异常说明」
      // 2026-09-23 审核认可：闻喜库冻结的例外，仅加标识不改操作（透传任务标识）
      taskLabel: t.taskLabel || '', sourceType: t.sourceType || '',
      shipUnit: String(t.shipUnit || ''), shipDot: shipDotOf(t.shipUnit),
      // 规格②：库管同意重传时，弹层副标题只说补哪一组——卡上和弹层不能一个说"只补一组"、
      // 一个说"四组缺一不可"
      retakeNote: (tr.retake && tr.retake.status === 'agreed' && tr.retake.note) ? tr.retake.note : '',
      rows: rows,
      files: { bill: tr.bill.slice(), stamp: tr.stamp.slice(), head: tr.head.slice(), tail: tr.tail.slice() }
    // 客户存货入库这一种只把四组的名字换成入库单 / 入库通知单，组数和拍法不变。2026-09-23 审核认可：闻喜库冻结的例外，仅加标识不改操作
    }, groups: t.taskLabel === '客户存货入库'
      ? [{ key: 'bill', label: '入库单' }, { key: 'stamp', label: '入库通知单' }, { key: 'head', label: '车头照片' }, { key: 'tail', label: '车尾照片' }]
      : GROUPS });
    // 走查 H31：记下打开时有几张，好判断这次新选了没有
    this._files0 = ['bill', 'stamp', 'head', 'tail'].reduce((n, k) => n + (tr[k] || []).length, 0);
    this._tabHide(true);
  },
  // 走查 H31：手一碰遮罩就关、已选的照片全丢。新选过照片就先问一句。
  closeTruck() {
    const f = (this.data.cur && this.data.cur.files) || null;
    const now = f ? ['bill', 'stamp', 'head', 'tail'].reduce((n, k) => n + (f[k] || []).length, 0) : 0;
    if (f && now > (this._files0 || 0)) {
      modal({ title: '放弃这次上传？', content: '这次新选的 ' + (now - (this._files0 || 0)) + ' 张照片还没提交，关掉就没了。',
        confirmText: '放弃', danger: true,
        success: m => { if (m.confirm) { this.setData({ cur: null }); this._tabHide(false); } } });
      return;
    }
    this.setData({ cur: null }); this._tabHide(false);
  },
  // 走查 P1：上传弹层是从底部弹的（.wt-sheet bottom:0），而悬浮页签条是独立层、z-index 900，
  // 会把弹层底部那排按钮盖住——闻喜库师傅的活全在这个弹层里，挡住等于没法干活。
  // 不能靠提 z-index（自定义 tabBar 是独立层，页面内 fixed 元素调到 9999 也未必压得住），
  // 正确做法跟 list / stock 一样：开弹层时让页签条退场。
  _tabHide(on) {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) this.getTabBar().setData({ hide: !!on });
  },

  // 填实发件数：吨数按件重自动算；跟计划件数不一样就标出来
  // 2026-09-24 待办 D23：盘螺过磅吨数（三位小数），和计划吨数不同转库管核实，不拦
  onActWeight(e) {
    const i = Number(e.currentTarget.dataset.i);
    const cur = this.data.cur;
    if (!cur || !cur.rows[i] || !cur.rows[i].coil) return;
    const raw = String(e.detail.value || '').trim();
    const w = Number(raw);
    const rows = cur.rows.slice();
    const r = Object.assign({}, rows[i]);
    r.actText = raw;
    r.actW = raw !== '' && isFinite(w) && w >= 0 ? w.toFixed(3) : '';
    r.diff = r.actW !== '' && Math.abs(Number(r.actW) - Number(r.planW)) > 0.0005;
    rows[i] = r; cur.rows = rows;
    this.setData({ cur: cur });
  },
  onActPieces(e) {
    const i = Number(e.currentTarget.dataset.i);
    const cur = this.data.cur;
    if (!cur || !cur.rows[i]) return;
    const raw = String(e.detail.value || '');
    const n = Math.max(0, Math.round(Number(raw) || 0));
    const rows = cur.rows.slice();
    const r = Object.assign({}, rows[i]);
    if (r.byTon) return;   // 按吨的行不改件数
    r.actText = raw === '' ? '' : String(n);
    r.actW = (raw !== '' && r.perPiece > 0) ? (n * r.perPiece).toFixed(3) : '';
    r.diff = raw !== '' && n !== r.planPieces;
    rows[i] = r; cur.rows = rows;
    this.setData({ cur: cur });
    if (r.diff) wx.showToast({ title: '件数与计划不符，库管会核实', icon: 'none' });
  },

  // 选图 → 传云存储 → 记 fileID。一组可多张（车头车尾一般一张，提货单可能两页）。
  pick(e) {
    const k = e.currentTarget.dataset.k;
    if (!this.data.cur || this.data.busy) return;
    wx.chooseMedia({
      count: 4, mediaType: ['image'], sizeType: ['compressed'],
      success: res => {
        const files = (res.tempFiles || []).map(f => f.tempFilePath);
        if (!files.length) return;
        this.setData({ busy: true });
        wx.showLoading({ title: '上传中', mask: true });
        const ups = files.map((fp, i) => wx.cloud.uploadFile({
          cloudPath: 'wenxi/' + this.data.cur.code + '/' + k + '-' + Date.now() + '-' + i + '.jpg', filePath: fp
        }));
        Promise.all(ups).then(rs => {
          wx.hideLoading();
          const cur = this.data.cur;
          cur.files[k] = cur.files[k].concat(rs.map(r => r.fileID));
          this.setData({ cur: cur, busy: false });
        }).catch(err => {
          wx.hideLoading();
          this.setData({ busy: false });
          alert('上传失败', err);
        });
      },
      fail: () => {}
    });
  },
  onNote(e) { if (!this.data.cur) return; this.setData({ 'cur.note': ((e && e.detail) || {}).value || '' }); },   // 2026-09-24 第 1-2 批 D10；弹层没开时不动（不然 setData 路径会凭空造出半个 cur，提交时抛错）
  removeFile(e) {
    const { k, i } = e.currentTarget.dataset;
    const cur = this.data.cur;
    if (!cur) return;
    cur.files[k].splice(Number(i), 1);
    this.setData({ cur: cur });
  },
  preview(e) {
    const { k, i } = e.currentTarget.dataset;
    const cur = this.data.cur;
    if (!cur) return;
    wx.previewImage({ urls: cur.files[k], current: cur.files[k][Number(i)] });
  },
  previewDone(e) {
    const urls = e.currentTarget.dataset.urls || [];
    if (urls.length) wx.previewImage({ urls: urls, current: urls[0] });
  },

  submit() {
    const cur = this.data.cur;
    if (!cur || this.data.busy) return;
    const miss = GROUPS.filter(g => !(cur.files[g.key] || []).length).map(g => g.label);
    if (miss.length) { wx.showToast({ title: '还缺：' + miss.join('、'), icon: 'none' }); return; }
    const noW = (cur.rows || []).filter(r => r.coil && (r.actW === '' || r.actW === undefined));   // 2026-09-24 待办 D23：只拦空着，明填 0 放行（整车没装盘螺）
    if (noW.length) { wx.showToast({ title: '每个规格都要填过磅吨数', icon: 'none' }); return; }   // 2026-09-24 待办 D23：同下面那句的位置和样式，只把「实发件数」换成「过磅吨数」
    const noPc = (cur.rows || []).filter(r => !r.coil && (r.actText === '' || r.actText === undefined || r.actText === null));
    if (noPc.length) { wx.showToast({ title: '每个规格都要填实发件数（少一捆也填 0）', icon: 'none' }); return; }
    this.setData({ busy: true });
    // 2026-09-24 F11 / D19（用户 09-23 定 A，闻喜库冻结的例外：布局、按钮不动，只换结果未明那一句）：
    // 师傅点「提交」时生成不可猜的操作 ID；结果未明的同一轮再点复用同一个，内容（照片 / 件数）换了或服务端已明确回了结果才换新 ID。
    // 结果未明：不弹「提交失败」，用同一个键自动查一次——查到成功按成功走；服务端明确拒绝才提示未成功；查不到保持弹层、照片留在页面内存（D18）、不提前移段
    const body = {
      id: cur.oid, truck: cur.truck,
      bill: cur.files.bill, stamp: cur.files.stamp, head: cur.files.head, tail: cur.files.tail,
      pieces: cur.rows.filter(r => !r.coil).map(r => ({ spec: r.spec, pieces: Number(r.actText) || 0 })),
      weights: cur.rows.filter(r => r.coil).map(r => ({ spec: r.spec, weight: Number(r.actW) }))   // 2026-09-24 待办 D23：盘螺过磅吨数
    };
    if (cur.isCs) body.note = String(cur.note || '').trim();   // 2026-09-24 第 1-2 批 D10：异常说明（选填，服务端截 60 字）
    const bodyKey = JSON.stringify(body);
    if (this._reqKey !== bodyKey) { this._reqId = ''; this._reqKey = bodyKey; }
    askNotice().then(() => (this._reqId ? this._reqId : newReqId())).then(id => {
      this._reqId = id;
      return submitReq('uploadWenxiBill', Object.assign({ reqId: id }, body));
    }).then(res => {
      if (res.unknown) { this.setData({ busy: false }); alert('还没确认是否提交上', ''); return; }
      this._reqId = ''; this._reqKey = '';
      if (!res.ok) { this.setData({ busy: false }); alert('提交失败', res.msg); return; }
      const r = res.data;
      var codeText = cur.code ? ' · ' + cur.code : '';
      var msg = r && r.mismatch ? '已上传' + codeText + '，等库管核实'
              : '已上传' + codeText + '，已生效';
      this.setData({ busy: false, cur: null });
      var ok = this.selectComponent('#ok');
      if (ok) ok.play(msg); else wx.showToast({ title: msg, icon: 'none' });
      dropCache();
      // 上传成功后在后台发起车牌/凭证核对，结果只给库管看：闻喜库这一页不显示 AI（2026-09-18 马超定）
      // 客户存货单（cs_ 开头）不走车牌核对（它不在 orders 里）。2026-09-23 审核认可：闻喜库冻结的例外，仅加标识不改操作
      if (String(cur.oid || '').indexOf('cs_') !== 0) AI.fire('plateCheck', { orderId: cur.oid, truck: cur.truck });
      this.load(null, true);
    }).catch(err => {
      this.setData({ busy: false });
      alert('提交失败', err);
    });
  },

  onCardAction() {},

  callDriver(e) {
    const p = e.currentTarget.dataset.p;
    if (p) wx.makePhoneCall({ phoneNumber: String(p) });
  },

  // 原来只 clearStorageSync 再回启动页：服务端照样按 openid 认人，秒登回来，等于没退
  logout() { require('../../utils/user.js').askLogout(); }
});
