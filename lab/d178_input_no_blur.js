// d178 · 返修 B1（用户真机报：锁货锁价补司机输不进去，得输一栏保存一次）（2026-09-23）
// 模拟真机：键盘弹着直接点「保存」——只触发 input、不触发 blur，四项都得在。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./load');
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const ev = (ds, v) => ({ currentTarget: { dataset: ds }, detail: { value: v } });

(async () => {
  console.log('\n【d178】输入框边输边存（不失焦直接点保存）');
  console.log('\n① 提货页 · 锁价补司机');
  const sent = [];
  const pe = mkPage('pages/planexport/index.js', { call: async (a, d) => { sent.push([a, d]); return { missing: [] }; }, alert() {}, modal() {} });
  pe.setData({ lockedList: [{ _id: 'pL', trucks: [{ truckNo: '', driver: '', driverPhone: '', driverIdNo: '' }] }], busyId: '' });
  const renders = []; const _sd = pe.setData.bind(pe); pe.setData = function (o, cb) { renders.push(Object.keys(o)); return _sd(o, cb); };
  pe.onLockInput(ev({ li: 0, ti: 0, f: 'truckNo' }, '晋LA0446'));
  pe.onLockInput(ev({ li: 0, ti: 0, f: 'driver' }, '袁艳'));
  pe.onLockInput(ev({ li: 0, ti: 0, f: 'driverPhone' }, '13850000011'));
  pe.onLockInput(ev({ li: 0, ti: 0, f: 'driverIdNo' }, '142522199001010011'));   // 最后这一格还在输，没失焦
  pe.saveLockTrucks({ currentTarget: { dataset: { li: 0 } } });
  await new Promise(r => setTimeout(r, 20));
  const t = sent[0] && sent[0][1].trucks[0];
  ok(sent[0] && sent[0][0] === 'fillLockTrucks' && t.truckNo === '晋LA0446' && t.driver === '袁艳' && t.driverPhone === '13850000011' && t.driverIdNo === '142522199001010011',
     '四项都发到服务端（最后一格没失焦也在）');
  ok(renders.slice(0, 4).every(k => k.length === 1 && /^lockedList\[0\]\.trucks\[0\]\./.test(k[0])), '每敲一格只改这一格（按路径 setData，不整份重设 lockedList）');

  console.log('\n② 计划页 · 补司机');
  const pl = mkPage('pages/plan/index.js', { call: async () => ({}), alert() {}, modal() {} });
  pl.setData({ cars: [{ prov: '晋', plateBody: '', driver: '', driverPhone: '', driverIdNo: '', rows: [] }] });
  pl._sugDrivers = [];
  pl.onCarPlate(ev({ ci: 0, f: 'plate' }, 'la0446'));
  pl.onDrvType(ev({ ci: 0, f: 'driver' }, '袁艳'));
  pl.onCarInput(ev({ ci: 0, f: 'driverPhone' }, '13850000011'));
  pl.onCarInput(ev({ ci: 0, f: 'driverIdNo' }, '142522199001010011'));
  const c = pl.data.cars[0];
  ok(c.plateBody === 'LA0446' && c.driver === '袁艳' && c.driverPhone === '13850000011' && c.driverIdNo === '142522199001010011', '四项边输边存：点保存那一刻都在 data 里（不靠失焦）');
  pl.onCarBlur(ev({ ci: 0 }, ''));
  ok(!pl.data.cars[0].err, '失焦只校验：位数对就不报');
  pl.onCarInput(ev({ ci: 0, f: 'driverPhone' }, '1385'));
  pl.onCarBlur(ev({ ci: 0 }, ''));
  ok(!pl.data.cars[0].err && pl.data.cars[0].driverPhone === '1385', '10-04已定电话不卡手机位数：失焦不拒、不清空');

  console.log(bad ? ('\n❌ d178 有 ' + bad + ' 处不对') : '\n✅ d178 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
