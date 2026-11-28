// 2026-10-19 问088 L245／L266／L267：运维 AI 质检的云函数动作。权限在 index.js 的 ROLE 表（运维才进得来），这里只做读写。
'use strict';
const AQ = require('./aiqc.js');
const REHEARSE_ROLES = ['sales', 'purchase', 'keeper', 'guest', 'boss'];
const KINDS = ['draft', 'price'];
const MARKS = ['give', 'adopt', 'rewrite', 'abandon'];
exports.acts = d => ({
  qcRehearse: async (me, e) => {
    const role = String((e && e.role) || '');
    const q = String((e && e.q) || '').trim();
    if (REHEARSE_ROLES.indexOf(role) < 0 || !q || q.length > 60) return d.fail('请选岗位并输入问法（60 字内）');
    return d.done(AQ.rehearse(role, q, d.asst.toolsFor));
  },
  qcTriage: async () => {
    const r = await d.aiColl(d.C.logs).where({ evalCand: true }).limit(100).get();
    return d.done(AQ.triageList((r && r.data) || []));
  },
  qcTriageRun: async () => {
    const r = await d.aiColl(d.C.logs).where({ evalCand: true }).limit(100).get();
    const todo = ((r && r.data) || []).filter(l => l && l.bad && AQ.QUEUES.indexOf(l.triage) < 0).slice(0, 20);
    for (const l of todo) await d.aiColl(d.C.logs).doc(l._id).update({ data: { triage: AQ.classify(l) } });
    const r2 = await d.aiColl(d.C.logs).where({ evalCand: true }).limit(100).get();
    return d.done(AQ.triageList((r2 && r2.data) || []));
  },
  // 问151-04／问151-28～32／问197-8：线上提问观测（只读，只运维）。kind＝digest 当天日报｜cases 失败题库草稿｜rates 月或周比率
  qcObs: async (me, e) => {
    if (!me || me.role !== 'admin') return d.fail('仅运维可看');
    const OB = require('./obs.js');
    const kind = String((e && e.kind) || 'digest');
    const day = /^\d{4}-\d{2}-\d{2}$/.test(String((e && e.day) || '')) ? e.day : d.today();
    const mon = /^\d{4}-\d{2}$/.test(String((e && e.month) || '')) ? e.month : '';
    if (['digest', 'cases', 'rates'].indexOf(kind) < 0) return d.fail('kind 只能是 digest、cases、rates');
    const from = new Date((mon ? mon + '-01' : day) + 'T00:00:00+08:00');
    const to = mon ? new Date(new Date(from).setMonth(from.getMonth() + 1)) : new Date(+from + 86400000);
    const cmd = d.db().command;
    const r = await d.aiColl(d.C.logs).where({ action: 'assistant', at: cmd.gte(from).and(cmd.lt(to)) }).orderBy('at', 'desc').limit(1000).get();
    const logs = (r && r.data) || [];
    if (kind === 'cases') return d.done({ day, rows: OB.casesFromLogs(logs) });
    if (kind === 'rates') return d.done({ month: mon || undefined, day: mon ? undefined : day, rates: OB.rates(logs), truncated: logs.length >= 1000 });
    return d.done(OB.digest(logs, day));
  },
  qcAdopt: async (me, e) => {
    const kind = KINDS.indexOf(e && e.kind) >= 0 ? e.kind : 'draft';
    const r = await d.aiColl(d.C.logs).where({ adoptKind: kind }).limit(1000).get();
    return d.done({ kind, rows: AQ.adoptStats((r && r.data) || [], kind) });
  },
  // 问089-5-07 缺口记录（只读，只运维；岗位名单在 index.js ALLOW，这里再认一次本人岗位）
  qcGap: async (me) => {
    if (!me || me.role !== 'admin') return d.fail('仅运维可看');
    const MG = require('./metricgap.js');
    const g = await d.aiColl(MG.GAP).limit(100).get(), x = await d.aiColl(MG.DRAFT).limit(100).get();
    return d.done(MG.view((g && g.data) || [], (x && x.data) || [], d.today()));
  },
  // 问223-6 待查表：点踩、重试、答 0、查不到的提问汇总（只读，只运维；不写任何数据）
  qcPending: async (me) => {
    if (!me || me.role !== 'admin') return d.fail('仅运维可看');
    const r = await d.aiColl(d.C.logs).limit(500).get();
    return d.done(require('./pending219.js').digest((r && r.data) || []));
  },
  adoptMark: async (me, e) => {
    const id = typeof (e && e.logId) === 'string' ? e.logId : '';
    if (!id || id.length > 64 || KINDS.indexOf(e.kind) < 0 || MARKS.indexOf(e.adopt) < 0) return d.done({});
    try {
      const r = await d.aiColl(d.C.logs).where({ _id: id, openid: me._openid }).limit(1).get();
      const row = ((r && r.data) || [])[0];
      if (row && row.incog !== true) await d.aiColl(d.C.logs).doc(id).update({ data: { adoptKind: e.kind, adopt: e.adopt, adoptRole: me.role } });
    } catch (err) { /* 记不上就算了，不挡业务 */ }
    return d.done({});
  },
});
