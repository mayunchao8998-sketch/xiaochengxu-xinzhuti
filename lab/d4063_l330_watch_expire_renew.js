// d4063 · 问205-50 L330 盯库存 48 小时自动结束、可续盯（tradeWatchRenew）
//   1 新规则服务端定 expireAt（约 48 小时后）、ended=false；前端传的 expireAt／ended 不采信
//   2 续盯：rev+1、剩余回到 48 小时；没有的规格被拒；别人的令牌不能续我的
//   3 到期后扫描不再提醒；续盯（重新盯）后 ended=false，恢复观察
//   4 同阈值再存不顺手续期
//   5 五份 writegate、ROLES、WRITE_ACTIONS 都登记了 tradeWatchRenew
// 撤修反证：去掉到期跳过／续盯重置／服务端定到期／本人令牌校验，对应项必须变红
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const F = require('./aitrade/fixtures');
const FN = path.join(F.FN_DIR, 'watch.js');
const KEY = 'lab-only-sign-key-0123456789abcdef';
let bad = 0;
const ok = (id, c, m) => { if (!c) bad++; console.log('  ' + (c ? '✅' : '❌') + ' ' + id + ' ' + m); };
const M = n => require(path.join(F.FN_DIR, n));
const H = 3600000;
const rid = () => 'r' + Math.random().toString(36).slice(2, 10) + 'xxxx';
const stockAt = t => async () => ({ 'S25': { name: '三级螺纹 25', tons: t } });
const rule = { specKey: 'S25', name: '三级螺纹 25', belowTon: 50 };
async function listOf(openid) { F.as(openid); return F.call({ action: 'tradeWatchList' }); }
async function setRule(openid, rules) {
  const l = await listOf(openid);
  return F.call({ action: 'tradeWatchSave', rules: rules, expectedRev: l.data.rev, reqId: rid(), actionToken: l.data.token.actionToken, bizKey: l.data.token.bizKey });
}
async function renew(openid, key) {
  const l = await listOf(openid);
  return F.call({ action: 'tradeWatchRenew', specKey: key, expectedRev: l.data.rev, reqId: rid(), actionToken: l.data.token.actionToken, bizKey: l.data.token.bizKey });
}
async function suite() {
  F.fresh(); process.env.AI_TRADE_SIGN_KEY = KEY;
  const W = M('watch.js'), cfg = F.S.ai_trade_config.find(c => c._id === 'CONFIG');
  const notes = uid => (F.S.ai_trade_watchnotes || []).filter(n => n.userId === uid);
  const sc = (t, now) => W.scan(cfg, { stockOf: stockAt(t), users: F.S.users, now: now });
  const t0 = Date.now();
  const s1 = await setRule('oT-B0', [Object.assign({ expireAt: 1, ended: true, setAt: 1 }, rule)]);
  const l1 = await listOf('oT-B0'), r1 = (l1.data && l1.data.rules[0]) || {};
  ok('1', s1.ok && r1.ended === false && r1.expireAt > t0 + 47 * H && r1.expireAt < t0 + 49 * H, '1 服务端定 48 小时到期，前端传的 expireAt／ended 不采信（剩 ' + Math.round((r1.expireAt - t0) / H) + ' 小时）');
  const ex = await renew('oT-B0', 'S25');
  const l2 = await listOf('oT-B0');
  const miss = await renew('oT-B0', 'NOPE');
  ok('2', ex.ok && l2.data.rev === l1.data.rev + 1 && l2.data.rules[0].expireAt >= r1.expireAt && miss.ok === false, '2 续盯成功、rev+1；没有的规格被拒（' + (miss.code || '') + '）');
  await setRule('oT-B1', [rule]);
  const lb = await listOf('oT-B0'), lk = await listOf('oT-B1');
  F.as('oT-B1');
  const cross = await F.call({ action: 'tradeWatchRenew', specKey: 'S25', expectedRev: lk.data.rev, reqId: rid(), actionToken: lb.data.token.actionToken, bizKey: lb.data.token.bizKey });
  ok('2b', cross.ok === false, '2b 别人的令牌不能续我的（' + (cross.code || '') + '）');
  const at = hm => Date.parse('2026-10-03T' + hm + ':00+08:00');
  const wd = () => F.S.ai_trade_config.find(c => c._id === 'WATCH_U-B0');
  wd().rules[0].setAt = at('12:00') - 48 * H;   // 11-01 合并预演：主线实现存起算时刻 setAt（到期＝setAt＋48h），把到期时刻钉在 10-03 中午，扫描时刻都落在免打扰之外
  await sc(60, at('09:00')); await sc(40, at('10:00'));
  const nA = notes('U-B0').length;   // 对照：到期前穿线会提醒
  await sc(60, at('11:00')); await sc(40, at('13:00'));
  const nB = notes('U-B0').length;
  ok('3', nA === 1 && nB === 1, '3 到期前穿线提醒 1 条（' + nA + '），到期后再穿线不再提醒（' + nB + '）');
  wd().rules[0].setAt = Date.now() - 48 * H - 1000;   // 主线实现：起算时刻早于 48 小时前＝已到期
  const endedView = (await listOf('oT-B0')).data.rules[0];
  ok('3a', endedView.ended === true, '3a 到期时刻已过，列表显示 ended=true');
  const rn = await renew('oT-B0', 'S25');
  const l3 = await listOf('oT-B0');
  ok('3b', rn.ok && l3.data.rules[0].ended === false && l3.data.rules[0].expireAt > Date.now() + 47 * H, '3b 已结束的重新盯后 ended=false、重回 48 小时');
  const e3 = l3.data.rules[0].expireAt;
  await setRule('oT-B0', [rule]);
  const l4 = await listOf('oT-B0');
  ok('4', l4.data.rules[0].expireAt === e3, '4 同阈值再存不顺手续期');
  await setRule('oT-B0', [Object.assign({}, rule, { belowTon: 60 })]);
  const l5 = await listOf('oT-B0');
  ok('4b', l5.data.rules[0].expireAt >= e3, '4b 改阈值从头 48 小时');
  const gates = ['aitrade/runtime', 'ai', 'settle', 'api', 'export'].map(d => /tradeWatchRenew: 'safe'/.test(fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions', d, 'writegate.js'), 'utf8')));
  const ix = fs.readFileSync(path.join(F.FN_DIR, 'index.js'), 'utf8');
  ok('5', gates.every(Boolean) && (ix.match(/tradeWatchRenew/g) || []).length >= 3, '5 五份 writegate 与 ROLES／handler／WRITE_ACTIONS 已登记');
}
if (process.argv[2] === '--child') { suite().then(() => process.exit(bad ? 1 : 0)); }
else (async () => {
  console.log('\n【d4063】盯库存 48 小时自动结束与续盯');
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
    console.log('  ' + (red.length ? '✅' : '❌') + ' 反证 ' + name + '：撤回后红了 ' + red.length + ' 条');
  };
  rev('到期后仍提醒', 'if (lifeOf(r, d, now).ended) continue;', 'if (false) continue;');
  rev('续盯不重置到期', 'hit.setAt = nowMs;', '');
  rev('采信前端到期', "setAt: o && o.belowTon === r.belowTon ? (setAtOf(o, cur) || nowMs) : nowMs", "setAt: Number(ev.rules.find(x => x.specKey === r.specKey).setAt) || nowMs");
  rev('续盯不验令牌', "const c = token.verify(actor, ev.actionToken, 'tradeWatchSave');\n      if (c.targetKind !== 'watch' || c.targetId !== pid) throw new Rej('TOKEN_INVALID', '操作已失效，请刷新后再试');\n      if (token.bizKeyOf(c) !== ev.bizKey) throw new Rej('BIZKEY_MISMATCH', '请求与操作不符');\n      return c;\n    },\n    body: async (t, cl) => {\n      const C = t.trade('ai_trade_config');\n      const cur = await store.getDoc(C, pid);\n      const rev = cur ? cur.rev : 0;\n      if (ev.expectedRev !== rev || cl.rev !== rev) throw new Rej('REV_CONFLICT', '设置已变化，请刷新');\n      const rules = (", "return { rev: ev.expectedRev };\n    },\n    body: async (t, cl) => {\n      const C = t.trade('ai_trade_config');\n      const cur = await store.getDoc(C, pid);\n      const rev = cur ? cur.rev : 0;\n      const rules = (");
  console.log(bad ? '\n❌ d4063 有 ' + bad + ' 项红' : '\n✅ d4063 全部通过');
  process.exit(bad ? 1 : 0);
})();
