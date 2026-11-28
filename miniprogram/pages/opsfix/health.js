// 2026-10-16 N01 运维健康页（定稿 编号预览-20261016-下一版/N01）：封存与积压四格 + 定时任务最近一次成功。只运维；数据来自 qOpsHealth。
const api = require('../../utils/api.js');
const { guardPage } = require('../../utils/role.js');
const U = require('./unitStock.js');

function p2(n) { return (n < 10 ? '0' : '') + n; }
// 服务端给「MM-DD HH:mm」（北京时间）；今天、昨天换成中文，更早的原样
function whenOf(s) {
  const m = /^(\d\d)-(\d\d) (\d\d:\d\d)$/.exec(String(s || ''));
  if (!m) return '';
  const d = new Date(Date.now() + 8 * 3600e3), today = p2(d.getUTCMonth() + 1) + '-' + p2(d.getUTCDate());
  const y = new Date(Date.now() + 8 * 3600e3 - 86400e3), yday = p2(y.getUTCMonth() + 1) + '-' + p2(y.getUTCDate());
  const md = m[1] + '-' + m[2];
  return (md === today ? '今天 ' : md === yday ? '昨天 ' : md + ' ') + m[3];
}
function numOf(v) { return v === null || v === undefined ? '—' : String(v); }
function view(a) {
  const c = (a && a.cells) || {};
  return {
    cells: [
      { l: '日报封存', v: c.daily || '—', cls: '' },
      { l: '周报封存', v: c.weekly || '—', cls: '' },
      { l: '结果未明', v: numOf(c.unknown), cls: Number(c.unknown) > 0 ? 'am' : '' },
      { l: '投递失败', v: numOf(c.failed), cls: Number(c.failed) > 0 ? 'rd' : '' }
    ],
    jobs: ((a && a.jobs) || []).map(function (j) {
      return { name: j.name, period: j.period, last: j.state === 'new' ? '待首次' : whenOf(j.last), state: j.state, over: j.over,
        cls: j.state === 'over' ? (/天/.test(j.over) ? 'rd' : 'am') : '', tag: j.state === 'over' ? '超期' : (j.state === 'new' ? '待首次' : '正常') };
    })
  };
}

Page({
  data: { lite: false, loaded: false, err: '', cells: [], jobs: [] },
  onLoad() { if (!guardPage(['admin'])) return; this.setData({ lite: U.lite() }); },
  onShow() {
    const me = this;
    api.call('qOpsHealth', {}).then(function (a) { me.setData(Object.assign({ loaded: true, err: '' }, view(a))); })
      .catch(function (err) { me.setData({ loaded: true, err: (err && err.message) || '没读到' }); });
  }
});
