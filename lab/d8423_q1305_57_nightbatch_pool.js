// -*- coding: utf-8 -*-
// d8423 · 2026-11-23 问1305-57：夜批（每日批量）一路卡死不能拖垮整批。
// 现象：11-23 aidaily 周、月、在库情景等几路「模型调用超时（总预算用尽）」，只有前三路出稿。
// 分诊（问197「先治慢」，预算分配层）：①旧 runWaves 整波等最慢的一路，一路卡到共用截止，同波其余和后面所有波全撞上截止；
//   ②单路没有上限，一路可吃光全批 48 秒。修：工作池（谁先完谁让位，同时最多 4 路）＋单路上限 NB.cfg.callCapMs（线上 15 秒）。
// 问1196-03：周／月分析混元不写，批量里不再发周／月提示词。
// 反证（D8423_MUT）：wave＝工作池换回整波等最慢；cap＝去掉单路上限；week＝给周分析槽位补回混元调用。
process.env.FIXED_NOW = '2026-10-16T02:00:00Z';
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_fixed');
const { load, S } = require('./load');
const F = require('./g090_fix');
const llm = require(path.join(F.A, 'llm.js'));
const MUT = process.env.D8423_MUT || '';
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const IN = (id, spec, w, price) => ({ _id: id, code: id, mode: 'in', date: '2026-08-15', voided: false, totalWeight: w, items: [{ spec, weight: w, settled: true, costPrice: price, costAmount: w * price }] });
(async () => {
  console.log('\n【d8423】夜批：一路卡死不拖垮整批');
  // 1 纯函数：卡死的一路不挡别的路
  {
    const NB = load('cloudfunctions/ai/nightbatch.js', MUT === 'wave' ? { replace: [{ from: 'const worker = async', to: 'const worker0 = async' }, { from: 'await Promise.all(Array.from({ length: Math.min(n, thunks.length) }, (_, w) => worker(w)));', to: 'for (let i = 0; i < thunks.length; i += n) { const r = await Promise.all(thunks.slice(i, i + n).map(f => f())); r.forEach((v, k) => { out[i + k] = v; }); }' }] } : undefined);
    const done = [];
    const th = Array.from({ length: 13 }, (_, i) => async () => { await sleep(i === 1 ? 600 : 10); done.push(i); return i; });
    let act = 0, peak = 0;
    const th2 = th.map(f => async () => { act++; peak = Math.max(peak, act); try { return await f(); } finally { act--; } });
    const res = await NB.runWaves(th2, 4, 0);
    const before = done.indexOf(1);
    ok(res.join() === '0,1,2,3,4,5,6,7,8,9,10,11,12', '1 结果顺序不变');
    ok(peak <= 4, '2 同时最多 4 路（峰值 ' + peak + '）');
    ok(before === done.length - 1, '3 第 1 路卡 600ms，其余 12 路全在它之前完成（它排第 ' + (before + 1) + '/13 个完成）');
  }
  // 2 端到端：卡死一路，单路上限到点单独失败，其余不受牵连
  {
    const ai = load('cloudfunctions/ai/index.js', { replace: [{ from: 'ctx.deadline = Date.now() + 48000;', to: 'ctx.deadline = Date.now() + 2500;' }].concat(MUT === 'cap' ? [{ from: 'Math.min(ctx.deadline, Date.now() + NB.cfg.callCapMs)', to: 'ctx.deadline' }] : []).concat(MUT === 'week' ? [{ from: 'null,   // 问1196-03：周分析、月分析（公司领导那份）改读 Claude 稿，混元不写；这里不发，下面落程序句\n    null,', to: "() => S('你在给公司领导写日报。', { 周期: '周' }),\n    null," }] : []) });
    const nb = require(path.join(F.A, 'nightbatch.js'));
    nb.cfg.callCapMs = 400;
    const seen = [];
    llm._setModel(async (p, o) => {
      const u = String(p.messages[1].content), sys = String(p.messages[0].content);
      seen.push(u);
      if (/今日要点/.test(sys) && /"日期"/.test(u) && !/运维|factsAdm/.test(u) && seen.filter(x => x === u).length === 1) await sleep(60000);   // 日报要点这一路卡死（只卡首个）
      await sleep(30);
      return { text: '模型输出', usage: { total_tokens: 1 } };
    });
    S.users = [{ _id: 'u-b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' }];
    S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }];
    S.prices = F.prices(); S.plans = []; S.aidaily = [];
    S.orders = [IN('I8', F.S8, 1125, 3176), IN('I12', F.S12, 105, 3100), IN('I16', F.S16, 30, 3000)].concat(F.orders());
    const t0 = Date.now();
    await ai._t.dailyJob(true);
    const el = Date.now() - t0;
    const rec = S.aidaily.find(x => x._id) || {};
    const logs = (S.ailogs || []).filter(x => x.action === 'daily').pop();
    const calls = (logs && logs.calls) || [];
    const errs = calls.filter(c => c.error), oks = calls.filter(c => !c.error);
    ok(oks.length >= 8, '4 卡死一路时，其余各路照常出稿（成功 ' + oks.length + '，失败 ' + errs.length + '）');
    ok(errs.length <= 1, '5 失败只限卡死的那一路（失败 ' + errs.length + '）');
    ok(el < 2400, '6 整批在共用截止之内收工（' + el + ' ms）');
    ok(rec.status === 'done', '7 整批不因一路卡死留 partial（status=' + rec.status + '）');
    ok(!seen.some(u => /"周期"/.test(u)), '8 问1196-03：批量里不再发周／月分析提示词给混元（共 ' + seen.length + ' 次调用）');
  }
  console.log(bad ? '❌ ' + bad + ' 项不过（共 ' + n + '）' : '✅ 全部通过（共 ' + n + ' 项）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
