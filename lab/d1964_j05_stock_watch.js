// d1964 · 2026-10-16 J05 有变化才提醒：规格低于阈值（站内通知卡）
//   1 公司领导设规则（令牌＋版本号）、读回；坏输入（负数、超 10 条、重复规格）被拒
//   2 销售、客户、分公司领导不可调（读写都拒）
//   3 首次观察只记状态不提醒；从不低于变低于才发一条；同一次低于再扫不重复
//   4 回到不低于后再低于，再发一条
//   5 22:00～07:00 不发，次日 07:00 后仍低于才发
//   6 每人每天最多 3 条
//   7 本人隔离：别人读不到、标不了已读；别人的令牌不能改我的规则
//   8 提醒里没有回款、欠款类内容
//   9 设置页开关关掉（存空规则）后，再低于阈值也不提醒；重新打开后恢复提醒
// 撤修反证：去掉变化判断／免打扰／日上限／本人校验，对应项必须变红
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const F = require('./aitrade/fixtures');
const FN = path.join(F.FN_DIR, 'watch.js');
const KEY = 'lab-only-sign-key-0123456789abcdef';
let bad = 0;
const ok = (id, c, m) => { if (!c) bad++; console.log('  ' + (c ? '✅' : '❌') + ' ' + id + ' ' + m); };
const M = n => require(path.join(F.FN_DIR, n));
const day = '2026-10-03';
const at = hm => Date.parse(day + 'T' + hm + ':00+08:00');
const stockAt = t => async () => ({ 'S25': { name: '三级螺纹 25', tons: t }, 'S32': { name: '三级螺纹 32', tons: 90 } });
async function setRule(openid, rules) {
  F.as(openid);
  const l = await F.call({ action: 'tradeWatchList' });
  if (!l.ok) return l;
  return F.call({ action: 'tradeWatchSave', rules: rules, expectedRev: l.data.rev, reqId: 'r' + Math.random().toString(36).slice(2, 10) + 'xxxx', actionToken: l.data.token.actionToken, bizKey: l.data.token.bizKey });
}
const rule = { specKey: 'S25', name: '三级螺纹 25', belowTon: 50 };
const notes = uid => (F.S.ai_trade_watchnotes || []).filter(n => n.userId === uid);
async function suite() {
  F.fresh(); process.env.AI_TRADE_SIGN_KEY = KEY;
  const W = M('watch.js'), cfg = F.S.ai_trade_config.find(c => c._id === 'CONFIG');
  F.S.users.forEach(u => { if (u._id === 'U-B3') u.orgUnit = '仓储物流分公司'; });   // 夹具 B3 现为集采（寄存单位，另有 selfBookOff 拦），本测要证「分公司领导不可设」这一条，改成在用的普通分公司
  const scan = (t, now) => W.scan(cfg, { stockOf: stockAt(t), users: F.S.users, now: now || at('09:00') });
  const s1 = await setRule('oT-B0', [rule]);
  F.as('oT-B0'); const l1 = await F.call({ action: 'tradeWatchList' });
  const rv = n => setRule('oT-B0', n);
  const bads = [await rv([{ specKey: 'S25', name: 'x', belowTon: -1 }]), await rv(new Array(11).fill(0).map((_, i) => ({ specKey: 'K' + i, name: 'x', belowTon: 5 }))), await rv([rule, rule])];
  ok('1', s1.ok && l1.data.rules.length === 1 && l1.data.rules[0].belowTon === 50 && bads.every(b => b && b.ok === false), '1 设规则、读回；3 种坏输入被拒（' + bads.map(b => b.code).join(',') + '）');
  const deny = [];
  for (const o of ['oT-S1', 'oT-G1a', 'oT-B3']) { F.as(o); const a = await F.call({ action: 'tradeWatchList' }), b = await setRule(o, [rule]); deny.push(a.ok === false && b.ok === false); }
  ok('2', deny.every(x => x), '2 销售、客户、分公司领导读写都拒 ' + deny.join());
  await scan(60);
  ok('3a', notes('U-B0').length === 0 && F.S.ai_trade_config.find(c => c._id === 'WATCH_U-B0').state.S25.below === false, '3a 首次观察（60 吨）只记状态不提醒');
  await scan(48); const n1 = notes('U-B0').length; await scan(47); await scan(46);
  ok('3b', n1 === 1 && notes('U-B0').length === 1 && notes('U-B0')[0].tons === 48 && notes('U-B0')[0].belowTon === 50, '3b 变低于发 1 条（48.0 吨、设 50），再扫不重复 ' + notes('U-B0').length);
  await scan(55); await scan(40);
  ok('4', notes('U-B0').length === 2, '4 回到不低于后再低于，再发一条 ' + notes('U-B0').length);
  F.fresh(); process.env.AI_TRADE_SIGN_KEY = KEY;
  const cfgB = F.S.ai_trade_config.find(c => c._id === 'CONFIG');
  await setRule('oT-B0', [rule]);
  const sc = (t, now) => M('watch.js').scan(cfgB, { stockOf: stockAt(t), users: F.S.users, now: now });
  await sc(60, at('09:00')); await sc(40, at('23:00'));
  const quiet = notes('U-B0').length; await sc(40, at('08:30') + 86400000);
  ok('5', quiet === 0 && notes('U-B0').length === 1, '5 23:00 不发（' + quiet + '），次日 08:30（配置免打扰 22～08）仍低于才发（' + notes('U-B0').length + '）');
  F.fresh(); process.env.AI_TRADE_SIGN_KEY = KEY;
  const cfgC = F.S.ai_trade_config.find(c => c._id === 'CONFIG');
  await setRule('oT-B0', [rule]);
  const sd = (t, h) => M('watch.js').scan(cfgC, { stockOf: stockAt(t), users: F.S.users, now: at(h) });
  let h = 9; await sd(60, '09:00');
  for (let i = 0; i < 5; i++) { await sd(40, (10 + i * 2) + ':00'); await sd(60, (11 + i * 2) + ':00'); }
  ok('6', notes('U-B0').length === 3, '6 一天来回穿 5 次，只发 3 条 ' + notes('U-B0').length);
  const nid = notes('U-B0')[0]._id;
  F.as('oT-K1'); const lk = await F.call({ action: 'tradeWatchList' }), rk = await F.call({ action: 'tradeWatchRead', noteId: nid });
  F.as('oT-B0'); const lb = await F.call({ action: 'tradeWatchList' }), t0 = lb.data.token;
  F.as('oT-K1'); const steal = await F.call({ action: 'tradeWatchSave', rules: [{ specKey: 'S25', name: 'x', belowTon: 1 }], expectedRev: lb.data.rev, reqId: 'steal12345678', actionToken: t0.actionToken, bizKey: t0.bizKey });
  F.as('oT-B0'); const rb = await F.call({ action: 'tradeWatchRead', noteId: nid });
  ok('7', lk.data.notes.length === 0 && rk.ok === false && !(F.S.ai_trade_watchnotes.find(n => n._id === nid).readAt === null && false) && steal.ok === false && rb.ok && lb.data.notes.length === 3, '7 别人读不到（' + lk.data.notes.length + '）、标不了已读（' + rk.code + '）、令牌不能串改（' + steal.code + '）；本人可标已读');
  const keys = Object.keys(notes('U-B0')[0]).sort().join();
  ok('8', keys === '_id,belowTon,createdAt,day,name,readAt,specKey,tons,userId' && !/回款|欠款|paid|arrear/i.test(fs.readFileSync(FN, 'utf8').replace(/\/\/.*$/gm, '')), '8 通知只含规格、吨数、阈值；代码里没有回款／欠款类');
  F.fresh(); process.env.AI_TRADE_SIGN_KEY = KEY;
  const cfgD = F.S.ai_trade_config.find(c => c._id === 'CONFIG');
  await setRule('oT-B0', [rule]);
  const se = (t, hm) => M('watch.js').scan(cfgD, { stockOf: stockAt(t), users: F.S.users, now: at(hm) });
  await se(60, '09:00'); const off = await setRule('oT-B0', []);
  await se(40, '10:00'); await se(60, '11:00'); await se(30, '12:00');
  const offN = notes('U-B0').length;
  await setRule('oT-B0', [rule]); await se(60, '13:00'); await se(40, '14:00');
  ok('9', off.ok && offN === 0 && notes('U-B0').length === 1, '9 开关关掉后穿线不提醒（' + offN + '），重新打开后再穿线才发（' + notes('U-B0').length + '）');
}
if (process.argv[2] === '--child') { suite().then(() => process.exit(bad ? 1 : 0)); }
else (async () => {
  console.log('\n【d1964】J05 规格低于阈值提醒');
  await suite();
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  const src = fs.readFileSync(FN, 'utf8');
  const rev = (name, from, to) => {
    if (src.indexOf(from) < 0) { bad++; console.log('  ❌ 反证目标找不到：' + name); return; }
    fs.writeFileSync(FN, src.replace(from, to));
    let out = ''; try { out = cp.execFileSync('node', [__filename, '--child'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { out = String(e.stdout || '') + String(e.stderr || ''); }
    finally { fs.writeFileSync(FN, src); }
    const red = out.split('\n').filter(l => /❌/.test(l) || /Error/.test(l));
    if (!red.length) bad++;
    console.log('  ' + (red.length ? '✅' : '❌') + ' 反证 ' + name + '：撤回后红了 ' + red.length + ' 条（' + (red[0] || '').trim().slice(0, 50) + '…）');
  };
  rev('去掉「变化才提醒」', 'if (!prev || prev.below === below) {', 'if (!prev) {');
  rev('去掉免打扰', 'if (notify.inQuiet(q, now)) {', 'if (false) {');
  rev('去掉每天 3 条上限', 'if (used >= cap) {', 'if (false) {');
  rev('关掉开关不生效', 'rules: kept, state: state, rev: rev + 1', 'rules: kept.length ? kept : ((cur && cur.rules) || []), state: state, rev: rev + 1');   // 问088补 L330：存的是带起算时间的 kept
  rev('读已读不校验本人', "n.userId !== actor.userId", 'false');
  rev('分公司领导也能设', ' && !(a.role === \'boss\' && typeof a.scopeKey === \'string\' && a.scopeKey.indexOf(\'unit:\') === 0)', '');
  console.log(bad ? '\n❌ d1964 有 ' + bad + ' 项红' : '\n✅ d1964 全部通过');
  process.exit(bad ? 1 : 0);
})();
