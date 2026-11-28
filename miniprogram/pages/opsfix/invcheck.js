// 2026-10-16 N02 库存自检差异页（定稿 编号预览-20261016-下一版/N02）：自营、寄存分池，期初＋入－出对期末，附差异单号。只运维；运维的自检卡点进来。
const api = require('../../utils/api.js');
const { guardPage } = require('../../utils/role.js');
const U = require('./unitStock.js');

function f2(x) { const n = Number(x) || 0; return (n < 0 ? '−' : '') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function view(a) {
  const refs = (a.refs || []);
  const pools = (a.pools || []).map(function (p) {
    const rows = refs.filter(function (r) { return r.pool === p.key; });
    return { name: p.name, bad: !!p.bad,
      top: [{ l: '期初', v: f2(p.open) }, { l: '入', v: f2(p.inW) }, { l: '出', v: f2(p.outW) }, { l: '期末', v: f2(p.close) }],
      bot: [{ l: '应为', v: f2(p.should), cls: '' }, { l: '差', v: f2(p.diff), cls: p.bad ? 'rd' : 'gn' }].concat(p.bad ? [{ l: '差异单', v: String(rows.length), cls: '' }] : []) };
  });
  return {
    at: a.at || '', pools: pools,
    refs: refs.map(function (r) {
      return { code: r.code, kind: r.mode === 'in' ? '入库' : '出库', sub: (r.book || (r.pool === 'self' ? '贸易分公司' : '寄存')) + ' ' + String(r.day || '').slice(5), t: f2(r.tons), neg: Number(r.tons) < 0 };
    })
  };
}

Page({
  data: { lite: false, loaded: false, err: '', at: '', pools: [], refs: [] },
  onLoad(q) { if (!guardPage(['admin'])) return; this.day = String((q && q.day) || ''); this.setData({ lite: U.lite() }); },
  onShow() {
    const me = this;
    if (!this.day) { this.setData({ loaded: true, err: '没有指定哪一天' }); return; }
    api.call('qInvCheck', { day: this.day }).then(function (a) { me.setData(Object.assign({ loaded: true, err: '' }, view(a))); })
      .catch(function (err) { me.setData({ loaded: true, err: (err && err.message) || '没读到' }); });
  }
});
