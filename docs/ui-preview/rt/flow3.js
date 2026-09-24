const b2 = require('./data2.js');
const wx = JSON.parse(JSON.stringify(b2.wenxi.wxtask.data));
wx.list[0].trucks[0].rows = [{ disp: 'Φ20 HRB400E 12m', grade: 'HRB400E', pieces: 64, wText: '25.600' }, { disp: '盘螺 Φ8', grade: 'HPB300', pieces: 0, wText: '12.000' }];
wx.list[0].trucks[0].pieces = 64;
const cur = { code: 'TH-0917-02', truck: '晋M·C0916', party: '运城中铁建设', files: { bill: [], stamp: [], head: [], tail: [] },
  rows: [{ spec: 'a', disp: 'Φ20 HRB400E 12m', planPieces: 64, actText: '62', actW: '24.800', diff: true }, { spec: 'b', disp: '盘螺 Φ8', planPieces: 0, actText: '0', actW: '12.000', byTon: true }] };
const groups = [{ key: 'bill', label: '提货单' }, { key: 'stamp', label: '盖章出库单' }, { key: 'head', label: '车头照' }, { key: 'tail', label: '车尾照' }];
module.exports = { title: 'wxtask 按吨行', intro: '', rows: [['闻喜库', '', 'wenxi', [['wxtask', '任务卡'], ['wxtask#s', '上传弹层']]]],
  wenxi: { wxtask: { data: wx, scroll: 150 }, 'wxtask#s': { data: { ...wx, cur, groups } } } };
