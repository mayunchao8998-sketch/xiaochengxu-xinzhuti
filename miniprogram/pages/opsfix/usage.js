// 2026-10-16 N03 使用记录周表（定稿 编号预览-20261016-下一版/N03）：每周活跃人数、高频动作、AI 建议采纳、客户与闻喜库打开次数。只运维；只有动作名、次数、步数、秒数。
const api = require('../../utils/api.js');
const { guardPage } = require('../../utils/role.js');
const U = require('./unitStock.js');

const TABS = [{ k: 'cur', t: '本周' }, { k: 'last', t: '上周' }, { k: '4w', t: '4 周' }];
function view(a) {
  const ai = a.ai || {}, op = a.opens || {};
  return {
    labels: a.labels || ['本周', '上周'],
    roster: (a.roster || []).map(function (r) { return { name: r.name, reg: r.reg, cur: r.cur, prev: r.prev }; }),
    top: (a.top || []).map(function (r) { return { who: r.roleName + ' ' + r.label, steps: r.steps, secs: r.secs, n: r.n, k: r.role + r.action }; }),
    aiCells: [{ l: '给出', v: ai.given || 0, cls: '' }, { l: '采纳', v: ai.adopted || 0, cls: 'gn' }, { l: '未采纳', v: ai.rejected || 0, cls: '' }],
    aiRows: (ai.byRole || []).map(function (r) { return { name: r.name, given: r.given, adopted: r.adopted, rate: r.rate + '%' }; }),
    opens: ['guest', 'wenxi'].filter(function (k) { return op[k]; }).map(function (k) { return { name: op[k].name + ' 打开次数', cur: op[k].cur, prev: op[k].prev }; })
  };
}

Page({
  data: { lite: false, loaded: false, err: '', tabs: TABS, tab: 'cur', labels: ['本周', '上周'], roster: [], top: [], aiCells: [], aiRows: [], opens: [] },
  onLoad() { if (!guardPage(['admin'])) return; this.setData({ lite: U.lite() }); },
  onShow() { this.load(this.data.tab); },
  pick(e) { const k = e.currentTarget.dataset.k; if (k === this.data.tab) return; this.setData({ tab: k }); this.load(k); },
  load(k) {
    const me = this;
    api.call('qUsageWeek', { range: k }).then(function (a) { if (k !== me.data.tab) return; me.setData(Object.assign({ loaded: true, err: '' }, view(a))); })
      .catch(function (err) { me.setData({ loaded: true, err: (err && err.message) || '没读到' }); });
  }
});
