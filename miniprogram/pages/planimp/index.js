// 问1093-04（问601）：集采一次导入《物资需用周计划表》——按「账期周期」分预付／赊销两本账，逐行核额度，按账本各提一张计划（锁货锁价，不带车辆）。
// 付款方式只认服务端 planParse 回的 payTerm（settle/planpay.js 一份），这里不另认；认不出的行标红、不提交、不归任何一边。
const { call, askNotice, alert } = require('../../utils/api.js');
const { submitFlow } = require('../../utils/submitFlow.js');
const AI = require('../../utils/ai.js');
const AP = require('../../utils/arpay.js');
const P = require('../../utils/price.js');
const CENTS = require('../../utils/cents.js');
const { okSize } = require('../../utils/filesize.js');
const { today } = require('../../utils/fmt.js');
const { getName } = require('../../utils/user.js');
const CS = require('../../utils/orgunits.js').CS_UNIT;
const PT_DEF = { days: 30, startBy: 'ship', rateUnit: 'day', rate: 0.5, overdueRate: 0.5 };   // 同提计划页默认
const COLS = [['产品名称', 'breed'], ['材质', 'material'], ['规格', 'spec'], ['米数', 'lengthM'], ['数量', 'weight'], ['到货日期', 'reachDate'], ['所属公司', 'customerName']];

function nameOf(r) { return [r.breed, r.material, r.spec].filter(Boolean).join(' '); }
function priceOfRow(prices, r, day) { return P.millOf(prices, r.cat === '螺纹钢' ? r.spec : r.cat + r.spec, day) || 0; }

const fmtP = v => (Number(v) > 0 ? AP.yuan(Math.round(Number(v) * 100)) : '');   // 单价一律 3,560.00（千分位、两位小数）
Page({
  onBookChange() { if (this.loadBooks) this.loadBooks(this.data.customer); },   // 问1192：全站切换条换了所选账，本页重取
  data: {
    gx: 0, gy: 0, lite: false, step: 'pick', busy: false, error: '', fileName: '',
    customer: '', custOk: false, custOpen: false, custList: [], project: '', address: '', planDate: '',
    rows: [], bad: [], cols: [], grp: [], nSub: 0, nBlock: 0, wTotal: '0.000', submitting: false, noCust: false, doneN: 0
  },
  onLoad() {
    this.setData({ lite: require('../../utils/lite.js').lite(), planDate: today() });
  },
  // 参考数据（客户名单、价、账期）选了文件才取，进页不发请求（问1093-04 退回一：首屏预算 0）
  loadRef() {
    if (this._ref) return this._ref;
    this._ref = Promise.all([
      call('qPlanSuggest').then(d => { this._customers = (d && d.customers) || []; }).catch(() => { this._customers = []; }),
      call('qPrices').then(d => { this._prices = Array.isArray(d) ? d : []; }).catch(() => { this._prices = []; }),
      call('qArTerms', { ownerUnit: CS }).then(d => { this._terms = d || {}; }).catch(() => { this._terms = {}; })
    ]);
    return this._ref;
  },
  fn(data) {
    return wx.cloud.callFunction({ name: 'settle', data: Object.assign({}, data, { _fv: 2 }) }).then(r => {
      const res = r.result || {};
      return res.ok ? res : Promise.reject(new Error(res.msg || '操作失败'));
    }, err => Promise.reject(new Error(String((err && err.errMsg) || err))));
  },
  choose() {
    if (this.data.busy) return;
    wx.chooseMessageFile({
      count: 1, type: 'file', extension: ['xlsx', 'xls'],
      success: res => {
        const f = res.tempFiles[0];
        if (!okSize(f, '需用计划表', () => {})) return;
        this.upload(f);
      }, fail: () => {}
    });
  },
  upload(f) {
    const nm = String(f.name || ''), ext = (nm.split('.').pop() || 'xlsx').toLowerCase().replace(/[^a-z0-9]/g, '') || 'xlsx';
    this.setData({ busy: true, error: '', fileName: nm });
    wx.showLoading({ title: '识别中', mask: true });
    AI.upPath('plan/', ext).then(cp => wx.cloud.uploadFile({ cloudPath: cp, filePath: f.path }))
      .then(r => this.fn({ action: 'planParse', fileID: r.fileID }))
      .then(d => this.loadRef().then(() => d))
      .then(d => { wx.hideLoading(); this.setData({ busy: false }); this.build(d); })
      .catch(err => { wx.hideLoading(); this.setData({ busy: false, step: 'fail', cols: [], error: String((err && err.message) || err) }); });
  },
  // 读出的行 → 页面：客户、项目、每行付款方式与单价
  build(d) {
    const src = d.rows || [];
    if (!d.hasCycleCol) {   // 没有「账期周期」列：不能分预付、赊销，整份不进
      this.setData({ step: 'fail', error: '这张表没有「账期周期」列，不能分预付、赊销。',
        cols: COLS.map(c => ({ k: c[0], on: src.some(r => r[c[1]]) })).concat([{ k: '账期周期', on: false }]) });
      return;
    }
    const day = this.data.planDate, names = [];
    src.forEach(r => { if (r.customerName && names.indexOf(r.customerName) < 0) names.push(r.customerName); });
    const cust = names.length === 1 ? names[0] : '';
    const first = src.find(r => r.projectName) || {};
    const rows = src.map((r, i) => {
      const pr = priceOfRow(this._prices || [], r, day);
      const noSpec = r.flags.some(f => /规格认不出|缺米数|缺数量/.test(f));
      return { i: i, no: i + 1, name: nameOf(r), cat: r.cat, spec: r.spec, grade: r.grade, weight: r.weight, wText: Number(r.weight || 0).toFixed(3),
        cyc: r.periodCycle, term: r.payTerm, flagTerm: !r.payTerm, noSpec: noSpec, price: pr, pText: pr > 0 ? fmtP(pr) : '' };
    });
    this._src = src;
    this.setData({ step: 'review', error: '', rows: rows, project: first.projectName || '', address: (src.find(r => r.addressShort || r.address) || {}).addressShort || (src.find(r => r.address) || {}).address || '',
      customer: cust, custOk: !!cust && (this._customers || []).indexOf(cust) >= 0, custList: this._customers || [], custOpen: false,
      planDate: (src.find(r => r.reachDate) || {}).reachDate || day }, () => this.recalc());
    this.loadBooks(cust);
  },
  loadBooks(cust) {
    this._book = null;
    if (!cust || !this.data.custOk) { this.recalc(); return; }
    call('qCustBookOf', { ownerUnit: CS, customerName: cust }).then(d => { if (this.data.customer === cust) { this._book = d || null; this.recalc(); } }, () => {});
  },
  // 账本逐行累计：按表里行序，超出可用的那一行拦下（不计入累计），其余照常
  recalc() {
    const D = this.data, bk = this._book || {};
    const bad = [], grp = [];
    const mk = term => {
      const b = bk[term === 'credit' ? 'credit' : 'prepay'] || null;
      let run = 0, n = 0; const items = [];
      D.rows.forEach(r => {
        if (r.term !== term) return;
        const fen = CENTS.lineCents(r.weight, r.price);
        let over = '', ok = !r.noSpec && fen !== null && r.price > 0;
        if (ok && b && run + fen > b.availFen) { over = AP.wan(run + fen - b.availFen); ok = false; }
        if (ok) { run += fen; n++; }
        items.push(Object.assign({}, r, { fen: fen, amt: fen === null ? '' : AP.wan(fen), pText: r.pText, over: over, ok: ok && D.custOk, noPrice: !(r.price > 0) }));
      });
      return { term: term, t: term === 'credit' ? '赊销账本' : '预付账本', items: items, n: n, fen: run, amt: AP.wan(run),
        after: b ? AP.wan(b.availFen - run) : '', k1: term === 'credit' ? '额度' : '已打款',
        v1: b ? AP.wan(term === 'credit' ? b.limitFen : b.paidFen) : '', k2: term === 'credit' ? '已占用＋应收' : '已占用', v2: b ? AP.wan(b.occFen) : '',
        v3: b ? AP.wan(b.availFen) : '', has: !!b, flag: b && b.flag || '' };
    };
    D.rows.forEach(r => { if (r.flagTerm) { const f = CENTS.lineCents(r.weight, r.price); bad.push(Object.assign({}, r, { amt: f === null || !(r.price > 0) ? '' : AP.wan(f) })); } });
    ['cash', 'credit'].forEach(t => { const g = mk(t); if (g.items.length) grp.push(g); });
    const nSub = grp.reduce((s, g) => s + g.items.filter(x => x.ok).length, 0);
    const wAll = D.rows.reduce((s, r) => s + (Number(r.weight) || 0), 0);
    this.setData({ bad: bad, grp: grp, nSub: nSub, nBlock: D.rows.length - nSub, wTotal: wAll.toFixed(3) });
  },
  back() { wx.navigateBack({ fail: () => wx.switchTab({ url: '/pages/plan/index' }) }); },
  openCust() { this.setData({ custOpen: !this.data.custOpen }); },
  pickCust(e) {
    const n = String(e.currentTarget.dataset.n || '');
    if ((this._customers || []).indexOf(n) < 0) return;   // 只许从本单位名单里选，不自动建客户
    this.setData({ customer: n, custOk: true, custOpen: false }, () => this.loadBooks(n));
  },
  onPrice(e) {
    const i = Number(e.currentTarget.dataset.i), v = Number(String(e.detail.value || '').replace(/,/g, '')) || 0;
    const rows = this.data.rows.slice(); rows[i] = Object.assign({}, rows[i], { price: v > 0 ? v : 0, pText: e.detail.value });
    this.setData({ rows: rows }, () => this.recalc());
  },
  onPriceDone(e) {   // 输完离开格子：补成 3,560.00
    const i = Number(e.currentTarget.dataset.i), rows = this.data.rows.slice();
    rows[i] = Object.assign({}, rows[i], { pText: fmtP(rows[i].price) });
    this.setData({ rows: rows }, () => this.recalc());
  },
  onDate(e) { this.setData({ planDate: e.detail.value }); },
  again() { this._book = null; this.setData({ step: 'pick', rows: [], grp: [], bad: [], error: '', fileName: '' }); },
  termsFor(cust) {
    const rs = (this._terms && this._terms.rows) || [], r = rs.find(x => x.customerName === cust && x.creditTerms && x.creditTerms.days);
    if (r) return r.creditTerms;
    const n = Number(this._terms && this._terms.defaultDays);
    return Object.assign({}, PT_DEF, { days: n >= 1 && n <= 365 ? n : 30 });
  },
  submit() {
    const D = this.data;
    if (D.submitting || !D.custOk || !D.nSub) return;
    const mgr = getName();
    const jobs = D.grp.map(g => ({ term: g.term, rows: g.items.filter(x => x.ok) })).filter(j => j.rows.length);
    const mk = j => ({
      trucks: [{ truckNo: '', driver: '', driverPhone: '', driverIdNo: '', rows: j.rows.map(r => ({ cat: r.cat, spec: r.cat === '螺纹钢' ? r.spec : ('Φ' + P.diaOf(r.spec)), weight: r.weight, pieces: 0, quotePrice: r.price, grade: r.grade || '', projectName: D.project, address: D.address })) }],
      mode: 'out', delivery: 'self', region: '', freight: 0, schemeCode: '', customerName: D.customer, projectName: D.project, address: D.address,
      salesManager: mgr, payMode: 'prepay', channel: 'external', lockMode: true, planDate: D.planDate, payProof: [], stockOwner: CS,
      payTerm: j.term, creditTerms: j.term === 'credit' ? this.termsFor(D.customer) : undefined
    });
    this.setData({ submitting: true });
    const done = [];
    const run = k => k >= jobs.length ? Promise.resolve() :
      call('openIntent', { kind: 'plan' }).then(d => submitFlow('submitPlan', Object.assign(mk(jobs[k]), { intentId: String((d && d.intentId) || '') })))
        .then(res => { done.push((res && res.schemeCode) || ''); return run(k + 1); });
    askNotice().then(() => run(0)).then(() => {
      this.setData({ submitting: false, step: 'done', doneN: done.length });
      wx.showToast({ title: '已提交 ' + done.length + ' 张', icon: 'success' });
    }).catch(err => { this.setData({ submitting: false }); alert(done.length ? '已提交 ' + done.length + ' 张，余下没提交上' : '提交失败', err); });
  }
});
