// 当日进货明细：从结算「按日期查看」点某天进来，看那天进了哪些货、单价总价。
// 采购侧 = 入库 + 直发；单价：已结算用含税单价(含税金额÷吨)，未结算按发货当日指导价暂估。
const { call } = require('../../utils/api.js');
const { go } = require('../../utils/go.js');   // 跳转兜底：失败不许静默（全项目一份）
const { peekMe, fetchMe } = require('../../utils/user.js');
const { getRole } = require('../../utils/role.js');
// 岗位闸（2026-09-18 走查）：这页逐车列采购单价、金额、含税合计，业务经理和客户都不该看到。
function maySee(m) { const me = m || peekMe(); const r = (me && me.role) ? String(me.role) : getRole(); if (r === 'boss' && unitBoss(me)) return false; return ['purchase', 'boss', 'admin'].indexOf(r) >= 0; }   // 2026-10-10 M2 路：库管不看钱，这页逐车只有单价、金额，库管不开放（服务端 qOrders 对库管本来就不给钱）
// 2026-10-02 待办 1.7 补丁乙第 1 条（审核 10-02 对 D9 1.7 第 3 条的解读：汇总成本可给，入库单据层面（单号、供应商、车牌、逐批进价，以及能把日期对上批次成本的批次明细）不给）：这页逐车/逐批列进价，是入库单据层面——分公司、科室领导不给
function unitBoss(me) { try { return !!require('../../utils/orgunits.js').scopeTag(me); } catch (e) { return false; } }
const { lineCost, expandPrices, normSpec } = require('../../utils/price.js');
const { specShort } = require('../../utils/specs.js');
const { carTrips } = require('../../utils/cars.js');

const { money } = require('../../utils/fmt.js');
// 走查 W6：不用 toLocaleString（部分安卓无千分位），改用全项目那一份
const m2 = money;
function f3(n) { return Number(n || 0).toFixed(3); }
const MODE = { in: '入库', direct: '直发' };

Page({
  data: {
    // 光斑跟手机倾斜（L7），由 app.js 的 Page 包装统一喂
    gx: 0, gy: 0, lite: false,
 date: '', loading: true, error: '', orders: [], sumW: '0.000', sumAmt: '0.00', cars: 0, est: false },

  onLoad(q) {
    this.setData({ lite: require('../../utils/lite.js').lite() });   // 降级帧，同 aitrade/list
    const date = (q && q.date) || '';
    this.setData({ date: date });
    // 2026-09-23 渲染复核 6.3（审核）：无权不当出错——不出「点此重试」，只一行「这一页你看不到」
    if (!maySee()) { this.setData({ loading: false, error: '', noPerm: true }); return; }
    if (!date) { this.setData({ loading: false, error: '缺少日期' }); return; }
    this.gate();
  },

  // 2026-10-02 待办 1.7 补丁乙（隔离审查疑2）：冷启动 peekMe 空着时本地岗位可能是 boss——先等身份回来，什么都不出；认出是分公司/科室领导就关门
  gate() {
    const seq = this._gateSeq = (this._gateSeq || 0) + 1;
    // 新身份确认期间，之前尚未返回的采购读数也不能落屏。
    this._loadSeq = (this._loadSeq || 0) + 1;
    fetchMe().then(me => {
      if (seq !== this._gateSeq) return;
      if (!me) { this.setData({ loading: false, error: '身份没取到' }); return; }
      if (!maySee(me)) { this.setData({ loading: false, error: '', noPerm: true }); return; }
      this.setData({ noPerm: false });
      this.load();
    }).catch(() => {
      if (seq !== this._gateSeq) return;
      this.setData({ loading: false, error: '身份没取到，请重试' });
    });
  },

  // 走查 L37：出错可点重试
  retry() { if (!maySee()) return; if (this.data.date) { this.setData(this.data.orders.length ? { error: '' } : { loading: true, error: '' }); this.gate(); } },   // 2026-10-05 wfc 五：有旧列表时重试不盖骨架屏

  // 问1192：页顶统一分段条（components/bookbar）切账后重取；读接口是否带账以 utils/curbook.FOLLOW 为准
  onBookChange() { this.setData({ loading: true, error: '', orders: [] }); this.load(); },
  load() {
    const seq = this._loadSeq = (this._loadSeq || 0) + 1;
    const date = this.data.date;
    Promise.all([
      call('qOrders', { modeIn: ['in', 'direct'], dateFrom: date, dateTo: date }),
      call('qPrices')
    ]).then(([orders, docs]) => {
      if (seq !== this._loadSeq) return;
      if (!Array.isArray(orders) || !Array.isArray(docs)) throw new Error('进货读数不完整');
      if ((orders || []).some(o => o && o._trim)) { this.setData({ loading: false, error: '', noPerm: true }); return; }   // 冷启动 peekMe 还空着时的第二道：拿到的入库单没进价就是分公司/科室领导
      const prices = expandPrices(docs || []);
      let sumW = 0, sumAmt = 0, anyEst = false, anyNo = false;
      const list = (orders || []).map(o => {
        let ow = 0, oa = 0;
        const items = (o.items || []).map(it => {
          const lc = lineCost(it, o.date, prices);
          const w = Number(it.weight || 0);
          // 已结算：含税单价=含税金额÷吨；未结算：暂估单价
          const unit = lc.price;   // 已结算也走 lineCost 的兜底，别再自己算 金额÷吨
          if (!lc.settled) anyEst = true;
          ow += w; oa += lc.amount;
          return {
            spec: specShort(it.spec), pieces: it.pieces || 0, weight: f3(w),
            // 走查 L37：单价列放不下，取整显示
            unit: unit > 0 ? m2(Math.round(unit)).replace(/\.\d+$/, '') : '', amt: lc.priced ? m2(lc.amount) : '',
            settled: lc.settled === true, noPrice: !lc.priced
          };
        });
        sumW += ow; sumAmt += oa;
        return {
          id: o._id, code: o.code || '', modeText: MODE[o.mode] || '', mode: o.mode,
          truck: o.truck || '—', party: o.party || o.mill || '', items: items,
          w: f3(ow), amt: m2(oa),
          partNo: items.some(x => x.noPrice)   // 走查 L37：有待定价的行，小计标「部分待定价」
        };
      });
      this.setData({ loading: false, error: '', orders: list, cars: carTrips(orders || []),
        sumW: f3(sumW), sumAmt: m2(sumAmt), est: anyEst, noPriceAny: list.some(x => x.partNo) });
    }).catch(() => {
      if (seq !== this._loadSeq) return;
      this.setData({ loading: false, error: '没加载出来，' });
    });   // 刷新失败留旧列表；旧请求失败不污染新请求。
  },

  openOrder(e) { go('navigateTo', '/pages/detail/index?id=' + e.currentTarget.dataset.id + '&from=dayin', { what: '单据详情', hard: true }); }   // 2026-09-24 C13-2：进详情带 from=（地图 R4）
});
