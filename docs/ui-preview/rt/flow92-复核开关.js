// 复核：客户读开关 guestRead 关掉以后客户页面（设计 2026-09-24）
const M = '系统维护中，稍后再试';
const spotErr = { loading: false, error: M, gx: 0, gy: 0, total: '—', kinds: '—', lockedTotal: '0.000', kw: '', asOf: '', broadcasts: [], shown: [], dq: null, dqCat: 0, dqRegions: [], dqRegionIdx: 0, qOpen: false, qIdx: -1, profReq: null, mineText: '', mineDot: false };
const shell = { nav: '现货一览', tabHide: true, scroll: 0, data: { pin: 'spotmode', spotMode: true, loading: false, gx: 0, gy: 0 }, comp: { 'pg-spot': spotErr } };
const my = { nav: '我的计划', tabHide: true, scroll: 0, data: { loading: false, error: M, shown: [], seg: 'doing', gx: 0, gy: 0 } };
const cfg = { title: '复核 · 客户读开关', rows: [] };
cfg.g = { todo: 0, 'stock#m': shell, 'myplan#m': my };
cfg.rows.push(['', '', 'g', [['stock#m', '现货'], ['myplan#m', '我的计划']]]);
module.exports = cfg;
