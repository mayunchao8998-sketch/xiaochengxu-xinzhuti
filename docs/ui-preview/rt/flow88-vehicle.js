// 6.3 补渲：vehicle（车辆记录，从没渲过）。假数据按 pages/vehicle/index.js 的 data 结构造。
const base = { truck: '晋M·C0916', loading: false, error: '', driver: '李建军', phone: '138****0000', n: 3, nIn: 1, nOut: 2, days: 90, seg: 'all', inHidden: false, more: false, trips: [1], shown: [] };
const trips = [
  { id: 'a', date: '09-22', dot: 'out', custStock: false, dirText: '出库', code: 'CK-202609-1187', party: '运城中铁建设有限公司', rows: [{ spec: 'Φ12×12', plan: 96, act: 92, diffText: '−4' }], wText: '28.846', state: '待库管确认', zone: '', photos: [] },
  { id: 'b', date: '09-20', dot: 'in', custStock: true, dirText: '入库', code: 'KC-RK0920-01', party: '运城中铁建设有限公司', rows: [{ spec: 'Φ16×12', plan: 42, act: 42, diffText: '' }], wText: '27.300', state: '已完成', zone: 'A-02', photos: [] },
  { id: 'c', date: '09-18', dot: 'direct', custStock: false, dirText: '直发', code: 'ZF-202609-0031', party: '临汾路桥', rows: [{ spec: 'Φ20×12', plan: 60, act: null, diffText: '' }], wText: '35.520', state: '待销售结算', zone: '', photos: [] } ];
const f = o => ({ nav: '车辆记录', back: true, scroll: 0, data: Object.assign({}, base, o) });
module.exports = { title: 'vehicle', intro: '<div class="x-intro"><h1>6.3 补渲 · 车辆记录（真代码）</h1></div>', rows: [
  ['库管 · vehicle', '正常 / 入库看不到 / 空 / 出错', 'k', [['vehicle', '正常'], ['vehicle#h', '入库 · 看不到'], ['vehicle#0', '空'], ['vehicle#e', '出错']]] ],
  k: { todo: 0, vehicle: f({ shown: trips, more: true }), 'vehicle#h': f({ seg: 'in', inHidden: true, shown: [] }), 'vehicle#0': f({ n: 0, nIn: 0, nOut: 0, shown: [] }), 'vehicle#e': f({ error: '没加载出来，点此重试', shown: [] }) } };
