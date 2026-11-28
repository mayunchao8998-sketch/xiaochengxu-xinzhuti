// d1510～d1514 · 上线前旧 AI 核实件（无业务链证据）判「没办」的出口（G3 路 10-10，用户原话「要加」）
//   d1510 旧件（无 aiEvidence / 业务键 / 载荷哈希 / 业务条号）运维可判「没办」，审计记「旧件无业务链证据」
//   d1511 新件缺证据照拒（带 aiEvidence 而缺业务条号；缺 aiEvidence 但有业务键）
//   d1512 列表「没办」标记与服务端判定同一判据（标记真 ⇔ 判得成）
//   d1513 无权限仍拒（非运维、停用运维），件原样开着
//   d1514 反证：旧件的原请求条已不是占位 → 仍不改请求条；只能判没办、不能判已办成
// 每项带反证：实现拷到临时目录改坏一处，子进程只跑该项，必须变红。
// 用法：node lab/d1510_trade_legacy_void_exit.js   （全跑＋反证）；--only d1510（子进程用）
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const HERE = __dirname, ROOT = path.join(HERE, '..');
const F = require('./aitrade/fixtures');
const L = require('./load');
const api = L.load('cloudfunctions/api/index.js');
const KEY = 'lab-only-sign-key-0123456789abcdef';
const cases = [];
const T = (id, name, fn, mut) => cases.push({ id: id, name: name, fn: fn, mut: mut });
const S = F.S;
const APIJS = 'cloudfunctions/api/index.js';
const ai = (uid, e) => { F.as('oT-' + uid); return F.call(e); };
const ops = (uid, e) => { L.as('oT-' + uid); return api.main(Object.assign({ reqId: undefined }, e)); };
const rvCases = () => (S.reqVerify || []).filter(c => /^rv_ai_/.test(c._id));
const reqDoc = c => (S.ai_trade_requests || []).find(d => d._id === c.aiReqDocId);
const decide = (uid, c, verdict) => ops(uid, { action: 'reqVerifyDecide', caseId: c._id, verdict: verdict || 'void', why: '旧件无结果' });
const listItem = async (uid, c) => { const q = await ops(uid, { action: 'qReqVerify' }); return q.ok && (q.data.list || []).find(x => x._id === c._id); };
function seed() {
  F.fresh(); process.env.AI_TRADE_SIGN_KEY = KEY;
  ['K5', 'K6', 'K7'].forEach(id => S.users.push(Object.assign({}, S.users.find(u => u._id === 'U-K1'), { _id: 'U-' + id, _openid: 'oT-' + id, name: '合成' + id })));
  S.users.push({ _id: 'U-A2', _openid: 'oT-A2', name: '合成A2', role: 'admin', status: 'active', phoneVerified: true });
}
// 造一件结果未明的 AI 核实件（原请求业务事务中断）
async function mkCase(reqId, uid) {
  uid = uid || 'K1';
  const c0 = await ai(uid, { action: 'tradeConfig' });
  const tk = c0.data.preferenceToken;
  S.__addThrowOn = { ai_trade_audit: 'database request timeout (lab)' };
  await ai(uid, { action: 'tradeSavePreference', externalOptIn: true, expectedRev: 0, reqId: reqId, bizKey: tk.bizKey, actionToken: tk.actionToken });
  S.__addThrowOn = null;
  const r = await ai(uid, { action: 'tradeReqVerifyOpen', writeAction: 'tradeSavePreference', reqId: reqId });
  if (!r.ok) throw new Error('建件失败 ' + JSON.stringify(r));
  return rvCases()[rvCases().length - 1];
}
const mkLegacy = async (reqId, uid) => { const c = await mkCase(reqId, uid); ['aiEvidence', 'aiBizDocId', 'bizKey', 'payloadHash'].forEach(k => { delete c[k]; }); return c; };
const opRows = () => (S.oplogs || []).filter(o => o.kind === 'reqVerify');

T('d1510', '旧件（无业务链证据）运维可判「没办」；审计记是旧件；原请求条改成「没有受理」', async ck => {
  seed();
  const c = await mkLegacy('g3-pref-0001');
  ck(c.aiEvidence === undefined && c.bizKey === undefined, '前提：件上没有任何业务链证据字段');
  const v = await decide('A1', c);
  ck(v.ok && v.data && v.data.verdict === 'void', '判「没办」成功：' + JSON.stringify(v).slice(0, 100));
  const d = reqDoc(c);
  ck(d && d.completion === 'rejected' && d.code === 'VOIDED' && d.verified && d.verified.verdict === 'void', '原请求条改成已拒 VOIDED，带判定人');
  ck(S.reqVerify.find(x => x._id === c._id).status === 'closed', '件结清');
  const lg = opRows().find(o => /没办/.test(o.act || ''));
  ck(lg && /旧件无业务链证据/.test(lg.act || '') && lg.chain === 'legacyNoEvidence' && lg.verdict === 'void', '审计照写一条，标明旧件无业务链证据：' + JSON.stringify(lg || {}).slice(0, 140));
}, [APIJS, "  if (aiLegacyCase(c)) return '';\n", '']);

T('d1511', '新件缺证据照拒：带 aiEvidence 缺业务条号 / 缺 aiEvidence 但留着业务键，都不当旧件', async ck => {
  seed();
  const a = await mkCase('g3-pref-0011');
  delete a.aiBizDocId;
  const v1 = await decide('A1', a);
  ck(!v1.ok && /缺业务链证据/.test(v1.msg || '') && reqDoc(a).completion === 'verify', '带 aiEvidence 缺业务条号：拒，请求条不动：' + JSON.stringify(v1));
  const b = await mkCase('g3-pref-0012', 'K5');
  delete b.aiEvidence;
  const v2 = await decide('A1', b);
  ck(!v2.ok && /缺业务链证据/.test(v2.msg || '') && reqDoc(b).completion === 'verify', '缺 aiEvidence 但有业务键：拒：' + JSON.stringify(v2));
  const c = await mkCase('g3-pref-0013', 'K6');
  const v3 = await decide('A1', c);
  ck(v3.ok, '（对照）证据齐的新件照常判成');
}, [APIJS, "const aiLegacyCase = c => !!c && c.aiEvidence == null && c.aiBizDocId == null && c.bizKey == null && c.payloadHash == null;", "const aiLegacyCase = c => !!c;"]);

T('d1512', '列表「没办」标记与服务端同一判据：标记真 ⇔ 判得成', async ck => {
  seed();
  const lg = await mkLegacy('g3-pref-0021');
  const nw = await mkCase('g3-pref-0022', 'K5');
  const bad = await mkCase('g3-pref-0023', 'K6'); delete bad.aiBizDocId;
  const done = await mkCase('g3-pref-0024', 'K7');
  (S.ai_trade_requests || []).find(d => d._id === done.aiBizDocId).completion = 'done';
  const it = {};
  for (const [k, c] of [['lg', lg], ['nw', nw], ['bad', bad], ['done', done]]) it[k] = await listItem('A1', c);
  ck(it.lg && it.lg.canVoid === true, '旧件：标记真');
  ck(it.nw && it.nw.canVoid === true, '证据齐的新件：标记真');
  ck(it.bad && it.bad.canVoid === false, '新件缺证据：标记假');
  ck(it.done && it.done.canVoid === false, '同业务已办成：标记假');
  for (const [k, c] of [['lg', lg], ['nw', nw], ['bad', bad], ['done', done]]) {
    if (!it[k]) continue;
    const v = await decide('A1', c);
    ck(!!v.ok === it[k].canVoid, k + '：服务端判' + (v.ok ? '成' : '拒') + '，与标记 ' + it[k].canVoid + ' 一致');
  }
}, [APIJS, "canVoid: chainOk,", "canVoid: chainOk || true,"]);

T('d1513', '无权限仍拒：非运维、停用的运维都判不了旧件，件原样开着', async ck => {
  seed();
  S.users.push({ _id: 'U-D1', _openid: 'oT-D1', name: '合成D1', role: 'admin', status: 'disabled', phoneVerified: true });
  const c = await mkLegacy('g3-pref-0031');
  for (const uid of ['K1', 'D1']) {
    const v = await decide(uid, c);
    ck(!v.ok && reqDoc(c).completion === 'verify' && S.reqVerify.find(x => x._id === c._id).status === 'open', uid + '：拒，件与请求条不动：' + JSON.stringify(v).slice(0, 80));
  }
  const q = await ops('K1', { action: 'qReqVerify' });
  ck(!q.ok, '非运维拉列表也拒');
  const v = await decide('A1', c);
  ck(v.ok, '（对照）在职运维判得成');
}, [APIJS, "async function actReqVerifyDecide(me, e) {\n  if (!isActive(me) || me.role !== 'admin') return fail(NOPE_MSG);", "async function actReqVerifyDecide(me, e) {\n  if (false) return fail(NOPE_MSG);"]);

T('d1514', '反证：旧件的原请求条已不是占位时不改它；旧件不能判「已办成」', async ck => {
  seed();
  const c = await mkLegacy('g3-pref-0041');
  const d = reqDoc(c);
  const v0 = await decide('A1', c, 'done');
  ck(!v0.ok && d.completion === 'verify', '旧件判「已办成」：拒（AI 件只能判没办）：' + JSON.stringify(v0).slice(0, 80));
  d.completion = 'done'; d.code = 'OK';
  const v = await decide('A1', c);
  ck(!v.ok && d.completion === 'done' && d.code === 'OK' && !d.verified, '请求条已办成：判「没办」被拒，办成的记录不被改写：' + JSON.stringify(v).slice(0, 80));
  const it = await listItem('A1', c);
  ck(!it, '列表不再给这件（已自动结清）');
}, [APIJS, "  if (!x || x.completion !== 'verify') {", "  if (false) {", "{ _id: String(c.aiReqDocId), completion: 'verify' }", "{ _id: String(c.aiReqDocId) }"]);

async function runCases(only) {
  let n = 0, bad = 0;
  for (const c of cases) {
    if (only && only !== c.id) continue;
    console.log('\n【' + c.id + '】' + c.name);
    try { await c.fn((cond, msg) => { n++; if (cond) console.log('  ✅ ' + msg); else { bad++; console.log('  ❌ ' + msg); } }); }
    catch (e) { n++; bad++; console.log('  ❌ ' + c.id + ' 抛错：' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e)); }
    S.__throwOn = null; S.__addThrowOn = null; S.__hold = null;
  }
  return { n: n, bad: bad };
}
function mutantRun(c) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd1510-'));
  try {
    for (const rel of ['cloudfunctions/aitrade', 'cloudfunctions/api', 'lab/aitrade', 'lab/stubs', 'lab/node_modules/wx-server-sdk']) fs.cpSync(path.join(ROOT, rel), path.join(tmp, rel), { recursive: true, dereference: true });
    fs.copyFileSync(path.join(HERE, 'load.js'), path.join(tmp, 'lab', 'load.js'));
    fs.copyFileSync(__filename, path.join(tmp, 'lab', path.basename(__filename)));
    const f = path.join(tmp, c.mut[0]); let src = fs.readFileSync(f, 'utf8');
    for (let i = 1; i < c.mut.length; i += 2) {
      if (c.mut[i] === 'ONLY_FILE') continue;
      if (src.split(c.mut[i]).length !== 2) return { applied: false }; src = src.replace(c.mut[i], () => c.mut[i + 1]);
    }
    fs.writeFileSync(f, src);
    const o = cp.spawnSync(process.execPath, [path.join(tmp, 'lab', path.basename(__filename)), '--only', c.id], { encoding: 'utf8', timeout: 90000 });
    const m = /通过 (\d+)、失败 (\d+)/.exec(o.stdout || '');
    return { applied: true, red: !m || Number(m[2]) > 0, line: m ? m[0] : '子进程没跑完' + String(o.stderr || '').slice(0, 200) };
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
(async () => {
  const oi = process.argv.indexOf('--only'), only = oi > 0 ? process.argv[oi + 1] : null;
  console.log('\n【d1510～d1514】旧 AI 核实件判「没办」出口');
  const r = await runCases(only);
  let n = r.n, bad = r.bad;
  F.realClock();
  if (!only) {
    console.log('\n【反证】每项改坏实现一处，子进程只跑该项，须变红');
    for (const c of cases) {
      if (!c.mut) continue;
      const m = mutantRun(c); n++;
      const ok = m.applied && m.red;
      if (!ok) bad++;
      console.log('  ' + (ok ? '✅' : '❌') + ' 反证 ' + c.id + '：改坏 → ' + (m.applied ? (m.red ? '变红（' + m.line + '）' : '仍绿（' + m.line + '）') : '改坏点没找到'));
    }
  }
  console.log('\nd1510：通过 ' + (n - bad) + '、失败 ' + bad + '；退出码 ' + (bad ? 1 : 0));
  process.exit(bad ? 1 : 0);
})();
