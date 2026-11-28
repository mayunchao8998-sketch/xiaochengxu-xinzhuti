// d3482：2026-10-24 本机审查＋隔离审查修复钉点（问092 收口）——每项配撤修反证
// ① aiask 输入框只一个 textarea.inp（136f631f 并集带回旧框）　② 重点输入不在打字时清洗（打不出空格）
// ③ 续写会话保留 sum.focus　④ 按归档筛时不被前 60 条挤掉　⑤ 历史分区空态 segNone
// ⑥ 分享给看不了全部金额的人：沾金额的回合，不带吨／件／天的数全遮；万/亿也遮、万吨不遮；全额可见者原样　⑦ 结算回填备注封顶 2000 字
const L = require('./lib_d313x.js');
const { ok, src } = L;
const MUTS = {
  dupInp: ['miniprogram/pages/aiask/index.wxml', '<textarea disable-default-padding class="inp"', '<textarea class="inp" value="{{input}}"></textarea><textarea disable-default-padding class="inp"'],
  focusTrim: ['miniprogram/pages/aiask/hist/sess/index.js', "String(e.detail.value == null ? '' : e.detail.value).slice(0, X6.FOCUS_MAX || 40)", 'X6.cleanFocus(e.detail.value)'],
  sumFocus: ['cloudfunctions/ai/history.js', 'sumOf(turns, cur.sum && cur.sum.focus)', 'sumOf(turns)'],
  archList: ['cloudfunctions/ai/history.js', '.limit(byArch ? MAX_SESS + 20 : LIST_N)', '.limit(LIST_N)'],
  segNone: ['miniprogram/pages/aiask/hist/index.js', 'segNone: !q && !!all.length && !(v.groups || []).length, ', ''],
  shareGet: ['cloudfunctions/ai/histx.js', 'map(t => scrubShare(me, view(t)))', 'map(t => scrubTurn(me, view(t)))'],
  shareFork: ['cloudfunctions/ai/histx.js', 'map(t => scrubShare(me, bare(t)))', 'map(t => scrubTurn(me, bare(t)))'],
  shareHit: ['cloudfunctions/ai/histx.js', '{ q: maskNums(s.q), text: maskNums(s.text), cells }', '{ q: s.q, text: s.text, cells }'],
  keepQty: ['cloudfunctions/ai/histx.js', ': QTY_KEY.test(k) ? c :', ': false ? c :'],
  cellNum: ['cloudfunctions/ai/histx.js', ': { k: c.k, v: maskNums(c.v) }; });', ': c; });'],
  fupsDrop: ['cloudfunctions/ai/histx.js', "if ('fups' in o) o.fups = [];", ''],
  titleMask: ['cloudfunctions/ai/histx.js', ': maskNums(maskMoney(v));', ': String(v == null ? \'\' : v);'],
  titleList: ['cloudfunctions/ai/histx.js', 'title: shareTitle(me, s.title), who:', "title: s.title || '', who:"],
  apwUnit: ['cloudfunctions/api/index.js', "planSigners('', p)) {   // 2026-10-24", "bossSigners('', docUnit(p))) {   // 2026-10-24"],
  apwTag: ['cloudfunctions/api/index.js', "noticeState('plan', p), unit: planUnit(p) }, now);", "noticeState('plan', p), unit: docUnit(p) }, now);"],
  wan: ['cloudfunctions/ai/histx.js', '(?=万元|元|亿|万(?!吨))', '(?=万元|元)'],
  kw: ['cloudfunctions/ai/histx.js', '|盈亏|亏损|盈利|欠款|进货)', ')'],
  note: ['cloudfunctions/settle/index.js', "priceLogs.join('；')).slice(0, 2000)", "priceLogs.join('；'))"],
};
L.mutate(MUTS);

// ① 只一个输入框，且带 cursor／focus
const wx = src('miniprogram/pages/aiask/index.wxml');
const inps = wx.match(/<textarea\b[^>]*\bclass="inp"[^>]*>/g) || [];
ok(inps.length === 1, '① aiask 页 textarea.inp 只有一个（实 ' + inps.length + '）');
ok(inps.length === 1 && /cursor="\{\{cur\}\}"/.test(inps[0]) && /focus="\{\{focusIn\}\}"/.test(inps[0]), '① 留下的是带 cursor／focus 的那一个');

// ② 重点输入：只截长不清洗
const sj = src('miniprogram/pages/aiask/hist/sess/index.js');
const fl = (sj.match(/focusInput\(e\)[^\n]*/) || [''])[0];
ok(!!fl && fl.indexOf('cleanFocus') < 0 && fl.indexOf('.slice(0, X6.FOCUS_MAX') >= 0, '② focusInput 输入时只截长、不 cleanFocus');
ok(/cleanFocus/.test(sj), '② 清洗仍在（提交压缩时用 cleanFocus）');

// 模拟集合
function mkColl(rows) {
  let seq = rows.length;
  const match = (x, c) => Object.keys(c).every(k => x[k] === c[k]);
  const q = (c, ord, n) => ({
    orderBy: (f, d) => q(c, [f, d], n), limit: m => q(c, ord, m),
    get: async () => { let a = rows.filter(x => match(x, c)); if (ord) a = a.slice().sort((p, r) => ord[1] === 'desc' ? r[ord[0]] - p[ord[0]] : p[ord[0]] - r[ord[0]]); return { data: a.slice(0, n == null ? 20 : n) }; },
  });
  return {
    rows, where: c => q(c, null, null),
    doc: id => ({ update: async ({ data }) => { const x = rows.find(r => r._id === id); Object.assign(x, data); }, remove: async () => { const i = rows.findIndex(r => r._id === id); if (i >= 0) rows.splice(i, 1); } }),
    add: async ({ data }) => { rows.push(Object.assign({ _id: 'n' + (++seq) }, data)); },
  };
}
(async () => {
  const H = require('../cloudfunctions/ai/history.js');
  const me = { _openid: 'oA', role: 'sales', orgUnit: '建投物贸' };
  const sc = H.scopeOf(me);
  // ③ 续写保留重点
  const c3 = mkColl([{ _id: 's1', openid: 'oA', scope: sc, sid: 'sidAAAA0001', turns: [{ q: '一', text: '甲' }], sum: { block: '', dropped: 0, n: 1, focus: '保留 盘螺 价差' }, upd: 1 }]);
  const r3 = await H.save(c3, me, 'sidAAAA0001', '二问', { text: '乙答' });
  const s3 = c3.rows.find(x => x._id === 's1');
  ok(r3 === true && s3.turns.length === 2, '③ 续写成功');
  ok(s3.sum && s3.sum.focus === '保留 盘螺 价差', '③ 续写后 sum.focus 原样保留（实 ' + JSON.stringify(s3.sum && s3.sum.focus) + '）');

  // ④ 70 条较新已归档＋5 条较旧未归档：arch:false 要拿到 5 条
  const rows4 = [];
  for (let i = 0; i < 70; i++) rows4.push({ _id: 'a' + i, openid: 'oA', scope: sc, sid: 'sidARCH' + String(i).padStart(4, '0'), arch: true, turns: [], upd: 1000 + i, updDay: '2026-10-01' });
  for (let i = 0; i < 5; i++) rows4.push({ _id: 'b' + i, openid: 'oA', scope: sc, sid: 'sidLIVE' + String(i).padStart(4, '0'), turns: [], upd: 100 + i, updDay: '2026-09-01' });
  const l4 = await H.list(mkColl(rows4), me, { arch: false });
  ok(l4.length === 5 && l4.every(x => !x.arch), '④ arch:false 不被前 60 条已归档挤掉（实 ' + l4.length + ' 条）');
  const l4b = await H.list(mkColl(rows4), me, { arch: true });
  ok(l4b.length === 60, '④ arch:true 仍封顶 60 条（实 ' + l4b.length + '）');
  const l4c = await H.list(mkColl(rows4), me);
  ok(l4c.length === 60, '④ 不给 arch 照旧前 60 条（实 ' + l4c.length + '）');

  // ⑤ segNone
  const hj = src('miniprogram/pages/aiask/hist/index.js'), hw = src('miniprogram/pages/aiask/hist/index.wxml');
  ok(/segNone: !q && !!all\.length && !\(v\.groups \|\| \[\]\)\.length/.test(hj), '⑤ render 算 segNone（有会话、未搜索、本分区空）');
  ok(/wx:if="\{\{ready && !err && segNone && tab !== 3\}\}">暂无对话</.test(hw), '⑤ 分区空态出「暂无对话」');

  // ⑥ 分享遮挡
  const X = require('../cloudfunctions/ai/histx.js');
  const sales = { role: 'sales', orgUnit: '建投物贸' }, admin = { role: 'admin' };
  const t1 = { q: '这批现在卖划算吗', text: '现在卖盈亏 +4100，压 30 天 3965', cells: [{ k: '盈亏', v: '+4100' }, { k: '吨数', v: '12.000' }] };
  const o1 = X.scrubShare(sales, t1);
  ok(o1.text.indexOf('4100') < 0 && o1.text.indexOf('3965') < 0, '⑥ 沾金额回合：「现在卖 4100」「压 30 天 3965」两个钱数都遮（实 ' + o1.text + '）');
  ok(o1.text.indexOf('30 天') >= 0, '⑥ 天数照留');
  ok(o1.cells[0].v === '***' && o1.cells[1].v === '12.000', '⑥ 数格：盈亏遮、吨数照留');
  const o1b = X.scrubShare(sales, { q: '卖 3560 行不行', text: '可以，86.400 吨', cells: [] });
  ok(o1b.q.indexOf('3560') < 0 && o1b.text.indexOf('86.400') >= 0, '⑥ 问句里的钱数也遮、吨数照留（实 ' + o1b.q + '｜' + o1b.text + '）');
  const t2 = { q: '库位在哪', text: '在 3 号库 A 区，10 万吨级码头旁', cells: [{ k: '库位', v: 'A-3' }] };
  const o2 = X.scrubShare(sales, t2);
  ok(o2.text.indexOf('10 万吨') >= 0 && o2.text.indexOf('3 号库') < 0 && o2.cells[0].v.indexOf('3') < 0, '⑥ 白名单：只留吨／件／天／车的数，其余数一律遮（实 ' + o2.text + '｜' + o2.cells[0].v + '）');
  const leak = ['可用现金 125000', '保本线 3965/吨', '建龙出厂 3862，到太原 3955', '让利 10，运费 93'];
  leak.forEach(q => { const o = X.scrubShare(sales, { q, text: q, cells: [] }); ok(!/\d/.test(o.q) && !/\d/.test(o.text), '⑥ 关键词外的钱数也遮：' + q + '（实 ' + o.text + '）'); });
  const o3 = X.scrubShare(sales, { q: '看下', text: '好', cells: [{ k: '预付', v: '125000' }, { k: '已用', v: '3,200.00' }, { k: '件数', v: '120' }, { k: '吨数', v: '86.400' }], fups: [{ q: '调到 4100 呢' }] });
  ok(o3.cells[0].v === '***' && o3.cells[1].v === '***', '⑥ 数格：非数量键（预付、已用）的数也遮（实 ' + o3.cells[0].v + '｜' + o3.cells[1].v + '）');
  ok(o3.cells[2].v === '120' && o3.cells[3].v === '86.400', '⑥ 数格：件数、吨数照留');
  ok(Array.isArray(o3.fups) && o3.fups.length === 0, '⑥ 追问胶囊不带进分享');
  const ti = X.shareTitle(sales, '这批卖 3560 还是压 30 天'), ta = X.shareTitle(admin, '这批卖 3560');
  ok(ti.indexOf('3560') < 0 && ti.indexOf('30 天') >= 0 && ta === '这批卖 3560', '⑥ 分享标题按收件人岗位遮（实 ' + ti + '）');
  ok((xs0 => /title: shareTitle\(me, s\.title\), who:/.test(xs0) && /return \{ key: String\(p\.s\._id\), title: shareTitle\(me, p\.s\.title\)/.test(xs0) && /const src = \{ sid: p\.x\.sid, title: shareTitle\(me, p\.s\.title\)/.test(xs0))(src('cloudfunctions/ai/histx.js')), '⑥ 列表、打开、复制三处标题都过 shareTitle');
  ok(X.scrubShare(admin, t1) === t1, '⑥ 全额可见者原样');
  const m1 = X.maskMoney('欠款 12.5 万'), m2 = X.maskMoney('总额度 500 万，已用 320 万'), m3 = X.maskMoney('到港 10 万吨'), m4 = X.maskMoney('亏损 3 万');
  ok(m1.indexOf('12.5') < 0, '⑥ 「欠款 12.5 万」遮掉（实 ' + m1 + '）');
  ok(m2.indexOf('500') < 0 && m2.indexOf('320') < 0, '⑥ 两个「万」都遮（实 ' + m2 + '）');
  ok(m3.indexOf('10') >= 0, '⑥ 「10 万吨」不遮（实 ' + m3 + '）');
  ok(m4.indexOf('3') < 0, '⑥ 「亏损 3 万」遮掉（实 ' + m4 + '）');
  const xs = src('cloudfunctions/ai/histx.js');
  ok(/map\(t => scrubShare\(me, view\(t\)\)\)/.test(xs), '⑥ sharedGet 走 scrubShare');
  ok(/map\(t => scrubShare\(me, bare\(t\)\)\)/.test(xs), '⑥ sharedFork 走 scrubShare');
  const KW = (xs.match(/const MONEY_KW = '([^']+)'/) || [])[1] || '';
  ok(['盈亏', '亏损', '盈利', '欠款', '进货'].every(w => KW.indexOf(w) >= 0), '⑥ MONEY_KW 含 盈亏 亏损 盈利 欠款 进货');

  // ⑧ L406 盯审批：寄存计划提醒发货主单位领导（10-15 裁定）
  const apw = (s0 => s0.slice(s0.indexOf('async function apwSweep('), s0.indexOf('function oosRank(')))(src('cloudfunctions/api/index.js'));
  ok(/planSigners\('', p\)/.test(apw) && /unit: planUnit\(p\)/.test(apw) && !/docUnit\(/.test(apw), '⑧ apwSweep 收件人（问499 复查10：planSigners，内部按 planUnit）与提醒单位都按 planUnit');
  ok(/unit: planUnit\(p\) \}, now\)/.test(apw), '⑧ 提醒记的单位＝planUnit');

  // ⑦ 结算回填备注封顶
  ok(src('cloudfunctions/settle/index.js').indexOf("priceLogs.join('；')).slice(0, 2000)") >= 0, '⑦ 结算回填 note 封顶 2000 字');

  L.done(__filename, MUTS);
})().catch(e => { console.log('失败 异常 ' + (e && e.stack || e)); process.exit(1); });
