// -*- coding: utf-8 -*-
// d7003 · 问1000-4 补（审核退补①）：模型不可用、程序走 rescue 兜底作答（noModel）时，归因闸（attrib.fix）也必须拦——
// 兜底文字里出现工具结果里找不到依据的归因句，必须撤掉。反证：REVERT=1 在内存里把两处闸条件改回「noModel 就跳过」，该组必须红。
'use strict';
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const { load, S, as } = require('./load');
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
const llm = require(path.join(AI, 'llm.js'));
const R = !!process.env.REVERT;
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ FAIL ') + m); if (!c) bad++; };
const G1 = "if (!ctx.noModel || /^rescue:/.test(String(ctx.routed || ''))) { const at = require('./attrib.js').fix(";
const G2 = "if (!exOut && (!ctx.noModel || /^rescue:/.test(String(ctx.routed || '')))) { const at2 = require('./attrib.js').fix(";
const INJ = { from: 'FGr.withRows(String(o.result.text), o.result.table)', to: "(FGr.withRows(String(o.result.text), o.result.table) + (global.__INJ || ''))" };   // 只在演练内存里往兜底文字尾部混一句，模拟兜底文字里出现无据归因句
const rep = [INJ].concat(R ? [{ from: G1, to: "if (!ctx.noModel) { const at = require('./attrib.js').fix(" }, { from: G2, to: "if (!exOut && !ctx.noModel) { const at2 = require('./attrib.js').fix(" }] : []);
const ai = load('cloudfunctions/ai/index.js', { replace: rep });
const bj = ms => new Date(ms + 8 * 3600e3).toISOString().slice(0, 10), T = bj(Date.now());
const run = async (q) => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [{ _id: 'u', _openid: 'o-u', name: 'u', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' }];
  S.orders = [{ _id: 'CK-A', code: 'CK-A', mode: 'out', date: T, voided: false, party: '甲方钢铁有限公司', totalWeight: 11, totalPieces: 1, orgUnit: '公司领导', channel: 'external', items: [{ spec: 'Φ20×12000', weight: 11, pieces: 1, salePrice: 3000, saleAmount: 33000 }] }];
  ['prices', 'config', 'ailogs', 'aidaily', 'aipredicts', 'aichecks', 'counters', 'requests', 'plans'].forEach(k => S[k] = []);
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: false }];
  as('o-u'); llm._setModel(() => { const e = new Error('网关错误'); e.status = 502; throw e; });
  const r = await ai.main({ action: 'assistant', question: q });
  return { txt: String((r && (r.data && r.data.text || r.text || r.msg)) || ''), d: (r && r.data) || {} };
};
(async () => {
  console.log('\n【d7003】兜底作答过归因闸' + (R ? '（REVERT）' : ''));
  global.__INJ = '\n因为仓库搬迁导致少发了一部分。';   // 兜底文字里混进一句工具结果里没有依据的归因
  const a = await run('出库情况');
  ok(/11\.000/.test(a.txt), '0 前提：确实走了兜底作答（' + a.txt.slice(0, 50).replace(/\n/g, ' ') + '）');
  ok(!/仓库搬迁/.test(a.txt), '1 兜底作答里无据的归因句被撤（实得 ' + a.txt.slice(0, 80).replace(/\n/g, ' ') + '）');
  global.__INJ = '\n因为先款后货的规矩，未收款的不发。';
  const b = await run('出库情况');
  ok(/先款后货/.test(b.txt), '2 【反向】口径性原因（先款后货）照常放行');
  global.__INJ = '';
  console.log('d7003：' + (bad ? '有红 ' + bad : '全绿')); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('  ❌ FAIL 脚本抛错：' + String(e && e.stack || e).slice(0, 300)); process.exit(1); });
