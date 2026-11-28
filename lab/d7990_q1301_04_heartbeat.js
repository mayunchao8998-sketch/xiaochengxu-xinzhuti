// d7990 · 问1301-04 云端定时任务心跳补全
// 钉住：①config.json 里每个触发器都在运维看板 JOBS 里有一行（带周期、宽限），或在写死的豁免名单里（只有 keepAlive：d2290 F5 钉死它不碰任何集合）
//       ②ai／aitrade／briefDesk／expertIngest 四份 opsbeat.js 字节一致，认的键都在 JOBS 里；api 对 hourlySweep／weeklySeal／monthlySeal 照旧调 recordRun
//       ③每个入口源码里真接了心跳（ai／aitrade 包 wrap、briefDesk／expertIngest 调 beat）
//       ④真跑：ai 的 aiExamTick／aiDaily／marketFetch、aitrade 的 aiTradeTick、briefDesk 三个触发器各写一条 ops_job_runs；伪造（带 OPENID／来源不是平台）不写
// 反证 D7990_MUT=<k>：拿掉某一处接线或某条 JOBS，必须有断言变红
const fs = require('fs'), path = require('path');
const C = require('./d2320_common');
const MUTS = {
  no_ai_wrap: ['cloudfunctions/ai/index.js', "exports.main = require('./opsbeat.js').wrap(", "exports.mainX = require('./opsbeat.js').wrap("],
  no_aitrade_wrap: ['cloudfunctions/aitrade/index.js', "exports.main = require('./opsbeat.js').wrap(", "exports.mainX = require('./opsbeat.js').wrap("],
  no_brief_beat: ['cloudfunctions/briefDesk/index.js', "await require('./opsbeat.js').beat(db, name,", "await Promise.resolve(db, name,"],
  no_ingest_beat: ['cloudfunctions/expertIngest/index.js', "await require('./opsbeat.js').beat(cloud.database(), 'expertIngest'", "await Promise.resolve(cloud.database(), 'expertIngest'"],
  no_dog_row: ['cloudfunctions/api/opsboard.js', "{ key: 'cloudWatchdog',", "{ key: 'cloudWatchdogX',"],
  no_job_row: ['cloudfunctions/api/opsboard.js', "{ key: 'aiTradeTick',", "{ key: 'aiTradeTickX',"],
  no_monthly_rec: ['cloudfunctions/api/index.js', "OPSB.recordRun(db, 'monthlySeal',", "Promise.resolve(db, 'monthlySeal',"]
};
const R = C.mk('D7990_MUT', MUTS, __filename, 'd7990');
const ok = R.ok;
const OB = require('../cloudfunctions/api/opsboard.js');
const FNS = ['ai', 'api', 'aitrade', 'briefDesk', 'expertIngest', 'marketBrief'];
const EXEMPT = { keepAlive: 'd2290 F5：保活触发器不碰任何集合，心跳写库会破坏它的契约' };
const MAP = { lockSweep: 'hourlySweep' };   // api 的 lockSweep 触发器登记在 JOBS 里叫 hourlySweep
const jobKeys = OB.JOBS.map(j => j.key);
const rd = rel => R.read(rel);   // 经 fs.readFileSync，反证补丁生效

(async () => {
  console.log('\n【d7990】问1301-04 定时任务心跳');
  // ① 触发器与 JOBS
  const trig = [];
  FNS.forEach(fn => {
    const p = path.join(R.root, 'cloudfunctions', fn, 'config.json');
    if (!fs.existsSync(p)) return;
    (JSON.parse(rd('cloudfunctions/' + fn + '/config.json')).triggers || []).forEach(t => trig.push({ fn, name: t.name }));
  });
  ok(trig.length >= 11, '1a 摸到的触发器 ' + trig.length + ' 个（ai 3＋api 4＋aitrade 1＋briefDesk 3＝11）');
  const miss = trig.filter(t => !EXEMPT[t.name] && jobKeys.indexOf(MAP[t.name] || t.name) < 0).map(t => t.fn + '.' + t.name);
  ok(miss.length === 0, '1b 每个触发器都在 JOBS 里（豁免外）：' + (miss.join('、') || '全在'));
  ok(Object.keys(EXEMPT).join() === 'keepAlive' && trig.filter(t => EXEMPT[t.name]).length === 1, '1c 豁免名单只有 keepAlive 一个');
  const badRow = OB.JOBS.filter(j => !(j.every > 0) || !(j.grace > 0) || !j.period || !j.name).map(j => j.key);
  ok(badRow.length === 0, '1d JOBS 每行都带周期与宽限：' + (badRow.join('、') || '全带'));
  // ② opsbeat 四份一致
  const copies = ['ai', 'aitrade', 'briefDesk', 'expertIngest'].map(f => rd('cloudfunctions/' + f + '/opsbeat.js'));
  ok(copies.every(c => c === copies[0]), '2a 四份 opsbeat.js 字节一致');
  const OBT = require('../cloudfunctions/ai/opsbeat.js');
  const nokey = Object.keys(OBT.KEYS).filter(k => jobKeys.indexOf(k) < 0);
  ok(nokey.length === 0 && Object.keys(OBT.KEYS).length === 8, '2b opsbeat 认的 8 个键都在 JOBS 里：' + (nokey.join('、') || '全在'));
  const api = rd('cloudfunctions/api/index.js');
  ok(/OPSB\.recordRun\(db, 'hourlySweep'/.test(api) && /OPSB\.recordRun\(db, 'weeklySeal'/.test(api) && /OPSB\.recordRun\(db, 'monthlySeal'/.test(api), '2c api 对 hourlySweep／weeklySeal／monthlySeal 调 recordRun');
  // ③ 入口接线
  ok(/exports\.main = require\('\.\/opsbeat\.js'\)\.wrap\(exports\.main, \{ fn: 'ai'/.test(rd('cloudfunctions/ai/index.js')), '3a ai 入口包了心跳');
  ok(/exports\.main = require\('\.\/opsbeat\.js'\)\.wrap\(exports\.main, \{ fn: 'aitrade'/.test(rd('cloudfunctions/aitrade/index.js')), '3b aitrade 入口包了心跳');
  ok(/require\('\.\/opsbeat\.js'\)\.beat\(db, name,/.test(rd('cloudfunctions/briefDesk/index.js')), '3c briefDesk 定时触发记心跳');
  ok(/require\('\.\/opsbeat\.js'\)\.beat\(cloud\.database\(\), 'expertIngest'/.test(rd('cloudfunctions/expertIngest/index.js')), '3d expertIngest 收下推送记心跳');
  // ④ 真跑
  const { load, S, as } = require('./load');
  const runs = () => (S.ops_job_runs || []).reduce((m, d) => { m[d._id || d.key] = d; return m; }, {});
  const reset = () => { Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; }); S.users = []; S.aiconfig = [{ _id: 'CONFIG', enabled: true, roleLimits: {} }]; S.ai_exam_runs = []; S.ops_job_runs = []; Object.keys(OBT._lastAt).forEach(k => delete OBT._lastAt[k]); };
  const ai = load('cloudfunctions/ai/index.js');   // 限流表在 ai／aitrade／briefDesk 各自的 opsbeat 模块里；reset 清 ai 这份，其余各只用一次
  const fire = async (mod, ev, src, openid) => { as(openid || ''); S.__source = src === undefined ? 'wx_trigger' : src; try { return await mod.main(ev); } catch (e) { return { threw: String(e && e.message) }; } };
  reset();
  await fire(ai, { Type: 'timer', TriggerName: 'aiExamTick' });
  ok(runs().aiExamTick && runs().aiExamTick.lastOkAt > 0 && runs().aiExamTick.runs === 1, '4a ai 的 aiExamTick 跑完写心跳');
  reset(); S.aiconfig[0].enabled = false;
  await fire(ai, { Type: 'timer', TriggerName: 'aiDaily' });
  ok(runs().aiDaily && runs().aiDaily.lastOkAt > 0, '4b ai 的 aiDaily（开关关着空转也算跑过）写心跳');
  reset();
  await fire(ai, { Type: 'timer', TriggerName: 'marketFetch' });
  ok(runs().marketFetch && runs().marketFetch.runs === 1, '4c ai 的 marketFetch 写心跳');
  reset();
  await fire(ai, { Type: 'timer', TriggerName: 'aiExamTick' }, 'wx_client');
  await fire(ai, { Type: 'timer', TriggerName: 'aiExamTick' }, 'wx_trigger', 'o-x');
  await fire(ai, { Type: 'timer', TriggerName: 'aiTradeTick' });   // 别的函数的触发器名
  ok(Object.keys(runs()).length === 0, '4d 伪造（客户端来源／带 OPENID／别家触发器名）不写心跳');
  reset();
  await fire(ai, { Type: 'timer', TriggerName: 'aiExamTick' });
  await fire(ai, { Type: 'timer', TriggerName: 'aiExamTick' });
  ok(runs().aiExamTick && runs().aiExamTick.runs === 1, '4e 高频触发成功记录半小时内只写一笔（限流）');
  reset();
  const at = load('cloudfunctions/aitrade/index.js');
  await fire(at, { Type: 'timer', TriggerName: 'aiTradeTick' });
  ok(runs().aiTradeTick && runs().aiTradeTick.runs === 1, '4f aitrade 的 aiTradeTick 写心跳');
  reset();
  const bd = load('cloudfunctions/briefDesk/index.js');
  for (const n of ['briefPrep', 'briefPick', 'briefFinal']) await fire(bd, { Type: 'Timer', TriggerName: n });
  ok(['briefPrep', 'briefPick', 'briefFinal'].every(k => runs()[k] && runs()[k].lastOkAt > 0), '4g briefDesk 三个触发器各写心跳');
  reset();
  await fire(bd, { Type: 'Timer', TriggerName: 'briefPrep' }, 'wx_trigger', 'o-x');
  ok(Object.keys(runs()).length === 0, '4h briefDesk 带 OPENID 自称定时的不写心跳');
  // 看板：新增的键都进超期判定（跑过却一直失败也算超期）
  const j = OB.JOBS.find(x => x.key === 'aiDaily'), now = Date.now();
  ok(OB.overdueOf(j, now - 40 * 3600e3, now, 5).state === 'over' && OB.overdueOf(j, 0, now, 0).state === 'new', '5 aiDaily 超过周期＋宽限判超期，从没跑过判待首次');
  R.finish();
})().catch(e => { console.error(e); process.exit(1); });
