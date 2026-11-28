// -*- coding: utf-8 -*-
// d8086 · 问1241 看板读侧：①05:00 选稿后 marketBrief 的结构；②兜底顺序 Claude → Muse → 程序句（Claude 稿缺字段落 Muse，Muse 也缺落程序句）。
// 每条都有反证（改坏源码后必红）。只写 test_ 集合，不碰正式库、不碰钥匙。
// 运行：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d8086_q1241_board_read.js
'use strict';
require('./_tmpclean.js');
const fs = require('fs'), os = require('os'), path = require('path');
const CF = path.join(__dirname, '..', 'cloudfunctions', 'briefDesk');
const MBF = require(path.join(__dirname, '..', 'cloudfunctions', 'marketBrief', 'brief.js'));
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const TMPS = [];
function load(muts) {   // 复制整个 briefDesk 到临时目录，按 muts 改文本，从副本装；muts=[] 就是原样
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'q1241bd-')); TMPS.push(dir);
  fs.cpSync(CF, dir, { recursive: true });
  (muts || []).forEach(([fl, fr, tt]) => { const f = path.join(dir, fl), src = fs.readFileSync(f, 'utf8'); if (src.indexOf(fr) < 0) throw new Error('反证失效：' + fl + ' 里找不到「' + fr.slice(0, 40) + '」'); fs.writeFileSync(f, src.split(fr).join(tt)); });
  const r = f => require(path.join(dir, f));
  return { S: r('sim.js'), D: r('desk.js'), I: r('intake.js'), G: r('gate.js'), FB: r('fallback.js'), MB: r('mbshape.js') };
}
const DAY = '2026-12-10';   // 周四：不夹周报月报
const ctx = (L, d, hh, mm) => ({ d, test: true, day: DAY, now: L.D.atBj(DAY, hh, mm) });
// 备数 → 指定写稿方交 market_all3 → 挑稿 → 05:00 定稿；claudeDoc／museDoc 是函数(pack)→稿 或 null（不交）
async function flow(L, claudeDoc, museDoc, pre) {
  const d = L.S.memDb();
  await L.D.prepDay(Object.assign(ctx(L, d, 0, 30), { load: async () => L.S.fixture(DAY), types: ['market', 'daily'] }));
  if (pre) await pre(d);
  const pk = await d.get('test_brief_pack', DAY + '_market_all3'), r = {};
  if (claudeDoc) r.claude = await L.D.acceptPush(ctx(L, d, 1, 0), { slot: 'market_all3', writer: 'claude', doc: claudeDoc(pk) });
  if (museDoc) r.muse = await L.D.acceptPush(ctx(L, d, 4, 0), { slot: 'market_all3', writer: 'muse', doc: museDoc(pk) });
  await L.D.pickDay(ctx(L, d, 4, 30));
  r.before0500 = await d.get('test_market_briefs', DAY);   // 05:00 前看板读不到
  r.final = await L.D.finalizeDay(ctx(L, d, 5, 0));
  r.mb = await d.get('test_market_briefs', DAY);
  r.rec = await d.get('test_brief_final', DAY + '_market_all3');
  r.d = d; r.pk = pk;
  return r;
}
const withBrief = (L, tag) => pk => { const g = L.FB.doc(pk); g.title = DAY + '行情分析（' + tag + '）'; g.body = tag + '稿，数以备数为准。' + g.body.replace('这是程序按备数自动生成的简版。', ''); return g; };
const noBrief = (L, tag) => pk => { const g = withBrief(L, tag)(pk); delete g.brief; return g; };
const badBrief = (L, tag, edit) => pk => { const g = withBrief(L, tag)(pk); edit(g.brief); return g; };
const tryFlow = async (...a) => { try { return await flow(...a); } catch (e) { return { crash: true, claude: {}, rec: {}, mb: null }; } };
const copyDir = (src, muts) => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'q1241mb-')); TMPS.push(dir); fs.cpSync(src, dir, { recursive: true }); (muts || []).forEach(([fl, fr, tt]) => { const f = path.join(dir, fl), t0 = fs.readFileSync(f, 'utf8'); if (t0.indexOf(fr) < 0) throw new Error('反证失效：' + fl + ' 里找不到「' + fr.slice(0, 40) + '」'); fs.writeFileSync(f, t0.split(fr).join(tt)); }); return dir; };
const MBDIR = path.join(__dirname, '..', 'cloudfunctions', 'marketBrief');
const NOW = Date.parse('2026-12-10T04:00:00Z');
const wdoc = (extra) => Object.assign({ action: 'write', day: DAY, title: '螺纹钢窄幅震荡', body: '建龙挂牌价近一周持稳，专家观点偏稳，三家合计在库够卖十几周，建议按需补货不追高。', view: { dir: '持平', range: '3180～3260 元/吨' }, claims: [{ id: 'c1', text: '建龙挂牌价近期持平', sources: [{ type: 'self', title: '建龙近 20 期挂牌价', caliber: '按每期公布的挂牌价取，采购价＝指导价−103' }], nums: [], why: '把近几期的挂牌价排在一起看，数没变，所以说持平。' }], conclusion: { text: '价格暂时稳', refs: ['c1'] }, advice: { text: '按需补货，不追高', refs: ['c1'] } }, extra || {});
// 用 marketBrief 自己的 handle 跑一次写入：库里先有 seed 稿，返回{r, row}
async function mbWrite(B, seed, by) {
  const S = { market_briefs: seed ? [Object.assign({ _id: DAY }, seed)] : [], expert_views: [], prices: [], orders: [], users: [] };
  const deps = { now: NOW, openid: '', by, readAll: async c => (S[c] || []).slice(), getDoc: async (c, id) => (S[c] || []).find(x => x._id === id) || null, setDoc: async (c, id, data) => { const i = S[c].findIndex(x => x._id === id); const row = Object.assign({ _id: id }, data); if (i >= 0) S[c][i] = row; else S[c].push(row); }, latest: async () => null, findUsers: async () => [] };
  const r = await B.handle(wdoc(), deps); return { r, row: S.market_briefs[0] };
}
const DIRS = ['涨', '跌', '持平', '不明'];

(async () => {
  const L = load([]);
  console.log('— ①05:00 选稿后 marketBrief 的结构');
  const a = await flow(L, withBrief(L, 'Claude'), withBrief(L, 'Muse'));
  const mb = a.mb;
  ok(a.before0500 === null && !!mb, '05:00 前 marketBrief 没有当天稿，05:00 定稿后才有');
  ok(mb && mb.day === DAY && mb.by === 'desk' && mb.tier === 'claude' && mb.title === a.rec.title && mb.body === a.rec.body, 'marketBrief 当天稿＝挑中的 Claude 稿（标题、正文一致，by=desk，记档位）');
  ok(mb && DIRS.indexOf(mb.view.dir) >= 0 && /\S/.test(mb.view.range), 'view 有 dir、range');
  const ids = mb ? mb.claims.map(c => c.id) : [];
  ok(mb && mb.claims.length >= 1 && mb.claims.every(c => c.id && c.text && c.why && Array.isArray(c.nums) && c.sources.length >= 1 && c.sources.every(s => s.type === 'self')), 'claims ≥1 条，每条带 id、text、why、nums、self 来源');
  ok(mb && ['conclusion', 'advice'].every(k => mb[k].text && mb[k].refs.length && mb[k].refs.every(r => ids.indexOf(r) >= 0)), 'conclusion、advice 的 refs 都指向 claims 里的 id');
  ok(mb && Array.isArray(mb.layers) && mb.layers.length >= 1 && mb.layers.every(y => Number.isInteger(y.n) && y.name && y.head && y.cells.every(c => typeof c.v === 'number' && c.k) && y.refs.every(r => ids.indexOf(r) >= 0)), 'layers 每层有 n、name、head、数格（数字）、refs 指向 claims');
  const bw = mb ? MBF.checkWrite(Object.assign({}, mb), '2026-12-10') : null;
  ok(bw && bw.ok === true, '同一份结构通过 marketBrief 自己的写入形状校验（checkWrite），看板读到的就是它认的形状' + (bw && !bw.ok ? '：' + bw.error : ''));
  const keys = Object.keys(a.d.S).filter(k => Object.keys(a.d.S[k]).length).sort();
  ok(keys.join() === 'test_brief_draft,test_brief_final,test_brief_log,test_brief_pack,test_market_briefs', '只写 test_ 集合，且 market_briefs 里只有当天一份：' + Object.keys(a.d.S.test_market_briefs || {}).join());
  ok(a.final.market && a.final.market.written === true, '定稿结果里报「已写 marketBrief」');
  // 日报、别的受众的行情稿不进 marketBrief
  const d2 = a.d; const docs = Object.keys(d2.S.test_market_briefs);
  ok(docs.length === 1 && docs[0] === DAY, '日报稿和其他受众（trade、cs、hq）的行情稿不写 marketBrief（全员看的只发三家全看那一份）');
  // 先到为准：当天已有别路写的，不覆盖；自己写的重入不重复
  const keep = await flow(L, withBrief(L, 'Claude'), null, async d => { await d.set('test_market_briefs', DAY, { day: DAY, title: '别路稿', by: 'mac' }); });
  ok(keep.mb.by === 'mac' && keep.final.market.written === false, '当天已有别路（mac）写的稿，不覆盖（先到为准，同 marketBrief 的 write）');
  const again = await L.D.finalizeDay(ctx(L, a.d, 5, 5));
  ok(again.market.written === true && (await a.d.get('test_market_briefs', DAY)).createdAt === mb.createdAt, '重入定稿只更新不重复，createdAt 不变');
  // 反证①
  console.log('— 反证①：改坏一处，对应断言必红');
  let m = load([['desk.js', "const f = fs.filter(x => x.slot === MB_SLOT)[0];", "const f = fs.filter(x => x.slot === 'market_cs')[0];"]]);
  let r = await flow(m, withBrief(m, 'Claude'), null);
  ok(!(r.mb && r.mb.tier === 'claude'), '反证：发布的不是三家全看那份 → marketBrief 读不到，上面断言变红');
  m = load([['desk.js', "if (old && old.by !== 'desk') return", "if (false) return"]]);
  r = await flow(m, withBrief(m, 'Claude'), null, async d => { await d.set('test_market_briefs', DAY, { day: DAY, title: '别路稿', by: 'mac' }); });
  ok(r.mb.by === 'desk', '反证：去掉「先到为准」→ 别路稿被覆盖，上面断言变红');
  m = load([['desk.js', "const b = MB.shape(f.brief);", "const b = { view: { dir: 'x', range: '' }, claims: [], conclusion: {}, advice: {} };"]]);
  r = await flow(m, withBrief(m, 'Claude'), null);
  ok(!(r.mb && ['涨', '跌', '持平', '不明'].indexOf(r.mb.view.dir) >= 0 && r.mb.claims.length >= 1), '反证：写进去的不是选中稿的结构 → 结构断言变红');
  m = load([['desk.js', "if (ctx.now < atBj(ctx.day, 5, 0)) return { ok: false, error: '05:00 前不定稿' };", ""]]);
  const t0 = await (async () => { const d = m.S.memDb(); await m.D.prepDay(Object.assign(ctx(m, d, 0, 30), { load: async () => m.S.fixture(DAY), types: ['market'] })); await m.D.finalizeDay(ctx(m, d, 3, 0)); return d.get('test_market_briefs', DAY); })();
  ok(!!t0, '反证：去掉 05:00 到点限制 → 03:00 就写进 marketBrief，「05:00 前读不到」变红');

  console.log('— ②兜底顺序 Claude → Muse → 程序句');
  const t = async (cD, mD, want, label) => { const x = await flow(L, cD, mD); ok(x.rec && x.rec.tier === want && x.mb && x.mb.title === x.rec.title, label + '：挑中「' + want + '」，marketBrief 用的是这一档'); return x; };
  await t(withBrief(L, 'Claude'), withBrief(L, 'Muse'), 'claude', 'Claude 稿齐全');
  const c1 = await t(noBrief(L, 'Claude'), withBrief(L, 'Muse'), 'muse', 'Claude 稿缺 brief 整块 → 落 Muse');
  ok(c1.claude.result === 'rejected' && c1.claude.codes.indexOf('brief') >= 0 && c1.rec.why.claude && c1.rec.why.claude.拒收.indexOf('brief') >= 0, '  Claude 稿被拒（码 brief），原因记进 why');
  const fields = [['view.dir', b => { b.view.dir = '大涨'; }], ['claims', b => { b.claims = []; }], ['claims.sources', b => { b.claims[0].sources = []; }], ['conclusion.refs', b => { b.conclusion.refs = ['c99']; }], ['advice', b => { delete b.advice; }], ['layers.cells.v', b => { b.layers[0].cells[0].v = 99999.5; }], ['layers.refs', b => { b.layers[0].refs = ['c99']; }]];
  for (const [nm, ed] of fields) {
    const x = await flow(L, badBrief(L, 'Claude', ed), withBrief(L, 'Muse'));
    ok(x.rec.tier === 'muse' && x.claude.result === 'rejected', 'Claude 稿 ' + nm + ' 不合格 → 落 Muse（被拒，不进看板）');
  }
  const fx = await flow(L, badBrief(L, 'Claude', b => { b.claims[0].sources[0].title = '待核数据'; }), withBrief(L, 'Muse'));
  ok(fx.rec.tier === 'muse' && fx.claude.result === 'rejected', '来源标题里带「待核」（问1166）→ Claude 稿被拒，落 Muse');
  const fy = await flow(L, badBrief(L, 'Claude', b => { delete b.claims[0].sources[0].title; }), withBrief(L, 'Muse'));
  ok(fy.rec.tier === 'muse', '自家来源缺 title → Claude 稿被拒（与 marketBrief 写入口一致）');
  const fz = await flow(L, null, withBrief(L, 'Muse'), async d => { await d.set('test_brief_draft', DAY + '_market_all3_claude', { day: DAY, slot: 'market_all3', writer: 'claude', type: 'market', title: '旧稿', body: '部署前入库的旧草稿没有结构。' }); });
  ok(fz.rec.tier === 'muse' && !!fz.mb && fz.mb.claims.length >= 1, '部署前入库的旧 Claude 草稿没有 brief → 跳过落 Muse，看板仍有稿');
  await t(noBrief(L, 'Claude'), noBrief(L, 'Muse'), 'program', 'Claude、Muse 稿都缺 brief → 落程序句');
  const p2 = await t(null, null, 'program', '两档都没交');
  ok(p2.mb.claims.length >= 1 && p2.mb.layers.length >= 1 && DIRS.indexOf(p2.mb.view.dir) >= 0, '  程序句也带完整 marketBrief 结构（看板不空）');
  const p3 = await flow(L, badBrief(L, 'Claude', b => { b.view.dir = '大涨'; }), badBrief(L, 'Muse', b => { b.claims[0].nums = [987654.321]; }));
  ok(p3.rec.tier === 'program', 'Claude 方向不合格、Muse 数不在备数包 → 两档都被拒 → 程序句');
  // 程序句自己必过自己的判分
  ok(L.G.check(p2.pk, L.FB.doc(p2.pk)).ok === true, '程序句过 gate（含结构）');
  // 反证②
  console.log('— 反证②：改坏一处，兜底顺序断言必红');
  m = load([['gate.js', "if (pack.type === 'market') MB.checkBrief(doc.brief, pl, { title, body }).forEach(r => add(r.code, r.msg));", ""]]);
  r = await tryFlow(m, noBrief(m, 'Claude'), withBrief(m, 'Muse'));
  ok(r.crash || r.rec.tier !== 'muse' || r.claude.result === 'accepted', '反证：gate 不查 brief → 缺字段的 Claude 稿被收，没落 Muse，上面断言变红');
  m = load([['mbshape.js', "if (!brief || typeof brief !== 'object' || Array.isArray(brief)) { add('行情稿缺 brief 结构'); return rs; }", "if (!brief || typeof brief !== 'object' || Array.isArray(brief)) { return rs; }"]]);
  r = await tryFlow(m, noBrief(m, 'Claude'), withBrief(m, 'Muse'));
  ok(r.crash || r.claude.result === 'accepted' || !r.mb, '反证：「缺整块 brief」放过 → Claude 稿被收（或看板写不出），断言变红');
  m = load([['desk.js', "const WRITERS = ['claude', 'muse'];", "const WRITERS = ['muse', 'claude'];"]]);
  r = await tryFlow(m, withBrief(m, 'Claude'), withBrief(m, 'Muse'));
  ok(r.rec.tier === 'muse', '反证：顺序改成 Muse 在前 → 两档都齐时挑了 Muse，「Claude 稿齐全挑 claude」变红');
  m = load([['desk.js', "const fd = FB.doc(p); doc = { title: fd.title, body: fd.body, brief: fd.brief };", "const fd = FB.doc(p); doc = { title: fd.title, body: fd.body };"]]);
  r = await tryFlow(m, null, null);
  ok(!r.mb, '反证：程序句不带结构 → marketBrief 写不出，「程序句也带完整结构」变红');


  console.log('— ③审核裁①：档次 Claude ＞ Muse ＞ 程序句，先到为准只在同档内');
  { const B = require(path.join(MBDIR, 'brief.js'));
    const lo = await mbWrite(B, { day: DAY, title: '程序句', by: 'desk', tier: 'program' }, 'mac');
    ok(lo.r.ok && !lo.r.skipped && lo.row.by === 'mac' && lo.row.title === '螺纹钢窄幅震荡', '看板已有 05:00 程序句兜底稿，后到的 Claude 稿（mac 路）替换它');
    const mu = await mbWrite(B, { day: DAY, title: 'Muse稿', by: 'desk', tier: 'muse' }, 'cloud');
    ok(mu.r.ok && !mu.r.skipped && mu.row.by === 'cloud', '已有 Muse 档稿，后到的 Claude 稿（cloud 路）替换它');
    const cl = await mbWrite(B, { day: DAY, title: 'Claude稿', by: 'desk', tier: 'claude' }, 'mac');
    ok(cl.r.ok && cl.r.skipped === true && cl.row.title === 'Claude稿', '已有 desk 写的 Claude 档稿，同档后到的不覆盖（同档先到为准）');
    const mc = await mbWrite(B, { day: DAY, title: 'cloud稿', by: 'cloud' }, 'mac');
    ok(mc.r.skipped === true && mc.row.by === 'cloud', '已有 cloud 路 Claude 稿，mac 路后到不覆盖（同档先到为准，原规矩不变）');
    // desk 自己：低档不顶掉高档，高档替换低档
    const hi = await flow(L, withBrief(L, 'Claude'), null, async d => { await d.set('test_market_briefs', DAY, { day: DAY, title: 'Muse旧', by: 'desk', tier: 'muse', createdAt: 1 }); });
    ok(hi.mb.tier === 'claude' && hi.mb.title !== 'Muse旧' && hi.final.market.written === true, 'desk 自己：旧的是 Muse 档，新选中 Claude 档 → 替换');
    const lw = await flow(L, null, null, async d => { await d.set('test_market_briefs', DAY, { day: DAY, title: 'Claude旧', by: 'desk', tier: 'claude', createdAt: 1 }); });
    ok(lw.mb.title === 'Claude旧' && lw.final.market.written === false, 'desk 自己：旧的是 Claude 档，新选中程序句 → 低档不顶掉高档');
    // 反证
    let mm = require(path.join(copyDir(MBDIR, [['brief.js', "&& !(old.by === 'desk' && old.tier !== 'claude')", ""]]), 'brief.js'));
    const rr = await mbWrite(mm, { day: DAY, title: '程序句', by: 'desk', tier: 'program' }, 'mac');
    ok(rr.r.skipped === true, '反证：marketBrief 改回无差别先到为准 → 程序句稿挡住 Claude 稿，上面断言变红');
    const x1 = load([['desk.js', "if (old && old.by === 'desk' && (TIER_RANK[old.tier] || 0) > (TIER_RANK[f.tier] || 0)) return", "if (false) return"]]);
    const xr = await flow(x1, null, null, async d => { await d.set('test_market_briefs', DAY, { day: DAY, title: 'Claude旧', by: 'desk', tier: 'claude', createdAt: 1 }); });
    ok(xr.mb.title !== 'Claude旧', '反证：desk 去掉档次比较 → 程序句顶掉了 Claude 稿，上面断言变红'); }

  console.log('— ④审核裁②：desk 路也查行业黑话（词表同 marketBrief，只更严）');
  { const BM = require(path.join(MBDIR, 'brief.js'));
    ok(JSON.stringify(L.MB.JARGON) === JSON.stringify(BM.JARGON), '黑话词表与 marketBrief/brief.js 的 JARGON 逐字一致（漂移即红）');
    const jb = (nm, ed) => badBrief(L, 'Claude', ed);
    for (const [nm, ed] of [['claims.text', b => { b.claims[0].text = b.claims[0].text + '，盘面偏强'; }], ['conclusion', b => { b.conclusion.text = '中枢上移，按需补货'; }], ['layers.head', b => { b.layers[0].head = '库龄偏长'; }]]) {
      const x = await flow(L, jb(nm, ed), withBrief(L, 'Muse'));
      ok(x.claude.result === 'rejected' && x.claude.codes.indexOf('brief') >= 0 && x.rec.tier === 'muse', '黑话出现在 ' + nm + ' → Claude 稿被拒，落 Muse');
    }
    const ti = await flow(L, pk => { const g = withBrief(L, 'Claude')(pk); g.body += '。现在贴水较深。'; return g; }, withBrief(L, 'Muse'));
    ok(ti.claude.result === 'rejected' && ti.rec.tier === 'muse', '黑话出现在正文 → Claude 稿被拒，落 Muse');
    const qt = await flow(L, badBrief(L, 'Claude', b => { b.claims[0].text = b.claims[0].text + '。专家说「盘面偏强」，意思是价格有上涨势头'; }), withBrief(L, 'Muse'));
    ok(qt.rec.tier === 'claude', '引号里的专家原话后面紧跟「意思是」白话解释 → 放行（同 marketBrief）');
    const qn = await flow(L, badBrief(L, 'Claude', b => { b.claims[0].text = b.claims[0].text + '。专家说「盘面偏强」'; }), withBrief(L, 'Muse'));
    ok(qn.rec.tier === 'muse', '引号里有黑话、没有白话解释 → 拒收（同 marketBrief）');
    const gm = load([['mbshape.js', "if (jg.length) add(", "if (false) add("]]);
    const gr = await flow(gm, badBrief(gm, 'Claude', b => { b.claims[0].text = b.claims[0].text + '，盘面偏强'; }), withBrief(gm, 'Muse'));
    ok(gr.rec.tier === 'claude', '反证：去掉黑话检查 → 带黑话的 Claude 稿被收，上面断言变红'); }

  TMPS.forEach(dd => { try { fs.rmSync(dd, { recursive: true, force: true }); } catch (e) {} });
  console.log('\n结果：' + (bad ? '❌ ' + bad + ' 项不过（共 ' + n + ' 项）' : '✅ 全部通过（共 ' + n + ' 项）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
