// 一键导入建龙表：一个上传口，自动认是发货明细还是结算单，走各自的路
// 发货明细 → 建入库单（有量无价）；结算单 → 转去结算页比对回填（有价）
const { call, dropCache, modal } = require('../../utils/api.js');
const { submitFlow } = require('../../utils/submitFlow.js');   // 2026-09-24 C2 F11：写动作走三态（提交编号、连点、结果未明、提交时）
const { go } = require('../../utils/go.js');   // 跳转兜底：失败不许静默（全项目一份）
const { okSize } = require('../../utils/filesize.js');   // 选文件后、上传前的大小闸
const { exportXls } = require('../../utils/xls.js');
const AI = require('../../utils/ai.js');

const WAREHOUSES = ['闻喜承岳库'];
const CATS = ['螺纹钢', '盘螺', '高线'];

function fx(n, d) { return Number(n || 0).toFixed(d === undefined ? 3 : d); }

// 时间一律北京时间，不看手机时区（utils/fmt.js 立的规矩）。留着壳子是因为
// 这页多处调用，直接转发过去最省事。
const { today: fmtToday } = require('../../utils/fmt.js');
const { getRole, isPurchase, isKeeper } = require('../../utils/role.js');
function today() { return fmtToday(); }
function _todayLocal_unused() {
  const d = new Date();
  const p = n => (n < 10 ? '0' : '') + n;
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

Page({
  // ── 2026-09-23 待办 4.3：库房台账对不上的（异常待办）列在这页上半段，库管就地处理；领导 / 运维只看 ──
  // 差在哪写清、点回那张单；「处理完」必须写一句怎么处理的（留痕）。一张单都不改、不拦（事后只能记）。
  onShow() {
    const r = getRole();
    if (['keeper', 'boss', 'admin'].indexOf(r) < 0) return;
    this.setData({ rxCanResolve: r === 'keeper' || r === 'admin' });
    call('qReconExceptions').then(list => this.setData({ rxList: (list || []).map(x => Object.assign({}, x, {
      ledgerText: Number(x.ledgerW || 0).toFixed(3), systemText: Number(x.systemW || 0).toFixed(3) })) }))
      .catch(() => this.setData({ rxList: [] }));
  },
  openRxOrder(e) {
    const id = e.currentTarget.dataset.id;
    if (id) go('navigateTo', '/pages/detail/index?id=' + id + '&from=import', { what: '单据详情', hard: true });   // 2026-09-24 C13-2：进详情带 from=（地图 R4）
  },
  openRx(e) { this.setData({ rxOpen: true, rxId: e.currentTarget.dataset.id, rxNote: '', rxErr: '' }); },
  closeRx() { if (!this.data.rxBusy) this.setData({ rxOpen: false }); },
  onRxNote(e) { this.setData({ rxNote: e.detail.value, rxErr: '' }); },
  resolveRx() {
    const note = String(this.data.rxNote || '').trim();
    if (this.data.rxBusy || !this.data.rxId) return;
    if (note.length < 2) { this.setData({ rxErr: '写一句怎么处理的（半年后翻账要靠它）' }); return; }
    this.setData({ rxBusy: true });
    submitFlow('resolveReconException', { id: this.data.rxId, note: note }).then(() => {
      this.setData({ rxBusy: false, rxOpen: false, rxList: (this.data.rxList || []).filter(x => x._id !== this.data.rxId) });
      wx.showToast({ title: '已销号', icon: 'success' });
    }).catch(err => this.setData({ rxBusy: false, rxErr: String((err && err.message) || err) }));
  },
  data: {
    rxList: [], rxCanResolve: false, rxOpen: false, rxId: '', rxNote: '', rxErr: '', rxBusy: false,   // 2026-09-23 待办 4.3
    // 结算对账弹层（2026-09-20 弹层化）：认出是建龙结算单后就地比对、回填
    seOpen: false, seWrite: false, seFile: '', seName: '',
    // 光斑跟手机倾斜（L7），由 app.js 的 Page 包装统一喂
    gx: 0, gy: 0,

    fileName: '',
    step: 'pick',        // pick | preview | done
    busy: false,
    error: '',
    kind: '',
    reconResult: null,
    reconBusy: false,
    rows: [],
    stat: null,
    warehouses: WAREHOUSES,
    whIndex: 0,
    result: null,
    // 每日报价
    priceDate: today(),
    spread: '103',
    priceRows: [],
    priceStat: null,
    dateFromSheet: false,
    missPriceDates: [],
    missPriceText: '',
    cats: CATS,
    ocrNoHeader: false
  },

  // T3 提交成功：把系统那个灰底小方块换成本页玻璃上描出来的对勾。
  // 组件没挂上（旧版基础库、或页面还没渲染完）就退回 toast，不能因为动效丢了反馈。
  okSign(text) {
    const c = this.selectComponent('#ok');
    if (c) c.play(text); else wx.showToast({ title: text, icon: 'success' });
  },

  // 从聊天记录里选：Excel 或转发的图片都能选（报价表常是群里转发的截图）
  choose() {
    // 走查 J22：已经识别出内容、正在核对时，再点选文件会把这一份直接清掉。先确认。
    if (this.data.stat || (this.data.rows && this.data.rows.length)) {
      modal({
        title: '换一份文件？', content: '当前这份「' + (this.data.fileName || '') + '」的识别结果会清掉，重新选。',
        confirmText: '换一份', success: m => { if (m.confirm) this._doChoose(); }
      });
      return;
    }
    this._doChoose();
  },
  _doChoose() {
    wx.chooseMessageFile({
      count: 1, type: 'all',
      success: res => {
        const f = res.tempFiles[0];
        if (!okSize(f, '入库/报价表')) return;   // 大小闸（2026-09-20，utils/filesize.js 全项目一份）
        this.setData({ fileName: f.name, error: '', step: 'pick', rows: [], stat: null, kind: '' });
        this.upload(f, f.name);
      },
      fail: () => {}
    });
  },

  // 从相册/拍照选报价图（截图一般存在相册里）
  choosePic() {
    wx.chooseMedia({
      count: 1, mediaType: ['image'], sourceType: ['album', 'camera'], sizeType: ['original'],
      success: res => {
        const f = res.tempFiles[0];
        const name = '报价图片.png';
        this.setData({ fileName: name, error: '', step: 'pick', rows: [], stat: null, kind: '' });
        this.upload({ path: f.tempFilePath, name: name }, name);
      },
      fail: () => {}
    });
  },

  // 文件名里读日期："8.13 报价" → 2026-08-13
  // 三个分支统一走真日期校验（不只查形状）：2026-15-30、2026-02-30 这类都拒掉。
  dateFromName(nm) {
    const s = String(nm || '').replace(/\.[a-zA-Z0-9]+$/, '');
    const y = new Date().getFullYear();
    const real = (yy, mo, da) => {
      const d = new Date(yy, mo - 1, da);
      return d.getFullYear() === yy && d.getMonth() === mo - 1 && d.getDate() === da;
    };
    const fmt = (yy, mo, da) => yy + '-' + ('0' + mo).slice(-2) + '-' + ('0' + da).slice(-2);
    // 分隔符必须存在。原来写成 [.\-_年]? 可选，「指导价2026-08.jpg」会回溯成
    // 年=2026 月=0 日=8，拼出 2026-00-08 —— 形状合法、Date 认不出，一路存进库白存一天。
    let m = s.match(/(20\d{2})[.\-_年](\d{1,2})[.\-_月](\d{1,2})/);
    if (m && real(Number(m[1]), Number(m[2]), Number(m[3]))) return fmt(Number(m[1]), Number(m[2]), Number(m[3]));
    // 紧凑 8 位「20260821」
    m = s.match(/(?:^|[^\d])(20\d{2})(\d{2})(\d{2})(?![\d])/);
    if (m && real(Number(m[1]), Number(m[2]), Number(m[3]))) return m[1] + '-' + m[2] + '-' + m[3];
    m = s.match(/(?:^|[^\d])(\d{1,2})[.\-_月](\d{1,2})(?:[^\d]|$)/);
    if (m && real(y, Number(m[1]), Number(m[2]))) return fmt(y, Number(m[1]), Number(m[2]));
    return '';
  },

  upload(f, name) {
    this.setData({ busy: true, aiKindTip: '', cfShow: false });
    this._aiPrice = null;
    this._fileID = '';   // 旧文件的 AI 猜测回来时对不上号，就不会挂到这次的错误下面
    wx.showLoading({ title: '上传中', mask: true });
    const nm = String(name || f.name || '');
    const ext = (nm.split('.').pop() || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const isImg = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp'].indexOf(ext) >= 0;
    wx.cloud.uploadFile({
      cloudPath: (isImg ? 'ocr/' : 'ship/') + Date.now() + '.' + (ext || 'xlsx'),
      filePath: f.path
    })
    .then(r => {
      this._fileID = r.fileID;
      // 图片走 OCR：识别 → 逐条给人核对 → 确认后才入库
      if (isImg) {
        wx.showLoading({ title: '识别图片中', mask: true });
        return this.fn({ action: 'ocrPrice', fileID: r.fileID }).then(d => {
          wx.hideLoading();
          const sp = Number(this.data.spread) || 103;
          // 生效日期以报价表内读到的为准（这是规矩：报价表生效日期自表内读取）；
          // 文件名只做兜底。原来反过来，文件名里的「v1.2」「3.5吨」会被当日期压掉表内真日期。
          const guess = d.sheetDate || this.dateFromName(nm) || '';
          this.setData({
            busy: false, kind: 'price', step: 'ocrConfirm',
            ocrNoHeader: !!d.noHeader,
            priceStat: d.stat,
            priceDate: guess || this.data.priceDate,
            dateFromSheet: !!d.sheetDate,
            priceRows: (d.rows || []).map((row, i) => ({
              uid: 'p' + i,   // 稳定唯一键：删/改行时受控输入框不会按位置错位
              diameter: row.diameter,
              category: row.category,
              catIndex: Math.max(0, CATS.indexOf(row.category)),
              label: row.label,
              mill: row.mill === '' ? '' : Number(row.mill),
              net: (row.net === '' || row.net === undefined) ? '' : Number(row.net),
              candidates: (row.candidates || []).filter(v => v !== row.mill),
              price: row.mill === '' ? '' : Math.round((Number(row.mill) - sp) * 100) / 100
            }))
          });
          this.aiPriceShadow(r.fileID);
        });
      }
      wx.showLoading({ title: '识别中', mask: true });
      return this.fn({ action: 'sniff', fileID: this._fileID });
    })
    .then(d => {
      if (!d) return;   // 图片路已处理完
      if (d.kind === 'warehouseRecon') {
        wx.hideLoading();
        var wr = getRole();
        if (wr !== 'keeper' && wr !== 'admin') {
          this.setData({ busy: false, error: '这是库房台账，由库管或运维核对' });
          return;
        }
        this.setData({ busy: false, kind: 'warehouseRecon' });
        return;
      }
      if (d.kind === 'settlement') {
        wx.hideLoading();
        this.setData({ busy: false, kind: 'settlement' });
        // 文件已经传上去了，没必要让用户去结算页再选一遍——
        // 把 fileID 交给结算页，它一进去就自动比对
        const app = getApp();
        app.globalData = app.globalData || {};
        app.globalData.settleFileID = this._fileID;
        app.globalData.settleFileName = this.data.fileName;
        // 2026-09-19 撤自动跳（用户原话：「给人一种莫名奇妙就弹出一个页面的感觉」）：
        // 用户没点任何东西就被 700ms 后甩到结算页——这就是字面意义上的"莫名其妙弹出一个页面"。
        // 改成留在原地，卡上给一个明确的「去对结算 ›」让他自己点（这次是真跳走，所以 › 留着）。
        // 文件已经传上云了，fileID 照旧交给结算页，他点过去还是一进门就自动比对，少传一遍。
        return;
      }
      if (d.kind === 'sfc') {
        // 收发存报表不用导入：系统按入库、出库记录自动填，转去报表页选期间导出
        wx.hideLoading();
        this.setData({ busy: false, kind: 'sfc' });
        // 走查 R6：收发存报表只有库管、领导、运维能出；别的岗位原地说明，不跳过去看空页
        const r = getRole();
        if (r !== 'keeper' && r !== 'boss' && r !== 'admin') {
          this.setData({ error: '这是收发存报表，由库管在「我的」里导出' });
          return;
        }
        // 2026-09-20 撤自动跳（同结算单那处）：toast 也一并撤——「转去生成」是在预告一个不再发生的跳转。
        // 卡上给「去生成报表 ›」自己点。岗位判定保持现状：非库管/领导/运维原地说明、不跳过去看空页。
        return;
      }
      if (d.kind === 'plan') {
        wx.hideLoading();
        this.setData({ busy: false, kind: 'plan' });
        // 跟结算单一个道理：文件已经传上云了，别让人再去计划页选一遍
        const app2 = getApp();
        app2.globalData = app2.globalData || {};
        app2.globalData.planFileID = this._fileID;
        app2.globalData.planFileName = this.data.fileName;
        // 2026-09-20 撤自动跳 + 撤 toast（同上）。fileID 照旧交给计划页，点过去不用再选一遍。
        return;
      }
      if (d.kind === 'price') {
        wx.showLoading({ title: '解析中', mask: true });
        return this.fn({
          action: 'priceParse', fileID: this._fileID, spread: Number(this.data.spread)
        }).then(p => {
          const sp = Number(this.data.spread) || 103;
          // 统一成可编辑形状（uid/catIndex/candidates），这样万一自动保存被拒（最常见是生效日期
          // 落在周六日、规则要求改成当周周五），也能把识别到的行原样显示出来让人改日期再存，绝不留白页。
          const rows = (p.rows || []).map((row, i) => ({
            uid: 'x' + i,
            diameter: row.diameter,
            category: row.category,
            catIndex: Math.max(0, CATS.indexOf(row.category)),
            label: row.label,
            mill: (row.mill === '' || row.mill === undefined) ? '' : Number(row.mill),
            candidates: [],
            price: (row.price !== undefined && row.price !== '') ? row.price
              : ((row.mill === '' || row.mill === undefined) ? '' : Math.round((Number(row.mill) - sp) * 100) / 100)
          }));
          // 日期以报价表自己带的为准
          this.setData({
            kind: 'price', priceRows: rows, priceStat: p.stat,
            priceDate: p.sheetDate || this.data.priceDate,
            dateFromSheet: !!p.sheetDate
          });
          // 报价表天天都要存，不问"要不要保存"——传了就是要存（失败时下方会转成核对视图让人改了再存）。
          // **但日期没从表里认出来时不许自动存**（2026-09-02）：原来会拿"今天"顶上直接落库，
          // 传的是 8-28 的报价、当天是 9-01，价就挂到 9-01 那期去了，页面照样显示「已存 16 条」，
          // 谁也发现不了，取价从此按错的日子走。认不出就停下来让人把日期定死再存。
          if (!p.sheetDate) {
            this.setData({
              busy: false, step: 'ocrConfirm',
              error: '没从报价单上认出生效日期。请把上面的「生效日期」改成这张报价单上写的那一天，再点保存——不要用今天顶替，日期错一天，取价就全错。'
            });
            return Promise.resolve();
          }
          // 2026-09-09 第 25 条（马超：按建议来）：扫完不再悄悄落库，先弹一框让人核一眼再存——
          // 识别错一档，全天取价就错一档，而且没人会发现。框里给日期、档数和前几档；「核对」进逐条视图改了再存。
          wx.hideLoading();
          const self = this;
          const peek = rows.slice(0, 5).map(function (r) {
            return (r.category === '螺纹钢' ? 'Φ' : (r.category + 'Φ')) + r.diameter + ' ' + (r.mill === '' ? '—' : r.mill);
          }).join(' · ');
          this.setData({ busy: false });
          return new Promise(function (resolve) {
            modal({
              title: '识别到 ' + rows.length + ' 档 · 生效 ' + self.data.priceDate,
              content: '建龙价：' + peek + (rows.length > 5 ? ' · …' : '') + '\n核一眼没错就存',
              confirmText: '存入', cancelText: '核对',
              success: function (m) {
                if (m.confirm) {
                  wx.showLoading({ title: '保存中', mask: true });
                  resolve(self.doSavePrice(true));
                } else {
                  self.setData({ step: 'ocrConfirm' });
                  resolve();
                }
              },
              fail: function () { self.setData({ step: 'ocrConfirm' }); resolve(); }
            });
          });
        });
      }
      wx.showLoading({ title: '解析中', mask: true });
      return this.fn({ action: 'shipParse', fileID: this._fileID }).then(p => {
        wx.hideLoading();
        this.setData({
          busy: false, kind: 'shipment', step: 'preview',
          rows: p.rows.map((r, i) => Object.assign({}, r, {
            uid: 'sh' + i,   // 一个发货通知单号可能多条明细行，不能用 ticketNo 当 key（重复→节点被合并、漏显示）
            w: fx(r.weight),
            // 定价日期 = 出厂日期，这里标出这一车实际会按哪一期报价算
            priceDate: (p.priceCov || {})[r.date] || ''
          })),
          missPriceDates: p.missPriceDates || [],
          missPriceText: (p.missPriceDates || []).join('、'),   // 视图直接用这个，别把数组渲染进句子（逗号无空格、不好看）
          stat: Object.assign({}, p.stat, {
            weight: fx(p.stat.weight), allWeight: fx(p.stat.allWeight)
          })
        });
      });
    })
    .catch(err => {
      wx.hideLoading();
      const msg = String((err && err.message) || err);
      this.setData({ busy: false, error: msg });
      if (!isImg && this._fileID && msg.indexOf('认不出') >= 0) this.aiSheetKind(this._fileID);
    });
  },

  // 云函数返回的是 {ok, msg, ...}，失败要变成 reject，不然错误会被当成功往下走
  fn(data) {
    dropCache();   // 导入会建单/改价，先把查询缓存作废
    return wx.cloud.callFunction({ name: 'settle', data: data }).then(r => {
      const res = r.result || {};
      if (!res.ok) return Promise.reject(new Error(res.msg || '操作失败'));
      return res;
    }, err => {
      const m = String(err.errMsg || err);
      if (m.indexOf('FUNCTION_NOT_FOUND') >= 0 || m.indexOf('not found') >= 0) {
        return Promise.reject(new Error('云函数 settle 还没部署。右键 cloudfunctions/settle，选「上传并部署：云端安装依赖」。'));
      }
      return Promise.reject(new Error(m));
    });
  },

  pickWh(e) { this.setData({ whIndex: Number(e.detail.value) }); },

  onPriceDate(e) { this.setData({ priceDate: e.detail.value, dateFromSheet: false }); },

  // 价差一改，我方入库价当场重算，不用重新传表
  onSpread(e) {
    const sp = Number(e.detail.value || 0);
    this.setData({
      spread: e.detail.value,
      priceRows: this.data.priceRows.map(r => Object.assign({}, r, {
        spread: sp, price: Math.round((Number(r.mill) - sp) * 100) / 100
      }))
    });
  },

  // ---- 图片识别后的逐条核对 ----
  _recalcRow(row) {
    const sp = Number(this.data.spread) || 0;
    const mill = row.mill;
    row.price = (mill === '' || isNaN(Number(mill))) ? '' : Math.round((Number(mill) - sp) * 100) / 100;
    return row;
  },

  // 改建龙价
  onOcrMill(e) {
    const i = Number(e.currentTarget.dataset.i);
    const rows = this.data.priceRows.slice();
    const val = String(e.detail.value).replace(/[^\d.]/g, '');
    rows[i] = this._recalcRow(Object.assign({}, rows[i], { mill: val === '' ? '' : Number(val) }));
    this.setData({ priceRows: rows });
  },

  // 点候选数字直接填进建龙价
  pickCand(e) {
    const i = Number(e.currentTarget.dataset.i);
    const v = Number(e.currentTarget.dataset.v);
    const rows = this.data.priceRows.slice();
    const old = rows[i];
    const cand = (old.candidates || []).filter(x => x !== v);
    if (old.mill !== '' && !isNaN(Number(old.mill))) cand.push(Number(old.mill));
    cand.sort((a, b) => a - b);
    rows[i] = this._recalcRow(Object.assign({}, old, { mill: v, candidates: cand }));
    this.setData({ priceRows: rows });
  },

  // 改品类（Φ6 分盘螺/高线，得人来定）
  onOcrCat(e) {
    const i = Number(e.currentTarget.dataset.i);
    const ci = Number(e.detail.value);
    const cat = CATS[ci] || '螺纹钢';
    const rows = this.data.priceRows.slice();
    const row = Object.assign({}, rows[i], { category: cat, catIndex: ci });
    row.label = cat === '螺纹钢' ? ('Φ' + row.diameter) : ('Φ' + row.diameter + '（' + cat + '）');
    rows[i] = row;
    this.setData({ priceRows: rows });
  },

  onOcrDia(e) {
    const i = Number(e.currentTarget.dataset.i);
    const val = String(e.detail.value).replace(/[^\d.]/g, '');
    const rows = this.data.priceRows.slice();
    const row = Object.assign({}, rows[i], { diameter: val });
    const cat = row.category || '螺纹钢';
    row.label = cat === '螺纹钢' ? ('Φ' + val) : ('Φ' + val + '（' + cat + '）');
    rows[i] = row;
    this.setData({ priceRows: rows });
  },

  delRow(e) {
    const i = Number(e.currentTarget.dataset.i);
    const rows = this.data.priceRows.slice();
    rows.splice(i, 1);
    this.setData({ priceRows: rows });
  },

  addRow() {
    const rows = this.data.priceRows.slice();
    // 必须给 uid：wxml 是 wx:key="uid"，识别出来的行都有（'p'+i / 'x'+i），
    // 手工加的行漏了就全是 undefined，连加两行框架分不清谁是谁，输入值会串行。
    this._addSeq = (this._addSeq || 0) + 1;
    rows.push({ uid: 'a' + this._addSeq, diameter: '', category: '螺纹钢', catIndex: 0, label: '', mill: '', candidates: [], price: '' });
    this.setData({ priceRows: rows });
  },

  // 图片识别后：价差变了，整表入库价重算
  onSpreadOcr(e) {
    const sp = Number(e.detail.value || 0);
    this.setData({
      spread: e.detail.value,
      priceRows: this.data.priceRows.map(r => Object.assign({}, r, {
        price: (r.mill === '' || isNaN(Number(r.mill))) ? '' : Math.round((Number(r.mill) - sp) * 100) / 100
      }))
    });
  },

  // ---------- AI（只提建议；失败静默）----------
  // 报价图：规则识别结果先给人核；AI 后台再看一遍，有分歧才弹核对层，采纳了才改
  aiPriceShadow(fileID) {
    this._aiPrice = null; this._aiAdopted = [];
    const rule = {
      sheetDate: this.data.priceDate,
      rows: (this.data.priceRows || []).map(r => ({ category: r.category, diameter: r.diameter, label: r.label, mill: r.mill }))
    };
    if (!rule.rows.length) return;
    this._aiPrice = { fileID: fileID, rule: rule };
    AI.shadow('price', fileID, rule, () => {
      if (!this._aiPrice || this._aiPrice.fileID !== fileID || this.data.step !== 'ocrConfirm') return;
      this.setData({ cfShow: true, cfFields: AI.shadowFields('price', rule), cfFile: fileID });
    });
  },
  onCfConfirm(e) {
    const v = (e.detail && e.detail.values) || {};
    this._aiAdopted = (e.detail && e.detail.adopted) || [];
    this.setData({ cfShow: false });
    const ap = this._aiPrice;
    if (!ap || !this._aiAdopted.length || this.data.step !== 'ocrConfirm') return;
    const next = AI.applyValues(ap.rule, v);
    const sp = Number(this.data.spread) || 103;
    const upd = {};
    // 按 直径+品类+名称 找回对应行（人在核对页删过、改过行也对得上）
    upd.priceRows = (this.data.priceRows || []).map(row => {
      const j = ap.rule.rows.findIndex(x => x.diameter === row.diameter && x.category === row.category && x.label === row.label);
      if (j < 0 || !next.rows[j]) return row;
      const m = next.rows[j].mill;
      if (String(m) === String(ap.rule.rows[j].mill) || m === '' || !isFinite(Number(m))) return row;
      return Object.assign({}, row, { mill: Number(m), price: Math.round((Number(m) - sp) * 100) / 100 });
    });
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(next.sheetDate)) && next.sheetDate !== ap.rule.sheetDate) upd.priceDate = next.sheetDate;
    this.setData(upd);
  },
  onCfClose() { this.setData({ cfShow: false }); },
  // 表格认不出：请 AI 猜是哪类表，只在错误提示后面补一句建议
  aiSheetKind(fileID) {
    AI.on().then(on => on && AI.ask('sheetKind', { fileID: fileID })).then(d => {
      if (!d || d.kind === 'unknown' || this._fileID !== fileID || !this.data.error) return;
      const go = { settlement: '「结算比对」', plan: '「提货计划」页', price: '「报价表」', shipment: '「发货明细」' }[d.kind] || '';
      this.setData({ aiKindTip: 'AI 看着像' + d.kindName + (go ? '，可以对照' + go + '的模板改一下表头再传' : '') + '（' + AI.NOTE + '）' });
    });
  },

  // 确认无误再入库。空价/空直径的行不存
  confirmOcr() {
    if (this.data.busy) return;   // 防连点重复保存报价
    const d = this.data;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.priceDate)) {
      this.setData({ error: '请先选好生效日期（必须是报价单当天，也就是这批货的发货日）。' });
      return;
    }
    const ok = r => r.diameter !== '' && !isNaN(Number(r.diameter)) &&
      r.mill !== '' && !isNaN(Number(r.mill)) && Number(r.mill) > 0;
    // 识别不出建龙价的行会留空（服务端有意为之：宁可留空让人补，也不拿隔壁钢厂的价顶上）。
    // 这里原来把它们静默过滤掉就保存了 —— 那个直径当天就没价，该规格入库全变「待定价」，
    // 而页面上一个字都不说。现在拦下来让人先补齐。
    const miss = d.priceRows.filter(r => !ok(r) && r.label);
    if (miss.length) {
      this.setData({ error: '有 ' + miss.length + ' 行没认出建龙价（' +
        miss.slice(0, 4).map(r => r.label).join('、') + (miss.length > 4 ? ' 等' : '') +
        '），请照报价单补填后再保存。留空保存的话，这些规格当天就没有指导价，入库会全部变成「待定价」。' });
      return;
    }
    const rows = d.priceRows.filter(ok)
      .map(r => Object.assign({}, r, { diameter: Number(r.diameter), mill: Number(r.mill) }));
    if (!rows.length) {
      this.setData({ error: '还没有可保存的价格。请至少填好一行的直径和建龙价。' });
      return;
    }
    this.setData({ error: '', priceRows: rows });
    wx.showLoading({ title: '保存中', mask: true });
    this.doSavePrice(false);
  },

  // 报价表落库。auto=true 时不弹确认框——传了就是要存，不问
  doSavePrice(auto) {
    const d = this.data;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.priceDate)) {
      wx.hideLoading();
      this.setData({ busy: false, error: '报价表里没读出生效日期，也没手填，无法保存' });
      return Promise.resolve();
    }
    const sp = Number(d.spread);
    this.setData({ busy: true });
    return submitFlow('savePrices', {
      date: d.priceDate, spread: sp,
      list: d.priceRows.map(r => ({
        diameter: r.diameter, category: r.category, label: r.label, mill: r.mill,
        net: (r.net === '' || r.net === undefined) ? 0 : Number(r.net)
      }))
    })
    .then(res => {
      wx.hideLoading();
      var _wk = (res.dates || []).filter(function (x) { return x !== res.date; }).join('、');
      if (this._aiPrice) {
        AI.confirmDoc('price', this._aiPrice.fileID, { sheetDate: d.priceDate,
          rows: d.priceRows.map(r => ({ category: r.category, diameter: r.diameter, label: r.label, mill: r.mill })) }, this._aiAdopted);
        this._aiPrice = null;
      }
      this.setData({
        busy: false, step: 'done', savedDate: res.date,
        result: { priceCount: res.count, priceDate: res.date, isPrice: true, auto: !!auto, mirrorDates: _wk }
      });
    })
    .catch(err => {
      wx.hideLoading();
      // 保存失败也要把识别到的行显示出来核对/改日期再存，别只弹个框留一张白页——
      // 这正是"识别出来了却读不出来"的坑（最常见：生效日期落在周六日，规则要求改成当周周五）。
      const hasRows = (this.data.priceRows || []).length > 0;
      this.setData({
        busy: false,
        step: hasRows ? 'ocrConfirm' : this.data.step,
        error: String((err && err.message) || err)
      });
    });
  },

  // 价差改了之后重存这一期
  resavePrice() {
    if (this.data.busy) return;   // 防连点重复保存
    wx.showLoading({ title: '保存中', mask: true });
    this.doSavePrice(false);
  },

  // 确认导入发货明细 → 建入库单，然后跳到「导入完成」提示页
  confirm() {
    if (this.data.busy) return;   // 防连点重复导入建单
    const fresh = (this.data.rows || []).filter(r => !r.dupCode);
    if (!fresh.length) {
      modal({ title: '无可导入单据', content: '本次单据均已入过账，没有需要导入的新单据。', showCancel: false });
      return;
    }
    const warehouse = this.data.warehouses[this.data.whIndex] || '闻喜承岳库';
    this.setData({ busy: true });
    wx.showLoading({ title: '导入中', mask: true });
    this.fn({ action: 'shipImport', rows: fresh, warehouse: warehouse })
      .then(res => {
        wx.hideLoading();
        this.setData({
          busy: false, step: 'done',
          result: {
            isPrice: false,
            created: res.created,
            weight: fx(res.weight),
            warehouse: warehouse,
            noticeNo: res.noticeNo || '',   // 到货通知单号 DH-…，据此导出发闻喜库
            skipped: res.skipped || 0,
            // 日期认不出被跳过的车：必须摆出来。原来只写云端日志，
            // 用户看到「已导入 N 车」不会发现少了车，货和账从这里开始对不上。
            badDate: res.badDate || [],
            badDateText: (res.badDate || []).join('、')
          }
        });
        this.okSign('导入成功');
      })
      .catch(err => {
        wx.hideLoading();
        this.setData({ busy: false });
        modal({ title: '导入失败', content: String((err && err.message) || err), showCancel: false });
      });
  },

  reset() {
    this._fileID = '';
    this.setData({
      step: 'pick', fileName: '', rows: [], stat: null, kind: '', error: '',
      result: null, reconResult: null, reconBusy: false, priceRows: [], priceStat: null, aiKindTip: '', cfShow: false
    });
    this._aiPrice = null;
  },

  // 导入完成后，按这一批的到货通知单号 DH-… 导出到货通知单，微信预览页右上角转发给闻喜库
  exportArrival() {
    const no = this.data.result && this.data.result.noticeNo;
    if (!no) { wx.showToast({ title: '这批没有到货通知单号', icon: 'none' }); return; }
    exportXls({ type: 'arrival', noticeNo: no });
  },

  // 2026-09-20 A 第一段：不再跳结算整页——刚认出来的这张结算单，就地开弹层比对完就完了。
  // 文件已经在云存储上（sniff 时就传了），把 fileID 交给组件，打开直接比对，不让人再选一遍。
  // pages/settle 整页保留不删，回退＝把这里改回 navigateTo。
  goSettle() {
    const app = getApp(); app.globalData = app.globalData || {};
    const fid = this._fileID || app.globalData.settleFileID || '';
    const name = this.data.fileName || app.globalData.settleFileName || '';
    app.globalData.settleFileID = ''; app.globalData.settleFileName = '';   // 消费掉，别让结算页再认一次
    this.setData({ seFile: fid, seName: name, seOpen: true, seWrite: isPurchase(getRole()) });
  },
  closeSe() { this.setData({ seOpen: false }); },
  onSeDone() { this.setData({ seOpen: false, kind: '', fileName: '', error: '' }); },
  // 收发存报表去「装订清单」页：2026-09-20 收发存已并进归档页做弹层，能力在那边（pages/sfc 整页仅备回退）。
  // 不带期间：sniff 只回 kind、认不出这张表是哪个月（去核过服务端，没有这个字段），
  // 从文件名猜月份是猜，猜错比不带更糟——归档页接不到 ym 就退回当月，用户自己选。
  // ★ 2026-09-20：和 mine 那处**一模一样的病**——原来带 `?from=import`，而 binder 不读 from，
  // 他点「收发存报表」落在装订清单列表上，弹层根本没开。**第二个入口，同一个坑。**
  // 统一成 `?sfc=1`（参数说"要办哪件事"，不是"我从哪来"），binder 的 onLoad 接住它就地开弹层。
  goSfc() { go('navigateTo', '/pages/binder/index?sfc=1', { what: '装订清单页', hard: true }); },
  goPlan() { go('navigateTo', '/pages/plan/index?from=import', { what: '提计划页', hard: true }); },   // 2026-09-24 C2 口径审核 5
  // 走查 J22 那段已随「跳结算页」一起撤（2026-09-20 改成就地弹层，没有"从结算页返回"这条路了）：
  // 复位改在 onSeDone —— 弹层回填完就把这张卡收掉，效果一样、不依赖页面生命周期。
  goInventory() { go('navigateTo', '/pages/inventory/index', { what: '库存' }); },

  doRecon() {
    if (this._reconBusy) return;
    this._reconBusy = true;
    this.setData({ reconBusy: true, reconResult: null });
    wx.showLoading({ title: '对账中', mask: true });
    this.fn({ action: 'warehouseRecon', fileID: this._fileID })
      .then(r => {
        wx.hideLoading();
        this._reconBusy = false;
        this.setData({ reconBusy: false });
        if (!r || !r.ok) {
          modal({ warn: true, content: (r && r.msg) || '对账失败' });
          return;
        }
        this.setData({ reconResult: r });
      })
      .catch(e => {
        wx.hideLoading();
        this._reconBusy = false;
        this.setData({ reconBusy: false });
        modal({ warn: true, content: e.message || '对账失败' });
      });
  }
});
