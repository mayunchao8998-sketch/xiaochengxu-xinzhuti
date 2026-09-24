// 预付额度：领导在这里维护「累计打给建龙的预付货款」（默认 480 万，再打款就往上加）。
// 这不是银行给的信用额度 —— 可用额度 = 这个数 − 累计提货采购额，提货就扣、卖掉不还。
// 存云端（millstock/CONFIG），改完看板、库存两页的红线立即按新额度算。
const { call, alert } = require('../../utils/api.js');
const { submitFlow } = require('../../utils/submitFlow.js');   // 2026-09-24 C2 F11：写动作走三态（提交编号、连点、结果未明、提交时）
const modal = require('../../utils/api.js').modal || (o => wx.showModal(o));   // 走查 E7（桩里没有 modal 时退回系统弹窗）
const { getRole } = require('../../utils/role.js');
const { loadPriced, fundUsed } = require('../../utils/price.js');
const { allocFundBatches, fundLedger } = require('../../utils/fundbatch.js');
const { today, money } = require('../../utils/fmt.js');   // 走查 W5/W6：金额格式化用全项目那一份（手写千分位、负号 U+2212）

// 万元三位小数（马超 2026-09-09 定）
function wan3(n) { const v = Number(n || 0); return (v < 0 ? '−' : '') + (Math.abs(v) / 10000).toFixed(3); }   // 走查 C9：负数用 U+2212
// 预付额度精确到分：两位小数 + 千分位（2026-09-04 用户要求“预付额度准确到分”）——money 见 utils/fmt.js

Page({
  data: {
    // 光斑跟手机倾斜（L7），由 app.js 的 Page 包装统一喂
    gx: 0, gy: 0,

    // 三个业务岗只读：他们要知道额度还剩多少才好判断能不能接单、能不能提货，
    // 但改额度是领导的事。原来整页对所有非客户角色都开着，填完点保存才被服务端拒
    // 「只有领导可以修改预付额度」，而页面上那句说明早就写着「仅负责人可修改」
    // ——按钮却是活的（2026-08-30 巡检抓到的死按钮）。
    canEdit: false,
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
    fbDate: today(), fbAmount: '', fbNote: '', fbPreview: '—', fbSaving: false,
    // 增加 / 冲减 分开点（马超 2026-09-17）：金额一律填正数，方向由这里定
    fbDir: 'add',
    byBatch: false, openingOnly: false,
    // 设计稿（09-17）要的万元字段：顶部合并卡 + 记一笔的「调整后总额度」
    availWan: '', totalWan: '', usedWan: '', batchCount: 0, fbAfterWan: '', fbLimit: 0
  },

  // T3 提交成功：把系统那个灰底小方块换成本页玻璃上描出来的对勾。
  // 组件没挂上（旧版基础库、或页面还没渲染完）就退回 toast，不能因为动效丢了反馈。
  okSign(text) {
    const c = this.selectComponent('#ok');
    if (c) c.play(text); else wx.showToast({ title: text, icon: 'success' });
  },

  onLoad() {
    const r = getRole();
    this.setData({ canEdit: r === 'boss' || r === 'admin' });
    this.load();
  },

  // ★ 2026-09-20：这一页两处报错都写着「下拉刷新重试」，**而这一页根本没有下拉刷新** ——
  // json 里没开 enablePullDownRefresh，页面也没有 onPullDownRefresh。
  // 出错的人照着那句话往下拉，什么也不会发生，他只会以为自己手机卡。
  // **说了有出路就必须真有出路**：两边一起补齐（开手势 + 接住它），文案一个字不用改。
  onPullDownRefresh() { this.load(true); },

  load(fromPull) {
    this.setData({ loading: true, error: '' });
    call('getConfig').then(d => {
      const fl = Number((d && d.fundLimit) || 0);
      const wan = Number((fl / 10000).toFixed(3));   // 大字用的万元，保留三位（马超 2026-09-09 定：万元统一三位小数）
      this.setData({
        loading: false,
        wan: fl ? String(fl) : '', curWan: String(wan),   // 输入框改为按“元”精确录入
        curText: money(fl), previewText: money(fl),
        byName: (d && d.byName) || '', updText: (d && d.updText) || '',
        canSeeBatch: !!(d && d.canSeeBatch),
        hasBatches: !!(d && d.fundBatches && d.fundBatches.length),
        byBatch: !!(d && d.byBatch), openingOnly: !!(d && d.openingOnly),
        totalWan: wan3(fl), fbLimit: fl, batchCount: ((d && d.fundBatches) || []).length
      });
      this._rawBatches = (d && d.fundBatches) || [];
      this.loadUsage(fl);
    }).catch(err => {
      // usageLoading 一起放掉：否则报错下面还挂着「正在算已用额度…」一直不走
      this.setData({ loading: false, usageLoading: false,
        error: '预付额度暂时读不到，下拉刷新或返回重进重试。' });
    }).then(() => {
      // 成功失败都要把下拉的圈收掉，否则它一直转着 —— 人以为还在加载，其实早停了
      if (fromPull) wx.stopPullDownRefresh();
    });
  },

  // 已用 / 可用：全量单据 + 指导价，跟看板同一个函数算，两页必须是一个数
  loadUsage(fl) {
    this.setData({ usageLoading: true, usageErr: '' });
    loadPriced({}).then(({ orders, prices }) => {
      this.renderBatches(orders || [], prices || []);
      const used = fundUsed(orders || [], prices || []);
      const avail = Number(fl || 0) - used;
      this.setData({
        usageLoading: false,
        usedText: money(used), availText: money(avail),
        usedWan: wan3(used), availWan: wan3(avail),
        pct: Number(fl) > 0 ? Math.max(0, Math.round(used / Number(fl) * 100)) : 0,
        over: avail < 0
      });
    }).catch(() => this.setData({
      // 失败时把数清掉并说明白：原来只关转圈，页面留着初值，看着像「额度没用过」（2026-09-18 走查）
      usageLoading: false, usedText: '', availText: '', usedWan: '', availWan: '', pct: 0, over: false,
      usageErr: '已用额度没算出来，下拉刷新重试'
    }));
  },

  // 每批打款各算各的余额：按打款先后依次冲抵，同一车不够扣就拆着扣下一批
  renderBatches(orders, prices) {
    const raw = this._rawBatches || [];
    if (!raw.length) { this.setData({ batches: [], hasBatches: false }); return; }
    const r = allocFundBatches(raw, orders, prices);
    // 「正在用」的那批：最早一个还没用完的
    const curIdx = r.batches.findIndex(function (b) { return b.remain > 0.004; });
    const rows = r.batches.map(function (b, i) {
      return {
        cur: i === curIdx,
        amountWan: wan3(b.amount), usedWan: wan3(b.used), remainWan: wan3(b.remain),
        id: b.id, no: i + 1, date: b.date, note: b.note, byName: b.byName,
        amountText: money(b.amount), usedText: money(b.used), remainText: money(b.remain),
        doneDate: b.doneDate, turnDays: b.turnDays,
        done: b.remain <= 0,
        pct: b.amount > 0 ? Math.min(100, Math.round(b.used / b.amount * 100)) : 0
      };
    });
    // 额度明细·流水（马超 2026-09-16「使用记录、增加记录都弄明白」）：把打款/冲销/提货
    // 按时间排成一条账，每条带「发生前余额 → 发生后余额」。新的在上面。
    const L = fundLedger(raw, orders, prices);
    const evs = L.events.slice().reverse().map(function (e) {
      return {
        date: e.date, label: e.label, add: e.amount >= 0, type: e.type,
        note: e.note || '', code: e.code || '',
        amountText: (e.amount >= 0 ? '+' : '−') + money(Math.abs(e.amount)),
        beforeText: money(e.before), afterText: money(e.after)
      };
    });
    this.setData({
      hasBatches: true, batches: rows,
      fbTotal: money(r.total), fbUsed: money(r.used), fbRemain: money(r.remain),
      fbOver: r.over > 0 ? money(r.over) : '', fbPct: r.pct,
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
  fbSigned() {
    const n = Math.abs(Number(this.data.fbAmount) || 0);
    return this.data.fbDir === 'sub' ? -n : n;
  },
  onFbNote(e) { this.setData({ fbNote: e.detail.value }); },
  onFbAmount(e) {
    const v = String(e.detail.value || '').replace(/^-/, '');
    const n = Math.abs(Number(v) || 0) * (this.data.fbDir === 'sub' ? -1 : 1);
    this.setData({ fbAmount: v, fbPreview: n ? ((n > 0 ? '增加 ' : '冲减 ') + money(Math.abs(n)) + ' 元（约 ' + (Math.abs(n) / 10000).toFixed(3) + ' 万元）') : '—',
      fbAfterWan: n ? wan3(Number(this.data.fbLimit || 0) + n) : '' });
  },

  addBatch() {
    if (this.data.fbSaving) return;
    const amt = this.fbSigned();
    if (!amt) { wx.showToast({ title: '填金额', icon: 'none' }); return; }
    if (!this.data.fbDate) { wx.showToast({ title: '选日期', icon: 'none' }); return; }
    modal({
      title: amt > 0 ? '增加一批预付款' : '冲减额度',
      content: this.data.fbDate + ' · ' + (amt > 0 ? '增加 ' : '冲减 ') + money(Math.abs(amt)) + ' 元。总额度和各批余额会立刻按这个数重算。\n\n保存后不可修改，如需更正请用冲减额度另记一笔。'
        + (this.data.openingOnly ? '\n\n第一次记账，上线前的这几批会一并写进记录，请核对：\n'
          + (this.data.batches || []).map(function (b) { return b.date + ' 打款 ¥' + b.amountText; }).join('\n')
          + '\n不对的话先点取消，告诉运维改。' : ''),
      confirmText: '保存',
      success: m => {
        if (!m.confirm) return;
        this.setData({ fbSaving: true });
        submitFlow('addFundBatch', { date: this.data.fbDate, amount: amt, note: this.data.fbNote })
          .then(() => {
            this.setData({ fbSaving: false, fbAmount: '', fbNote: '', fbPreview: '—' });
            this.okSign('已记上');
            this.load();
          })
          .catch(err => { this.setData({ fbSaving: false }); alert('没保存成功', err, { form: true }); });   // 2026-09-24 F11 话术（设计复核 202，审核定）①
      }
    });
  },

  delBatch(e) {
    if (this.data.fbBusy) return;   // 连点两下第二次会打到已删的 id，弹一串原始报错（走查）
    const id = e.currentTarget.dataset.id;
    const row = (this.data.batches || []).filter(function (x) { return x.id === id; })[0];
    if (!row) return;
    modal({
      title: '删掉这条记录',
      content: row.date + ' · ' + row.amountText + ' 元。删了总额度跟着变小，各批余额重算。',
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
    this.setData({ wan: v, previewText: yuan > 0 ? money(yuan) : '—' });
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
