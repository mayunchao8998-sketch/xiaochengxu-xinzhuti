// -*- coding: utf-8 -*-
// 演练 d7999h · 问1231-04：出账稿的版本列表（ldVersions）、分享（ldShare／ldOpen）、批注（ldNotes／ldNoteAdd／ldNoteToAi）按所选账收窄。
//   自营／集采分公司／物资贸易总部各取各的封存快照与批注线程，互不串；越权点名别家账拒；分享里记账，打开的人没权限也拒；前端 FOLLOW 含五个动作、ldOpen 不跟。
//   反证（子进程里临时改 p088ef.js，父进程 finally 还原）：去按账取快照／去越权拒／批注键不分账，各自要红。只读，不碰线上。
const path = require('path'), fs = require('fs'), cp = require('child_process');
process.env.FIXED_NOW = '2026-10-15T02:00:00Z';
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_fixed');
const { load, S, as } = require('./load');
const F = require('./g56_fixture');
const B1 = '集采分公司', B2 = '物资贸易总部';
const FILE = path.join(__dirname, '../cloudfunctions/ai/p088ef.js');
const clone = x => JSON.parse(JSON.stringify(x));
const ords = () => { const o = F.orders(); o.forEach(x => { if (x._id === 'O1') { x.customerName = '演练客户'; x.salesManager = '业务甲'; } }); return o; };
const snap = (scopeKey, revs) => revs.map(rv => { const d = clone(F.sealed({ orders: ords() }, load('cloudfunctions/api/weeklyreport.js'))); d.scopeKey = scopeKey; d.revision = rv; d._id = scopeKey + '|2026-10-05|2026-10-11|' + rv; return d; });
const U = (id, role, unit, extra) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true, orgUnit: unit }, extra || {});
const seed = () => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('ad', 'admin', ''), U('top', 'boss', '公司领导'), U('tr', 'boss', '贸易分公司'), U('c1', 'boss', B1), U('hq', 'boss', B2), U('old', 'boss', '')];   // old＝没填单位的老领导：过得了分公司闸，但不是 bookCan，只剩账本闸能拦
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }];
  // 版本数各不同：自营 2 版、集采 3 版、本部 1 版，一眼分得清
  S.weekly_report_snap = [].concat(snap('role:boss', [1, 2]), snap('unit:' + B1, [1, 2, 3]), snap('unit:' + B2, [1]));
  S.orders = ords(); S.plans = F.plans(); S.ai_memory = [];
};
const call = async (ai, who, action, ext) => { as(who); return ai.main(Object.assign({ action }, ext || {})); };
const nv = r => (r && r.ok && r.data && r.data.list ? r.data.list.length : -1);
async function suite(ai) {
  const res = [], ok = (c, m) => res.push({ c: !!c, m });
  seed();
  ok(nv(await call(ai, 'o-top', 'ldVersions')) === 2, '公司领导不带账＝自营：2 版');
  ok(nv(await call(ai, 'o-top', 'ldVersions', { book: 'self' })) === 2, '公司领导切自营：2 版');
  ok(nv(await call(ai, 'o-top', 'ldVersions', { book: B1 })) === 3, '公司领导切集采：3 版（不混自营）');
  ok(nv(await call(ai, 'o-ad', 'ldVersions', { book: B2 })) === 1, '运维切本部：1 版');
  for (const [who, bk, nm] of [['o-tr', B1, '贸易分公司领导点集采'], ['o-c1', B2, '集采领导点本部'], ['o-hq', B1, '本部领导点集采']]) {
    for (const act of ['ldVersions', 'ldShare', 'ldNotes', 'ldNoteAdd']) {
      seed(); const r = await call(ai, who, act, { book: bk, latest: true, block: 'loss', text: 'O1 为什么亏' });
      ok(!r.ok && !JSON.stringify(r).match(/sid|"rev"/), nm + ' ' + act + '：拒，回包无数');
    }
  }
  // 分享：记账；打开时按分享里的账取版本
  seed();
  const s1 = await call(ai, 'o-top', 'ldShare', { book: B1, rev: 3 });
  ok(s1.ok && s1.data.rev === 3, '切集采分享第 3 版（自营只有 2 版，说明取的是集采）');
  const op = s1.ok ? await call(ai, 'o-ad', 'ldOpen', { sid: s1.data.sid }) : {};
  ok(op.ok && op.data.revision === 3, '运维打开该分享：得集采第 3 版');
  const op2 = s1.ok ? await call(ai, 'o-hq', 'ldOpen', { sid: s1.data.sid }) : {};
  ok(!op2.ok, '本部领导没有集采账权限：打开集采的分享拒');
  const sSelf = await call(ai, 'o-top', 'ldShare', { rev: 3 }); ok(!sSelf.ok, '自营没有第 3 版：分享拒（不拿集采顶）');
  // 批注：三账各一条线程
  seed();
  for (const [bk, tx] of [[undefined, '自营批注'], [B1, '集采批注'], [B2, '本部批注']]) { const r = await call(ai, 'o-top', 'ldNoteAdd', Object.assign({ block: 'loss', text: tx }, bk ? { book: bk } : {})); ok(r.ok, '写批注：' + tx); }
  const txt = async bk => ((await call(ai, 'o-top', 'ldNotes', bk ? { book: bk } : {})).data || { loss: [] }).loss.map(x => x.text).join('|');
  ok(await txt() === '自营批注', '自营线程只有自营批注');
  ok(await txt(B1) === '集采批注', '集采线程只有集采批注');
  ok(await txt(B2) === '本部批注', '本部线程只有本部批注');
  // 交给 AI：别账的批注号在本账拿不到
  const idB1 = S.ai_memory.find(x => x.text === '集采批注')._id;
  const x1 = await call(ai, 'o-top', 'ldNoteToAi', { id: idB1 }); ok(!x1.ok, '用自营口径交集采的批注号给 AI：找不到（不跨账）');
  const x2 = await call(ai, 'o-top', 'ldNoteToAi', { id: idB1, book: B1 }); ok(x2.ok, '带集采账交给 AI：通');
  return res;
}
// 第二道闸（账本闸）：分公司闸 unitDenied 已先挡掉一切非 bookCan 的领导，到不了这里；这里用桩让 unitScope 放行，单测账本闸本身
async function gate2() {
  const res = [], ok = (c, m) => res.push({ c: !!c, m });
  const EF = load('cloudfunctions/ai/p088ef.js');
  seed();
  const rows = S.weekly_report_snap, mem = [{ _id: 'sh1', kind: 'ldShare', userId: 'x', scopeKey: 'unit:' + B1, start: '2026-10-05', rev: 3, latest: false }];
  const data = { unitScope: () => null, all: async (c, q) => rows.filter(x => x.scopeKey === q.scopeKey), sealedWeekBoss: async () => null, orders: async () => [] };
  const aiColl = () => ({ add: async () => ({ _id: 'n' }), where: () => ({ limit: () => ({ get: async () => ({ data: mem }) }) }) });
  const done = d => ({ ok: true, data: d }), fail = m => ({ ok: false, msg: m });
  const H = EF.handlers({ aiColl, db: null, data, done, fail, today: () => '2026-10-15' });
  const old = { _id: 'u-old', role: 'boss', orgUnit: '' };
  ok(!(await H.ldVersions(old, { book: B1 })).ok, '账本闸：ldVersions 非 bookCan 点集采 → 拒');
  ok(!(await H.ldOpen(old, { sid: 'sh1' })).ok, '账本闸：ldOpen 非 bookCan 打开集采的分享 → 拒');
  ok((await H.ldVersions(old, {})).ok, '账本闸：不带账（自营）不受影响');
  return res;
}
function frontChecks() {
  const res = [], ok = (c, m) => res.push({ c: !!c, m });
  const cb = require(path.join(__dirname, '../miniprogram/utils/curbook.js'));
  ['ldVersions', 'ldShare', 'ldNotes', 'ldNoteAdd', 'ldNoteToAi'].forEach(a => ok(cb.follow(a), 'curbook.FOLLOW 含 ' + a));
  ok(!cb.follow('ldOpen'), 'ldOpen 不跟所选账（按分享里记的账）');
  return res;
}
const MUT = {
  snaps_book: ["verList(await snaps(bk.scopeKey));\n      if (!v) return fail('这个功能暂不可用", "verList(await snaps());\n      if (!v) return fail('这个功能暂不可用"],
  deny_gate: ["const bk = bkOf(me, e); if (bk.deny) return fail(DENY);\n      const v = verList(await snaps(bk.scopeKey));\n      if (!v) return done", "const bk = bkOf(me, e);\n      const v = verList(await snaps(bk.scopeKey));\n      if (!v) return done"],
  note_key: ["(!sk || sk === 'role:boss' ? 'ledger|' : 'ledger|' + sk + '|') + start", "'ledger|' + start"],
  open_gate: ["if (bk.deny || bk.scopeKey !== sk) return fail(DENY);", "/* 无闸 */"]
};
(async () => {
  if (process.env.MUTCHILD) { const [a, b] = MUT[process.env.MUTCHILD]; const s0 = fs.readFileSync(FILE, 'utf8'); if (s0.indexOf(a) < 0) { console.log('锚点没找到'); process.exit(3); }
    fs.writeFileSync(FILE, s0.split(a).join(b)); }
  console.log('\n【d7999h】出账稿版本／分享／批注跟所选账（问1231-04）');
  let bad = 0, red = 0; const out = a => a.forEach(x => { if (process.env.MUTCHILD) { if (!x.c) red++; return; } console.log((x.c ? '  ✅ ' : '  ❌ ') + x.m); if (!x.c) bad++; });
  out(await suite(load('cloudfunctions/ai/index.js'))); out(await gate2()); out(frontChecks());
  if (process.env.MUTCHILD) { console.log('RED=' + red); process.exit(0); }
  const orig = fs.readFileSync(FILE, 'utf8');
  try {
    for (const k of Object.keys(MUT)) {
      const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { MUTCHILD: k }), encoding: 'utf8', timeout: 120000 });
      fs.writeFileSync(FILE, orig);
      const m = /RED=(\d+)/.exec(r.stdout || ''), n = m ? Number(m[1]) : 0;
      console.log('  ' + (n > 0 ? '✅' : '❌') + ' 反证 ' + k + '：' + (n > 0 ? n + ' 条变红' : '没变红（' + String(r.stdout || '').slice(-60).replace(/\n/g, ' ') + '）')); if (!n) bad++;
    }
  } finally { fs.writeFileSync(FILE, orig); }
  console.log(bad ? '❌ d7999h 有 ' + bad + ' 处失败' : '✅ d7999h 全过'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
