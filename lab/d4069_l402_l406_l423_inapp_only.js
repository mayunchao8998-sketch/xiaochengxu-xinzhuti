// d4069 · 问205-55/62/63 L402／L406／L423 外发通知默认关、仅站内
//   1 aiwatch 规则：每人每天 3 条、22～7 点不出、盯审批每满 N 小时一轮、缺货信号至少两家客户
//   2 aiwPut 与四个扫描（apwSweep／oosSweep／oosOffSweep／agedSweep）：只写站内通知行 pushState 'off'，函数体里不出现 sendOneNotice／subscribeMessage／外发表
//   3 扫描接进 hourlySweep；静默时段第一行就退；收件人不发给被关掉提醒的人（盯审批）
// 撤修反证：aiwPut 改成外发、扫描里调外发、静默闸去掉、每日上限去掉，对应项必须变红
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const API_F = path.join(ROOT, 'cloudfunctions/api/index.js'), AW_F = path.join(ROOT, 'cloudfunctions/api/aiwatch.js');
let bad = 0;
const ok = (id, c, m) => { if (!c) bad++; console.log('  ' + (c ? '✅' : '❌') + ' ' + id + ' ' + m); };
const body = (src, name) => { const i = src.indexOf('async function ' + name + '('); if (i < 0) return ''; const j = src.indexOf('\n}\n', i); return src.slice(i, j + 3); };
function suite() {
  delete require.cache[AW_F];
  const W = require(AW_F), now = Date.parse('2026-10-30T10:00:00+08:00');
  ok('1a', W.CAP === 3 && W.room(0) === 3 && W.room(3) === 0 && W.room(9) === 0 && W.quiet(22) && W.quiet(6) && !W.quiet(7) && !W.quiet(21), '1a 每天 3 条、22～7 点不出');
  const p = { status: 'pending' };
  ok('1b', W.apwDue(p, now - 23 * 3600e3, now, 24) === null && W.apwDue(p, now - 24 * 3600e3, now, 24).round === 1 && W.apwDue(p, now - 49 * 3600e3, now, 24).round === 2 && W.apwDue({ status: 'approved' }, now - 99 * 3600e3, now, 24) === null && W.apwDue({ status: 'pending', voided: true }, now - 99 * 3600e3, now, 24) === null, '1b 盯审批满 N 小时一轮、批准或作废即停');
  ok('1c', W.OOS_MIN === 2, '1c 缺货信号至少两家客户');
  const api = fs.readFileSync(API_F, 'utf8');
  const put = body(api, 'aiwPut'), sweeps = ['apwSweep', 'oosSweep', 'oosSweepBook', 'oosOffSweep', 'agedSweep', 'agedSweepBook'].map(n => [n, body(api, n)]);
  ok('2a', /pushState: 'off'/.test(put) && !/sendOneNotice|subscribeMessage|outbox|ai_trade_outbox/.test(put), "2a aiwPut 只写站内行 pushState 'off'，不外发");
  ok('2b', sweeps.every(s => s[1].length > 200 && !/sendOneNotice|subscribeMessage|ai_trade_outbox|openapi/.test(s[1])), '2b 四个扫描函数体不碰外发（' + sweeps.map(s => s[1].length).join('/') + '）');
  ok('3a', sweeps.filter(s => !/Book$/.test(s[0])).every(s => /if \(AIW\.quiet\(AIW\.bjHour\(now\)\)\) return/.test(s[1])), '3a 四个扫描第一行都过静默闸');
  ok('3b', ['apwSweep', 'oosSweep', 'oosOffSweep', 'agedSweep'].every(n => new RegExp('await ' + n + '\\(tNow\\)').test(api)), '3b 四个扫描都接进每小时扫描');
  ok('3c', /AIW\.room\(await aiwSent\(to, now\)\) <= 0\) return 'cap'/.test(put), '3c 每人每天上限在写入口');
  ok('3d', /apwOff\[String\(s\.openid \|\| ''\)\]\) continue/.test(body(api, 'apwSweep')), '3d 盯审批：关掉待批提醒的人不发');
}
if (process.argv[2] === '--child') { suite(); process.exit(bad ? 1 : 0); }
else {
  console.log('\n【d4069】站内通知默认不外发');
  suite();
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  const rev = (name, file, from, to) => {
    const src = fs.readFileSync(file, 'utf8');
    if (src.indexOf(from) < 0) { bad++; console.log('  ❌ 反证目标找不到：' + name); return; }
    fs.writeFileSync(file, src.replace(from, to));
    let out = ''; try { out = cp.execFileSync('node', [__filename, '--child'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { out = String(e.stdout || '') + String(e.stderr || ''); }
    finally { fs.writeFileSync(file, src); }
    const red = out.split('\n').filter(l => /❌/.test(l) || /Error/.test(l));
    if (!red.length) bad++;
    console.log('  ' + (red.length ? '✅' : '❌') + ' 反证 ' + name + '：撤回后红了 ' + red.length + ' 条');
  };
  rev('aiwPut 外发', API_F, "pushState: 'off', readAt: 0, stateAtSend: '', coKey: '', unit: '' }, row) });", "pushState: 'off', readAt: 0, stateAtSend: '', coKey: '', unit: '' }, row) }); await sendOneNotice({}, {});");
  rev('缺货扫描调外发', API_F, "const r = await aiwPut(o, { event: 'oos',", "await sendOneNotice({}, {}); const r = await aiwPut(o, { event: 'oos',");
  rev('盯审批静默闸去掉', API_F, "async function apwSweep(now) {\n  if (AIW.quiet(AIW.bjHour(now))) return { quiet: true };", "async function apwSweep(now) {");
  rev('每日上限去掉', API_F, "if (AIW.room(await aiwSent(to, now)) <= 0) return 'cap';", "");
  rev('每日上限改 9', AW_F, 'const CAP = 3,', 'const CAP = 9,');
  rev('静默改一点', AW_F, 'hour >= 22 || hour < 7', 'hour >= 23 || hour < 7');
  console.log(bad ? '\n❌ d4069 有 ' + bad + ' 项红' : '\n✅ d4069 全部通过');
  process.exit(bad ? 1 : 0);
}
