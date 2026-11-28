// -*- coding: utf-8 -*-
// d4653 · 问088补 L330 盯库存 48 小时自动结束、可续盯（服务端）。
// 判什么：①保存规则后，list 给每条 expireAt（保存时刻＋48h）和 ended=false；②保存时没动的规则保留起算时间；
//   ③过了 48 小时：list 给 ended=true，扫描不再提醒（即使库存低于阈值）；④tradeWatchRenew：续盯后起算时间重置、rev+1，到期的也能续回来，续后从头观察（第一次只记状态不提醒）；
//   ⑤别人的令牌不能续我的规则；规格不存在被拒；重复用旧版本号被拒；销售等不在名单的岗位被拒；⑥动作表、停写闸、正本和镜像都有 tradeWatchRenew。
// 先红后绿：MUT=noend 去掉扫描里的到期跳过，③必红；MUT=noreset 让续盯不重置起算时间，④必红。末行「共 N 项，通过 M，失败 K」。
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const F = require('./aitrade/fixtures');
const FN = path.join(F.FN_DIR, 'watch.js');
const KEY = 'lab-only-sign-key-0123456789abcdef';
const H48 = 48 * 3600000;
let bad = 0, total = 0;
const ok = (c, m) => { total++; if (!c) bad++; console.log((c ? '通过 ' : '失败 ') + m); };
const M = n => require(path.join(F.FN_DIR, n));
const day = '2026-10-03';
const at = hm => Date.parse(day + 'T' + hm + ':00+08:00');
const stockAt = t => async () => ({ 'S25': { name: '三级螺纹 25', tons: t }, 'S32': { name: '三级螺纹 32', tons: 90 } });
const rid = () => 'r' + Math.random().toString(36).slice(2, 10) + 'xxxx';
const rule = { specKey: 'S25', name: '三级螺纹 25', belowTon: 50 };
async function listOf(openid) { F.as(openid); return F.call({ action: 'tradeWatchList' }); }
async function setRule(openid, rules) { const l = await listOf(openid); return F.call({ action: 'tradeWatchSave', rules, expectedRev: l.data.rev, reqId: rid(), actionToken: l.data.token.actionToken, bizKey: l.data.token.bizKey }); }
async function renew(openid, specKey, l) { l = l || await listOf(openid); return F.call({ action: 'tradeWatchRenew', specKey, expectedRev: l.data.rev, reqId: rid(), actionToken: l.data.token.actionToken, bizKey: l.data.token.bizKey }); }
const notes = uid => (F.S.ai_trade_watchnotes || []).filter(n => n.userId === uid);
async function suite() {
  F.fresh(); process.env.AI_TRADE_SIGN_KEY = KEY;
  const W = M('watch.js'), cfg = F.S.ai_trade_config.find(c => c._id === 'CONFIG');
  const t0 = Date.now();
  const s1 = await setRule('oT-B0', [rule]);
  const l1 = await listOf('oT-B0'), r1 = l1.data.rules[0];
  ok(s1.ok && r1.ended === false && r1.expireAt >= t0 + H48 && r1.expireAt <= Date.now() + H48, '1 保存后每条规则带 expireAt（保存时刻＋48 小时）、ended=false');
  const W0 = F.S.ai_trade_config.find(c => c._id === 'WATCH_U-B0');
  const stored0 = Date.now() - 5 * 3600000;
  W0.rules[0].setAt = stored0;   // 夹具时钟是冻结的：把第一条规则的起算时间拨到 5 小时前，再保存一次看它被保留
  await setRule('oT-B0', [rule, { specKey: 'S32', name: '三级螺纹 32', belowTon: 20 }]);
  const W1 = F.S.ai_trade_config.find(c => c._id === 'WATCH_U-B0');
  ok(W1.rules[0].setAt === stored0 && W1.rules[1].setAt > stored0, '2 再保存：没动的规则保留起算时间，新加的从现在起算');
  // 把 S25 的起算时间拨到 49 小时前（模拟到期）
  const scan = (t, now) => W.scan(cfg, { stockOf: stockAt(t), users: F.S.users, now: now || at('09:00') });
  W1.rules[0].setAt = Date.now() - 49 * 3600000;
  const l2 = await listOf('oT-B0');
  ok(l2.data.rules[0].ended === true && l2.data.rules[1].ended === false, '3 过了 48 小时：S25 ended=true，S32 仍在盯');
  // 扫描：到期的不提醒。先用未到期的 S32 建立观察状态，再让库存低于阈值
  W1.rules[1].setAt = Date.now();
  await scan(60); await scan(40, Date.now() + 1000);
  ok(notes('U-B0').filter(n => n.specKey === 'S25').length === 0, '3b 到期的规则：库存低于阈值也不提醒');
  // 续盯
  const l3 = await listOf('oT-B0');
  const rn = await renew('oT-B0', 'S25', l3);
  const l4 = await listOf('oT-B0'), r4 = l4.data.rules.find(r => r.specKey === 'S25');
  ok(rn.ok && r4.ended === false && r4.expireAt > Date.now() + H48 - 60000 && l4.data.rev === l3.data.rev + 1, '4 续盯：起算时间重置（到期的也能续回来）、版本号 +1、返回成功');
  const st = F.S.ai_trade_config.find(c => c._id === 'WATCH_U-B0').state || {};
  ok(!st.S25, '4b 续盯后从头观察：到期期间的状态清掉，不补发');
  const again = await F.call({ action: 'tradeWatchRenew', specKey: 'S25', expectedRev: l3.data.rev, reqId: rid(), actionToken: l3.data.token.actionToken, bizKey: l3.data.token.bizKey });
  const l5 = await listOf('oT-B0');
  ok(again.again === true && l5.data.rev === l3.data.rev + 1, '5 用同一张令牌再续一次：按已办处理，不会再走一步（版本号仍只 +1）');
  const none = await renew('oT-B0', 'S99');
  ok(!none.ok, '5b 规格不在规则里：被拒');
  const lb = await listOf('oT-B0'); F.as('oT-K1');
  const steal = await F.call({ action: 'tradeWatchRenew', specKey: 'S25', expectedRev: lb.data.rev, reqId: rid(), actionToken: lb.data.token.actionToken, bizKey: lb.data.token.bizKey });
  ok(!steal.ok, '5c 别人拿我的令牌续：被拒');
  F.as('oT-S1'); const sales = await F.call({ action: 'tradeWatchRenew', specKey: 'S25', expectedRev: 0, reqId: rid(), actionToken: 'x', bizKey: 'y' });
  ok(!sales.ok, '5d 销售等不在名单的岗位：被拒');
  const gate = fs.readFileSync(path.join(__dirname, '..', 'shared/writegate.js'), 'utf8');
  const idx = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/aitrade/index.js'), 'utf8');
  const mirrors = ['cloudfunctions/ai/writegate.js', 'cloudfunctions/api/writegate.js', 'cloudfunctions/settle/writegate.js', 'cloudfunctions/export/writegate.js', 'cloudfunctions/aitrade/runtime/writegate.js'];
  ok(/tradeWatchRenew: 'safe'/.test(gate) && mirrors.every(m => /tradeWatchRenew: 'safe'/.test(fs.readFileSync(path.join(__dirname, '..', m), 'utf8'))), '6 停写闸正本和 5 份镜像都登记了 tradeWatchRenew');
  ok(/tradeWatchRenew: \['boss', 'keeper', 'purchase', 'admin'\]/.test(idx) && /tradeWatchRenew: \(actor, g, ev\)/.test(idx) && /'tradeWatchSave', 'tradeWatchRenew'\]/.test(idx), '6b 入口：岗位表、处理函数、写动作清单都有');
}
const mut = process.env.MUT;
if (mut) {
  const src = fs.readFileSync(FN, 'utf8');
  const A = { noend: ['if (lifeOf(r, d, now).ended) continue;', ''], noreset: ['hit.setAt = nowMs;', ''] }[mut];
  if (!A || src.indexOf(A[0]) < 0) { console.log('撤修锚点没找到'); process.exit(3); }
  fs.writeFileSync(FN, src.replace(A[0], A[1]));
  process.on('exit', () => fs.writeFileSync(FN, src));
}
suite().then(() => {
  if (mut) { console.log(bad ? '（反证）红了 ' + bad + ' 条' : '（反证）一条没红'); process.exit(bad ? 1 : 0); }
  const red = ['noend', 'noreset'].map(m => { const r = cp.spawnSync('node', [__filename], { env: Object.assign({}, process.env, { MUT: m }), encoding: 'utf8' }); ok(r.status === 1, '反证 ' + m + '：撤修后必须有断言变红（退出码 ' + r.status + '）'); });
  console.log('共 ' + total + ' 项，通过 ' + (total - bad) + '，失败 ' + bad); process.exit(bad ? 1 : 0);
}).catch(e => { console.log('失败 异常 ' + (e && e.stack || e)); process.exit(1); });
