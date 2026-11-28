// d2050 系列公共：沿用 lab/d812 的加载方式（本地桩，不连线上、不调真模型）；由 A4 探针 common.js 改相对路径而来
const path = require('path');
const REPO = path.join(__dirname, '..');
require(REPO + '/lab/clock_after_launch');          // 今天 = 2026-09-20
const { load, S, as } = require(REPO + '/lab/load');
const ai = load('cloudfunctions/ai/index.js');
const llm = require(REPO + '/cloudfunctions/ai/llm.js');
const asst = require(REPO + '/cloudfunctions/ai/assistant.js');
const d = n => new Date(Date.now() + 8 * 3600000 - n * 86400000).toISOString().slice(0, 10);
function seed(extra) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'bT', _openid: 'o-bT', name: '总经理', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'sA', _openid: 'o-sA', name: '业务甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true, orgUnit: '公司领导' }   // 问237 回归修：库管是自营口径身份；load.js 默认的「物资贸易总部」自 10-31 起是寄存单位（去钱），不能再当默认
  ];
  S.orders = [
    { _id: 'in1', code: 'RK-1', mode: 'in', voided: false, date: d(20), party: '山西建龙实业', truck: '晋M00001', settleStatus: 'settled', verified: true,
      items: [{ spec: 'Φ16×9000', weight: 200, pieces: 80, settled: true, costPrice: 3000, costAmount: 600000 }], totalWeight: 200 },
    { _id: 'o1', code: 'SJTH-1', mode: 'out', voided: false, date: d(3), party: '甲客户有限公司', truck: '晋A11111', salesOpenid: 'o-sA', salesManager: '业务甲', orgUnit: '公司领导',
      channel: 'external', payStatus: 'unpaid', saleSettleStatus: 'settled', saleInvoiceStatus: 'none', exported: true, totalWeight: 30, totalSale: 99000,
      items: [{ spec: 'Φ16×9000', weight: 30, pieces: 12, salePrice: 3300, saleAmount: 99000, truck: '晋A11111' }] }
  ];
  S.plans = [];
  S.prices = [{ _id: 'P1', date: '2026-09-16', spread: 103, items: [{ diameter: 16, category: '螺纹钢', mill: 3300 }] }, { _id: 'P2', date: '2026-09-18', spread: 103, items: [{ diameter: 16, category: '螺纹钢', mill: 3320 }] }];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, roleLimits: { boss: { calls: 500, tokens: 1500000 }, keeper: { calls: 500, tokens: 1500000 }, sales: { calls: 2000, tokens: 3000000 }, purchase: { calls: 2000, tokens: 3000000 }, guest: { calls: 10, tokens: 10000 } } }];
  S.ailogs = []; S.aidaily = []; S.requests = []; S.counters = []; S.oplogs = [];
  if (extra) extra(S);
}
// 假模型：按脚本。step = {call,args} | {say} | {fn:(p)=>step}；记录每次收到的 tool 消息和调用次数
function fake(script, rec) {
  rec.seen = []; rec.n = 0;
  llm._setModel(async p => {
    const sys = String(p.messages[0].content);
    if (!/当前用户岗位/.test(sys)) return { text: '（模型）', usage: { total_tokens: 1 } };
    rec.n++;
    rec.last = p;
    p.messages.filter(m => m.role === 'tool').forEach(m => rec.seen.push(String(m.content || '')));
    let step = script.shift() || { say: '好的。' };
    if (step.fn) step = step.fn(p);
    if (step.throw) throw step.throw;
    if (step.hang) await new Promise(r => setTimeout(r, step.hang));
    const msg = step.call ? { role: 'assistant', content: '', tool_calls: [{ id: 'c' + rec.n, type: 'function', function: { name: step.call, arguments: step.rawArgs !== undefined ? step.rawArgs : JSON.stringify(step.args || {}) } }] }
      : { role: 'assistant', content: step.say === undefined ? '' : step.say };
    return { text: msg.content, messages: p.messages.concat([msg]), usage: { total_tokens: step.tokens || 10 } };
  });
}
module.exports = { ai, llm, asst, S, as, d, seed, fake, REPO };
