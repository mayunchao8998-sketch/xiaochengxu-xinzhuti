// 预付额度：领导在这里维护「累计打给建龙的预付货款」（默认 480 万，再打款就往上加）。
// 这不是银行给的信用额度 —— 可用额度 = 这个数 − 累计提货采购额，提货就扣、卖掉不还。
// 存云端（millstock/CONFIG），改完看板、库存两页的红线立即按新额度算。
const { call, alert, dropCache } = require('../../utils/api.js');
const { submitFlow } = require('../../utils/submitFlow.js');   // 2026-09-24 C2 F11：写动作走三态（提交编号、连点、结果未明、提交时）
const modal = require('../../utils/api.js').modal || (o => wx.showModal(o));   // 走查 E7（桩里没有 modal 时退回系统弹窗）
const { fetchMe } = require('../../utils/user.js');   // 2026-09-27 68b
const { fundEditOk, fundViewOk } = require('../../utils/permtable.js');   // 2026-09-27 68b：和服务端同一判据
const { loadPriced, fundUsed } = require('../../utils/price.js');
const { allocFundEvents, fundLedger } = require('../../utils/fundbatch.js');   // 2026-10-03 V1-1 A2-3：负数按事件分摊（更正、退款、调批次、待核）；看板仍用旧的分摊函数（冻结）
const { FUND_WARN } = require('../../utils/config.js');
const { today, money } = require('../../utils/fmt.js');   // 走查 W5/W6：金额格式化用全项目那一份（手写千分位、负号 U+2212）

// 万元三位小数（马超 2026-09-09 定）
function money2(n) { const p = Math.abs(Number(n || 0)).toFixed(2).split('.'); return (Number(n) < 0 ? '−' : '') + p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '.' + p[1]; }   // 元两位千分位（问343）
function wan3(n) { const v = Number(n || 0); return (v < 0 ? '−' : '') + (Math.abs(v) / 10000).toFixed(3); }   // 走查 C9：负数用 U+2212
// 预付额度精确到分：两位小数 + 千分位（2026-09-04 用户要求“预付额度准确到分”）——money 见 utils/fmt.js

// 问108-P 5：占用天数＝今天减打款日（日历天，不足 0 按 0）；日期串不规整时不显示
function occDaysOf(date, open) {
  if (!open || !/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) return '';
  const a = Date.parse(String(date) + 'T00:00:00Z'), b = Date.parse(today() + 'T00:00:00Z');
  if (!Number.isFinite(a) || !Number.isFinite(b)) return '';
  return String(Math.max(0, Math.round((b - a) / 86400000)));
}
Page({
  // 2026-10-15 E04：列表导出（一律走 export 云函数的 listx，范围由服务端按本人身份划）
  exportListX(e) {
    const k = e.currentTarget.dataset.k;
    const ex = { type: 'listx', kind: k };
    
    require('../../utils/xls.js').exportXls(ex);
  },

  data: {
    // 光斑跟手机倾斜（L7），由 app.js 的 Page 包装统一喂
    gx: 0, gy: 0,

    // 三个业务岗只读：他们要知道额度还剩多少才好判断能不能接单、能不能提货，
    // 但改额度是领导的事。原来整页对所有非客户角色都开着，填完点保存才被服务端拒
    // 「只有领导可以修改预付额度」，而页面上那句说明早就写着「仅负责人可修改」
    // ——按钮却是活的（2026-08-30 巡检抓到的死按钮）。
    canEdit: false, hint: '',
    loading: true, error: '', saving: false,
    // 这一页开头就写着「他们要知道额度还剩多少才好判断能不能接单」，可原来只显示额度本身，
    // 已用、可用一个都不算——业务岗打开拿不到任何判断依据（2026-09-03 补跑那一片抓到）。
    // 口径只认 utils/price.js 的 fundUsed（全系统唯一），不在这一页另写一套。
    usedText: '', availText: '', pct: 0, over: false, usageLoading: true, usageErr: '', fbBusy: false,
    wan: '',            // 输入框里录入的额度（元，可到分）——变量名沿用，含义已由万元改为元
    curWan: '',         // 当前额度的万元约数（大字展示用）
    curText: '',        // 当前额度（元，带千分位）
    previewText: '',    // 输入换算成元的预览
    byName: '', updText: '',

    // ── 预付额度调整记录（马超 2026-09-13）──
    // 一批打款一条，日期由领导/运维自己填；每批各算各的余额，用完的显示用完日和周转天数。
    // 只有领导、库管、物采、运维看得见（服务端 getConfig 也按这个名单给数据）。
    canSeeBatch: false, hasBatches: false,
    batches: [], fbTotal: '', fbUsed: '', fbRemain: '', fbOver: '', fbPct: 0,
    ledger: [], ledgerShown: [], ledgerOpen: false, ledgerMore: false, ledgerBalance: '',
    fbDate: today(), fbAmount: '', fbNote: '', fbSaving: false,
    // 增加 / 冲减 分开点（马超 2026-09-17）：金额一律填正数，方向由这里定
    fbDir: 'add',
    // 2026-10-04 A27/F20（21 号规格 §1）：冲减分类型三选一（服务端 a759967 不带类型的负数一律拒）；金额一律录正数，提交时按类型定方向
    fbKind: '', fbOf: '', fbFrom: '', fbTo: '', fbReason: '', fbOfText: '', fbFromText: '', fbToText: '',
    pickFor: '', pickList: [],
    // 2026-10-04 A27 续（21 号规格 §3）：待核、超额退款琥珀行（为 0 不出）；.lite 低端机降级
    pendWan: '', rOverWan: '', lite: false,
    byBatch: false, openingOnly: false,
    // 设计稿（09-17）要的万元字段：顶部合并卡 + 记一笔的「调整后总额度」
    availWan: '', totalWan: '', usedWan: '', batchCount: 0, fbLimit: 0,
    // 2026-10-10 Pa 路（Codex 0003 二-3，P039）：记一笔的确认半屏（日期、金额、调整前后总额度数格）；null＝不出
    fbCf: null
  },

  // T3 提交成功：把系统那个灰底小方块换成本页玻璃上描出来的对勾。
  // 组件没挂上（旧版基础库、或页面还没渲染完）就退回 toast，不能因为动效丢了反馈。
  okSign(text) {
    const c = this.selectComponent('#ok');
    if (c) c.play(text); else wx.showToast({ title: text, icon: 'success' });
  },

  onLoad() {
    // 问597：集采、本部的人点「预付额度」走客户账本页（按客户分预付／赊销两本账）；山晋国贸及其余照旧走本页
    if (this.toCustBook(require('../../utils/user.js').peekMe())) return;
    // 2026-09-29 用户令：预付额度除领导、运维外全部关闭：别的岗位（含运维预览成别的岗位）进来直接退回，不拉数
    // 2026-10-04 用户令「额度只能公司领导，贸易分公司领导看，其余人一概关闭」：运维、分公司/科室领导也关——先按岗位挡，再按本人单位（permtable.fundSeeOk，服务端 getConfig 同判据）挡
    const vr = require('../../utils/role.js').getRole();
    if (vr !== 'boss' && vr !== 'admin' && vr !== 'sales') { this.setData({ loading: false, error: '无权限' }); this._noFund = true; return; }   // 问736：业务经理只看
    this.setData({ lite: require('../../utils/lite.js').lite() });
    // 2026-09-27 第 68b 条：按服务端同一判据（permtable.fundEditOk）——分公司领导只看不改；拿不到本人按不能改，不猜
    this.setData({ canEdit: false });
    // 能不能看以服务端为准：getConfig 对判据外的人只回 { canSeeBatch:false }，load 里据此关页；本人取到且不在判据内也关
    fetchMe().then(me => {
      if (this.toCustBook(me)) return;
      if (me && !fundViewOk(me)) { this._noFund = true; this.setData({ loading: false, error: '无权限', canEdit: false }); return; }
      this.setData({ canEdit: fundEditOk(me) });
    }, () => { this.setData({ canEdit: false }); });
    this.load();
    this.loadHint();
  },
  toCustBook(me) {
    // 问597 入口缺口裁甲：运维、公司领导按当前所选账分流（curbook 只有服务端认可能切账的人才会不是 self）——选集采／本部进客户账本页，选自营照旧留本页
    const CB = require('../../utils/curbook.js');
    const unit = CB.cbTarget(me);
    if (this._toCB || unit === null) return false;
    this._toCB = true; this._noFund = true;
    require('../../utils/go.js').go('redirectTo', CB.cbUrl(unit), { what: '客户额度页', hard: true });
    return true;
  },
  // 问108-P 5：页顶混元一句（数程序算、混元改写）；没有或失败就不出
  loadHint() {
    require('../../utils/ai.js').ask('qMoneyHint', { kind: 'fund' }).then(x => {
      const t = x && typeof x.ai === 'string' ? x.ai.slice(0, 60) : '';
      if (t) this.setData({ hint: t });
    }).catch(() => {});
  },

  // ★ 2026-09-20：这一页两处报错都写着「下拉刷新重试」，**而这一页根本没有下拉刷新** ——
  // json 里没开 enablePullDownRefresh，页面也没有 onPullDownRefresh。
  // 出错的人照着那句话往下拉，什么也不会发生，他只会以为自己手机卡。
  // **说了有出路就必须真有出路**：两边一起补齐（开手势 + 接住它），文案一个字不用改。
  onPullDownRefresh() { if (this._noFund) { wx.stopPullDownRefresh(); return; } dropCache(); this.load(true); },

  onIntentBar() { require('../../utils/intentbar.js').tap(this, 'fund'); },   // 2026-09-27 64：换设备顶条
  load(fromPull) {
    const seq = this._fundSeq = (this._fundSeq || 0) + 1;
    this.setData({ loading: true, error: '' });
    require('../../utils/intentbar.js').load(this, 'fund');   // 2026-09-27 64：额度读失败也照出（5eq）
    return call('getConfig').then(d => {
      if (this._noFund || seq !== this._fundSeq) return;
      if (!d || d.canSeeBatch !== true) { this._noFund = true; this.setData({ loading: false, error: '无权限', canEdit: false }); return; }   // 2026-10-04 收口：服务端不下发额度 → 关页
      const rawLimit = d.fundLimit;
      if (!((typeof rawLimit === 'number' || (typeof rawLimit === 'string' && rawLimit.trim() !== '')) && Number.isFinite(Number(rawLimit)))) {
        throw new Error('额度暂不可用');
      }
      const fl = Number(rawLimit);
      const wan = Number((fl / 10000).toFixed(3));   // 大字用的万元，保留三位（马超 2026-09-09 定：万元统一三位小数）
      this.setData({
        loading: false,
        wan: fl ? String(fl) : '', curWan: String(wan),   // 输入框改为按“元”精确录入
        curText: money(fl), previewText: wan3(Number(fl)),
        byName: (d && d.byName) || '', updText: (d && d.updText) || '',
        canSeeBatch: !!(d && d.canSeeBatch),
        hasBatches: !!(d && d.fundBatches && d.fundBatches.length),
        byBatch: !!(d && d.byBatch), openingOnly: !!(d && d.openingOnly),
        totalWan: wan3(fl), fbLimit: fl, batchCount: ((d && d.fundBatches) || []).length
      });
      this._fbBase = fl;   // 2026-10-10 Pa 路 P039：页头「已预付」背后的数，确认半屏的调整前总额度
      this._rawBatches = (d && d.fundBatches) || [];
      return this.loadUsage(fl, seq);
    }).catch(err => {
      if (this._noFund || seq !== this._fundSeq) return;
      // usageLoading 一起放掉：否则报错下面还挂着「正在算已用额度…」一直不走
      // 2026-09-26 审核 5ec ② 76b：说法统一「额度暂不可用」（下拉刷新照样能重试）
      this.setData({ loading: false, usageLoading: false,
        error: '额度暂不可用' });
    }).then(() => {
      // 成功失败都要把下拉的圈收掉，否则它一直转着 —— 人以为还在加载，其实早停了
      if (fromPull) wx.stopPullDownRefresh();
    });
  },

  // 已用 / 可用：全量单据 + 指导价，跟看板同一个函数算，两页必须是一个数
  loadUsage(fl, seq) {
    if (seq === undefined) seq = this._fundSeq || 0;
    this.setData({ usageLoading: true, usageErr: '' });
    return loadPriced({}).then(({ orders, prices }) => {
      // 2026-10-02 待办 1.7 补丁乙第 1 条：分公司/科室领导拿到的入库单没有进价（_trim）——已用、分批余额向服务端要按真实进价算好的汇总数，逐笔流水不给
      let unit = false;
      try { unit = !!require('../../utils/orgunits.js').scopeTag(require('../../utils/user.js').peekMe()); } catch (e) {}
      if (!unit && !(orders || []).some(o => o && o._trim)) return { orders, prices, uc: null };
      return call('qUnitCost', { today: today(), fb: true }).then(uc => ({ orders, prices, uc: uc || {} }));
    }).then(({ orders, prices, uc }) => {
      if (this._noFund || seq !== (this._fundSeq || 0)) return;
      // 2026-10-03 V1-3 甲①：分公司/科室领导的已用、分批余额只认封存周快照；还没周结（服务端不给 used）走读取失败那条，不拿 0 顶
      if (uc && !(uc.used && typeof uc.used.all === 'number')) throw new Error('UC_WEEK_PENDING');
      this._fbTot = null;
      if (uc) this.renderUnitBatches(uc.fb);
      else this.renderBatches(orders || [], prices || []);
      const used = uc ? Number((uc.used && uc.used.all) || 0) : fundUsed(orders || [], prices || [], require('../../utils/curbook.js').bookArg());   // 问1298-11：带所选账，页顶已用与批次块同账
      // 2026-10-04 A27 续（21 号规格 §3）：「已预付」＝total（不含待核），可用、使用率都按 total 算；没按批次记账时 total 就是额度本身
      if (this._fbTot !== null) { fl = this._fbTot; this._fbBase = fl; this.setData({ totalWan: wan3(fl) }); }
      const avail = Number(fl || 0) - used;
      this.setData({
        usageLoading: false,
        usedText: money(used), availText: money(avail),
        usedWan: wan3(used), availWan: wan3(avail),
        pct: Number(fl) > 0 ? Math.max(0, Math.round(used / Number(fl) * 100)) : (used > 0 ? 100 : 0),   // 2026-09-27 71（76e 挪入）：额度 ≤0 却已用了，不显示 0%
        over: avail < 0,
        warn: avail >= 0 && Number(fl) > 0 && used / Number(fl) >= FUND_WARN
      });
    }).catch(() => { if (this._noFund || seq !== (this._fundSeq || 0)) return; this.setData({
      // 失败时把数清掉并说明白：原来只关转圈，页面留着初值，看着像「额度没用过」（2026-09-18 走查）
      usageLoading: false, usedText: '', availText: '', usedWan: '', availWan: '', pct: 0, over: false, warn: false,
      usageErr: '额度暂不可用'   // 2026-09-26 审核 5eg ① 76c：说法统一（下拉刷新照样重试）
    }); });
  },

  // 分公司/科室领导：分批余额用服务端算好的（uc.fb），流水不给（那是逐笔提货单据层面）
  renderUnitBatches(fb) {
    if (!fb || !(fb.batches || []).length) { this.setData({ batches: [], hasBatches: false, ledger: [], ledgerShown: [], ledgerMore: false, ledgerBalance: '' }); return; }
    this.renderBatches(null, null, fb);
    this.setData({ ledger: [], ledgerShown: [], ledgerMore: false, ledgerBalance: '' });
  },

  // 每批打款各算各的余额：按打款先后依次冲抵，同一车不够扣就拆着扣下一批
  renderBatches(orders, prices, given) {
    const raw = this._rawBatches || [];
    if (!given && !raw.length) { this.setData({ batches: [], hasBatches: false }); return; }
    const r = given || allocFundEvents(raw, orders, prices, require('../../utils/curbook.js').bookArg());
    // 「正在用」的那批：最早一个还没用完的
    const curIdx = r.batches.findIndex(function (b) { return b.remain > 0.004; });
    // 2026-10-04 A27 续（21 号规格 §2）：数格 共｜已用｜第三格；第三格随该批受到的调整变名（更正／退款／调入），无调整不出
    const rows = r.batches.map(function (b, i) {
      const adj = [['更正', -(b.reversed || 0)], ['退款', -(b.refunded || 0)], [(b.moved || 0) > 0 ? '调入' : '调出', b.moved || 0]]
        .filter(function (x) { return Math.abs(x[1]) > 0.004; });
      const av = adj.reduce(function (a, x) { return a + x[1]; }, 0);
      return {
        totWan: wan3(b.origAmount !== undefined ? b.origAmount : b.amount),
        adjK: adj.length === 1 ? adj[0][0] : (adj.length ? '调整' : ''), adjUp: av > 0,
        adjWan: adj.length ? (av > 0 ? '+' : '') + wan3(av) : '',
        cur: i === curIdx,
        amountWan: wan3(b.amount), usedWan: wan3(b.used), remainWan: wan3(b.remain),
        id: b.id, no: i + 1, date: b.date, note: b.note, byName: b.byName,
        amountText: money(b.amount), usedText: money(b.used), remainText: money(b.remain),
        doneDate: b.doneDate, turnDays: b.turnDays,
        occDays: occDaysOf(b.date, b.remain > 0),   // 问108-P 5：没用完的批次，从打款日起已占用几天（用完的看周转天数）
        done: b.remain <= 0,
        pct: b.amount > 0 ? Math.min(100, Math.round(b.used / b.amount * 100)) : 0
      };
    });
    // 额度明细·流水（马超 2026-09-16「使用记录、增加记录都弄明白」）：把打款/冲销/提货
    // 按时间排成一条账，每条带「发生前余额 → 发生后余额」。新的在上面。
    const L = given ? { events: [], balance: 0 } : fundLedger(raw, orders, prices, require('../../utils/curbook.js').bookArg());
    // 流水里更正、退款、调批次用前端叫法（不出内部词），带原批胶囊、凭证；调批次一对上下相连，从（−）在上
    const noOf = {};
    rows.forEach(function (b) { noOf[b.id] = b.no; });
    const KN = { reverse: '更正', refund: '退款', reclass: '调批次' };
    const evs = L.events.slice().reverse().map(function (e) {
      return {
        date: e.date, label: KN[e.kind] || e.label, add: e.amount >= 0, type: e.type, kind: e.kind || '',
        cap: (KN[e.kind] && noOf[e.of]) ? '第 ' + noOf[e.of] + ' 批' : '', pairId: e.pairId || '', pk: 0,
        ref: e.refNo ? (e.kind === 'refund' ? '退款凭证 ' : '凭证 ') + e.refNo : '',
        note: e.note || '', code: e.code || '',
        amountText: (e.amount >= 0 ? '+' : '−') + (Math.abs(e.amount) / 10000).toFixed(3)   // 2026-10-04 照 21 号定稿图：万元，不出余额行
      };
    });
    for (let i = 0; i + 1 < evs.length; i++) {
      if (!evs[i].pairId || evs[i + 1].pairId !== evs[i].pairId) continue;
      if (evs[i].add) { const t = evs[i]; evs[i] = evs[i + 1]; evs[i + 1] = t; }
      evs[i].pk = 1; evs[i + 1].pk = 2; i++;
    }
    if (!given || typeof r.total === 'number') this._fbTot = Number(r.total || 0);
    this.setData({
      pendWan: Math.abs(Number(r.pendingAmt || 0)) > 0.004 ? wan3(Math.abs(r.pendingAmt)) : '',   // 照定稿图正数
      rOverWan: Math.abs(Number(r.refundOver || 0)) > 0.004 ? wan3(r.refundOver) : '',
      hasBatches: true, batches: rows,
      fbTotal: money(r.total), fbUsed: money(r.used), fbRemain: money(r.remain),
      fbOver: r.over > 0 ? money2(r.over) : '', fbPct: r.pct,
      ledger: evs, ledgerBalance: money(L.balance),
      ledgerShown: this.data.ledgerOpen ? evs : evs.slice(0, 12),
      ledgerMore: evs.length > 12
    });
  },

  toggleLedger() {
    const open = !this.data.ledgerOpen;
    this.setData({ ledgerOpen: open, ledgerShown: open ? this.data.ledger : this.data.ledger.slice(0, 12) });
  },

  onFbDate(e) { this.setData({ fbDate: e.detail.value }); },
  setFbDir(e) {
    const dir = e.currentTarget.dataset.dir === 'sub' ? 'sub' : 'add';
    this.setData({ fbDir: dir });
    this.onFbAmount({ detail: { value: this.data.fbAmount } });
  },
  setFbKind(e) {
    const k = e.currentTarget.dataset.k;
    if (['reverse', 'refund', 'reclass'].indexOf(k) < 0) return;
    this.setData({ fbKind: k });
    this.onFbAmount({ detail: { value: this.data.fbAmount } });
  },
  // 金额一律录正数：增加、调批次按正数提交；更正、退款转成负数（服务端只认这个方向）
  fbSigned() {
    const n = Math.abs(Number(this.data.fbAmount) || 0);
    return this.data.fbDir === 'sub' && this.data.fbKind !== 'reclass' ? -n : n;
  },
  // 选原批 / 从 / 到：半屏列批次（批次、打款日、剩余万元）；「到」里不出已选作「从」的那一批；用完的也能选
  openPick(e) {
    const f = e.currentTarget.dataset.f;
    if (['of', 'from', 'to'].indexOf(f) < 0) return;
    const skip = f === 'to' ? this.data.fbFrom : '';
    const list = (this.data.batches || []).filter(function (b) { return b.id !== skip; })
      .map(function (b) { return { id: b.id, no: b.no, date: String(b.date || '').slice(5), remainWan: b.remainWan }; });
    this.setData({ pickFor: f, pickList: list });
  },
  closePick() { this.setData({ pickFor: '' }); },
  onPick(e) {
    const f = this.data.pickFor, id = e.currentTarget.dataset.id;
    const b = (this.data.pickList || []).filter(function (x) { return x.id === id; })[0];
    if (!f || !b) return;
    const o = { pickFor: '' };
    o['fb' + f.charAt(0).toUpperCase() + f.slice(1)] = id;
    o['fb' + f.charAt(0).toUpperCase() + f.slice(1) + 'Text'] = '第 ' + b.no + ' 批';
    if (f === 'from' && this.data.fbTo === id) { o.fbTo = ''; o.fbToText = ''; }
    this.setData(o);
  },
  onFbReason(e) { this.setData({ fbReason: e.detail.value }); },
  // 提交载荷：增加带 kind:'pay'；冲减按类型带齐服务端要的字段（更正 of、退款 refNo、调批次 from/to，都带 reason）；没选类型返回 null，不发
  fbPayload() {
    const d = this.data, amt = this.fbSigned();
    if (d.fbDir !== 'sub') return { kind: 'pay', date: d.fbDate, amount: amt, note: d.fbNote, payRef: this.data.fbRef || '' };
    const reason = String(d.fbReason || '').trim();
    if (d.fbKind === 'reverse') return { kind: 'reverse', date: d.fbDate, amount: amt, of: d.fbOf, reason: reason, refNo: d.fbRef || '' };
    if (d.fbKind === 'refund') return { kind: 'refund', date: d.fbDate, amount: amt, refNo: d.fbRef || '', reason: reason };
    if (d.fbKind === 'reclass') return { kind: 'reclass', date: d.fbDate, amount: amt, from: d.fbFrom, to: d.fbTo, reason: reason };
    return null;
  },
  onFbNote(e) { this.setData({ fbNote: e.detail.value }); },
  onFbRef(e) { this.setData({ fbRef: e.detail.value }); },   // 2026-09-27 64：凭证号
  onFbAmount(e) {
    const v = String(e.detail.value || '').replace(/^-/, '');
    const mv = this.data.fbDir === 'sub' && this.data.fbKind === 'reclass';   // 调批次两批之间挪，总额度不变
    const n = Math.abs(Number(v) || 0) * (this.data.fbDir === 'sub' ? -1 : 1);
    this.setData({ fbAmount: v });
  },

  addBatch() {
    if (this.data.fbSaving) return;
    const P = this.fbPayload();
    if (!P) return;   // 冲减没选类型：按钮置灰，不发
    const amt = P.amount, K = { reverse: '更正', refund: '退款', reclass: '调批次' }[P.kind] || '';
    if (!amt) { wx.showToast({ title: '填金额', icon: 'none' }); return; }
    if (!this.data.fbDate) { wx.showToast({ title: '选日期', icon: 'none' }); return; }
    const miss = P.kind === 'reverse' && !P.of ? '选原批' : P.kind === 'reclass' && !(P.from && P.to) ? '选批次'
      : P.kind === 'refund' && !P.refNo ? '填退款凭证号' : K && !P.reason ? '填原因' : '';
    if (miss) { wx.showToast({ title: miss, icon: 'none' }); return; }
    const what = P.kind === 'reverse' ? '更正' + this.data.fbOfText + ' '
      : P.kind === 'reclass' ? this.data.fbFromText + ' 调到 ' + this.data.fbToText + ' ' : P.kind === 'refund' ? '退款 ' : '增加 ';
    // 2026-10-10 Pa 路（Codex 0003 二-3，P039）：系统框换确认半屏——日期、金额、调整前 / 调整后总额度摆数格；
    // 总额度只在页面已读到且不在算、没读失败时给（未知不出预计总额）；调批次两批之间挪，前后相等。原来那段防误操作的话照搬
    const d0 = this.data, base = this._fbBase;
    const known = !d0.loading && !d0.error && !d0.usageLoading && !d0.usageErr && typeof base === 'number' && Number.isFinite(base);
    this._fbP = P;
    this.setData({ fbCf: {
      title: K || '增加一批预付款', date: d0.fbDate, amt: money(Math.abs(amt)), known: known,
      before: known ? wan3(base) : '', after: known ? wan3(base + (P.kind === 'reclass' ? 0 : amt)) : '',
      text: what + money(Math.abs(amt)) + ' 元。总额度和各批余额会立刻按这个数重算。\n\n保存后不可修改，如需更正请用冲减额度另记一笔。'
        + (d0.openingOnly ? '\n\n第一次记账，上线前的这几批会一并写进记录，请核对：\n'
          + (d0.batches || []).map(function (b) { return b.date + ' 打款 ¥' + b.amountText; }).join('\n')
          + '\n不对的话先点取消，告诉运维改。' : '')
    } });
  },
  fbCfClose() { this.setData({ fbCf: null }); },
  fbConfirmSave() {
    const P = this._fbP;
    if (this.data.fbSaving || !this.data.fbCf || !P) return;
    {
        this.setData({ fbSaving: true, fbCf: null });
        // 2026-09-27 第 64 条（规格 §3、§4）：这一笔一个业务意图（第一次保存时开）；带凭证号；近似只提示「先不记 / 仍要新建」；凭证重复点出那一笔
        const withIt = () => this._intentId ? Promise.resolve(this._intentId) : call('openIntent', { kind: 'fund' }).then(x => { this._intentId = String((x && x.intentId) || ''); return this._intentId; });
        const sendIt = extra => withIt().then(id => submitFlow('addFundBatch', Object.assign({}, P, { intentId: id }, extra || {})));
        const okDone = () => { this._intentId = ''; this.setData({ fbSaving: false, fbAmount: '', fbNote: '', fbRef: '',
          fbOf: '', fbFrom: '', fbTo: '', fbReason: '', fbOfText: '', fbFromText: '', fbToText: '' }); this.okSign('已记上'); this.load(); };
        sendIt().then(okDone).catch(err => {
          this.setData({ fbSaving: false });
          if (err && err.nearDup) {
            modal({ title: '', content: String(err.message || ''), cancelText: '先不记', confirmText: '仍要新建', success: m2 => {
              if (!m2.confirm) return;
              this.setData({ fbSaving: true });
              sendIt({ dupOk: true }).then(okDone).catch(e2 => { this.setData({ fbSaving: false }); alert('没保存成功', e2, { form: true }); });
            } });
            return;
          }
          if (err && err.dup) {   // 「去看那一笔」：滚到批次列表那一行；填的都还在，改了凭证号可再交
            const hid = err.hit && err.hit.id;
            modal({ title: '', content: String(err.message || ''), showCancel: false, confirmText: '查看', success: () => { if (hid) try { wx.pageScrollTo({ selector: '#fb-' + hid, duration: 200 }); } catch (e3) {} } });
            return;
          }
          alert('没保存成功', err, { form: true });   // 2026-09-24 F11 话术（设计复核 202，审核定）①
        });
    }
  },

  delBatch(e) {
    if (this.data.fbBusy) return;   // 连点两下第二次会打到已删的 id，弹一串原始报错（走查）
    const id = e.currentTarget.dataset.id;
    const row = (this.data.batches || []).filter(function (x) { return x.id === id; })[0];
    if (!row) return;
    modal({
      title: '删掉这条记录',
      content: row.date + '　' + row.amountText + ' 元。删了总额度跟着变小，各批余额重算。',
      confirmText: '删掉', danger: true,   // 走查 E8
      success: m => {
        if (!m.confirm) return;
        this.setData({ fbBusy: true });
        submitFlow('delFundBatch', { id: id })
          .then(() => { this.setData({ fbBusy: false }); this.okSign('已删掉'); this.load(); })
          .catch(err => { this.setData({ fbBusy: false }); if (err && err.unknown) { alert('', err); return; }   // 2026-09-24 F11 话术③：按钮类
            modal({ title: '没删成功',
            content: '这条记录没能删掉，刷新看看是不是已经删过了', showCancel: false }); });
      }
    });
  },

  onInput(e) {
    const v = e.detail.value;
    const yuan = Number(v);   // 直接按“元”录入，支持到分
    this.setData({ wan: v, previewText: yuan > 0 ? wan3(yuan) : '—' });
  },

  save() {
    const raw = Number(this.data.wan);
    if (!(raw > 0)) { wx.showToast({ title: '填一个大于 0 的金额（元）', icon: 'none' }); return; }
    const yuan = Math.round(raw * 100) / 100;   // 精确到分
    modal({
      title: '确认修改预付额度',
      content: '新额度 ' + money(yuan) + ' 元（约 ' + (yuan / 10000).toFixed(3) + ' 万元）。看板和库存的资金红线会立刻按这个数算。',
      confirmText: '保存',
      success: m => {
        if (!m.confirm) return;
        this.setData({ saving: true });
        submitFlow('setFundLimit', { fundLimit: yuan }).then(() => {
          this.setData({ saving: false });
          this.okSign('已更新');
          this.load();
        }).catch(err => { this.setData({ saving: false }); alert('没保存成功', err, { form: true }); });   // 2026-09-24 F11 话术（设计复核 202，审核定）①
      }
    });
  }
});
