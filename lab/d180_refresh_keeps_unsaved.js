// d180 · 返修 B1 补（2026-09-23，用户：输完车牌去点电话，车牌没了；输身份证时，电话又没了）
// 真凶：提货页 30 秒轮询 / 别处改单触发的 load 把整份 lockedList / list 换成服务端的。改成按「有没有没保存的改动」护，不按时间。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./load');
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const ev = (ds, v) => ({ currentTarget: { dataset: ds }, detail: { value: v } });
const flush = () => new Promise(r => setTimeout(r, 30));

(async () => {
  console.log('\n【d180】刷新不冲掉没保存的格子');
  // 服务端：一张锁价计划（车辆四项都空）+ 一张待导出计划（车辆空）；另一张单被别人改了会触发 load
  const server = {
    locked: [{ _id: 'pL', status: 'locked', lockMode: true, schemeCode: 'JH-L', customerName: '山西立昂钢铁有限公司', rows: [{ spec: 'Φ14×9000', pieces: 9, weight: 23.427 }],
      trucks: [{ truckNo: '', driver: '', driverPhone: '', driverIdNo: '', rows: [{ spec: 'Φ14×9000', pieces: 9, weight: 23.427 }] }], totalWeight: 23.427, lockedTime: new Date() }],
    approved: [{ _id: 'pA', status: 'approved', exported: false, schemeCode: 'JH-A', customerName: '山西立昂钢铁有限公司', rows: [{ spec: 'Φ14×9000', pieces: 9, weight: 23.427 }],
      totalWeight: 23.427, acts: ['markPlanExported'], orderActs: [] }]
  };
  const sent = [];
  const pg = mkPage('pages/planexport/index.js', { alert() {}, modal() {}, askNotice: async () => true,
    call: async (a, d) => {
      sent.push([a, d]);
      if (a === 'qPlans') return JSON.parse(JSON.stringify(d.status === 'locked' ? server.locked : server.approved));
      if (a === 'fillLockTrucks') { server.locked[0].trucks = d.trucks.map(t => Object.assign({ rows: server.locked[0].trucks[0].rows }, t)); return { missing: [] }; }
      return {};
    } });
  pg.setData({ isSales: true, isKeeper: true });
  pg.load(); await flush();
  ok(pg.data.lockedList.length === 1 && pg.data.list.length === 1, '（两张卡在）');

  console.log('\n① 锁价补司机：输一格 → 3 分钟后轮询 → 还在');
  pg.onLockInput(ev({ li: 0, ti: 0, f: 'truckNo' }, '晋LA0446'));
  pg.load(); await flush();   // 模拟 3 分钟后的轮询（live.touch 的 2 分钟早过了）
  ok(pg.data.lockedList[0].trucks[0].truckNo === '晋LA0446', '车牌还在（原来被服务端的空值冲掉）');
  pg.onLockInput(ev({ li: 0, ti: 0, f: 'driverPhone' }, '13850000011'));
  pg.load(); await flush();
  pg.onLockInput(ev({ li: 0, ti: 0, f: 'driverIdNo' }, '142522199001010011'));
  pg.load(); await flush();
  const t = pg.data.lockedList[0].trucks[0];
  ok(t.truckNo === '晋LA0446' && t.driverPhone === '13850000011' && t.driverIdNo === '142522199001010011', '连着输三格、中间刷两次：三格都在');
  pg.onLockInput(ev({ li: 0, ti: 0, f: 'driver' }, '袁艳'));
  pg.saveLockTrucks({ currentTarget: { dataset: { li: 0 } } }); await flush(); await flush();
  server.locked[0].trucks[0].driver = '袁艳（服务端）';
  pg.load(); await flush();
  ok(pg.data.lockedList[0].trucks[0].driver === '袁艳（服务端）', '保存之后再刷新：以服务端为准（护住的标记已清）');

  console.log('\n② 提货卡：改车辆 → 刷新 → 还在；别的卡照常刷新');
  const pi = 0;
  const cars0 = pg.data.list[pi].cars || [];
  if (cars0.length) {
    pg.onField({ currentTarget: { dataset: { i: pi, c: 0, f: 'truck' } }, detail: { value: '晋M05377' } });
    server.approved[0].customerName = '山西立昂钢铁有限公司（别处改了）';
    pg.load(); await flush();
    ok(pg.data.list[pi].cars[0].truck === '晋M05377', '提货卡车牌：刷新后还在');
    ok(/别处改了/.test(pg.data.list[pi].customerName || ''), '这张卡别的字段照常实时刷新');
  } else ok(false, '（提货卡没有车辆格，fmtPlan 没给 cars）');

  console.log(bad ? ('\n❌ d180 有 ' + bad + ' 处不对') : '\n✅ d180 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
