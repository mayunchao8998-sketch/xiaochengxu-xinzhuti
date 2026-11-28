// -*- coding: utf-8 -*-
// d3543 · 问089-5-07 / 089-6 第四节 缺口记录（假库，不碰云端）
// 反证：D3543_MUT=draft（第 1 次就起草）、guest（客户也记）、auto（草稿自动入表）重跑必须变红
const C = require('./d3540_common');
const MUT = process.env.D3543_MUT || '';
const MUTS = { draft: ['if (n >= DRAFT_AT) {', 'if (n >= 0) {'], guest: ["me.role === 'guest' || ", ''], auto: ["status: 'draft'", "status: 'live'"] };
const MG = C.load('cloudfunctions/ai/metricgap.js', MUTS[MUT]);
const ok = C.ok;
function fakeDb() {
  const store = {};
  const coll = name => ({ doc: id => ({
    get: async () => { const d = (store[name] || {})[id]; if (!d) throw new Error('nf'); return { data: d }; },
    set: async o => { (store[name] = store[name] || {})[id] = Object.assign({}, o.data); },
    update: async o => { const d = store[name][id]; Object.keys(o.data).forEach(k => { const v = o.data[k]; d[k] = v && v.__inc ? (d[k] || 0) + v.__inc : v; }); }
  }) });
  return { store, coll, cmd: { inc: n => ({ __inc: n }) } };
}
(async () => {
  const db = fakeDb(), me = { role: 'boss' };
  const base = { coll: db.coll, cmd: db.cmd, me, why: 'metric_not_found', day: '2026-10-23', near: [{ id: 'stock_value_wan', name: '库存货值' }], serverDate: 'T' };
  ok(MG.COLLS.join() === 'ai_metric_gaps,ai_metric_drafts', '新集合名固定为 ai_metric_gaps、ai_metric_drafts');
  await MG.record(Object.assign({ q: '9月经销商回款率是多少' }, base));
  const g = Object.values(db.store.ai_metric_gaps || {})[0];
  ok(g && g.count === 1 && g.role === 'boss' && g.firstDay === '2026-10-23' && g.q.indexOf('回款率') > 0, '首次：记问句、岗位、次数 1、日期');
  ok(!db.store.ai_metric_drafts, '首次不起草');
  await MG.record(Object.assign({ q: '10月经销商回款率是多少' }, base));   // 数字不同、规范化后同一条
  const g2 = Object.values(db.store.ai_metric_gaps)[0];
  ok(Object.keys(db.store.ai_metric_gaps).length === 1 && g2.count === 2, '同类问法归一条、次数累加到 2');
  const d = Object.values(db.store.ai_metric_drafts || {})[0];
  ok(d && d.status === 'draft' && d.needIntent === true, '达 2 次起草，status 恒为 draft');
  ok(!db.store.ai_metrics && Object.keys(db.store).every(k => MG.COLLS.indexOf(k) >= 0), '只写两个新集合，不入指标表、不碰业务集合');
  const db2 = fakeDb();
  await MG.record(Object.assign({}, base, { coll: db2.coll, cmd: db2.cmd, me: { role: 'guest' }, q: '你们钢厂在哪' }));
  await MG.record(Object.assign({}, base, { coll: db2.coll, cmd: db2.cmd, me: { role: 'wenxi' }, q: '你们钢厂在哪' }));
  ok(Object.keys(db2.store).length === 0, '客户岗、闻喜库不记');
  ok(MG.gapWhy([{ tool: 'queryMetric', result: { notFound: true } }], '') === 'metric_not_found', 'queryMetric 回表里没有 → 缺口');
  ok(MG.gapWhy([], '这个我暂时查不了') === 'said_cannot', '回答明说查不了且无成品句 → 缺口');
  ok(MG.gapWhy([{ tool: 'a', result: { text: '货值 1 万元' } }], '其余的我查不了') === '', '已带成品句的不算缺口');
  const idx = C.read('cloudfunctions/ai/index.js');
  ok(/metricgap\.js'\)\.COLLS\.forEach\(n => \{ if \(AI_COLLS\.indexOf\(n\) < 0\) AI_COLLS\.push\(n\)/.test(idx), '两个集合进 AI_COLLS 写白名单');
  ok(/MG\.record\(\{[^}]*q: scrubDeep/.test(idx), '问句先 scrubDeep 打码再记');
  C.done('d3543');
})();
