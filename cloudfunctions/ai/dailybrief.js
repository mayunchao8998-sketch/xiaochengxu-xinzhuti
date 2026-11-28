// -*- coding: utf-8 -*-
// 问1196-03＋问1228-01：日报里的周分析、月分析（周报研判文字同此）改由 Claude 每天离线写好、运行时读，混元不再写这几段。
// 通道照问1064 的 marketBrief 的 prep／write：
//   dailyBriefPrep  ——给写作用的只读备料（程序按 FIFO 算好的数，按账、按四种受众分开）；只认无 OPENID 的后台调用（开发者工具 cli／tcb）
//   dailyBriefWrite ——把稿写进 ai_daily_briefs；写入前每份稿对着当天备料逐份核：账、受众、数；不过整次退回重写一次（问313），retry:true 才丢掉不过的、其余照存
//   读（qDaily）——按收件人的受众键取当天稿，再核一遍账＋受众＋数；回落链 Claude 稿 → Muse 稿（by:'muse'，同一写入口）→ 程序模板句，不回落混元
// 账：main＝全公司口径（没有货主的单，公司领导／运维／杨晓锋一类看的）；self＝自营账（selfBook，贸易分公司领导看的）。集采、本部的人不走这份日报（qDaily 对他们另给寄存账要点），这里也不给他们任何稿。
// 数一律只认备料里的数（asst.unverifiedNumbers，同 askChecked 的核法，再加 noArith：连两数相加也不许）；Claude 只写文字，不算数。
'use strict';
const DJ = require('./draftjudge.js');
const COLL = 'ai_daily_briefs';
const COLLS = [COLL];
const AUDS = {
  boss: { book: 'main', label: '公司领导' },
  adm: { book: 'main', label: '运维' },
  unit: { book: 'self', label: '贸易分公司领导（只看自营账）' },
  ap: { book: 'main', label: '看得全、批不全的领导（如杨晓锋，待办只含批得了的计划）' }
};
const KINDS = { week: '周', month: '月' };
const BYS = { claude: 2, muse: 1 };   // 读时先 claude 后 muse
const MAX_LEN = 600, MIN_LEN = 6;
const WRITE_RULE = '你在给公司领导写日报里的「周分析」和「月分析」。每份稿：先一句总体好坏，再列最多 3 条最该先办的事，每条写清数字、单位（吨／元／万元／车／张）和该找谁（库管、业务经理、物采）；'
  + '全文 150 字以内，一句不超过 40 字，不超过 600 字硬上限。吨、万元一律写 3 位小数，元写 2 位并加千分位。'
  + '只许用该份「事实」里已有的数（可补零位，例如 12.34 写成 12.340），不许自己加减乘除、不许推算百分比或差额、不许写事实里没有的数、客户、原因；数据不足就写「数据不足以判断」。'
  + '每份稿只用它自己那份「事实」，别的受众或别的账的数一概不许出现。不用 Markdown 标题、表格、加粗，不写「仅供参考」之类免责话。'
  + '这份稿的账（全公司口径或山晋自营）事实里没有应收、账期数：不写任何放账期、回收款项一类的说法（集采、本部有先货后款，但那是各自的账，不在这份稿里写）（凡涉及款项只写资金可用、占用、待开票张数这些事实里已有的）；不写「待核」「磅差」「‰」。';

// 四种受众、周月两份，输入与 dailyJob 原先喂混元的完全一份（只换谁来写）
function inputs(s) {
  const mk = (c) => ({
    week: { 周期: '周', 本期: c.week, 上期: c.weekPrev, 资金: c.fund, 情景: c.rows, 待办: c.todo },
    month: { 周期: '月', 本期: c.month, 上月同期: c.monthPrev, 资金: c.fund, 情景: c.rows, 待办: c.todo }
  });
  const main = { week: s.week, weekPrev: s.weekPrev, month: s.month, monthPrev: s.monthPrev, fund: s.fund, rows: s.rows };
  const self = { week: s.weekU, weekPrev: s.weekPrevU, month: s.monthU, monthPrev: s.monthPrevU, fund: s.fund, rows: s.rowsU, todo: s.todoUnitCN };
  const j = (x) => JSON.parse(JSON.stringify(x));
  return {
    boss: j(mk(Object.assign({}, main, { todo: s.todoCN }))),
    adm: j(mk(Object.assign({}, main, { todo: s.todoCN }))),
    unit: j(mk(self)),
    ap: j(mk(Object.assign({}, main, { todo: s.todoApCN })))
  };
}

const t3 = n => Number(n).toFixed(3);
// 问1305-47（问1166：单据不待核）：没有数时写页面通用的空值「—」，不写「待核」；有数照旧 3 位小数＋单位
const wan = v => (v === null || v === undefined || !Number.isFinite(Number(v)) ? '—' : t3(v) + ' 万元');
const tons = v => (v === null || v === undefined || !Number.isFinite(Number(v)) ? '—' : t3(v) + ' 吨');
// 程序模板句：只用事实里的数，不算数；没稿时的最后一档
function programText(kind, f) {
  f = f || {};
  const cur = f.本期 || {}, prev = f.上期 || f.上月同期 || {}, td = f.待办 || {};
  const cn = kind === 'month' ? '本月' : '本周', pn = kind === 'month' ? '上月同期' : '上周';
  const out = [];
  out.push(cn + '销售额 ' + wan(cur.销售额万元) + '，毛利 ' + wan(cur.毛利万元) + '。');
  out.push(cn + '入库 ' + tons(cur.入库吨) + '、出库 ' + tons(cur.出库吨) + '、直发 ' + tons(cur.直发吨) + '。');
  out.push(pn + '销售额 ' + wan(prev.销售额万元) + '，毛利 ' + wan(prev.毛利万元) + '。');
  if (cur.毛利说明) out.push(String(cur.毛利说明) + '。');
  const ks = Object.keys(td);
  if (ks.length) out.push('待办：' + ks.map(k => k + ' ' + Number(td[k]) + ' 张').join('、') + '。');
  return out.join('');
}

const idOf = (day, aud, kind, by) => day + '_' + aud + '_' + kind + '_' + by;
// 收件人 → 受众键；不在日报文字范围的返回 ''（调用方不给稿）。role／unit／apLim 由调用方（qDaily）按原有分流给
function audOf(role, unit, apLim) {
  if (role === 'admin') return 'adm';
  if (role !== 'boss') return '';
  if (unit) return 'unit';
  return apLim ? 'ap' : 'boss';
}

// 发布前程序闸（问1228-04-01）：判分器 banned 一命中就不发、记日志。日报稿按全公司／自营口径，一律用最严的一档（含放账期词表）
function bannedGate(text, tag) {
  const off = DJ.IDS.filter(x => x !== 'banned');
  const r = DJ.judge({ book: '自营', audience: 'admin', text: String(text || '') }, { day: '', facts: {} }, off);
  if (r.ok) return [];
  const why = r.bad.map(x => x.why);
  try { console.warn('dailyBrief 禁词不发', tag || '', why.join('；')); } catch (e) { /* 日志失败不影响判定 */ }
  return why;
}

// 一份稿对着事实核：返回没过的原因列表（空＝过）。unverified 由调用方传 asst.unverifiedNumbers
function vetItem(it, facts, o) {
  const why = [];
  const a = it && AUDS[it.aud], k = it && KINDS[it.kind];
  if (!a) why.push('受众键不认识：' + String(it && it.aud));
  if (!k) why.push('kind 只许 week／month：' + String(it && it.kind));
  if (a && it.book !== a.book) why.push('账键与受众不符（' + it.aud + ' 的账是 ' + a.book + '，稿里写 ' + String(it.book) + '）');
  const t = typeof (it && it.text) === 'string' ? it.text.trim() : '';
  if (t.length < MIN_LEN) why.push('正文为空或太短');
  if (t.length > MAX_LEN) why.push('正文超过 ' + MAX_LEN + ' 字');
  if (/(^|\n)\s*#|\*\*|^\s*\|.*\|/m.test(t)) why.push('不许用 Markdown 标题、加粗、表格');
  if (/仅供参考|以上建议|免责/.test(t)) why.push('不写免责话');
  bannedGate(t, (it && it.aud) + '/' + (it && it.kind)).forEach(w => why.push(w));
  if (!why.length) {
    const bad = o.unverified(t, [JSON.stringify(facts)], [], { today: o.today, noArith: true });
    if (bad.length) why.push('数不在备料里：' + bad.slice(0, 6).join('、'));
  }
  return why;
}

// ---- 后台入口：prep／write（只认无 OPENID；调用方已挡带 OPENID 的）----
// deps: { today(), inputsOf():Promise<inputs()>, get(id), set(id,data), unverified, done, fail, now }
async function handle(e, deps) {
  const d = deps, day = d.today();
  const act = String((e && e.action) || '');
  try {
    if (act === 'dailyBriefPrep') {
      const IN = await d.inputsOf(day);
      const 稿子 = [];
      Object.keys(AUDS).forEach(aud => Object.keys(KINDS).forEach(kind => 稿子.push({ aud, book: AUDS[aud].book, 受众: AUDS[aud].label, kind, 周期: KINDS[kind], 事实: IN[aud][kind], 程序句: programText(kind, IN[aud][kind]) })));
      return d.done({ day, 写作规矩: WRITE_RULE, 写入格式: '{ action:"dailyBriefWrite", day, by:"claude", items:[{ aud, book, kind, text }] }；aud／book／kind 照稿子里原样抄，text 是你写的文字；数核不过整次退回，重写一次后带 retry:true 再写', 稿子 });
    }
    if (act === 'dailyBriefWrite') {
      if (String(e.day || '') !== day) return d.fail('只写当天的稿（今天 ' + day + '）', { code: 'day' });
      const by = e.by === undefined ? 'claude' : String(e.by);
      if (!BYS[by]) return d.fail('by 只许 claude 或 muse', { code: 'by' });
      const items = Array.isArray(e.items) ? e.items : null;
      if (!items || !items.length || items.length > 8) return d.fail('items 要 1～8 条', { code: 'items' });
      const IN = await d.inputsOf(day), seen = {}, bad = [], good = [];
      items.forEach(it => {
        const key = (it && it.aud) + '|' + (it && it.kind);
        let why = [];
        if (seen[key]) why.push('同一受众同一周期重复');
        seen[key] = true;
        const facts = it && IN[it.aud] && IN[it.aud][it.kind];
        if (!facts) why = why.concat(vetItem(it, {}, { today: day, unverified: d.unverified }).filter(w => /不认识|只许/.test(w)));
        else why = why.concat(vetItem(it, facts, { today: day, unverified: d.unverified }));
        if (why.length) bad.push({ aud: it && it.aud, kind: it && it.kind, why }); else good.push({ it, facts });
      });
      if (bad.length && e.retry !== true) return d.fail('有 ' + bad.length + ' 份没过核，整次没写；改过后重写一次（带 retry:true）', { code: 'vet', bad });
      if (!good.length) return d.fail('没有一份过核，整次没写', { code: 'vet', bad });
      const now = typeof d.now === 'number' ? d.now : Date.now();
      for (const g of good) {
        const id = idOf(day, g.it.aud, g.it.kind, by), old = await d.get(id);
        await d.set(id, { day, aud: g.it.aud, book: AUDS[g.it.aud].book, kind: g.it.kind, by, text: g.it.text.trim(), pool: JSON.stringify(g.facts), createdAt: old && old.createdAt ? old.createdAt : now, updatedAt: now });
      }
      return d.done(Object.assign({ day, by, written: good.map(g => ({ aud: g.it.aud, kind: g.it.kind })) }, bad.length ? { dropped: bad } : {}));
    }
    return d.fail('不认识的 action');
  } catch (err) {
    console.error('dailyBrief 失败', act, String((err && err.message) || err).slice(0, 200));
    return d.fail('服务出错，稍后再试', { code: 'err' });
  }
}

// ---- 读：qDaily 按收件人取稿。返回 { text, from } 或 null ----
// day 必须是这份日报记录自己的 day（昨天的记录配昨天的稿）；账、受众、kind 都要对上；稿里的数再对着存稿时的事实核一遍
async function pick(deps, day, aud, kind) {
  const a = AUDS[aud];
  if (!a || !KINDS[kind]) return null;
  for (const by of ['claude', 'muse']) {
    let doc = null;
    try { doc = await deps.get(idOf(day, aud, kind, by)); } catch (e) { doc = null; }
    if (!doc || doc.day !== day || doc.aud !== aud || doc.book !== a.book || doc.kind !== kind || doc.by !== by) continue;
    const t = typeof doc.text === 'string' ? doc.text.trim() : '';
    if (t.length < MIN_LEN || t.length > MAX_LEN || typeof doc.pool !== 'string') continue;
    if (bannedGate(t, 'pick ' + aud + '/' + kind + '/' + by).length) continue;   // 已存的稿读时也过闸：不发、回落下一档；原稿不改写
    let bad = [1];
    try { bad = deps.unverified(t, [doc.pool], [], { today: day, noArith: true }); } catch (e) { bad = [1]; }
    if (bad.length) continue;
    return { text: t, from: by };
  }
  return null;
}
module.exports = { bannedGate, COLL, COLLS, AUDS, KINDS, WRITE_RULE, inputs, programText, audOf, vetItem, handle, pick, idOf, MAX_LEN };
