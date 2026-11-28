// 问089-5-07／问089-6 第四节：指标缺口记录。AI 答「查不了」（表里没有这个指标、或回答里明说还查不了）时，记一条缺口：问句、岗位、次数、日期。
//  只写 AI 自己的两个新集合（进 AI_COLLS 写白名单）：
//   ai_metric_gaps    缺口，一个「岗位＋规范化问句」一条，次数累加；
//   ai_metric_drafts  指标草稿，由程序按缺口起草（名字、最接近的现有指标、示例问句），只落草稿、status 恒为 draft，**不自动入表**，入表要人改 metrics.js。
//  不读业务集合；问句先过调用方的 scrubDeep（手机号、证件号等打码）再进来；无痕提问和客户岗不进这条路（见 shouldRecord）。运维看的界面本版不做。
'use strict';
const crypto = require('crypto');

const COLLS = ['ai_metric_gaps', 'ai_metric_drafts'];
const GAP = COLLS[0], DRAFT = COLLS[1];
const DRAFT_AT = 2;   // 同一个缺口问到第 2 次才起草，单次闲问不起草
const GAP_RE = /(?:还|暂时|目前)?(?:查不了|没法查|查不到这个|没有这个指标|表里没有这个指标)/;

// 规范化：去空白、标点、数字（日期、吨数不同的同一类问法归一条）
const norm = q => String(q == null ? '' : q).replace(/[\s，。！？、,.!?：:；;（）()「」"'“”‘’\d]/g, '').slice(0, 60);
const keyOf = (role, q) => 'g_' + String(role || 'x') + '_' + crypto.createHash('md5').update(norm(q)).digest('hex').slice(0, 16);

// 要不要记：有问句、有岗位；客户岗不记（客户问句不进内部缺口台账，避免把客户原话留成运维素材）；闻喜库无 AI
function shouldRecord(me, q) {
  if (!me || !me.role || me.role === 'guest' || me.role === 'wenxi') return false;
  return norm(q).length >= 2;
}

// 判缺口：① queryMetric 回「表里没有」；② 回答里明说查不了（且没带任何程序成品数）。返回 why 或 ''
function gapWhy(outs, text) {
  const qm = (outs || []).filter(o => o && o.tool === 'queryMetric' && !o.denied && o.result);
  if (qm.length && qm[qm.length - 1].result.notFound === true) return 'metric_not_found';
  if (GAP_RE.test(String(text || '')) && !(outs || []).some(o => o && !o.denied && o.result && !o.result.error && !o.result.refused && o.result.noData !== true && typeof o.result.text === 'string' && o.result.text)) return 'said_cannot';
  return '';
}

// 草稿：名字取问句里去掉口语词的前 16 个字；near 为 metrics.nearOf 的候选。只给出文字，不给取数代码
function draftOf(q, role, near) {
  const name = String(q || '').replace(/请问|帮我|看下|看看|查下|查查|一下|是多少|多少|是什么|吗|呢|吧|我想知道|我想问/g, '').replace(/\s+/g, '').slice(0, 16) || String(q || '').slice(0, 16);
  return { name: name, sample: String(q || '').slice(0, 60), role: role, near: (near || []).slice(0, 3).map(x => ({ id: x.id, name: x.name })), status: 'draft', needIntent: true };
}

// 写缺口。coll(name) 返回集合句柄；cmd 是 db.command（要 inc）；day 'YYYY-MM-DD'。读写失败只返回 false，不影响回答
async function record(o) {
  const { coll, cmd, me, q, why, day, near, serverDate } = o;
  if (!shouldRecord(me, q) || !why) return false;
  const id = keyOf(me.role, q);
  try {
    let cur = null;
    try { const r = await coll(GAP).doc(id).get(); cur = r && r.data; } catch (e) { cur = null; }
    if (cur) {
      await coll(GAP).doc(id).update({ data: { count: cmd.inc(1), lastDay: day, why: why, at: serverDate } });
      const n = (Number(cur.count) || 0) + 1;
      if (n >= DRAFT_AT) {
        let has = null; try { const d = await coll(DRAFT).doc(id).get(); has = d && d.data; } catch (e) { has = null; }
        if (!has) await coll(DRAFT).doc(id).set({ data: Object.assign(draftOf(cur.q || q, me.role, near), { gapId: id, day: day, at: serverDate }) });
      }
    } else {
      await coll(GAP).doc(id).set({ data: { q: String(q).slice(0, 80), role: me.role, count: 1, firstDay: day, lastDay: day, why: why, at: serverDate } });
    }
    return true;
  } catch (e) { return false; }
}

// 问089-5-07 运维只读视图：gaps＝ai_metric_gaps 行，drafts＝ai_metric_drafts 行。缺口数、近 7 日新增（firstDay 在今天往前 6 天内）、已起草数；
//  列表按次数多、末次新排，最多 20 行；草稿名与最接近的指标跟着缺口行走（gapId 对上）。只读，不改记录，岗位名取 policy.ROLE_NAME
function ymdAdd(day, n) { const t = Date.parse(day + 'T00:00:00Z'); return new Date(t + n * 86400000).toISOString().slice(0, 10); }
function view(gaps, drafts, today) {
  const G = (Array.isArray(gaps) ? gaps : []).filter(g => g && typeof g.q === 'string' && g.q);
  const D = {}; (Array.isArray(drafts) ? drafts : []).forEach(x => { if (x && x.gapId) D[x.gapId] = x; });
  const from = ymdAdd(today, -6), RN = require('./policy.js').ROLE_NAME;
  const rows = G.slice().sort((a, b) => (Number(b.count) || 0) - (Number(a.count) || 0) || String(b.lastDay || '').localeCompare(String(a.lastDay || ''))).map(g => {
    const d = D[g._id];
    return { id: String(g._id || ''), q: g.q.slice(0, 40), role: RN[g.role] || String(g.role || ''), n: Number(g.count) || 0, last: String(g.lastDay || '').slice(5),
      draft: d ? { name: String(d.name || ''), near: d.near && d.near[0] ? String(d.near[0].name || '') : '' } : null };
  });
  return { cnt: G.length, new7: G.filter(g => String(g.firstDay || '') >= from).length, drafted: G.filter(g => D[g._id]).length, rows: rows };
}

module.exports = { view, ymdAdd, COLLS, GAP, DRAFT, DRAFT_AT, norm, keyOf, shouldRecord, gapWhy, draftOf, record };
