'use strict';
// d790 · U24 字段闸报警冷启动闭环（wc56，2026-10-05；整体任务书 10-04 再补第四件 ②）
// 端到端：A 进程（实例一）真走 api.main 的出口触发报警 → 返回前落 field_registry_alarms；
//         B 进程（全新进程＝冷启动，模块级 ALARMS／PENDING 全空）只凭库里的行，运维 qFieldAlerts 能读到、能定位到是哪个动作；非运维读不到。
// 另核：写库失败时六键元数据进日志兜底（不含业务值），队列留着下次再落。
// 反证：子进程现场替换源码（盘上不动），每条必须让对应断言变红。
// 演练数据一律 FAKE_ 前缀。
const assert = require('assert'), fs = require('fs'), path = require('path'), cp = require('child_process'), Module = require('module');
const ROOT = path.join(__dirname, '..');
const IDX = path.join(ROOT, 'cloudfunctions/api/index.js'), FRF = path.join(ROOT, 'cloudfunctions/api/fieldreg.js');
const PHASE = process.argv[2] || '';
const MUT = process.env.D790_MUT ? JSON.parse(process.env.D790_MUT) : null;
if (MUT) {
  const hit = (f, list) => list.filter(m => String(f).replace(/\\/g, '/').endsWith(m.file));
  const apply = (t, ms) => { for (const m of ms) { if (t.indexOf(m.from) < 0) { console.log('反证锚点没找到：' + m.file + ' ' + m.from.slice(0, 60)); process.exit(3); } t = t.split(m.from).join(m.to); } return t; };
  const rd = fs.readFileSync;
  fs.readFileSync = function (f, enc) { const s = rd.apply(fs, arguments); const ms = typeof f === 'string' ? hit(f, MUT) : []; if (!ms.length) return s; const t = apply(String(s), ms); return enc ? t : Buffer.from(t); };
  const orig = Module._extensions['.js'];
  Module._extensions['.js'] = function (m, f) { const ms = hit(f, MUT); if (!ms.length) return orig(m, f); m._compile(apply(rd.call(fs, f, 'utf8'), ms), f); };
}
const FAKE_VAL = 'FAKE_BUSINESS_VALUE_9531';
const users = () => [
  { _id: 'FAKE_admin', _openid: 'FAKE_o_admin', name: 'FAKE运维', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' },
  { _id: 'FAKE_keeper', _openid: 'FAKE_o_keeper', name: 'FAKE库管', role: 'keeper', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
  { _id: 'FAKE_boss', _openid: 'FAKE_o_boss', name: 'FAKE分公司领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '电商分公司' }
];
const out = (o) => { process.stdout.write('JSON ' + JSON.stringify(o) + '\n'); };

async function phaseA(file) {   // 实例一：业务请求触发报警
  const { load, S, as } = require('./load');
  const api = load('cloudfunctions/api/index.js');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = users(); S.field_registry_alarms = [];
  S.orders = [{ _id: 'FAKE_o1', code: 'RK-FAKE1', mode: 'in', voided: false, party: 'FAKE供应商', truck: 'FAKE_T1', date: '2026-10-03', createTime: new Date('2026-10-03T02:00:00Z'),
    items: [{ spec: 'Φ16×9000', weight: 1, pieces: 1 }], wenxiBills: [], logs: [], FAKE_newField: FAKE_VAL }];
  as('FAKE_o_keeper');
  const r = await api.main({ action: 'qOrderDoc', id: 'FAKE_o1' });
  fs.writeFileSync(file, JSON.stringify(S.field_registry_alarms || []));
  out({ ok: !!(r && r.ok), rows: S.field_registry_alarms || [] });
}
async function phaseB(file) {   // 实例二：冷启动，只认库
  const fr = require(FRF);
  const memEmpty = fr.ALARMS.length === 0;
  const { load, S, as } = require('./load');
  const api = load('cloudfunctions/api/index.js');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = users(); S.field_registry_alarms = JSON.parse(fs.readFileSync(file, 'utf8'));
  as('FAKE_o_admin'); const a = await api.main({ action: 'qFieldAlerts' });
  as('FAKE_o_boss'); const b = await api.main({ action: 'qFieldAlerts' });
  out({ memEmpty, admin: a, boss: b });
}
async function phaseC() {   // 写库失败：日志兜底元数据
  const fr = require(FRF);
  let failWrite = true; const rows = new Map(); const logs = [];
  const db = { collection: () => ({ doc: id => ({ set: async ({ data }) => { if (failWrite) throw Error('FAKE_DB_DOWN'); rows.set(id, data); } }) }) };
  const ce = console.error; console.error = function () { logs.push(Array.prototype.map.call(arguments, String).join(' ')); };
  try {
    fr.guard('FAKE_kind', 'boss', { a: FAKE_VAL }, { actor: { role: 'boss', orgUnit: '电商分公司' }, action: 'qOrders' });   // kind_unregistered：guard 本身不打日志
    const r1 = await fr.flush(db);
    failWrite = false; const r2 = await fr.flush(db);
    console.error = ce;
    out({ r1, r2, logs, rows: [...rows.values()] });
  } finally { console.error = ce; }
}
function child(phase, file, mut) {
  const env = Object.assign({}, process.env); delete env.D790_MUT;
  if (mut) env.D790_MUT = JSON.stringify(mut);
  const r = cp.spawnSync(process.execPath, [__filename, phase, file], { env, encoding: 'utf8', maxBuffer: 64 << 20, timeout: 120000 });
  const m = /^JSON (.*)$/m.exec(r.stdout || '');
  return m ? JSON.parse(m[1]) : { _err: (r.stderr || r.stdout || '').slice(-400), status: r.status };
}
function check(mut) {
  const tmp = path.join(__dirname, '_tmp'); fs.mkdirSync(tmp, { recursive: true });
  const file = path.join(tmp, 'd790_rows_' + process.pid + '_' + Math.floor(Math.random() * 1e9) + '.json');
  const R = {};
  try {
    const A = child('A', file, mut);
    const row = (A.rows || []).find(x => x.field === 'FAKE_newField');
    R.a1 = !!(A.ok && row && row.kind === 'order' && row.role === 'keeper' && row.reason === 'unregistered' && row.action === 'qOrderDoc' && row.scopeClass === 'other');
    R.a2 = !!(A.rows && A.rows.length && !JSON.stringify(A.rows).includes(FAKE_VAL));
    const B = fs.existsSync(file) ? child('B', file, mut) : {};
    const got = B.admin && B.admin.ok && B.admin.data && B.admin.data.data || [];
    R.b1 = !!(B.memEmpty && got.some(x => x.field === 'FAKE_newField' && x.action === 'qOrderDoc' && x.kind === 'order'));
    R.b2 = !!(B.boss && B.boss.ok === false && !JSON.stringify(B.boss).includes('FAKE_newField'));
    const C = child('C', '', mut);
    const lg = (C.logs || []).join('\n');
    R.c1 = !!(C.r1 && C.r1.ok === false && /字段报警持久化失败/.test(lg) && /"kind":"FAKE_kind"/.test(lg) && /"reason":"kind_unregistered"/.test(lg) && /"action":"qOrders"/.test(lg) && !lg.includes(FAKE_VAL));
    R.c2 = !!(C.r2 && C.r2.ok && C.rows && C.rows.length === 1 && C.rows[0].kind === 'FAKE_kind');
  } finally { try { fs.unlinkSync(file); } catch (e) { /* 没生成就算了 */ } }
  return R;
}
const NAMES = {
  a1: '实例一 keeper 读 qOrderDoc 带未登记字段 → 返回前落库一行，kind=order role=keeper reason=unregistered action=qOrderDoc',
  a2: '落库行只有元数据，不含业务值',
  b1: '冷启动新进程（内存 ALARMS 空）运维 qFieldAlerts 读回该行，定位到 qOrderDoc',
  b2: '冷启动后分公司领导调 qFieldAlerts 被拒、拿不到字段名',
  c1: '写库失败：日志里有六键元数据（kind_unregistered 这类 guard 本身不打日志的也有）、无业务值',
  c2: '失败的报警留在队列，下次 flush 落库'
};
async function main() {
  if (PHASE === 'A') return phaseA(process.argv[3]);
  if (PHASE === 'B') return phaseB(process.argv[3]);
  if (PHASE === 'C') return phaseC();
  let bad = 0;
  const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
  console.log('d790 U24 报警冷启动闭环');
  const R = check(null);
  Object.keys(NAMES).forEach(k => ok(R[k], k + ' ' + NAMES[k]));
  console.log('反证');
  const CASES = [
    { id: 'M1', want: ['a1', 'a2', 'b1'], list: [{ file: 'cloudfunctions/api/index.js', from: '    const persisted = await FREG.flush(db);', to: '    const persisted = { ok: true };' }], why: '分发层不再等落库（回到冷启动即丢）' },
    { id: 'M2', want: ['a1', 'b1'], list: [{ file: 'cloudfunctions/api/index.js', from: '    __rc.action = action;', to: '' }], why: '请求上下文不带动作名' },
    { id: 'M3', want: ['a1', 'b1'], list: [{ file: 'cloudfunctions/api/index.js', from: "(opts && opts.interfaceName) || ((REQ_CTX.getStore() || {}).action)", to: '(opts && opts.interfaceName)' }], why: '出口闸不取本次动作' },
    { id: 'M4', want: ['c1'], list: [{ file: 'cloudfunctions/api/fieldreg.js', from: "console.error('[字段报警持久化失败]', id, JSON.stringify(data));", to: "console.error('[字段报警持久化失败]', id);" }], why: '写库失败只记 id' },
    { id: 'M5', want: ['b2'], list: [{ file: 'cloudfunctions/api/fieldreg.js', from: "actor.role !== 'admin' ||", to: '' }], why: '非运维可读报警' },
    { id: 'M6', want: ['c2'], list: [{ file: 'cloudfunctions/api/fieldreg.js', from: '    } catch (e) { failed++;', to: '    } catch (e) { delete PENDING_ALARMS[id]; failed++;' }], why: '写库失败就丢弃队列' }
  ];
  for (const c of CASES) {
    const r = check(c.list);
    const red = Object.keys(NAMES).filter(k => !r[k]);
    ok(c.want.every(k => red.indexOf(k) >= 0), c.id + ' ' + c.why + ' → 应红 ' + c.want.join('、') + '，实红 ' + (red.join('、') || '无'));
  }
  console.log(bad ? '❌ d790 有 ' + bad + ' 项不过' : '✅ d790 全部通过（含反证 ' + CASES.length + ' 条）');
  process.exit(bad ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(1); });
