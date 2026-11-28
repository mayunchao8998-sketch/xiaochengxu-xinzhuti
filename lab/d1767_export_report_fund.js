// d1767 · 经营报告 Word 的预付额度节（2026-10-11 用户定：运维看和改都放开，运维必须看到额度）
// 断言：运维保留、公司领导（boss 且全单位）保留、分公司领导丢、业务经理拒（经营报告仅领导）
// 反证：R1 全员都丢（运维、公司领导红）；R2 退回旧判据 _role !== 'boss'（运维红）；R3 分公司领导白名单加回 'fund' 且额度节判据放宽成 boss 全放（分公司红）
const path = require('path'), fs = require('fs'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const MUT = process.env.D1767_MUT || '';
if (!process.env.D1767_CHILD) {
  let FAIL = 0;
  const run = mut => { const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D1767_CHILD: '1', D1767_MUT: mut }), encoding: 'utf8' }); return { out: r.stdout + r.stderr, code: r.status }; };
  const base = run(''); process.stdout.write(base.out); if (base.code !== 0) FAIL++;
  console.log('\n══ 反证 ══');
  for (const [m, tag] of [['R4', '撤掉 FULL_UNITS 判断（贸易分公司领导丢额度节）'], ['R1', '全员都丢额度节'], ['R2', '退回旧判据只认 boss'], ['R3', '分公司领导白名单加回 fund']]) {
    const r = run(m); const red = (r.out.match(/❌/g) || []).length; const miss = /RESULT id=0/.test(r.out);
    console.log((red > 0 && !miss ? '  ✅ ' : '  ❌ ') + m + ' ' + tag + '：' + (miss ? '没找到要改的那行' : red + ' 条红'));
    if (!(red > 0) || miss) FAIL++;
  }
  console.log(FAIL ? '\n❌ d1767 有 ' + FAIL + ' 处不对' : '\n✅ d1767 全过');
  process.exit(FAIL ? 1 : 0);
}
let EX = 'cloudfunctions/export/index.js';
if (MUT) {
  const src = path.join(ROOT, EX), s = fs.readFileSync(src, 'utf8');
  const A = "if (!(_role === 'admin' || _fullBoss || (_role === 'boss' && !unitScopeOf(_u.data[0])))) rep";
  const swaps = {
    R1: [A, "if (true) rep"],
    R2: [A, "if (_role !== 'boss') rep"],
    R3: [["'recon', 'points'].concat(", "'recon', 'points', 'fund'].concat("], [A, "if (_role === 'sales') rep"]],
    R4: [[A, "if (!(_role === 'admin' || (_role === 'boss' && !unitScopeOf(_u.data[0])))) rep"]]   // 问1081-37 反证：撤掉 FULL_UNITS 那个判断，贸易分公司领导的额度节必丢
  };
  const pairs = Array.isArray(swaps[MUT][0]) ? swaps[MUT] : [swaps[MUT]];
  console.log('RESULT id=' + (pairs.every(p => s.indexOf(p[0]) >= 0) ? 1 : 0));
  const dst = path.join(path.dirname(src), '.d1767-index.js');
  fs.writeFileSync(dst, pairs.reduce((t, p) => t.replace(p[0], p[1]), s));
  process.on('exit', () => { try { fs.unlinkSync(dst); } catch (e) {} });
  EX = path.relative(ROOT, dst);
}
const { load, stub, S, as } = require('./load');
const exFn = load(EX, { drop: [require('./load').FORMAL_OFF] });
let FAIL = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) FAIL++; };
const files = {};
stub.uploadFile = async (o) => { files[o.cloudPath] = o.fileContent; return { fileID: 'cloud://lab/' + o.cloudPath }; };
Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
S.users = [
  { _id: 'u-b', _openid: 'o-b', name: '公司领导', role: 'boss', status: 'active' },
  { _id: 'u-bf', _openid: 'o-bf', name: '贸易分公司领导', role: 'boss', orgUnit: '贸易分公司', status: 'active' },
  { _id: 'u-br', _openid: 'o-br', name: '电商分公司领导', role: 'boss', orgUnit: '电商分公司', status: 'active' },
  { _id: 'u-bj', _openid: 'o-bj', name: '集采分公司领导', role: 'boss', orgUnit: '集采分公司', status: 'active' },
  { _id: 'u-bw', _openid: 'o-bw', name: '建投物贸领导', role: 'boss', orgUnit: '建投物贸用户', status: 'active' },
  { _id: 'u-a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active' },
  { _id: 'u-s', _openid: 'o-s', name: '业务经理', role: 'sales', status: 'active' }
];
const rep = () => ({ title: '经营报告演练', sections: [
  { key: 'sum', h: '汇总节标记', lines: ['汇总行'] },
  { key: 'fund', h: '额度节标记', lines: ['额度行'] }
] });
const has = (r, s) => { const buf = files[String(r.fileID || '').replace('cloud://lab/', '')]; return !!buf && buf.indexOf(Buffer.from(s, 'utf8')) >= 0; };
(async () => {
  for (const [who, tag] of [['o-a', '运维'], ['o-b', '公司领导'], ['o-bf', '贸易分公司领导（全单位）']]) {
    as(who); const r = await exFn.main({ type: 'report', fileName: 'r-' + who, report: rep() });
    ok(r && r.ok !== false && has(r, '汇总节标记') && has(r, '额度节标记'), tag + '：额度节保留');
  }
  as('o-br'); const rb = await exFn.main({ type: 'report', fileName: 'r-br', report: rep() });
  ok(rb && rb.ok !== false && has(rb, '汇总节标记') && !has(rb, '额度节标记'), '分公司领导（电商）：其余节在、额度节丢');
  for (const [who, tag] of [['o-bj', '集采分公司领导'], ['o-bw', '建投物贸领导']]) { as(who); const rx = await exFn.main({ type: 'report', fileName: 'r-' + who, report: rep() }); ok(rx && rx.ok !== false && has(rx, '汇总节标记') && !has(rx, '额度节标记'), tag + '（问1081-37 反例）：其余节在、额度节仍丢'); }
  as('o-s'); const rs = await exFn.main({ type: 'report', fileName: 'r-s', report: rep() });
  ok(rs && rs.ok === false && !rs.fileID, '业务经理：经营报告拒绝，没有文件（额度节更不会出）');
  process.exit(FAIL ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
