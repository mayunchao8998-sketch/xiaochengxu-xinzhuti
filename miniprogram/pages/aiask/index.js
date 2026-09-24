// AI 助手：一句话查库存、经营、计划；「帮我做提货申请」只出草稿，去计划页人工核对后自己提交。
// 模型只做意图识别（一次），数据由云函数按岗位查、按模板回答；快捷问题不调模型。
//
// 2026-09-18 设计动效规格：
//   思考态 —— 左边 ai-rig（pose=think）+ 右边胶囊；胶囊里 ✦ 旋转，文字按 1.5s 一条轮播，
//             换句前先把 ✦ 变成绿 ✓ 停 320ms；5 秒还没回来就换成「通常需要几秒，请稍候」。
//   回答   —— 服务端一次性返回，前端 25ms 一个字打出来（40 字/秒）；打字期间不能输入、
//             点屏幕任意处或发送键立刻出全文；数字格/表格/草稿卡等文字打完后整块淡入；
//             打完点一次头，1 秒后气泡下方淡入「复制 · 重答 · 有用」。
//   失败 / 拒答 / 次数用完不打字、不出操作行；历史消息重新渲染不打字；
//   系统开了「减弱动态效果」不打字、不转 ✦（文字轮播保留）。
const { askFull, config } = require('../../utils/ai.js');
const { go } = require('../../utils/go.js');   // 跳转兜底：失败不许静默（全项目一份）
const { getRole } = require('../../utils/role.js');
const { call } = require('../../utils/api.js');
const { submitFlow } = require('../../utils/submitFlow.js');   // 2026-09-24 C2 F11：写动作走三态（提交编号、连点、结果未明、提交时）
const { SPEC_NAMES, SPECS, MAX_CAR_TONS } = require('../../utils/specs.js');

const TOOL_NAME = { getStock: '库存', getMyPlans: '我的计划', getBizSummary: '经营', getMySales: '我的销售', getArrivals: '到货',
  getPrices: '价格', getWxTasks: '提货任务', draftPlan: '提货申请草稿', getDaily: '每日提示',
  stock: '库存', myPlans: '我的计划', bizSummary: '经营', mySales: '我的销售', arrivals: '到货', guidePrice: '价格', wxTasks: '提货任务' };
// 思考态文案：前两条各停 1.5 秒，最后一条常驻到回答到达
const THINKS = ['正在理解问题', '正在查系统数据', '正在整理结果'];
const STEP_MS = 1500;      // 一条停多久
const TICK_MS = 320;       // 换字前绿 ✓ 停多久
const TYPE_MS = 25;        // 每 25ms 一个字 = 40 字/秒
const SCROLL_EVERY = 6;    // 每 6 个字滚一次底
const NOD_MS = 1000;       // 点头一次的时长，点完才淡入操作行
const GOOD_KEY = 'aiGoodMsgs';   // 「有用」只记在本地
let _seq = 0;
const uid = () => 'm' + Date.now() + '_' + (++_seq);
// 系统开了「减弱动态效果」就不做打字机、不转 ✦。字段各版本不一，取得到才算开，取不到当没开。
function reduceMotion() {
  try {
    const i = (wx.getSystemInfoSync ? wx.getSystemInfoSync() : null) || {};
    if (typeof i.enableReduceMotion === 'boolean') return i.enableReduceMotion;
    if (typeof i.reduceMotion === 'boolean') return i.reduceMotion;
  } catch (e) {}
  return false;
}
// 表格行 → 页面上的数字格 / 列表行
function shape(d) {
  const table = Array.isArray(d.table) ? d.table : [];
  const cols = table.length ? Object.keys(table[0]) : [];
  // 1~4 行、且每行只有「项目 + 数字」的，做成数字格；其余做列表
  const grid = table.length && table.length <= 4 && cols.length <= 3 && cols[0] === '项目'
    ? table.map(r => ({ k: r[cols[0]], v: r[cols[cols.length - 1]], u: cols[cols.length - 1] })) : [];
  const rows = grid.length ? [] : table.map(r => ({ k: String(r[cols[0]] === undefined ? '' : r[cols[0]]), v: cols.slice(1).map(c => (r[c] === '' || r[c] === undefined ? '' : r[c]) + (/吨|万元|件|天/.test(c) && r[c] !== '' ? ' ' + c.replace(/现货|在库|库龄/, '') : '')).filter(Boolean).join(' · ') }));
  return { grid, rows };
}

Page({
  data: { gx: 0, gy: 0, on: false, ready: false, offText: '', usedUp: false, leftCalls: null, limitMsg: '', msgs: [], input: '', thinking: false, quicks: [], scrollTo: '',
    greet: null, welcome: [], small: false, live: true,   // live：走查 X4，页面隐藏时停掉背后光晕的旋转
    // 思考胶囊
    thinkText: THINKS[0], thinkOk: false, thinkFlip: false, slow: false, spin: true,
    // 打字机：正在打的那条只改这一个字段，不动 msgs 数组（演练台不支持 setData 的 bracket 路径）
    typing: false, typeText: '', typeId: '', rigId: '', actsId: '', nodN: 0,
    // 草稿表（2026-09-20）：AI 填好的提货申请就在气泡里改、在气泡里提交，不再支人去计划页。
    // specNames 与计划页同一份（utils/specs.js），规格一律选、不手打——钢材规格手打必错，从源头堵。
    specNames: SPEC_NAMES, salesNames: [] },

  // 2026-09-23 待办 5.3：回答下面「查看这辆车 ›」→ 车辆记录页（按自己的范围）
  openLink(e) {
    const url = e.currentTarget.dataset.url;
    if (url) require('../../utils/go.js').go('navigateTo', url, { what: '车辆记录', hard: true });
  },
  onLoad() {
    // 小屏（窗口高 < 700px）：小人缩小、推荐卡片只留标题；能力说明一律完整显示
    let h = 800;
    try { h = (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()).windowHeight || 800; } catch (e) {}
    this.reduce = reduceMotion();
    this.setData({ small: h < 700, spin: !this.reduce });
    // 闻喜库不用 AI（2026-09-18 马超定）：误入时说明白，不显示欢迎态
    if (getRole() === 'wenxi') { this.setData({ ready: true, on: false, offText: '问 AI 未对闻喜库开放' }); return; }
    // 剩余额度由服务端给（leftCalls），前端只显示不计算（2026-09-18）
    config(true).then(c => {
      if (c && c.leftCalls !== null && c.leftCalls !== undefined) {
        this.setData({ leftCalls: c.leftCalls, usedUp: c.leftCalls <= 0 });
      }
      if (!c || !c.on) { this.setData({ ready: true, on: false }); return; }
      this.setData({ ready: true, on: true });
      askFull('quickList').then(r => {
        if (!r.ok) return;
        const d = r.data || {};
        const q = d.quicks || [];
        this.setData({ quicks: q, welcome: d.welcome || q.slice(0, 3), greet: d.greeting || null });
      });
    });
  },
  onShow() { if (!this.data.live) this.setData({ live: true }); },
  // 离开页面：定时器一个不留；正在打的字直接补全（别把半句话留在屏幕上）
  onHide() { this.finishType(true); this.clearTimers(); this.setData({ live: false }); },
  onUnload() { this.finishType(true); this.clearTimers(); },
  clearTimers() {
    [this.thinkT, this.tickT, this.slowT, this.typeT, this.nodT].forEach(t => { if (t) clearTimeout(t); });
    if (this.typeT) clearInterval(this.typeT);
    this.thinkT = this.tickT = this.slowT = this.typeT = this.nodT = null;
  },
  // 新对话：清空，回到欢迎态
  newChat() { if (!this.data.thinking && !this.data.typing) this.setData({ msgs: [], input: '', actsId: '', rigId: '' }); },
  onInput(e) { this.setData({ input: e.detail.value }); },

  push(m) {
    const msgs = this.data.msgs.concat([Object.assign({ id: uid() }, m)]);
    // 走查 J1：新气泡渲染完滚到底，别让它被底部固定输入条挡住（duration 200 有个跟随感）
    this.setData({ msgs, scrollTo: msgs[msgs.length - 1].id }, () => {
      try { if (wx.pageScrollTo) wx.pageScrollTo({ scrollTop: 999999, duration: 200 }); } catch (e) {}
    });
    return msgs[msgs.length - 1].id;
  },
  send() {
    if (this.data.typing) { this.finishType(); return; }   // 打字中点发送 = 先出全文
    const q = String(this.data.input || '').trim();
    if (!q || this.data.thinking) return;
    this.setData({ input: '' });
    this.run({ question: q }, q);
  },
  tapQuick(e) {
    if (this.data.thinking || this.data.typing) return;
    const k = e.currentTarget.dataset.k, label = e.currentTarget.dataset.l;
    // 带 ask 的是「动笔」类建议（写材料、问行情），不走程序直出，直接当普通提问发（2026-09-18）
    const ask = e.currentTarget.dataset.ask;
    if (ask) { this.run({ question: ask }, ask); return; }
    this.run({ quick: k }, label);
  },
  retry(e) {
    const id = e.currentTarget.dataset.id;
    const m = this.data.msgs.find(x => x.id === id);
    if (!m || this.data.thinking || this.data.typing) return;
    // 走查 J40：点了重试就把这条失败气泡的「重试」收起——不然重试出结果后，
    // 上面那条旧失败还挂着一个能点的「重试」，再点一次又发一遍。
    const msgs = this.data.msgs.map(x => x.id === id ? Object.assign({}, x, { canRetry: false }) : x);
    this.setData({ msgs: msgs });
    this.run(m.req, null);
  },
  // 多轮：带最近 6 条纯文字给服务端（服务端还会再截断、只收 user/assistant）
  history() {
    return this.data.msgs.filter(m => m.text && (m.who === 'me' || m.kind === 'answer' || m.kind === 'draft'))
      // 服务端 2026-09-18 已放到 10 轮 × 800 字，这里还卡着 6 × 300，实际生效的是小的那个——
      // 聊到第七句它就忘了前面说的。两边对齐（《AI 现存闸清单》第 9 条）。
      .slice(-10).map(m => ({ role: m.who === 'me' ? 'user' : 'assistant', content: String(m.text).slice(0, 800) }));
  },

  // ── 思考胶囊的文字轮播 ──
  startThink() {
    this.thinkStep = 0;
    this.setData({ thinkText: THINKS[0], thinkOk: false, thinkFlip: false, slow: false });
    this.thinkT = setTimeout(() => this.nextThink(), STEP_MS);
    this.slowT = setTimeout(() => {
      if (this.thinkT) clearTimeout(this.thinkT);
      if (this.tickT) clearTimeout(this.tickT);
      this.thinkT = this.tickT = null;
      this.setData({ slow: true, thinkOk: false, thinkText: '通常需要几秒，请稍候', thinkFlip: !this.data.thinkFlip });
    }, 5000);
  },
  nextThink() {
    this.thinkT = null;
    if (this.thinkStep >= THINKS.length - 1) return;   // 最后一条常驻
    this.setData({ thinkOk: true });                   // ✦ 先变绿 ✓
    this.tickT = setTimeout(() => {
      this.tickT = null;
      this.thinkStep++;
      this.setData({ thinkOk: false, thinkText: THINKS[this.thinkStep], thinkFlip: !this.data.thinkFlip });
      this.thinkT = setTimeout(() => this.nextThink(), STEP_MS);
    }, TICK_MS);
  },
  stopThink() {
    if (this.thinkT) clearTimeout(this.thinkT);
    if (this.tickT) clearTimeout(this.tickT);
    if (this.slowT) clearTimeout(this.slowT);
    this.thinkT = this.tickT = this.slowT = null;
  },

  // ── 打字机 ──
  // 只有「刚到的答案 / 草稿」才打字：失败、拒答、次数用完不打；历史消息重新渲染也不打。
  startType(id, text) {
    const full = String(text || '');
    if (this.reduce || !full) { this.settle(id); return; }
    this.typeFull = full; this.typeN = 0; this.typeCur = id;
    this.setData({ typing: true, typeText: '', typeId: id });
    this.typeT = setInterval(() => {
      this.typeN++;
      if (this.typeN >= this.typeFull.length) { this.finishType(); return; }
      this.setData({ typeText: this.typeFull.slice(0, this.typeN) });
      if (this.typeN % SCROLL_EVERY === 0) this.toBottom();
    }, TYPE_MS);
  },
  // quiet=true：离开页面时补全，不点头、不淡入操作行
  finishType(quiet) {
    if (this.typeT) { clearInterval(this.typeT); this.typeT = null; }
    const id = this.typeCur;
    this.typeCur = null; this.typeFull = ''; this.typeN = 0;
    if (!id) return;
    this.setData({ typing: false, typeText: '', typeId: '' });
    this.settle(id, quiet);
  },
  // 文字落定：结构化内容整块淡入 → 点一次头 → 1 秒后淡入「查了：…」和操作行
  settle(id, quiet) {
    this.setData({ msgs: this.data.msgs.map(m => (m.id === id ? Object.assign({}, m, { done: true }) : m)) });
    this.toBottom();
    if (quiet) { this.showActs(id); return; }
    this.setData({ nodN: this.data.nodN + 1 });
    if (this.nodT) clearTimeout(this.nodT);
    this.nodT = setTimeout(() => { this.nodT = null; this.showActs(id); }, this.reduce ? 0 : NOD_MS);
  },
  showActs(id) {
    this.setData({ msgs: this.data.msgs.map(m => (m.id === id ? Object.assign({}, m, { foot: true }) : m)), actsId: id });
  },
  // 点屏幕任意处：正在打字就立刻出全文
  skipType() { if (this.data.typing) this.finishType(); },
  toBottom() {
    try { if (wx.pageScrollTo) wx.pageScrollTo({ scrollTop: 999999, duration: 0 }); } catch (e) {}
  },

  // ── 操作行 ──
  copyMsg(e) {
    const m = this.data.msgs.find(x => x.id === e.currentTarget.dataset.id);
    if (!m) return;
    try { wx.setClipboardData({ data: String(m.text || ''), success: () => wx.showToast({ title: '已复制', icon: 'none' }) }); } catch (err) {}
  },
  markGood(e) {
    const id = e.currentTarget.dataset.id;
    const m = this.data.msgs.find(x => x.id === id);
    if (!m || m.good) return;
    this.setData({ msgs: this.data.msgs.map(x => (x.id === id ? Object.assign({}, x, { good: true }) : x)) });
    try {
      const had = wx.getStorageSync(GOOD_KEY) || [];
      wx.setStorageSync(GOOD_KEY, (Array.isArray(had) ? had : []).concat([{ at: Date.now(), text: String(m.text || '').slice(0, 120) }]).slice(-50));
    } catch (err) {}
    wx.showToast({ title: '谢谢反馈', icon: 'none' });
  },

  run(req, userText) {
    if (req.question && !req.history) req = Object.assign({}, req, { history: this.history() });
    this.finishType(true);
    this.stopThink();
    if (userText) this.push({ who: 'me', text: userText });
    this.setData({ thinking: true, actsId: '', scrollTo: 'thinking' });   // 重答时旧的那条不再显示操作行
    this.startThink();
    // ★ 2026-09-20 补 .catch（见下面链尾）：原来整条链**没有 catch** ——
    // 网络一断，thinking 一直是 true，那三个点永远在跳，输入框也一直禁着。
    // 他等不到答案、也没法再问，只能杀掉小程序重进。**转圈必须有尽头。**
    askFull('assistant', req).then(r => {
      this.stopThink();
      this.setData({ thinking: false });
      if (!r || !r.ok) {
        const text = r && r.limit ? '今天的次数用完了，明天再来' : (r && r.off ? '这个功能暂未开放' : '暂时没查到，请稍后再试');
        // 走查 J17：次数用完就别让人继续发了——输入框禁掉、占位说明白、发送键和快捷问题一起变灰
        if (r && r.limit) this.setData({ usedUp: true, input: '', limitMsg: String(r.msg || '') });
        // 失败 / 次数用完：不打字、不出操作行（失败仍留「重答」）
        this.push({ who: 'ai', kind: 'fail', text, req, canRetry: !(r && (r.limit || r.off)), done: true, foot: true });
        this.toBottom();
        return;
      }
      const d = r.data || {};
      if (d.quicks && d.quicks.length) this.setData({ quicks: d.quicks });
      if (d.refused) {   // 拒答：不打字、不出操作行
        this.push({ who: 'ai', kind: 'refused', text: d.text, sug: (d.quicks || this.data.quicks).slice(0, 3), done: true, foot: true });
        this.toBottom();
        return;
      }
      if (d.draft) {
        const dr = d.draft;
        // 2026-09-20：草稿在气泡里就是一张能改能提交的表（规格见 docs/规格-问AI里直接给表-20260920.md）。
        // 老的只读清单 lines 保留下发——历史消息、复制全文还在用它，删了会连带坏掉。
        const form = this.mkForm(dr);
        // 客户本人的草稿不列「客户」这一行（没有要填的，免得看到「待补」以为漏了）
        const showCust = !!dr.customerName || getRole() !== 'guest';
        const lines = [
          { k: '规格与吨数', v: (dr.rows || []).filter(x => x.spec).map(x => x.spec + (x.weight ? ' ' + x.weight + ' 吨' : '') + (x.pieces ? ' ' + x.pieces + ' 件' : '')).join('；') },
          { k: '客户', v: dr.customerName }, { k: '项目', v: dr.projectName }, { k: '地址', v: dr.address }, { k: '计划日期', v: dr.planDate },
          { k: '车牌', v: dr.truckNo }, { k: '司机', v: dr.driver }, { k: '司机电话', v: dr.driverPhone ? require('../../utils/fmt.js').maskPhone(dr.driverPhone) : '' }   // 走查 P6：草稿卡只显示打码号，草稿本身仍带原号
        ].filter(x => x.k !== '客户' || showCust);
        const id = this.push({ who: 'ai', kind: 'draft', text: d.text, lines, draft: dr, form: form, req, done: false, foot: false });
        if (!this.data.salesNames.length) this.loadSalesNames();
        this.setData({ rigId: id });
        this.startType(id, d.text);
        return;
      }
      const s = shape(d);
      const used = (d.steps || []).filter(x => !x.denied).map(x => TOOL_NAME[x.tool]).filter(Boolean);
      const id = this.push({ who: 'ai', kind: 'answer', text: d.text, grid: s.grid, rows: s.rows, req, done: false, foot: false, links: d.links || [],   // 2026-09-23 待办 5.3
        used: Array.from(new Set(used.length ? used : (d.intent && TOOL_NAME[d.intent] ? [TOOL_NAME[d.intent]] : []))).join('、') });
      this.setData({ rigId: id });
      this.startType(id, d.text);
    }).catch(err => {
      // ★ 2026-09-20：整条链原来没有 catch。网络一断，thinking 永远是 true ——
      // 三个点一直跳、输入框一直禁着，他等不到答案也没法再问，只能杀掉小程序重进。
      // **转圈必须有尽头。** 收尾照 r.ok 为假那一支的形状：停转圈、放开输入、留一条能「重答」的失败气泡。
      console.error('[aiask] askFull 失败', err);
      this.stopThink();
      this.setData({ thinking: false });
      this.push({ who: 'ai', kind: 'fail', text: '没能连上，检查一下网络再点「重答」。',
                  req, canRetry: true, done: true, foot: true });
      this.toBottom();
    });
  },
  // ── 草稿表（2026-09-20）─────────────────────────────────────────────
  // 红线没碰：**表是 AI 给的、数是他改的、提交是他点的**。提交走现有 submitPlan，
  // 服务端校验一条不减（api:3196 起：每行单价、项目名称、项目地点、业务经理、库存闸、司机四项）。
  // 表里的字段是照着那些校验补齐的——**少一项，按钮点下去必被服务端拒**，用户会以为功能坏了。
  loadSalesNames() {
    call('qSalesNames').then(names => {
      this.setData({ salesNames: (names || []).filter(Boolean).slice(0, 50) });
    }).catch(() => {});   // 取不到就让他手填那格，不拦提交
  },
  // 草稿 → 表。specAI/specLow 两个标注沿用 ai-confirm 那一套（✦＝AI 填的、标黄＝没把握），不新造符号
  mkForm(dr) {
    const rows = (dr.rows || []).map((r, i) => this.mkRow(r, i));
    if (!rows.length) rows.push(this.mkRow(null, 0));   // 没认出规格也给一张空表：AI 交白卷不能再派活给人
    return {
      cars: [{
        truckNo: dr.truckNo || '', driver: dr.driver || '', driverPhone: dr.driverPhone || '', driverIdNo: '',
        aiTruck: !!dr.truckNo, aiDriver: !!dr.driver, aiPhone: !!dr.driverPhone,
        rows: rows
      }],
      planDate: dr.planDate || '', aiDate: !!dr.planDate,
      projectName: dr.projectName || '', aiProject: !!dr.projectName,
      address: dr.address || '', aiAddress: !!dr.address,
      customerName: dr.customerName || '', staff: getRole() !== 'guest',
      salesManager: '', err: '', busy: false, okCode: ''
    };
  },
  mkRow(r, i) {
    const spec = (r && r.spec) || '';
    const idx = SPEC_NAMES.indexOf(spec);
    return {
      uid: 'r' + Date.now() + '_' + i + '_' + Math.floor(Math.random() * 1000),
      spec: idx >= 0 ? spec : '', specIndex: idx >= 0 ? idx : -1,
      specAI: idx >= 0, specLow: idx < 0,          // 没认出来的整格标黄，让他点一下选
      pieces: (r && r.pieces) ? String(r.pieces) : '',
      weight: (r && r.weight) ? String(r.weight) : '',
      price: ''                                     // 单价 AI 不猜（api:3199 每行必填，猜错就是报错价）
    };
  },
  _form(id) {
    const i = this.data.msgs.findIndex(x => x.id === id);
    if (i < 0) return null;
    const m = this.data.msgs[i];
    if (!m.form) return null;
    return { i: i, m: m, form: JSON.parse(JSON.stringify(m.form)) };
  },
  _put(i, form) { this.setData({ ['msgs[' + i + '].form']: form }); },
  onDraftSpec(e) {
    const d = e.currentTarget.dataset, f = this._form(d.id); if (!f) return;
    const n = Number(e.detail.value);
    const row = f.form.cars[Number(d.ci)].rows[Number(d.ri)];
    row.spec = SPEC_NAMES[n] || ''; row.specIndex = n; row.specLow = false; row.specAI = false;   // 他自己选的，不再打 ✦
    this._put(f.i, f.form);
  },
  onDraftCell(e) {
    const d = e.currentTarget.dataset, f = this._form(d.id); if (!f) return;
    f.form.cars[Number(d.ci)].rows[Number(d.ri)][d.k] = e.detail.value;
    f.form.err = '';
    this._put(f.i, f.form);
  },
  onDraftField(e) {
    const d = e.currentTarget.dataset, f = this._form(d.id); if (!f) return;
    f.form[d.k] = e.detail.value; f.form.err = '';
    this._put(f.i, f.form);
  },
  onDraftCar(e) {
    const d = e.currentTarget.dataset, f = this._form(d.id); if (!f) return;
    f.form.cars[Number(d.ci)][d.k] = e.detail.value; f.form.err = '';
    this._put(f.i, f.form);
  },
  onDraftSales(e) {
    const d = e.currentTarget.dataset, f = this._form(d.id); if (!f) return;
    f.form.salesManager = this.data.salesNames[Number(e.detail.value)] || ''; f.form.err = '';
    this._put(f.i, f.form);
  },
  onDraftAddRow(e) {
    const d = e.currentTarget.dataset, f = this._form(d.id); if (!f) return;
    f.form.cars[Number(d.ci)].rows.push(this.mkRow(null, f.form.cars[Number(d.ci)].rows.length));
    this._put(f.i, f.form);
  },
  onDraftDelRow(e) {
    const d = e.currentTarget.dataset, f = this._form(d.id); if (!f) return;
    const car = f.form.cars[Number(d.ci)];
    if (car.rows.length <= 1) { f.form.err = '一辆车至少留一行货'; this._put(f.i, f.form); return; }
    car.rows.splice(Number(d.ri), 1);
    this._put(f.i, f.form);
  },
  // 多车：一张表按车分段（一张计划就是一张计划，不拆两张表——界面和数据的形状要一致）。
  // AI 草稿目前只产单车（assistant.js:118 是平铺的 truckNo/driver/driverPhone），第 2 车起他自己填。
  onDraftAddCar(e) {
    const d = e.currentTarget.dataset, f = this._form(d.id); if (!f) return;
    if (f.form.cars.length >= 20) { f.form.err = '一张计划最多 20 辆车'; this._put(f.i, f.form); return; }
    f.form.cars.push({ truckNo: '', driver: '', driverPhone: '', driverIdNo: '', rows: [this.mkRow(null, 0)] });
    this._put(f.i, f.form);
  },
  onDraftDelCar(e) {
    const d = e.currentTarget.dataset, f = this._form(d.id); if (!f) return;
    if (f.form.cars.length <= 1) return;
    f.form.cars.splice(Number(d.ci), 1);
    this._put(f.i, f.form);
  },

  // 提交：就地走现有 submitPlan，一个参数不改、一条服务端校验不减。
  // 本地先拦一遍只为给人话（服务端的报错是给系统看的），拦不住的照样由服务端拒。
  onDraftSubmit(e) {
    const d = e.currentTarget.dataset, f = this._form(d.id); if (!f) return;
    const form = f.form;
    if (form.busy || form.okCode) return;                       // 防连点、提交过就不再提
    const cars = [];
    for (let ci = 0; ci < form.cars.length; ci++) {
      const c = form.cars[ci], tag = form.cars.length > 1 ? ('第 ' + (ci + 1) + ' 车') : '';
      const good = (c.rows || []).filter(r => r.spec && Number(r.weight) > 0);
      const half = (c.rows || []).filter(r => (r.spec || r.pieces || r.weight) && !(r.spec && Number(r.weight) > 0));
      if (half.length) { form.err = tag + '有 ' + half.length + ' 行没填齐（选规格、填吨数）'; this._put(f.i, form); return; }
      if (!good.length) { form.err = tag + '还没有货：选个规格、填上吨数'; this._put(f.i, form); return; }
      const nop = good.filter(r => !(Number(r.price) > 0));
      if (nop.length) { form.err = tag + '有 ' + nop.length + ' 行没填单价，没单价出不了单'; this._put(f.i, form); return; }
      const tons = good.reduce((a, r) => a + Number(r.weight || 0), 0);
      if (tons > MAX_CAR_TONS + 0.0005) { form.err = tag + '装了 ' + tons.toFixed(3) + ' 吨，超 ' + MAX_CAR_TONS + ' 吨上限，减一点或再加一车'; this._put(f.i, form); return; }
      // 司机四项：填了车牌就四项全要（api:3120 normPlanTrucks 同口径），一项没填也行（那就都别填）
      const any = c.truckNo || c.driver || c.driverPhone || c.driverIdNo;
      if (any) {
        const miss = [];
        if (!c.truckNo) miss.push('车牌'); if (!c.driver) miss.push('司机姓名');
        if (!c.driverPhone) miss.push('电话'); if (!c.driverIdNo) miss.push('证件号');
        if (miss.length) { form.err = tag + '车牌司机要么都不填、要么填齐：缺 ' + miss.join('、'); this._put(f.i, form); return; }
      }
      cars.push({
        truckNo: String(c.truckNo || '').trim(), driver: String(c.driver || '').trim(),
        driverPhone: String(c.driverPhone || '').trim(), driverIdNo: String(c.driverIdNo || '').trim(),
        rows: good.map(r => ({
          cat: (SPECS.filter(x => x.name === r.spec)[0] || {}).cat || '螺纹钢',
          spec: r.spec, weight: Number(r.weight), pieces: Number(r.pieces) || 0,
          quotePrice: Number(r.price) || 0
        }))
      });
    }
    if (form.staff && !String(form.customerName || '').trim()) { form.err = '请填写客户名称'; this._put(f.i, form); return; }
    if (!String(form.salesManager || '').trim()) { form.err = form.staff ? '请填写业务经理姓名' : '请选择你对接的业务经理'; this._put(f.i, form); return; }
    if (!String(form.projectName || '').trim()) { form.err = '请填写项目名称'; this._put(f.i, form); return; }
    if (!String(form.address || '').trim()) { form.err = '请填写项目地点'; this._put(f.i, form); return; }

    form.busy = true; form.err = ''; this._put(f.i, form);
    submitFlow('submitPlan', {
      trucks: cars, mode: 'out', delivery: 'self',
      customerName: form.staff ? String(form.customerName || '').trim() : '',
      projectName: String(form.projectName || '').trim(),
      address: String(form.address || '').trim(),
      salesManager: String(form.salesManager || '').trim(),
      planDate: form.planDate || ''
    }).then(res => {
      const g = this._form(d.id); if (!g) return;
      // 成功：这条气泡原地换成结果态，不跳页、不关页（他人就在这儿）
      g.form.busy = false;
      g.form.okCode = (res && (res.schemeCode || res.code)) || '已提交';
      this._put(g.i, g.form);
    }).catch(err => {
      const g = this._form(d.id); if (!g) return;
      // 失败：就地写在表上、表原样留着（他填的数一个不丢），不用 toast 一闪而过
      g.form.busy = false;
      g.form.err = String((err && (err.msg || err.errMsg || err.message)) || '提交失败，再试一次');
      this._put(g.i, g.form);
    });
  },
  // 提交完发现填错了：把这张表放回可编辑态，原样接着改（容错——有油门就得有刹车）。
  // 已提交的那张计划他可以在「我的计划」里撤回/改；这里给的是"再提一张"的路，不假装能改已提交的单。
  onDraftAgain(e) {
    const d = e.currentTarget.dataset, f = this._form(d.id); if (!f) return;
    f.form.okCode = ''; f.form.err = '';
    this._put(f.i, f.form);
  },

  // 草稿只带去计划页预填，提交由人在计划页自己点
  goPlan(e) {
    const m = this.data.msgs.find(x => x.id === e.currentTarget.dataset.id);
    if (!m) return;
    try { wx.setStorageSync('aiPlanDraft', { at: Date.now(), draft: m.draft }); } catch (err) {}
    const url = '/pages/plan/index?ai=1&from=aiask';   // 计划页只在带这个参数时读草稿；2026-09-24 C2 口径审核补：进提计划带 from=
    // 2026-09-20：客户那一支原来是**裸的 reLaunch**（没有 fail）—— 而草稿刚存进本地，
    // 跳不过去他就停在对话页上，以为 AI 没把表给他。业务岗那一支本来就有兜底，不动。
    // 2026-09-23 待办 2.1：客户也走 navigateTo（原来 reLaunch 把对话页清掉了，返回回不到 AI）；跳不过去（栈满）再 reLaunch 兜底
    go('navigateTo', url, { what: '提计划页', hard: true });   // 2026-09-24 C13-7：走 go.js（栈满 redirectTo 同一页），不 fail → reLaunch 清栈（R10）
  }
});
