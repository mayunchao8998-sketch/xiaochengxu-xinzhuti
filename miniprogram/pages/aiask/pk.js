// 问168 选项归一：服务端下发的 pick（带 pid／oid，calls 不下发）与本地拼的备用选项，统一成 pick-list 能画的一组行。
// 注意：导出清单的旧字段 pick 带 items，这里的新 pick 带 opts，前端用 pk 字段承接，互不混用。
const ACTS = ['send', 'go', 'fill', 'cancel', 'confirm'];
const GO_OK = ['/pages/plan/index', '/pages/list/index', '/pages/prices/index'];
const PID_MAX = 6000;   // 问557：与服务端 cloudfunctions/ai/pickstore.js verify 的 pid.length > 6000 同值；曾截到 400，签名必对不上、点选回「选项已失效」
const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
function ofServer(p) {
  if (!p || typeof p !== 'object' || !Array.isArray(p.opts) || !p.opts.length) return null;
  const opts = p.opts.filter(o => o && typeof o.oid === 'string' && o.oid && typeof o.t === 'string' && o.t && ACTS.indexOf(o.act) >= 0)
    .slice(0, 6).map(o => ({ oid: o.oid.slice(0, 32), t: o.t.slice(0, 40), send: str(o.send, 1000), act: o.act, go: GO_OK.indexOf(o.go) >= 0 ? o.go : '', tone: o.tone === 'rec' || o.tone === 'mute' ? o.tone : '', mode: str(o.mode, 8) }));
  if (!opts.length) return null;
  const kind = ['ask', 'next', 'confirm'].indexOf(p.kind) >= 0 ? p.kind : 'next';
  const r = { kind, lead: str(p.lead, 200), pid: str(p.pid, PID_MAX), opts };
  const qs = kind === 'confirm' ? [] : cardsOf(p.questions);
  if (qs.length) { r.questions = qs; r.total = qs.length; }
  return r;
}
// 问1191 提问卡：服务端 questions[] 归一。每题 ≤6 项；说明 desc 只认服务端程序拼的（≤60 字）；老服务端没有 questions 就返回空，照旧画选项行
function cardsOf(qs) {
  if (!Array.isArray(qs)) return [];
  return qs.slice(0, 4).map((q, i) => {
    if (!q || typeof q !== 'object' || !Array.isArray(q.opts)) return null;
    const os = q.opts.filter(o => o && typeof o.oid === 'string' && o.oid && typeof o.t === 'string' && o.t && ACTS.indexOf(o.act) >= 0)
      .slice(0, 6).map(o => ({ oid: o.oid.slice(0, 32), t: o.t.slice(0, 40), desc: str(o.desc, 60), send: str(o.send, 1000), act: o.act, go: GO_OK.indexOf(o.go) >= 0 ? o.go : '', tone: o.tone === 'rec' ? 'rec' : '' }));
    if (!os.length) return null;
    const oth = q.other && q.other.on === true;
    const sk = q.skip && q.skip.on === true;
    return { qid: str(q.qid, 16) || 'q' + (i + 1), header: str(q.header, 12), lead: str(q.lead, 200), opts: os,
      other: oth ? { ph: str(q.other.ph, 12) || '自己填' } : null,
      skip: sk ? { t: str(q.skip.t, 6) || '跳过', oid: typeof q.skip.oid === 'string' ? q.skip.oid.slice(0, 32) : '' } : null };
  }).filter(Boolean);
}
// 本地备用：没有服务端 pick 时，把老的几路（候选、追问、安全附带的去处）并成一组；pid 为空＝点了就是一次普通提问
function local(parts) {
  const opts = [];
  const add = (t, o) => { if (t && opts.length < 4 && !opts.some(x => x.t === t)) opts.push(Object.assign({ oid: 'l' + opts.length, t: String(t).slice(0, 40), send: '', act: 'send', go: '', tone: '', mode: '' }, o)); };
  (parts.cands || []).forEach((c, i) => add(c, { send: c, tone: i === 0 ? 'rec' : '' }));
  (parts.fups || []).forEach(f => { if (f.q) add(f.t, { send: f.q }); else if (f.go) add(f.t, { act: 'go', go: f.go }); });
  (parts.alts || []).forEach(x => { if (x.q) add(x.t, { send: x.q }); else if (GO_OK.indexOf(x.go) >= 0) add(x.t, { act: 'go', go: x.go }); });
  if (parts.go && GO_OK.indexOf(parts.go) >= 0) add('去价格页', { act: 'go', go: parts.go });
  (parts.sug || []).forEach(s => add(s.label, { act: 'quick', send: s.key }));
  // 问401 甲版（11-01）：模式行不再进 pick-list，换模式只走「重新回答」菜单（rtMenuPick）；候选、追问、去处照旧
  return opts.length ? { kind: 'next', lead: '', pid: '', opts } : null;
}
// 问798②：追问／澄清类回答的正文与选项标题（lead）是同一句时只显示一次——正文已有，就去掉选项组的标题（只比文字本身，忽略空白与标点，不认具体句子）
const flat = v => String(v || '').replace(/[\s，。！？、；：,.!?;:「」『』“”"'（）()]/g, '');
function dedupLead(pk, text) {
  if (!pk || !pk.lead || (Array.isArray(pk.questions) && pk.questions.length)) return pk;   // 问1191：提问卡自带问句作卡头，不去重（正文那句由页面清掉）
  const a = flat(pk.lead), b = flat(text);
  if (a && b && (a === b || b.indexOf(a) >= 0)) return Object.assign({}, pk, { lead: '' });
  return pk;
}
// 问1191：反问的正文就是卡头那句时，正文留空只画卡（只比文字本身，忽略空白与标点）
function cardHead(pk, text) {
  if (!pk || !Array.isArray(pk.questions) || !pk.questions.length) return false;
  const a = flat(pk.questions[0].lead), b = flat(text);
  return !!(a && b && a === b);
}
module.exports = { ofServer, local, GO_OK, dedupLead, cardHead };
