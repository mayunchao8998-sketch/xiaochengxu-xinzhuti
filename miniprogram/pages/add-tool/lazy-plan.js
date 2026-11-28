// 问1007：pages/plan 的大方法体（提交前核对摘要、助手草稿预填）挪到分包，页面与 logic-plan.js 里各留同名薄壳（utils/lazyshell.js）。
// this 仍是页面实例；页面文件级的小函数由薄壳作第一个参数 H 递进来。
const { call } = require('../../utils/api.js');
const { SPEC_NAMES, pieceTons, tonsPieces } = require('../../utils/specs.js');
const { getRole } = require('../../utils/role.js');
exports.applyAiDraft = function (H, d) {
    const rows = (Array.isArray(d.rows) ? d.rows : []).filter(x => x && SPEC_NAMES.indexOf(x.spec) >= 0).slice(0, 20).map(x => {
      const cat = /^盘螺/.test(x.spec) ? '盘螺' : (/^高线/.test(x.spec) ? '高线' : '螺纹钢');
      let pieces = 0, weight = Number(x.weight) > 0 ? Number(x.weight) : 0;
      if (pieceTons(x.spec, 1) > 0) {
        // 螺纹钢按件走：有件数按件算吨；只有吨数就折成整捆（至少一捆）
        pieces = Number(x.pieces) > 0 ? Math.round(Number(x.pieces)) : (weight > 0 ? Math.max(1, tonsPieces(x.spec, weight)) : 0);
        weight = pieces > 0 ? pieceTons(x.spec, pieces) : 0;
      }
      return H.rowFromPlan({ cat: cat, spec: x.spec, pieces: pieces, weight: Number(weight.toFixed(3)) });
    });
    const car = H.carFromTruck({ truckNo: d.truckNo || '', driver: d.driver || '', driverPhone: d.driverPhone || '', rows: [] });
    if (/\*/.test(car.driverPhone)) car.driverPhone = '';   // 2026-10-04 用户定第 3 条：电话不卡格式，只把打码值清掉
    car.rows = rows.length ? rows : [H.emptyRow()];
    const tons = H.carTons(car);
    const addr = this.splitAddress(d.address || '');
    const upd = {
      mode: 'single', carCount: 1, cars: [car], stockErr: '',
      perr: tons > H.MAX_CAR_TONS + 0.0005 ? 'AI 草稿共 ' + tons.toFixed(3) + ' 吨，超过每车 ' + H.MAX_CAR_TONS + ' 吨，请改成多车或减量后再提交。' : ''
    };
    if (d.projectName) upd.projectName = String(d.projectName).slice(0, 30);
    // 业务经理代客户录：客户名照草稿填，人核对（客户本人的表单没有这一栏）
    if (this.data.isStaff && d.customerName) upd.customerName = String(d.customerName).trim().slice(0, 40);
    if (d.address) { upd.addrRegion = addr.addrRegion; upd.addrDetail = addr.addrDetail; }
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(d.planDate || '')) && d.planDate >= H.todayYMD()) upd.planDate = d.planDate;
    this.setData(upd, () => this.calcSum());
    wx.showToast({ title: '已按 AI 草稿预填，请核对后提交', icon: 'none' });
  };
exports._showSummary = function (H, trucks, payload) {
    const PII = require('../../utils/pii.js');
    const me = require('../../utils/user.js').peekMe() || {};
    Promise.all(trucks.map(t => t.truckNo ? call('qTruckHint', { truck: t.truckNo }).catch(() => undefined) : Promise.resolve(undefined))).then(hs => {
      let tw = 0;
      const cards = trucks.map((t, i) => {
        const h = hs[i], by = {};
        t.rows.forEach(r => { const k = r.spec + '|' + (r.quotePrice || 0); const b = by[k] || (by[k] = { spec: r.spec, pieces: 0, weight: 0, n: 0 }); b.pieces += Number(r.pieces || 0); b.weight += Number(r.weight || 0); b.n++; });
        const rows = Object.keys(by).map(k => ({ spec: by[k].spec, pieces: by[k].pieces, weight: by[k].weight.toFixed(3), merged: by[k].n > 1 ? by[k].n + ' 行合并' : '' }));
        const w = t.rows.reduce((a, r) => a + Number(r.weight || 0), 0); tw += w;
        const tags = [];
        if (t.truckNo && h !== undefined && (!h || h.used === false)) tags.push('新车');
        else if (h && h.driver && t.driver && h.driver !== t.driver) tags.push('换了司机');
        return { truck: t.truckNo || '车牌待补', driver: t.driver, phone: PII.maskPhone(t.driverPhone || ''), idNo: t.driverIdNo ? PII.maskId(t.driverIdNo) : '', tags: tags, rows: rows, total: w.toFixed(3) };
      });
      // 2026-10-31 问162-01：业务经理提交前先过一遍口径检查（拦下只对先款后货、库存可提）；读失败只是这块不出，提交照旧
      const needCk = getRole() === 'sales' && this.data.isStaff;
      const rowsFlat = [].concat.apply([], trucks.map(t => t.rows));
      return (needCk ? call('qPlanCheck', { draft: { rows: rowsFlat, customerName: payload.customerName, payMode: payload.payMode, delivery: payload.delivery, freight: payload.freight, mode: payload.mode, channel: payload.channel, stockOwner: payload.stockOwner || '' } }).catch(() => null) : Promise.resolve(null)).then(ck => {
      const checkD = ck && ck.items ? ck : null;
      this._tabHide(true);   // 页签条压在弹层底部按钮上（preflight【二十一】）
      this.setData({ checkD: checkD, checkBlocked: !!(checkD && checkD.blocked), summaryShow: true, summary: { owner: this.data.isStaff ? String(payload.customerName || '') : String(me.company || ''), planDate: payload.planDate, project: payload.projectName, mgr: this.data.isAdmin ? { name: String(payload.salesManager || ''), ch: String(payload.salesManager || '').slice(0, 1) } : null,
        trucks: cards, cars: cards.length, total: tw.toFixed(3) } });
      });
    });
  };
