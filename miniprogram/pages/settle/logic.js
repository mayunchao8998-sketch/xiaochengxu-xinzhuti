// ★ 本文件由 lab/pgmod.py 从 index.js 生成，别手改——改 index.js 后重跑 `python3 lab/pgmod.py`（preflight【四十九】核一致）
// 结算对账：上传钢厂结算单，与我方单据比对
const { exportXls } = require('../../utils/xls.js');
const { go } = require('../../utils/go.js');   // 跳转兜底：失败不许静默（全项目一份）
const { okSize } = require('../../utils/filesize.js');   // 选文件后、上传前的大小闸
const { call, dropCache, alert } = require('../../utils/api.js');
const modal = require('../../utils/api.js').modal || (o => wx.showModal(o));   // 走查 E7（桩里没有 modal 时退回系统弹窗）
const { expandPrices, priceOf, normSpec, lineCost } = require('../../utils/price.js');
const { carsOfOrder } = require('../../utils/cars.js');
const { specShort } = require('../../utils/specs.js');
const { isPurchase, isSales, todoArg } = require('../../utils/role.js');
const { takeLocate } = require('../../utils/todolocate.js');
const { settleFrozen, lockDayText } = require('../../utils/settlelock.js');
const { goTodo: goTodoNav } = require('../../utils/todonav.js');
const live = require('../../utils/live.js');

// 与 settle 云函数的 shipSpec 同一套规矩：定尺「米」展开成毫米；
// 盘螺/高线没有定尺（规格里没有 ×），按「产品名称」补上品类前缀。
// 不补的话 catOf(纯Φ6)=螺纹钢，取价、库存归堆、日后对账全错。
function shipSpecLike(raw, product) {
  let x = normSpec(raw);
  if (!x) return '';
  x = x.replace(/×(\d{1,2})米$/, function (_, n) { return '×' + (Number(n) * 1000); });
  if (x.indexOf('×') < 0) {
    const mm = x.match(/(\d+(?:\.\d+)?)/);
    const dia = mm ? mm[1] : '';
    const p = String(product || '');
    if (p.indexOf('盘螺') >= 0) return dia ? ('盘螺Φ' + dia) : x;
    if (p.indexOf('高线') >= 0 || p.indexOf('线材') >= 0) return dia ? ('高线Φ' + dia) : x;
  }
  return x;
}


// ---------- 预结算 ----------
// 库存页的「库存占用」只算还压在库里的货，卖掉的就不算了。
// 但"我一共欠建龙多少钱"是另一回事——所有入库单据的采购总额，卖没卖掉都得付。
// 这一块就是把这个数按发货日算出来，钢厂正式结算单来之前先有个准数看资金。
// 取价统一走 utils/price.js 的 priceOf（就近沿用 + 周六周日归周五），全小程序一套规矩，
// 不再各页面各写一份，免得像以前那样某页规则没跟上、价带不出来。
function money2(n) {
  return String(Math.round(Number(n || 0))).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}
function fx3(n) { return Number(n || 0).toFixed(3); }

// 结算单是按行给的，我们是按车录的，所以按 车号+日期 归堆再看
function groupRows(list) {
  const map = {};
  list.forEach(x => {
    const k = x.truck + '|' + x.date;
    if (!map[k]) {
      map[k] = {
        key: k, truck: x.truck, date: x.date,
        project: '', area: '', rows: [], qty: 0, amount: 0
      };
    }
    const g = map[k];
    g.rows.push(x);
    g.qty += Number(x.qty || 0);
    g.amount += Number(x.amount || 0);
    if (!g.project && x.project) g.project = x.project;
    if (!g.area && x.area) g.area = x.area;
  });
  return Object.keys(map).map(k => {
    const g = map[k];
    return {
      key: g.key, truck: g.truck, date: g.date,
      project: g.project, area: g.area,
      n: g.rows.length,
      qty: g.qty.toFixed(3),
      amount: g.amount.toFixed(2),
      rows: g.rows,
      code: g.rows[0].code || ''
    };
  });
}

module.exports = function () { return {

  onHide() { this.setData({ pin: '' }); live.stop(this._live); this._live = null; },
  onUnload() { live.stop(this._live); this._live = null; },

  onShow() {
    wx.setNavigationBarTitle({ title: '结算' });   // 2026-09-24 C2 批 B（施工单 3-1 / 3-3 / 3-5、导航地图定稿标题）：标题由逻辑页自己设（外壳页 json 标题为空，挂在别的槽里也对）
    if (!this.data.lockDayText) this.setData({ lockDayText: lockDayText() });
    var tb = this.selectComponent('#tabbar'); if (tb && tb.refresh) tb.refresh();
    if (this.data._firstShow) { this.setData({ pin: 'pagein', _firstShow: false }); }
    if (typeof this.getTabBar === 'function' && this.getTabBar()) this.getTabBar().refresh();
    takeLocate('settle');
    const p = isPurchase(), sa = isSales();
    this.setData({ isPurchase: p, isSales: sa });
    // 取数也跟着分：业务经理拉不到采购已结算（服务端会拒），拉了只会在页面上留个错误提示
    if (p) { this.loadPre(); this.loadSettled(); }
    if (sa) this.loadSaleTodo();
    this.loadTodo();
    live.stop(this._live);
    this._live = live.start(() => {
      const _p = isPurchase(), _s = isSales();
      if (_p) { this.loadPre(); this.loadSettled(); }
      if (_s) this.loadSaleTodo();
      this.loadTodo();
    });

    // 从「一键导入」认出是结算单转过来的：文件已经在云存储上了，直接比对，
    // 不让用户在两个页面各选一遍同一个文件
    const g = (getApp().globalData = getApp().globalData || {});
    if (g.settleFileID) {
      this._fileID = g.settleFileID;
      this.setData({ fileName: g.settleFileName || '结算单', error: '', stat: null, loading: true });
      g.settleFileID = '';
      g.settleFileName = '';
      wx.showLoading({ title: '比对中', mask: true });
      wx.cloud.callFunction({ name: 'settle', data: { action: 'parse', fileID: this._fileID } })
        .then(r => { wx.hideLoading(); this.render(r.result || {}); })
        .catch(err => {
          wx.hideLoading();
          console.error(err);
          this.setData({ loading: false, error: String(err.errMsg || err) });
        });
    }
  },

  data: {

    // 全局动效字段，由 app.js 的 Page 包装统一喂（utils/motion.js）：

    // gx/gy = 光斑跟手机倾斜的位移（L7）；pin = 切页签的进页转场（T1）

    gx: 0, gy: 0, pin: '', _firstShow: true,

    // 这一页两个岗各看一半（2026-08-30 拆岗）：
    //   物采：发票对账、建龙结算预估、已结算单据撤销、上传建龙结算单回填
    //   业务经理：销项发票导入、定价单导入、销售待结算
    // 原来整页对两个岗都开着，业务经理传完建龙结算单、比对完几十车，
    // 点最后一个按钮才被服务端拒「这一步归物采」（2026-08-30 巡检抓到的死按钮）。
    isPurchase: false, isSales: false,
    // 销项发票导入弹层（2026-09-19 弹层化）：结算页里业务经理顺手用；入口从原来的 navigator 改成本页开弹层
    siOpen: false, siWrite: false,
    // 进项发票核销弹层（2026-09-19 弹层化）：结算页里物采顺手用；入口同样从 navigator 改成本页开弹层
    ivOpen: false, ivWrite: false,
    settledErr: '',    // 已结算列表加载错误提示（先声明，setData 时才填）
    preErr: '',        // 预结算加载错误提示——失败不能伪装成「暂无预结算」
    pre: null,          // 预结算汇总
    preOpen: false,
    fileName: '', loading: false, applying: false, creating: false,
    stat: null,
    okGroups: [], diffGroups: [], missGroups: [], redGroups: [], redPairedGroups: [], extraList: [],
    okList: [],
    showOk: false,
    error: '',
    settledList: [],
    settledShown: [], settledMore: false, settledAll: false,   // 默认只露最近 5 条（2026-09-18 版面重排）
    lockDayText: '',   // 封账日，从 settlelock 那份口径算，不写死
    saleTodo: [],      // 销售待结算：已发货、结算价未定的销售提货单
    todoItems: [],    // 「等我办的钱的活」：qTodo mine 里 go∈{settle, planexport, saleinvoice}
    todoMax: 0        // 最久压了几天
  },

  // 待办：结算页上半段改成「等我办的钱的活」，数据来自 qTodo
  loadTodo() {
    call('qTodo', todoArg()).then(data => {
      const mine = (data && data.mine) || [];
      // 只取跟结算/导出/销项发票相关的待办项
      const SETTLE_GO = { settle: 1, planexport: 1, saleinvoice: 1 };
      const items = mine.filter(function (t) { return SETTLE_GO[t.go] === 1; });
      var mx = items.reduce(function (a, x) { return Math.max(a, x.maxDays || 0); }, 0);
      this.setData({ todoItems: items, todoMax: mx });
    }).catch(function () { /* 待办加载失败不影响主功能 */ });
  },

  // 已结算单据一览，可逐单撤销（撤销后金额回到按当日指导价暂估）
  loadSettled() {
    // 已结算/部分结算单据走云函数（服务端认人后才给）
    call('qSettled')
      .then(data => {
        const list = (data || []).map(o => {
          const items = o.items || [];
          const okN = items.filter(i => i.checkStatus === 'ok').length;
          const diffRows = items.filter(i => i.checkStatus === 'diff');
          // 核对结论：回填时按 车牌/日期/规格/吨数 四要素卡死比出来的（吨数、日期不给容差）
          let check = '', checkCls = '';
          if (diffRows.length) {
            const d = diffRows[0];
            check = '有差异 · 量差 ' + Number(d.checkDiff || 0).toFixed(3) + ' 吨' + (diffRows.length > 1 ? ' 等 ' + diffRows.length + ' 行' : '');
            checkCls = 'amber';
          } else if (okN > 0 && okN === items.length) {
            check = '核对一致'; checkCls = 'green';
          } else if (okN > 0) {
            check = '已核 ' + okN + '/' + items.length + ' 行'; checkCls = 'amber';
          }
          return {
            id: o._id,
            title: o.code || o.ticketNo || o.truck || '单据',
            date: o.date || '',
            cost: Number(o.totalCost || 0).toFixed(2),
            part: o.settleStatus === 'part',
            frozen: settleFrozen(o),   // 马超 2026-09-11：9-11 之前结算的锁死，不给「申请撤销」
            check: check, checkCls: checkCls
          };
        });
        this.setData(Object.assign({ settledList: list, settledErr: '' }, this.settledView(list, this.data.settledAll)));
      })
      // 加载失败不能伪装成「暂无已结算」（那张卡会直接不显示，人不知道是没有还是没加载出来）
      .catch(err => this.setData({ settledList: [], settledShown: [], settledMore: false, settledErr: '已结算单据没加载出来：'
        + ((err && (err.errMsg || err.message)) || err) + '。' }));
  },

  // 只露最近 5 条；点「查看全部」之后一直展开
  settledView(list, all) {
    const n = 5;
    return { settledShown: all ? list : list.slice(0, n), settledMore: !all && list.length > n };
  },
  showAllSettled() {
    this.setData(Object.assign({ settledAll: true }, this.settledView(this.data.settledList, true)));
  },

  // 已回填的结算不准直接撤销，必须走审批（服务端 actUnsettleOrder 只放 admin）。
  // 这里原来是直连 unsettleOrder，对库管是个必然弹「撤销失败」的死按钮，
  // 而正确入口在单据详情的「申请撤销结算」。所以直接把人送过去。
  unsettleOne(e) {
    const id = e.currentTarget.dataset.id;
    go('navigateTo', '/pages/request/index?id=' + id + '&type=unsettle', { what: '改单申请页', hard: true });
  },

  // 销售待结算：出库时挂的是报价，正式售价定下来后到单据详情回填
  loadSaleTodo() {
    // 2026-09-20：原来 catch 里 `saleTodo: []` —— **把"没加载出来"伪装成"没有待结算"**。
    // 这一类最坑：他看到空的就以为活干完了，而其实是几张单没拉回来。
    // 同文件 loadSettled（:167-201）早就是这个口径，这里跟上：失败要浮出来、要能重试。
    this.setData({ saleTodoErr: false });
    call('qSaleUnsettled')
      .then(list => this.setData({ saleTodo: (list || []).map(r => Object.assign({}, r, {
        weight: Number(r.weight || 0).toFixed(3),
        quote: Number(r.quote || 0) > 0 ? Number(r.quote).toFixed(0) : ''
      })) }))
      .catch(() => this.setData({ saleTodo: [], saleTodoErr: true }));
  },

  // C-20 待办点击跳转
  goTodo(e) {
    var go = e.currentTarget.dataset.go;
    if (!go || go === 'settle') return;          // 已经在结算页，点了不用跳
    // 弹层化（2026-09-19）：销项/进项票这两条在本页当场开弹层，不跳走
    if (go === 'saleinvoice') { this.openSi(); return; }
    if (go === 'invoice') { this.openIv(); return; }
    goTodoNav(go, e.currentTarget.dataset);      // 跳转表见 utils/todonav.js
  },
  // 销项发票导入弹层：开/关/回填完刷新
  openSi() { this.setData({ siOpen: true, siWrite: isSales() }); this._tabHide(true); },
  closeSi() { this.setData({ siOpen: false }); this._tabHide(false); },
  onSiDone() { this.loadTodo(); if (this.data.isSales) this.loadSaleTodo(); },
  // 进项发票核销弹层：开/关/核销完刷新
  openIv() { this.setData({ ivOpen: true, ivWrite: isPurchase() }); this._tabHide(true); },
  closeIv() { this.setData({ ivOpen: false }); this._tabHide(false); },
  // 进项票弹层里「去导入结算单」：本页就是结算页，关掉弹层即可（上传卡就在下面），不用再开一层
  onIvGoSettle() { this.setData({ ivOpen: false }); this._tabHide(false); },
  // 弹层开着把页签条藏掉：页签条 z-index 900 高于弹层 801，不藏会盖住弹层底部按钮。
  // 本页页签条是 wxml 里的 #tabbar 组件（settle 不在 app.json tabBar.list 里），所以走 selectComponent。
  _tabHide(on) {
    const tb = this.selectComponent('#tabbar');
    if (tb) tb.setData({ hide: !!on });
  },
  onIvDone() { this.loadTodo(); if (this.data.isPurchase) { this.loadPre(); this.loadSettled(); } },


  goDetail2(e) {
    go('navigateTo', '/pages/detail/index?id=' + e.currentTarget.dataset.id + '&from=settle', { what: '单据详情', hard: true });   // 2026-09-24 C13-2：进详情带 from=（地图 R4）
  },

  // 预结算：所有向建龙采购的单据（入库 + 直发），按发货当日指导价算跟建龙结算的钱
  loadPre() {
    // 直发也是向建龙采购、要跟建龙结算，必须一起算，否则建龙结算合计被系统性低估
    call('qOrders', { modeIn: ['in', 'direct'] }).then(orders => {
      orders = orders || [];
      if (!orders.length) { this.setData({ pre: null, preErr: '' }); return; }
      // 取全部报价期（就近沿用要能回看更早的期）
      return call('qPrices').then(docs => {
        this.buildPre(orders, expandPrices(docs || []));
        this.setData({ preErr: '' });
      });
    // 失败必须报出来：原来只 console.error，面板保持空白，人以为「暂无预结算」
    }).catch(err => this.setData({ preErr: '预结算没加载出来：'
      + ((err && (err.errMsg || err.message)) || err) + '。' }));
  },

  buildPre(orders, prices) {
    const byDate = {};
    let tEst = 0, tDone = 0, tW = 0, tCars = 0, noPrice = 0;

    orders.forEach(o => {
      const d = String(o.date || '');
      if (!byDate[d]) {
        byDate[d] = { date: d, cars: 0, weight: 0, est: 0, done: 0, noPrice: 0 };
      }
      const g = byDate[d];
      // 车数按单内车牌数，不按单据条数（一单可挂两辆车；口径与 dayin 页 carTrips 同源）
      const nCar = carsOfOrder(o);
      g.cars += nCar; tCars += nCar;
      (o.items || []).forEach(it => {
        const w = Number(it.weight || 0);
        if (!(w > 0)) return;
        g.weight += w; tW += w;
        if (it.settled === true) {
          const a = lineCost(it, d, prices).amount;   // 单价/金额互兜底，别只认 costAmount
          g.done += a; tDone += a;
        } else {
          const pr = priceOf(prices, normSpec(it.spec), d);
          if (pr > 0) { g.est += w * pr; tEst += w * pr; }
          else { g.noPrice++; noPrice++; }
        }
      });
    });

    const rows = Object.keys(byDate).sort().reverse().map(d => {
      const g = byDate[d];
      return {
        date: d, cars: g.cars, weight: fx3(g.weight),
        est: money2(g.est), done: money2(g.done),
        total: money2(g.est + g.done),
        allDone: g.est <= 0.005 && g.done > 0,
        noPrice: g.noPrice
      };
    });

    this.setData({
      pre: {
        total: money2(tEst + tDone),
        est: money2(tEst),
        done: money2(tDone),
        weight: fx3(tW), cars: tCars, noPrice: noPrice,
        rows: rows
      }
    });
  },

  togglePre() { this.setData({ preOpen: !this.data.preOpen }); },

  openDay(e) { go('navigateTo', '/pages/dayin/index?date=' + e.currentTarget.dataset.date, { what: '日报' }); },

  choose() {
    wx.chooseMessageFile({
      count: 1, type: 'file', extension: ['xlsx', 'xls'],
      success: res => {
        const f = res.tempFiles[0];
        if (!okSize(f, '建龙结算单')) return;   // 大小闸（2026-09-20，utils/filesize.js 全项目一份）
        this.setData({ fileName: f.name, error: '', stat: null });
        this.upload(f);
      },
      fail: () => {}
    });
  },

  upload(f) {
    this.setData({ loading: true });
    wx.showLoading({ title: '上传中', mask: true });
    const ext = (String(f.name || '').split('.').pop() || 'xlsx').replace(/[^a-zA-Z0-9]/g, '');

    wx.cloud.uploadFile({
      cloudPath: 'settle/' + Date.now() + '.' + (ext || 'xlsx'),
      filePath: f.path
    })
    .then(r => {
      this._fileID = r.fileID;
      // 先认文件类型：本页只处理建龙结算单，传错的给明确指引，别让人对着模糊报错猜
      wx.showLoading({ title: '识别中', mask: true });
      return wx.cloud.callFunction({ name: 'settle', data: { action: 'sniff', fileID: r.fileID } });
    })
    .then(r => {
      const kind = ((r && r.result) || {}).kind || '';
      if (kind === 'shipment') {
        wx.hideLoading();
        this.setData({ loading: false, error: '这是发货明细（建龙发货通知单），不是结算单。请到「出入库 → 一键导入」页导入入库。' });
        return null;
      }
      if (kind === 'price') {
        wx.hideLoading();
        this.setData({ loading: false, error: '这是每日报价表，不是结算单。请到「出入库 → 一键导入」页上传报价。' });
        return null;
      }
      // 认作结算单，或类型不明也按结算单试解析
      wx.showLoading({ title: '比对中', mask: true });
      return wx.cloud.callFunction({ name: 'settle', data: { action: 'parse', fileID: this._fileID } });
    })
    .then(r => { if (!r) return; wx.hideLoading(); this.render(r.result || {}); })
    .catch(err => {
      wx.hideLoading();
      console.error(err);
      const msg = String(err.errMsg || err);
      this.setData({
        loading: false,
        error: msg.indexOf('FUNCTION_NOT_FOUND') >= 0 || msg.indexOf('not found') >= 0
          ? '云函数 settle 尚未部署。请右键 cloudfunctions/settle，选择「上传并部署：云端安装依赖」。'
          : msg
      });
    });
  },

  reparse() {
    if (!this._fileID) return;
    wx.showLoading({ title: '比对中', mask: true });
    wx.cloud.callFunction({ name: 'settle', data: { action: 'parse', fileID: this._fileID } })
      .then(r => { wx.hideLoading(); this.render(r.result || {}); })
      // ★ 2026-09-20：原来失败只往 console 写一行。人看见的是**转圈没了、此外什么都没有** ——
      // 他刚点了「重新比对」，界面一点反应都没有，只会再点一次、再点一次。
      // console 是给我们看的，不是给他看的。失败必须当面说一句，并说清下一步。
      .catch(err => {
        wx.hideLoading(); console.error(err);
        const msg = String((err && err.errMsg) || (err && err.message) || err || '');
        modal({
          title: '没能重新比对',
          content: (msg.indexOf('FUNCTION_NOT_FOUND') >= 0 || msg.indexOf('not found') >= 0)
            ? '云函数 settle 还没部署。请右键 cloudfunctions/settle，选择「上传并部署：云端安装依赖」。'
            : (msg || '网络没通，稍后再点一次「重新比对」。原来的对账结果还在，没有被清掉。'),
          showCancel: false, confirmText: '知道了', warn: true
        });
      });
  },

  render(d) {
    if (!d.ok) { this.setData({ loading: false, error: d.msg || '解析失败' }); return; }
    this._raw = { result: d.result, extra: d.extra };

    const fmt = x => ({
      code: x.code || '',
      truck: x.row.truck, date: x.row.date,
      // 结算单里盘螺/高线的规格列是裸直径（真件验过：产品名称=盘螺、规格=Ф6），
      // 品类只在「产品名称」列。原样带去补录，落库就成了「Φ6」——
      // catOf(纯Φ6) 判成螺纹钢，取价取不到（螺纹钢没有 Φ6 档）30 吨少记 98,160 元；
      // 「Φ12」更阴，会按螺纹钢 Φ12 的价记账（少记 4,500 元）而且一声不吭。
      // 库存那边 Φ6 与 盘螺Φ6 还是两个归堆键，这批货永远扣不掉、结存虚高。
      // 云端补录那条路（settle 云函数 shipSpec）早就补了前缀，只有这条漏了。
      spec: shipSpecLike(x.row.spec, x.row.product),
      sshort: specShort(shipSpecLike(x.row.spec, x.row.product)),
      project: x.row.project || '', area: x.row.area || '',
      grade: x.row.grade || '',
      qty: Number(x.row.qty).toFixed(3),
      ourQty: Number(x.ourQty || 0).toFixed(3),
      diff: Number(x.diff || 0).toFixed(3),
      // 走查 H36：差值要一眼看出多了还是少了、单位是什么
      diffText: (Number(x.diff || 0) > 0 ? '+' : (Number(x.diff || 0) < 0 ? '−' : '')) + Math.abs(Number(x.diff || 0)).toFixed(3) + ' 吨',
      amount: Number(x.row.amountTax || 0).toFixed(2),
      price: Number(x.row.priceTax || 0).toFixed(0)
      // raw/row 原来整对象挂在每行上，wxml 和所有 handler 都不读（导出用 this._raw、
      // 回填用 this._fileID），白占 setData 负载。大结算单每行都拖着整个解析对象，删掉。
    });

    const ok = d.result.filter(x => x.status === 'ok').map(fmt);
    const diff = d.result.filter(x => x.status === 'diff').map(fmt);
    const miss = d.result.filter(x => x.status === 'missing').map(fmt);
    const red = d.result.filter(x => x.status === 'redflush' && !x.paired).map(fmt);
    const redPaired = d.result.filter(x => (x.status === 'redflush' && x.paired) || x.status === 'reversed').map(fmt);

    this.setData({
      loading: false, stat: d.stat,
      okList: ok,
      okGroups: groupRows(ok),
      diffGroups: groupRows(diff),
      missGroups: groupRows(miss),
      redGroups: groupRows(red),
      redPairedGroups: groupRows(redPaired),
      extraList: (d.extra || []).map(e => ({
        code: e.code || '', truck: e.truck, date: e.date,
        spec: e.spec, sshort: specShort(e.spec), qty: Number(e.qty || 0).toFixed(3)
      }))
    });
  },

  toggleOk() { this.setData({ showOk: !this.data.showOk }); },

  exportSettle() {
    if (!this._raw) { wx.showToast({ title: '请先上传结算单', icon: 'none' }); return; }
    exportXls({ type: 'settle', data: this._raw });
  },

  // 补录这一车：不直接建单，跳到登记页核对并上传凭证
  createOne(e) {
    const g = this.data.missGroups[e.currentTarget.dataset.i];
    if (!g) return;   // x_tapfuzz：下标越界防御
    getApp().globalData.prefill = {
      mode: 'direct',
      truck: g.truck,
      date: g.date,
      party: g.project || '',
      amount: g.amount,
      items: g.rows.map(r => ({ spec: r.spec, weight: Number(r.qty) }))   // r.spec 已在 fmt 里补过品类前缀
    };
    go('navigateTo', '/pages/add-tool/index?from=settle', { what: '入库页', hard: true });   // 2026-09-24 C2 R12（地图 G9 / G10）：入库不是物采的页签——进非页签工具页，返回落回来
  },

  apply() {
    if (this.data.applying) return;   // 防连点重复回填
    const list = this.data.okList;
    if (!list.length) { wx.showToast({ title: '无可回填的行', icon: 'none' }); return; }
    if (!this._fileID) { wx.showToast({ title: '请重新上传结算单', icon: 'none' }); return; }
    // 锁必须在弹框之前同步置位：设在 success 回调里的话，双击能排出两个确认框，
    // 第二次必然撞上「该行已结算，不覆盖」，一次正常回填被报成失败。
    this.setData({ applying: true });
    modal({
      title: '确认回填',
      // 走查 E15：正文精简到 40 字内
      content: '把 ' + list.length + ' 行单价、金额、税额写入单据，数量不符和未登记的不处理。'
        + (this.data.stat && this.data.stat.restate
           ? '\n其中 ' + this.data.stat.restate + ' 行红冲修正会覆盖原结算价。' : ''),
      confirmText: '确认回填',
      fail: () => this.setData({ applying: false }),
      success: m => {
        if (!m.confirm) { this.setData({ applying: false }); return; }
        wx.showLoading({ title: '回填中', mask: true });
        let extraNote = '';
        // 只给文件，不回传解析结果：服务端会自己重新解析、重新匹配。
        // 前端传行和金额等于让客户端决定往账上写多少钱。
        dropCache();   // 结算回填改动单据，先把查询缓存作废
        wx.cloud.callFunction({ name: 'settle', data: { action: 'apply', fileID: this._fileID } })
          .then(r => {
            wx.hideLoading();
            this.setData({ applying: false });
            const res = r.result || {};
            if (res.ok === false) {
              modal({ title: '回填失败', content: res.msg || '未知原因', showCancel: false });
              return;
            }
            const a = res.applied || {};
            // 服务端是拿提交这一刻的库重新匹配的，行数可能和上传时看到的不一样（期间单据被改过/作废）
            if (res.matched !== undefined && res.matched !== list.length) {
              extraNote = '\n提交时重新核对了一遍，可回填的行由 ' + list.length + ' 变成 ' + res.matched +
                          ' —— 期间这些单据被改动或作废过，请回到列表再核一次。';
            }
            // 回填成功：收掉对账面板，回到干净的「上传结算单」状态，并刷新已结算 + 预结算。
            // 结算是底部 tab 页，没有可返回的上一页，等价做法就是把本页对账区清空复位。
            this._raw = null;
            this._fileID = null;
            this.setData({
              fileName: '', stat: null, error: '', showOk: false,
              okList: [], okGroups: [], diffGroups: [], missGroups: [], redGroups: [], redPairedGroups: [], extraList: []
            });
            this.loadSettled();
            this.loadPre();
            // 服务端会逐行做安全复核（销售单不收成本、规格/重量与匹配时对不上、该行已结算过），
            // 被拒的行必须说清楚，否则用户以为全填上了，实际漏了几行还不知道。
            let extra = extraNote;
            if (a.rejected) {
              const why = a.why || {};
              const reasons = Object.keys(why).map(k => k + ' ' + why[k] + ' 行').join('；');
              extra = '\n\n有 ' + a.rejected + ' 行没有回填：' + (reasons || '未通过服务端复核') +
                      '。这些行的成本没写进去，请核对后重新上传结算单。';
            }
            if (a.skipped) extra += '\n另有 ' + a.skipped + ' 行所属单据已作废，跳过。';
            if (a.restated) extra += '\n其中 ' + a.restated + ' 行是红冲后的修正，已按新价覆盖原结算价。';
            // 核对汇总：一致/差异/未匹配一屏给结论（差异行不回填,但结论已标到对应明细上）
            const sm = res.summary || null;
            const smLine = sm ? ('\n核对：一致 ' + (sm.okN || 0) + ' · 差异 ' + (sm.diffN || 0) + ' · 未匹配 ' + (sm.missN || 0)
              + (sm.redN ? ' · 红冲 ' + sm.redN : '') + (sm.extraN ? ' · 我方多出 ' + sm.extraN : '')) : '';
            modal({
              title: (a.rejected || a.fail) ? '回填完成，但有遗漏' : '回填完成',
              content: '成功 ' + (a.ok || 0) + ' 行' + (a.fail ? '，失败 ' + a.fail + ' 行' : '') + '。' + smLine + extra,
              showCancel: false
            });
          })
          .catch(err => {
            wx.hideLoading();
            this.setData({ applying: false });
            modal({ title: '回填失败', content: String(err.errMsg || err), showCancel: false });
          });
      }
    });
  }
}; };
