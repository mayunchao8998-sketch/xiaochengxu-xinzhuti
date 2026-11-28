// 演练五十二 · 2026-09-05 到货通知单编号 DH-YYYYMM-NNN：
// 一批导入=一张通知单=一个号，盖到这一批每张入库单上；月度流水、只增不减、跨月归零。
const path = require('path'), fs = require('fs'), vm = require('vm'), Module = require('module');
const { load, S, as, stub } = require('./load');
const STUBS = { xlsx: {}, 'adm-zip': function () {}, jszip: {}, exceljs: {}, 'iconv-lite': { decode: x => String(x) } };

// 照 d10 的做法，把 settle 里的 nextNoticeNo 单独抠出来测
function grab(rel, name) {
  const f = path.join(__dirname, '..', rel);
  const src = fs.readFileSync(f, 'utf8') + '\n;module.exports.__fn = ' + name + ';';
  const m = new Module(f, null); m.filename = f; m.paths = Module._nodeModulePaths(path.dirname(f));
  const fn = vm.runInThisContext(Module.wrap(src), { filename: f });
  fn.call(m.exports, m.exports, (id) => id === 'wx-server-sdk' ? stub : (STUBS[id] || m.require(id)), m, f, path.dirname(f));
  return m.exports.__fn;
}

let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const reset = (orders) => { Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; }); S.orders = orders || []; };

(async function () {
  console.log('\n======== 到货通知单编号 DH-YYYYMM-NNN ========');
  const nextNoticeNo = grab('cloudfunctions/settle/index.js', 'nextNoticeNo');

  // ① 本月一张都没有 → 001
  reset([]);
  let n = await nextNoticeNo('2026-08-13');
  ok(n === 'DH-202608-001', '本月第一批 → ' + n);

  // ② 库里已有 DH-202608-001、002 → 接 003（不跳、不撞）
  reset([
    { _id: 'a', mode: 'in', date: '2026-08-13', noticeNo: 'DH-202608-001', createTime: 1 },
    { _id: 'b', mode: 'in', date: '2026-08-14', noticeNo: 'DH-202608-002', createTime: 2 }
  ]);
  n = await nextNoticeNo('2026-08-15');
  ok(n === 'DH-202608-003', '已有 001/002 → ' + n);

  // ③ 跨月归零：8 月有号，9 月导入 → DH-202609-001
  n = await nextNoticeNo('2026-09-01');
  ok(n === 'DH-202609-001', '跨到 9 月归零 → ' + n);

  // ④ 只认本月前缀：别的月份的号不影响本月序号
  reset([
    { _id: 'a', mode: 'in', date: '2026-07-30', noticeNo: 'DH-202607-009', createTime: 1 },
    { _id: 'b', mode: 'in', date: '2026-08-02', noticeNo: 'DH-202608-001', createTime: 2 }
  ]);
  n = await nextNoticeNo('2026-08-20');
  ok(n === 'DH-202608-002', '7 月的 009 不干扰 8 月，8 月接 002 → ' + n);

  // ⑤ 端到端：settle.shipImport 一批建多单，全批盖同一个 DH 号，且返回该号
  const settle = load('cloudfunctions/settle/index.js');
  reset([]);
  S.users = [{ _id: 'u-p', _openid: 'o-p', name: '物采员', role: 'purchase', status: 'active', orgUnit: '贸易分公司' }];
  S.counters = [];
  as('o-p');
  // shipParse 之后的行结构（跳过 xlsx 解析，直接喂已解析行）：一批两张发货通知单 = 两车
  const rows = [
    { ticketNo: 'SFN001', date: '2026-08-13', spec: 'Φ14×9000', grade: 'HRB400E', pieces: 14, weight: 36.442, truck: '晋A11111', contractNo: 'C1', handler: '张三', recvAddr: '承岳库', shipTime: '' },
    { ticketNo: 'SFN002', date: '2026-08-13', spec: 'Φ16×9000', grade: 'HRB400E', pieces: 20, weight: 40.000, truck: '晋A22222', contractNo: 'C1', handler: '张三', recvAddr: '承岳库', shipTime: '' }
  ];
  let r = await settle.main({ action: 'shipImport', rows: rows, warehouse: '闻喜承岳库' });
  ok(r && r.ok === true, 'shipImport 成：建 ' + (r && r.created) + ' 单');
  ok(r && /^DH-\d{6}-\d{3}$/.test(r.noticeNo || ''), 'shipImport 返回到货通知单号 ' + (r && r.noticeNo));
  const ins = S.orders.filter(o => o.mode === 'in');
  ok(ins.length === 2, '这一批建了 2 张入库单');
  const nos = Array.from(new Set(ins.map(o => o.noticeNo)));
  ok(nos.length === 1 && nos[0] === r.noticeNo, '两张入库单盖的是同一个 DH 号：' + nos.join('、'));

  // ⑥ 再导一批 → 下一个号（只增）
  const rows2 = [
    { ticketNo: 'SFN003', date: '2026-08-14', spec: 'Φ14×9000', grade: 'HRB400E', pieces: 10, weight: 26.000, truck: '晋A33333', contractNo: 'C2', handler: '李四', recvAddr: '承岳库', shipTime: '' }
  ];
  let r2 = await settle.main({ action: 'shipImport', rows: rows2, warehouse: '闻喜承岳库' });
  ok(r2 && r2.ok === true && r2.noticeNo !== r.noticeNo, '第二批拿到不同的号：' + (r2 && r2.noticeNo) + '（首批 ' + r.noticeNo + '）');
  const seq1 = Number(String(r.noticeNo).slice(-3)), seq2 = Number(String(r2.noticeNo).slice(-3));
  ok(seq2 === seq1 + 1, '序号递增不跳号：' + seq1 + ' → ' + seq2);

  console.log(bad ? ('\n❌ d52 不通过：' + bad + ' 项') : '\n✅ 到货通知单编号全部通过');
  process.exit(bad ? 1 : 0);
})();
