// 当日进货明细：从结算「按日期查看」点某天进来，看那天进了哪些货、单价总价。
// 采购侧 = 入库 + 直发；单价：已结算用含税单价(含税金额÷吨)，未结算按发货当日指导价暂估。
const { call } = require('../../utils/api.js');
const { go } = require('../../utils/go.js');   // 跳转兜底：失败不许静默（全项目一份）
const { peekMe } = require('../../utils/user.js');
const { getRole } = require('../../utils/role.js');
// 岗位闸（2026-09-18 走查）：这页逐车列采购单价、金额、含税合计，业务经理和客户都不该看到。
function maySee() { const me = peekMe(); const r = (me && me.role) ? String(me.role) : getRole(); return ['purchase', 'keeper', 'boss', 'admin'].indexOf(r) >= 0; }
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
    gx: 0, gy: 0,
 date: '', loading: true, error: '', orders: [], sumW: '0.000', sumAmt: '0.00', cars: 0, est: false },

  onLoad(q) {
    const date = (q && q.date) || '';
    this.setData({ date: date });
    // 2026-09-23 渲染复核 6.3（审核）：无权不当出错——不出「点此重试」，只一行「这一页你看不到」
    if (!maySee()) { this.setData({ loading: false, error: '', noPerm: true }); return; }
    if (!date) { this.setData({ loading: false, error: '缺少日期' }); return; }
    this.load();
  },

  // 走查 L37：出错可点重试
  retry() { if (!maySee()) return; if (this.data.date) { this.setData({ loading: true, error: '' }); this.load(); } },

  load() {
    const date = this.data.date;
    Promise.all([
      call('qOrders', { modeIn: ['in', 'direct'], dateFrom: date, dateTo: date }),
      call('qPrices')
    ]).then(([orders, docs]) => {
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
            unit: unit > 0 ? m2(Math.round(unit)).replace(/\.\d+$/, '') : '', amt: lc.amount > 0 ? m2(lc.amount) : '',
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
      this.setData({ loading: false, orders: list, cars: carTrips(orders || []),
        sumW: f3(sumW), sumAmt: m2(sumAmt), est: anyEst, noPriceAny: list.some(x => x.partNo) });
    }).catch(err => this.setData({ loading: false, error: String((err && err.message) || err) }));
  },

  openOrder(e) { go('navigateTo', '/pages/detail/index?id=' + e.currentTarget.dataset.id + '&from=dayin', { what: '单据详情', hard: true }); }   // 2026-09-24 C13-2：进详情带 from=（地图 R4）
});
