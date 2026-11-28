// 结算对账 · 弹层业务组件（2026-09-20 弹层化第四页，照 saleinvoice-sheet / invoice-sheet 套路）。
// 逻辑原样从 pages/settle 搬来（上传建龙结算单 → 逐车比对 → 回填结算价 + 导出对账表）。
// 2026-09-28 0929 定版候选 5（P1，用户 09-28 定）：撤掉未登记车辆的补录入口（物采提交直发服务端必拒，同 pages/settle）
// **为什么只抽这一段**：settle 对物采是「场所」（一条完整业务线，留作页面），
// 但别的角色/别的流程"顺手来对个账"那一半是「中转站」——中转站该是弹层，不该是页面。
//   （SKILL.md §0.5：页面是场所不是步骤；跳转总则第 1 条 能在本页做完就不跳）
// 两种呈现一份实现：inline=true 只渲染内容（settle 页自己平铺用），默认套 sheet 壳（别的页开弹层用）。
// 身份从宿主 properties 传（can-write=物采），组件不自查角色；服务端 apply 仍逐行复核，不靠前端。
const { exportXls } = require('../../../../utils/xls.js');
const { settleFlow } = require('../../../../utils/submitFlow.js');   // 2026-09-27 第 74 条：settle 写动作走编号（规格-74 §4）
const { okSize } = require('../../../../utils/filesize.js');   // 选文件后、上传前的大小闸
const { dropCache } = require('../../../../utils/api.js');
const modal = require('../../../../utils/api.js').modal || (o => wx.showModal(o));
const { normSpec } = require('../../../../utils/price.js');
const { specShort } = require('../../../../utils/specs.js');
const { specSeg } = require('../../../../utils/specseg.js');   // 问1257-04：规格名拆段对齐，只改显示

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

// 问088 L104：事实表展示值（吨位 3 位小数；单价元 2 位加千分位）
function factsView(f) {
  const th = (n, d) => Number(n || 0).toFixed(d).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return {
    pages: f.pages, extracted: f.extracted, deduped: f.deduped, dupRemoved: f.dupRemoved || 0,
    rows: (f.rows || []).map(r => ({ no: r.no, spec: r.spec, qty: Number(r.qty || 0).toFixed(3), price: th(r.price, 2) }))
  };
}

Component({
  options: { addGlobalClass: true },
  properties: {
    show: { type: Boolean, value: false },
    inline: { type: Boolean, value: false },     // true：不套壳，内容平铺（settle 页自己用）
    // 从「一键导入」认出是结算单直接开过来时，文件已经在云存储上了：把 fileID 交进来，
    // 打开就直接比对，不让人在两个地方各选一遍同一个文件（口径同 pages/settle:100-113，原样搬）
    fileId: { type: String, value: '' },
    fileLabel: { type: String, value: '' },
    canWrite: { type: Boolean, value: false }    // 宿主传 isPurchase()
  },
  data: {
    fileName: '', loading: false, applying: false,
    stat: null, error: '',
    okList: [], okGroups: [], diffGroups: [], missGroups: [], redGroups: [], redPairedGroups: [], extraList: [],
    showOk: false
  },
  observers: {
    // 每次打开回初始态，不带上次残留（同 saleinvoice-sheet）。inline 模式不受影响（show 恒 true 由宿主传）
    show(v) {
      if (!v || this.data.inline) return;
      this.reset();
      if (this.data.fileId) this.parseGiven();   // 带文件开进来的：直接比对
    }
  },
  methods: {
    onSheetClose() { this.triggerEvent('close'); },
    _bookArg() { return {}; },   // 问1004-36：弹层固定本人账，不带 book；与结算页同一写法以保逐字一致
    // 带着 fileID 开进来时直接比对（整段照 pages/settle:100-113 搬，连错误处理一起）
    parseGiven() {
      this._fileID = this.data.fileId;
      this.setData({ fileName: this.data.fileLabel || '结算单', error: '', stat: null, loading: true });
      wx.showLoading({ title: '比对中', mask: true });
      wx.cloud.callFunction({ name: 'settle', data: Object.assign({ action: 'parse', fileID: this._fileID }, this._bookArg()) })
        .then(r => { wx.hideLoading(); this.render(r.result || {}); })
        .catch(err => {
          wx.hideLoading();
          console.error(err);
          this.setData({ loading: false, error: String(err.errMsg || err) });
        });
    },
    reset() {
      this._fileID = null; this._raw = null;
      this.setData({ fileName: '', loading: false, applying: false, stat: null, error: '',
        okList: [], okGroups: [], diffGroups: [], missGroups: [], redGroups: [], redPairedGroups: [], extraList: [],
        showOk: false });
    },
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
        return wx.cloud.callFunction({ name: 'settle', data: Object.assign({ action: 'parse', fileID: this._fileID }, this._bookArg()) });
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
      wx.cloud.callFunction({ name: 'settle', data: Object.assign({ action: 'parse', fileID: this._fileID }, this._bookArg()) })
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
        sshort: specShort(shipSpecLike(x.row.spec, x.row.product)), sseg: specSeg(specShort(shipSpecLike(x.row.spec, x.row.product))),
        project: x.row.project || '', area: x.row.area || '',
        grade: x.row.grade || '',
        qty: Number(x.row.qty).toFixed(3),
        ourQty: Number(x.ourQty || 0).toFixed(3),
        diff: Number(x.diff || 0).toFixed(3),
        // 走查 H36：差值要一眼看出多了还是少了、单位是什么
        diffText: (Number(x.diff || 0) > 0 ? '+' : (Number(x.diff || 0) < 0 ? '−' : '')) + Math.abs(Number(x.diff || 0)).toFixed(3) + ' 吨',
        amount: Number(x.row.amountTax || 0).toFixed(2),
        price: Number(x.row.priceTax || 0).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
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
        facts: d.facts ? factsView(d.facts) : null,   // 问088 L104
        okList: ok,
        okGroups: groupRows(ok),
        diffGroups: groupRows(diff),
        missGroups: groupRows(miss),
        redGroups: groupRows(red),
        redPairedGroups: groupRows(redPaired),
        extraList: (d.extra || []).map(e => ({
          code: e.code || '', truck: e.truck, date: e.date,
          spec: e.spec, sshort: specShort(e.spec), sseg: specSeg(specShort(e.spec)), qty: Number(e.qty || 0).toFixed(3)
        }))
      });
    },

    toggleOk() { this.setData({ showOk: !this.data.showOk }); },

    exportSettle() {
      if (!this._raw) { wx.showToast({ title: '请先上传结算单', icon: 'none' }); return; }
      exportXls({ type: 'settle', data: this._raw });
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
          settleFlow('apply', { fileID: this._fileID })
            .then(r => {
              wx.hideLoading();
              this.setData({ applying: false });
              const res = r.result || {};
              if (res.unknown) { this.setData({ applying: false }); return; }   // 2026-09-27 74：结果未明已由共用层弹三条出路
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
              // 组件里不自己刷新宿主那两块（已结算列表、预结算在宿主页上），发事件让宿主去刷
              this.triggerEvent('done');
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
              const smLine = sm ? ('\n核对\n一致 ' + (sm.okN || 0) + '\n差异 ' + (sm.diffN || 0) + '\n未匹配 ' + (sm.missN || 0)
                + (sm.redN ? '\n红冲 ' + sm.redN : '') + (sm.extraN ? '\n我方多出 ' + sm.extraN : '')) : '';   // P024：系统弹框排不了数格，一数一行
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
  }
});
