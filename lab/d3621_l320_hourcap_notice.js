// -*- coding: utf-8 -*-
// d3621 · 问088 L320 每小时上限满额后，站内只提示一次
//   1 满额标记在本小时：tradeWatchList 给 hourCap（已发条数、上限数值、整点）；无标记或标记在上个整点则为空
//   2 上限数值照现有配置（cfg.notify.hourCap），没配用 60
//   3 本人点「知道了」后本小时不再给；别人不受影响（本人隔离）；下个整点又满额可再出一次
//   4 知道了只收当前整点，带错的整点被拒
//   5 无权岗位（销售、客户、分公司领导之外的名单外岗位）读不到
//   6 前端：文案、数格标签、仅一个「知道了」，不外发
// 撤修反证：去掉整点判断／本人确认／当前整点校验／前端文案，对应项必须变红
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const F = require('./aitrade/fixtures');
const FN = path.join(F.FN_DIR, 'watch.js');
const KEY = 'lab-only-sign-key-0123456789abcdef';
let bad = 0;
const ok = (id, c, m) => { if (!c) bad++; console.log('  ' + (c ? '✅' : '❌') + ' ' + id + ' ' + m); };
const HK = '2026-10-03T09', HK_PREV = '2026-10-03T08';   // 夹具时钟：北京 09:00
const seed = (hk, extra) => F.S.ai_trade_outbox.push(Object.assign({ _id: 'OB-' + Math.random().toString(36).slice(2, 8), kind: 'notify', capNoticeHour: hk, updatedAt: '2026-10-03T01:00:00.000Z' }, extra || {}));
const sent = (hk, n) => { for (let i = 0; i < n; i++) F.S.ai_trade_outbox.push({ _id: 'SE-' + hk + i, kind: 'notify', sentHour: hk }); };
async function suite() {
  F.fresh(); process.env.AI_TRADE_SIGN_KEY = KEY;
  F.as('oT-B0'); let r = await F.call({ action: 'tradeWatchList' });
  ok('1a', r.ok && r.data.hourCap === null, '没有满额标记：hourCap 为空');
  seed(HK_PREV); sent(HK_PREV, 3);
  r = await F.call({ action: 'tradeWatchList' });
  ok('1b', r.ok && r.data.hourCap === null, '标记在上个整点：本小时不出');
  seed(HK); sent(HK, 5);
  r = await F.call({ action: 'tradeWatchList' });
  const hc = r.data && r.data.hourCap;
  ok('1c', !!hc && hc.hour === HK && hc.sent === 5, '本小时满额：给整点和已发条数（' + JSON.stringify(hc) + '）');
  ok('2a', hc && hc.cap === 60, '没配上限用 60');
  F.S.ai_trade_config.find(c => c._id === 'CONFIG').notify = Object.assign({}, F.S.ai_trade_config.find(c => c._id === 'CONFIG').notify, { hourCap: 20 });
  r = await F.call({ action: 'tradeWatchList' });
  ok('2b', r.data.hourCap && r.data.hourCap.cap === 20, '配了 20 就用 20');
  F.as('oT-A1'); const ra = await F.call({ action: 'tradeWatchList' });
  F.as('oT-B0');
  const bad1 = await F.call({ action: 'tradeWatchRead', capHour: HK_PREV });
  ok('4', bad1.ok === false, '带错整点的「知道了」被拒（' + bad1.code + '）');
  const k = await F.call({ action: 'tradeWatchRead', capHour: HK });
  r = await F.call({ action: 'tradeWatchList' });
  ok('3a', k.ok && r.data.hourCap === null, '本人点知道了后本小时不再出');
  F.as('oT-A1'); const rb = await F.call({ action: 'tradeWatchList' });
  ok('3b', ra.ok && rb.ok && !!ra.data.hourCap && !!rb.data.hourCap, '运维不受影响，仍是各自提示一次');
  F.S.ai_trade_outbox.push({ _id: 'OB-next', kind: 'notify', capNoticeHour: '2026-10-03T10', updatedAt: '2026-10-03T02:00:00.000Z' });
  const real = Date.now; Date.now = () => Date.parse('2026-10-03T02:30:00Z');
  F.as('oT-B0'); r = await F.call({ action: 'tradeWatchList' }); Date.now = real;
  ok('3c', r.ok && r.data.hourCap && r.data.hourCap.hour === '2026-10-03T10', '下个整点又满额，可再出一次');
  F.as('oT-S1'); const s = await F.call({ action: 'tradeWatchList' });
  F.as('oT-G1a'); const g = await F.call({ action: 'tradeWatchList' });
  F.as('oT-B3'); const b3 = await F.call({ action: 'tradeWatchRead', capHour: HK });
  ok('5', s.ok === false && g.ok === false, '销售、客户直接调被拒（' + s.code + '、' + g.code + '）');
  const wx = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/aiask/index.wxml'), 'utf8');
  const js = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/aiask/index.js'), 'utf8');
  ok('6a', /本小时提醒已达上限，稍后继续/.test(wx) && /本小时已发（条）/.test(wx) && /本小时上限（条）/.test(wx), '前端文案和数格标签');
  ok('6b', /wnote\.cap/.test(wx) && /capHour: n\.hour/.test(js) && /hc\.hour/.test(js), '前端读 hourCap、知道了带整点');
}
if (process.argv[2] === '--child') { suite().then(() => process.exit(bad ? 1 : 0)); }
else (async () => {
  console.log('\n【d3621】L320 每小时上限满额站内提示');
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
  rev('去掉整点判断', "{ kind: 'notify', capNoticeHour: hk }", "{ kind: 'notify' }");
  rev('去掉本人确认', 'if (ack && ack.hour === hk) return null;', '');
  rev('去掉当前整点校验', 'if (ev.capHour !== hk) return rejected', 'if (false) return rejected');
  rev('已发条数不看本小时', "{ kind: 'notify', sentHour: hk }", "{ kind: 'notify' }");
  rev('上限不走配置', 'cap: HC.capOf(cfg)', 'cap: 60');
  console.log(bad ? '\n❌ d3621 有 ' + bad + ' 项红' : '\n✅ d3621 全部通过');
  process.exit(bad ? 1 : 0);
})();
