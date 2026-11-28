// P72 AI 使用统计页的真实数据夹具：用页面自己的 index.js（fmtRun／fmtExam／fmtRoles／runAudit）整形，不手写显示字段，
// 所以状态词、考试行、数格都是页面真逻辑吐出来的。root＝代码树根（改后＝仓库，改前＝git archive 出来的旧树）。
// buildP72(root) → { 状态名: 页面 data }；状态名：base（考试行「上次 MM-DD」）、exam-run（考试中）、exam-fresh（刚考完＋错题）、run-sheet、exam-sheet、quota-sheet
const fs = require('fs'), path = require('path'), vm = require('vm');
const LONGN = '某某钢铁贸易有限责任公司山西分公司太原仓储配送中心三号库管理处';
const T0 = Date.parse('2026-10-17T04:00:00Z');
function make(root, exam) {
  const file = path.join(root, 'miniprogram/pages/aistats/index.js');
  let p;
  const mk = (key, name, code, x) => Object.assign({ key, name, code, lastOk: T0, fails: 0 }, x || {});
  const rows = [mk('assistant', 'AI 助手', null), mk('daily', LONGN, 'budget'), mk('guest', '客户侧 AI', 'off', { sw: 'guestEnabled' }), mk('trade', '定时研判', 'sourceUnknown'),
    mk('age', '库龄提醒', 'factMissing'), mk('ping', 'AI 自检', 'timeout', { fails: 2 }), mk('notify', '到期通知', 'notifyFail', { lastOk: null })];
  const s = { byAction: { assistant: { calls: 12345, ok: 12000 }, sheetKind: { calls: 999, ok: 900 } }, a1: { checked: 321, match: 300, manual: 21, mismatch: 7 }, a2: { ai: { rate: 96.4, total: 1234 }, rule: { rate: 88.1 }, shadowed: 40, flagged: 3 }, b1: { hitRate: 71.5, due: 20, predictions: 33 }, b2: { matched: 8, meanAbsDev: 12 }, l4: { flagged: 4 }, qa: {},
    roles: [{ role: 'sales', name: '业务经理', limit: { calls: 30, tokens: 50000 }, used: { calls: 30, tokens: 12000 } }, { role: 'guest', name: LONGN, limit: { calls: 3, tokens: 5000 }, used: { calls: 1, tokens: 1234567 } }, { role: 'keeper', name: '库管', limit: null, used: { calls: 0, tokens: 0 } }],
    run: { rows, canAct: true } };
  const audit = { rows: [{ day: '2026-10-17', user: LONGN, role: 'sales', dataScope: '本人', tools: ['getStock', 'getMyPlans'], args: [{ customer: LONGN }], q: '三级螺纹 25 还剩几吨' }, { day: '2026-10-16', user: '王经理', role: 'boss', dataScope: '全公司', tools: [], args: [], q: '' }] };
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), {
    Page: x => { p = x; }, console: { error() {} }, Date, Math, Object, String, Number, Array, JSON, Promise,
    wx: { getDeviceInfo: () => ({ benchmarkLevel: 10 }), showToast() {}, navigateBack() {} },
    require: n => n.endsWith('/lite.js') ? require('./litestub')({ benchmarkLevel: 10 }) : n.endsWith('/ai.js') ? {
      ask: a => Promise.resolve(a === 'aiAudit' ? audit : s),
      askFull: a => Promise.resolve(a === 'examStatus' ? { ok: true, data: exam } : { ok: false }), config: () => Promise.resolve({ enabled: true, guestEnabled: false }) }
      : n.endsWith('/role.js') ? { getRole: () => 'admin' } : n.endsWith('/api.js') ? { modal() {} } : {}
  });
  p.setData = (d, cb) => { Object.assign(p.data, d); if (cb) cb(); };
  p.data = JSON.parse(JSON.stringify(p.data));
  p.selectComponent = () => ({ play() {} });
  return p;
}
const tick = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };
const SPLITS = { dev: { total: 18, est: 123456, last: { passed: 17, done: 18 } }, heldout: { total: 20, est: 98765, last: null }, heldout2: { total: 20, est: 98765, last: null } };
async function buildP72(root) {
  const last = (fresh) => ({ runId: 'r20261017a', split: 'dev', passed: 17, done: 18, wrong: 1, tokens: 123456, createdAt: T0, updatedAt: fresh ? Date.now() : T0 });
  const out = {};
  const state = async (name, exam, after) => {
    const p = make(root, exam); p.onLoad(); await tick();
    if (after) { await after(p); await tick(); }
    out[name] = Object.assign(JSON.parse(JSON.stringify(p.data)), { lite: false });
  };
  await state('base', { running: null, last: last(false), splits: SPLITS }, async p => { p.setData({ auWho: LONGN, auKw: '' }); p.runAudit(); });
  await state('exam-run', { running: { runId: 'r2', split: 'dev', done: 7, total: 18, passed: 6 }, last: last(false), splits: SPLITS }, p => p.runAudit());
  await state('exam-fresh', { running: null, last: last(true), splits: SPLITS }, p => p.runAudit());
  await state('run-sheet', { running: null, last: last(false), splits: SPLITS }, async p => { p.onRunAct({ currentTarget: { dataset: { i: 5 } } }); });
  await state('exam-sheet', { running: null, last: last(false), splits: SPLITS }, async p => { p.setData({ exOpen: true }); p.examSheet(); });
  await state('quota-sheet', { running: null, last: last(false), splits: SPLITS }, async p => { p.openQuota({ currentTarget: { dataset: { i: 1 } } }); });
  return out;
}
module.exports = { buildP72, LONGN };
