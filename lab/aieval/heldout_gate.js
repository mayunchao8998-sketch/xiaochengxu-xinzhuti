// 问155-04／问033／问195-训练：留出卷判分脚本（机制，不跑真模型）
//   留出卷 = 训练里不许看的考卷，每 10 轮只看分（N/M，不看逐题）；取总题的 20% 留出，抽样用固定种子。
//   基线 heldout_baseline.json：每卷 题集文件的 sha256、题数、当前最好分、硬目标 18/20、上次看分的轮次。
//   规矩：①分数只许升不许降：低于基线 → 红（退出 1）②硬目标 18/20 未到 → 只报「未达」，不判错 ③轮次必须是 10 的倍数且大于上次
//        ④留出卷题目被改（sha 不符）或题数变 → 红 ⑤留出卷与同功能其余题集的 id／题面重叠 → 红 ⑥基线里目标被调低 → 红
//        ⑦--update 只许升基线，不许降。比例（留出占总题 20%）只报不判。
// 问350 并入（任务 A）：真调卷 paper350.json（单轮）／paper350m.json（多轮）由 gen_paper350.js 按固定种子切出 20% 留出，
//   写成 paper350.heldout.json／paper350m.heldout.json，训练用卷已剔除。基线记在 heldout_baseline.json 的 papers350 段（分数＝桩模型或真模型在该留出卷上的「全对/题数」，只许升不许降）。
//   静态检查：留出文件 sha 与基线一致、头部 split=heldout 且种子＝固定种子、题数一致、与训练用卷无题号／题面重叠；占比只报不判。
//   看分：--out350 单轮留出=跑卷结果.json（取 run276 结果里 tot.全对／tot.题数，不读逐题）或 --score350 单轮留出=N/M；--update 只升基线。
//   HELDOUT_NO350=1 是变异开关（＝撤掉这次并入），演练 d4930 靠它证明并入是真的。
// 用法：
//   node heldout_gate.js                          静态检查（基线与题集一致、留出卷独立）；退出 0／1
//   node heldout_gate.js --score 盈利=11/20 --score 角色=15/20 --round 70 [--update]
//   node heldout_gate.js --out 盈利=surfaces/profit_price/out/xxx.json --round 70    只读 out 文件里 rate.heldout 的 N/M，不读逐题
//   node heldout_gate.js --selfcheck              自检（纯函数反例全判对）
// 退出码：0 通过（含「未达」）；1 判红；2 用法错（轮次、写法不对）
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const BASE = process.env.HELDOUT_BASE || path.join(__dirname, 'heldout_baseline.json');   // HELDOUT_BASE 只给演练指向临时基线
const HARD_TARGET = 18;      // 问033：两卷留出卷都到 18/20
const MIN_PAPER = 20;        // 留出卷至少 20 题
const SEED = 151034;         // 固定种子（同问151-34 评测种子）
const RATIO = 0.2;           // 取总题的 20% 留出
const ROUND_STEP = 10;       // 每 10 轮看一次分

const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const qOf = c => String((c && (c.q || (c.input && c.input.q))) || '').trim();
const rd = f => JSON.parse(fs.readFileSync(f, 'utf8'));

// 固定种子的 20% 抽样（给以后新开一套留出卷用）：同一批 id＋同一种子，结果必同
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function holdoutIds(ids, ratio, seed) {
  const r = rng(seed === undefined ? SEED : seed), a = Array.from(new Set(ids)).sort();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
  return a.slice(0, Math.ceil(a.length * (ratio === undefined ? RATIO : ratio))).sort();
}

// 静态检查：基线与题集一致。返回 { red:[], notes:[] }
function staticCheck(base, root) {
  const red = [], notes = [];
  if (!(base.target >= HARD_TARGET)) red.push('基线里硬目标 ' + base.target + ' 低于 ' + HARD_TARGET + '（只许收紧）');
  if (base.seed !== SEED) red.push('基线种子 ' + base.seed + ' 不是固定值 ' + SEED);
  Object.keys(base.papers).forEach(name => {
    const p = base.papers[name], f = path.join(root, p.file);
    if (!fs.existsSync(f)) { red.push(name + '：题集文件不在 ' + p.file); return; }
    const cases = rd(f);
    if (sha(f) !== p.sha) red.push(name + '：留出卷题集被改动（sha 与基线不符），改题须连同基线一起换并写明原因');
    if (cases.length !== p.total) red.push(name + '：题数 ' + cases.length + ' 与基线 ' + p.total + ' 不符');
    if (p.total < MIN_PAPER) red.push(name + '：留出卷不足 ' + MIN_PAPER + ' 题');
    if (!(p.pass >= 0 && p.pass <= p.total)) red.push(name + '：基线分 ' + p.pass + ' 不在 0～' + p.total);
    if (p.target !== undefined && p.target < HARD_TARGET) red.push(name + '：该卷硬目标 ' + p.target + ' 低于 ' + HARD_TARGET);
    // 独立：同功能目录下其余题集（dev／train／别的 heldout）的 id 和题面不得与本卷重叠
    const dir = path.dirname(f), me = path.basename(f); const ids = new Set(cases.map(c => c.id)), qs = new Set(cases.map(qOf).filter(Boolean));
    let all = cases.length, held = 0;
    fs.readdirSync(dir).filter(n => /^cases\..+\.json$/.test(n)).forEach(n => {
      const other = rd(path.join(dir, n)); all += n === me ? 0 : other.length; if (/^cases\.heldout/.test(n)) held += other.length;
      if (n === me) return;
      const dupId = other.filter(c => ids.has(c.id)).length, dupQ = other.filter(c => qs.has(qOf(c))).length;
      if (dupId) red.push(name + '：与 ' + n + ' 有 ' + dupId + ' 个 id 重叠');
      if (dupQ) red.push(name + '：与 ' + n + ' 有 ' + dupQ + ' 道题面重叠');
    });
    notes.push(name + ' 留出占比 ' + Math.round(100 * held / all) + '%（' + held + '/' + all + '）' + (held / all >= RATIO ? '' : '，低于 20%（只报不判）'));
  });
  return { red, notes };
}

// ───────── 问350 并入：切出来的留出卷 ─────────
const NO350 = () => process.env.HELDOUT_NO350 === '1';   // 变异开关：撤掉并入
const idQ = c => (c.id || '') + '' , keyQ = c => String(c.who || '') + '|' + String(c.q || '').trim() + '|' + (c.history || []).map(m => m.content).join('/');   // 多轮同一句「上月呢」历史不同算不同题
function staticCheck350(base, root) {
  const red = [], notes = [];
  if (NO350()) return { red, notes };
  if (!base.papers350 || !Object.keys(base.papers350).length) { red.push('基线缺 papers350 段（问350 留出卷没并入）'); return { red, notes }; }
  Object.keys(base.papers350).forEach(name => {
    const p = base.papers350[name], f = path.join(root, p.file), tf = path.join(root, p.train);
    if (!fs.existsSync(f)) { red.push(name + '：留出卷文件不在 ' + p.file); return; }
    if (!fs.existsSync(tf)) { red.push(name + '：对应训练卷不在 ' + p.train); return; }
    const hd = rd(f), tr = rd(tf), hi = hd.items || [], ti = tr.items || [];
    if (sha(f) !== p.sha) red.push(name + '：留出卷被改动（sha 与基线不符），重切须连同基线一起换并写明原因');
    if (hd.split !== 'heldout') red.push(name + '：留出卷头部 split 不是 heldout');
    if (tr.split !== 'train') red.push(name + '：训练卷头部 split 不是 train（留出没从训练里剔除过）');
    if (hd.seed !== SEED || tr.seed !== SEED) red.push(name + '：切分种子不是固定值 ' + SEED);
    if (hi.length !== p.total || hd.count !== p.total) red.push(name + '：题数 ' + hi.length + ' 与基线 ' + p.total + ' 不符');
    if (!(p.pass >= 0 && p.pass <= p.total)) red.push(name + '：基线分 ' + p.pass + ' 不在 0～' + p.total);
    if (p.real && !(p.real.pass >= 0 && p.real.pass <= p.real.total && p.real.total === p.total)) red.push(name + '：真调基线分写法不对');
    const hid = new Set(hi.map(idQ)), hq = new Set(hi.map(keyQ));
    if (hid.size !== hi.length) red.push(name + '：留出卷内题号有重复');
    const dupId = ti.filter(c => hid.has(idQ(c))).length, dupQ = ti.filter(c => hq.has(keyQ(c))).length;
    if (dupId) red.push(name + '：与训练卷有 ' + dupId + ' 个题号重叠（留出题不许同时在训练卷里）');
    if (dupQ) red.push(name + '：与训练卷有 ' + dupQ + ' 道题面重叠');
    const r = hi.length / Math.max(1, hi.length + ti.length);
    notes.push(name + '（问350）留出占比 ' + Math.round(100 * r) + '%（' + hi.length + '/' + (hi.length + ti.length) + '）' + (r >= 0.15 && r <= 0.27 ? '' : '，偏离 20%（只报不判）'));
  });
  return { red, notes };
}
// 看分（问350 留出卷）：只比基线，没有 18/20 硬目标（题数不是 20）；轮次规矩同上，另记 lastRound350
function evaluate350(base, scores, round, real) {   // real＝真模型分：基线记在各卷 real 字段（未登记过则首次登记不判），同样只许升不许降
  const red = [], usage = [], up = []; const next = JSON.parse(JSON.stringify(base)); const last = base.lastRound350 || 0;
  if (!Number.isInteger(round) || round % ROUND_STEP !== 0) usage.push('轮次 ' + round + ' 不是 ' + ROUND_STEP + ' 的倍数（留出卷每 ' + ROUND_STEP + ' 轮才看一次分）');
  else if (round <= last) usage.push('轮次 ' + round + ' 不大于上次看分的轮次 ' + last);
  Object.keys(base.papers350 || {}).forEach(name => {
    const p = base.papers350[name], s = scores[name];
    if (!s) { red.push(name + '：没给分数'); return; }
    if (!(Number.isInteger(s.pass) && Number.isInteger(s.total) && s.pass >= 0 && s.pass <= s.total)) { usage.push(name + '：分数写法不对，应为 N/M'); return; }
    if (s.total !== p.total) { red.push(name + '：题数 ' + s.total + ' 与基线 ' + p.total + ' 不符'); return; }
    if (real) {   // 真调分：与 real 字段比；没登记过就首次登记
      const r0 = p.real; if (!r0) { next.papers350[name].real = { pass: s.pass, total: s.total, at: real }; up.push(name + ' 真调首次登记 ' + s.pass + '/' + s.total); return; }
      if (s.pass < r0.pass) red.push(name + '：真调 ' + s.pass + '/' + s.total + ' 低于真调基线 ' + r0.pass + '/' + r0.total + '（分数只许升不许降）');
      else if (s.pass > r0.pass) { next.papers350[name].real = { pass: s.pass, total: s.total, at: real }; up.push(name + ' 真调 ' + r0.pass + '→' + s.pass); }
      return;
    }
    if (s.pass < p.pass) red.push(name + '：' + s.pass + '/' + s.total + ' 低于基线 ' + p.pass + '/' + p.total + '（分数只许升不许降）');
    else if (s.pass > p.pass) { next.papers350[name].pass = s.pass; up.push(name + ' ' + p.pass + '→' + s.pass); }
  });
  if (!red.length && !usage.length) next.lastRound350 = round;
  return { red, usage, up, next };
}

// 看分：scores = { 卷名: {pass,total} }；round = 本次轮次。返回 { red, usage, reached, notReached, next }
function evaluate(base, scores, round) {
  const red = [], usage = [], reached = [], notReached = [];
  const next = JSON.parse(JSON.stringify(base));
  if (!Number.isInteger(round) || round % ROUND_STEP !== 0) usage.push('轮次 ' + round + ' 不是 ' + ROUND_STEP + ' 的倍数（留出卷每 ' + ROUND_STEP + ' 轮才看一次分）');
  else if (round <= base.lastRound) usage.push('轮次 ' + round + ' 不大于上次看分的轮次 ' + base.lastRound);
  Object.keys(base.papers).forEach(name => {
    const p = base.papers[name], s = scores[name];
    if (!s) { red.push(name + '：没给分数（两卷都要看）'); return; }
    if (!(Number.isInteger(s.pass) && Number.isInteger(s.total) && s.pass >= 0 && s.pass <= s.total)) { usage.push(name + '：分数写法不对，应为 N/M'); return; }
    if (s.total !== p.total) { red.push(name + '：题数 ' + s.total + ' 与基线 ' + p.total + ' 不符'); return; }
    if (s.pass < p.pass) red.push(name + '：' + s.pass + '/' + s.total + ' 低于基线 ' + p.pass + '/' + p.total + '（分数只许升不许降）');
    const tgt = Math.max(HARD_TARGET, p.target || HARD_TARGET);
    (s.pass >= tgt ? reached : notReached).push(name + ' ' + s.pass + '/' + s.total);
    if (s.pass > p.pass) next.papers[name].pass = s.pass;
  });
  if (!red.length && !usage.length) next.lastRound = round;
  return { red, usage, reached, notReached, next };
}
const parseScore = t => { const m = /^(\d+)\/(\d+)$/.exec(String(t).trim()); return m ? { pass: Number(m[1]), total: Number(m[2]) } : null; };

function selfcheck() {
  let bad = 0; const chk = (n, ok) => { console.log((ok ? '✓ ' : '✗ ') + n); if (!ok) bad++; };
  const B = { seed: SEED, target: 18, lastRound: 64, papers: { 甲: { total: 20, pass: 10, target: 18 }, 乙: { total: 20, pass: 14, target: 18 } } };
  const sc = (a, b) => ({ 甲: { pass: a, total: 20 }, 乙: { pass: b, total: 20 } });
  let e = evaluate(B, sc(10, 14), 70); chk('s1 与基线相同：不红', !e.red.length && !e.usage.length);
  e = evaluate(B, sc(9, 14), 70); chk('s2 一卷降 1 分：红', e.red.length === 1);
  e = evaluate(B, sc(10, 13), 70); chk('s3 另一卷降 1 分：红', e.red.length === 1);
  e = evaluate(B, sc(12, 16), 70); chk('s4 都升：不红，基线升到 12/16', !e.red.length && e.next.papers.甲.pass === 12 && e.next.papers.乙.pass === 16 && e.next.lastRound === 70);
  chk('s5 未到 18：只报未达不判错', e.notReached.length === 2 && !e.red.length);
  e = evaluate(B, sc(18, 20), 70); chk('s6 到 18／20：记达成', e.reached.length === 2 && !e.red.length);
  e = evaluate(B, sc(18, 17), 70); chk('s7 一卷到一卷未到：各记各的', e.reached.length === 1 && e.notReached.length === 1);
  chk('s8 轮次 65 不是 10 的倍数：用法错', evaluate(B, sc(10, 14), 65).usage.length === 1);
  chk('s9 轮次 60 不大于上次 64：用法错', evaluate(B, sc(10, 14), 60).usage.length === 1);
  chk('s10 题数变了（19 题）：红', evaluate(B, { 甲: { pass: 19, total: 19 }, 乙: { pass: 14, total: 20 } }, 70).red.length === 1);
  chk('s11 少给一卷：红', evaluate(B, { 甲: { pass: 10, total: 20 } }, 70).red.length === 1);
  chk('s12 分数写法 21/20：用法错', evaluate(B, { 甲: { pass: 21, total: 20 }, 乙: { pass: 14, total: 20 } }, 70).usage.length === 1);
  e = evaluate(B, sc(9, 14), 70); chk('s13 红时不动基线和轮次', e.next.papers.甲.pass === 10 && e.next.lastRound === 64);
  chk('s14 解析 N/M', JSON.stringify(parseScore('11/20')) === '{"pass":11,"total":20}' && parseScore('11') === null && parseScore('11/20 ✓') === null);
  const ids = Array.from({ length: 100 }, (_, i) => 'q' + i), h1 = holdoutIds(ids), h2 = holdoutIds(ids.slice().reverse());
  chk('s15 固定种子抽样：同输入必同，与输入顺序无关', JSON.stringify(h1) === JSON.stringify(h2));
  chk('s16 抽样 20 道（总数 100 的 20%）', h1.length === 20 && new Set(h1).size === 20);
  chk('s17 换种子结果不同', JSON.stringify(holdoutIds(ids, 0.2, 7)) !== JSON.stringify(h1));
  chk('s18 不足整数时向上取整（11 题取 3）', holdoutIds(ids.slice(0, 11)).length === 3);
  const low = staticCheck(Object.assign({}, rd(path.join(__dirname, 'heldout_baseline.json')), { target: 17 }), __dirname);
  chk('s19 基线目标调低到 17：红', low.red.some(x => /低于 18/.test(x)));
  const seeds = staticCheck(Object.assign({}, rd(path.join(__dirname, 'heldout_baseline.json')), { seed: 1 }), __dirname);
  chk('s20 基线种子被改：红', seeds.red.some(x => /种子/.test(x)));
  const B3 = { lastRound350: 0, papers350: { 单: { total: 41, pass: 36 }, 多: { total: 8, pass: 8 } } };
  const sc3 = (a, b) => ({ 单: { pass: a, total: 41 }, 多: { pass: b, total: 8 } });
  chk('s21 问350 留出卷分数相同：不红', !evaluate350(B3, sc3(36, 8), 10).red.length);
  chk('s22 问350 留出卷降 1 分：红', evaluate350(B3, sc3(35, 8), 10).red.length === 1);
  chk('s23 问350 留出卷升分：基线升、轮次记下', (e => e.next.papers350.单.pass === 38 && e.next.lastRound350 === 10)(evaluate350(B3, sc3(38, 8), 10)));
  chk('s24 问350 留出卷题数变了：红', evaluate350(B3, { 单: { pass: 36, total: 40 }, 多: { pass: 8, total: 8 } }, 10).red.length === 1);
  chk('s25 问350 轮次 15：用法错', evaluate350(B3, sc3(36, 8), 15).usage.length === 1);
  console.log(bad ? 'heldout_gate 自检 ❌ ' + bad + ' 项' : 'heldout_gate 自检 ✅ 全过');
  return bad ? 1 : 0;
}

function main(argv) {
  const arg = k => { const r = []; argv.forEach((x, i) => { if (x === '--' + k) r.push(argv[i + 1]); }); return r; };
  if (argv.indexOf('--selfcheck') >= 0) return selfcheck();
  const base = rd(BASE); const st = staticCheck(base, __dirname); const s350 = staticCheck350(base, __dirname); st.red.push.apply(st.red, s350.red); st.notes.push.apply(st.notes, s350.notes);
  st.notes.forEach(n => console.log('  ' + n));
  const scoreArgs = arg('score'), outArgs = arg('out');
  const s350args = arg('score350'), o350args = arg('out350');
  if ((s350args.length || o350args.length) && !NO350()) {   // 问350 留出卷看分：只处理这一段，不碰上面两卷
    const sc = {}, ue = [];
    s350args.forEach(a => { const m = /^([^=]+)=(.+)$/.exec(a || ''); const x = m && parseScore(m[2]); if (!x) ue.push('--score350 写法应为 卷名=N/M：' + a); else sc[m[1]] = x; });
    o350args.forEach(a => { const m = /^([^=]+)=(.+)$/.exec(a || ''); if (!m) { ue.push('--out350 写法应为 卷名=文件：' + a); return; }
      let r; try { r = rd(path.resolve(m[2])); } catch (e) { ue.push('读不了 ' + m[2]); return; }
      const t = r && r.tot; if (!t || !Number.isInteger(t.全对) || !Number.isInteger(t.题数)) ue.push(m[2] + '：没有 tot.全对／tot.题数'); else sc[m[1]] = { pass: t.全对, total: t.题数 }; });   // 只取总分，不碰逐题
    const rd350 = Number(arg('round')[0]), realTag = arg('real')[0], ev = evaluate350(base, sc, rd350, realTag);
    const reds = st.red.concat(ev.red), usage = ue.concat(ev.usage);
    reds.forEach(r => console.log('✗ ' + r)); usage.forEach(r => console.log('? ' + r));
    Object.keys(sc).forEach(n => console.log('  ' + n + ' ' + sc[n].pass + '/' + sc[n].total));
    if (usage.length) { console.log('heldout_gate(问350) 用法错 ❌'); return 2; }
    if (reds.length) { console.log('heldout_gate(问350) ❌ 红 ' + reds.length + ' 项（基线未动）'); return 1; }
    if (argv.indexOf('--update') >= 0) { fs.writeFileSync(BASE, JSON.stringify(ev.next, null, 2) + '\n'); console.log('  问350 基线已更新到第 ' + rd350 + ' 轮' + (ev.up.length ? '：' + ev.up.join('，') : '')); }
    console.log('heldout_gate(问350) ✅ 第 ' + rd350 + ' 轮：' + Object.keys(sc).map(n => n + ' ' + sc[n].pass + '/' + sc[n].total).join('，') + '，分数未降');
    return 0;
  }
  if (!scoreArgs.length && !outArgs.length) {
    st.red.forEach(r => console.log('✗ ' + r));
    Object.keys(base.papers).forEach(n => console.log('  基线 ' + n + ' ' + base.papers[n].pass + '/' + base.papers[n].total + '，硬目标 ' + HARD_TARGET + '/20：' + (base.papers[n].pass >= HARD_TARGET ? '已达' : '未达（不判错）')));
    if (!NO350()) Object.keys(base.papers350 || {}).forEach(n => console.log('  基线（问350）' + n + ' ' + base.papers350[n].pass + '/' + base.papers350[n].total));
    console.log(st.red.length ? 'heldout_gate 静态检查 ❌ ' + st.red.length + ' 项' : 'heldout_gate 静态检查 ✅');
    return st.red.length ? 1 : 0;
  }
  const scores = {}; let usageErr = [];
  scoreArgs.forEach(a => { const m = /^([^=]+)=(.+)$/.exec(a || ''); const s = m && parseScore(m[2]); if (!s) usageErr.push('--score 写法应为 卷名=N/M：' + a); else scores[m[1]] = s; });
  outArgs.forEach(a => { const m = /^([^=]+)=(.+)$/.exec(a || ''); if (!m) { usageErr.push('--out 写法应为 卷名=文件：' + a); return; }
    let r; try { r = rd(path.resolve(m[2])); } catch (e) { usageErr.push('读不了 ' + m[2]); return; }
    const s = parseScore(String((r.rate && r.rate.heldout) || '')); if (!s) usageErr.push(m[2] + '：没有 rate.heldout 的 N/M'); else scores[m[1]] = s; });   // 只取总分，不碰逐题
  const round = Number((arg('round')[0]));
  const ev = evaluate(base, scores, round);
  const reds = st.red.concat(ev.red), usage = usageErr.concat(ev.usage);
  reds.forEach(r => console.log('✗ ' + r)); usage.forEach(r => console.log('? ' + r));
  ev.reached.forEach(r => console.log('  已达 ' + HARD_TARGET + '/20：' + r)); ev.notReached.forEach(r => console.log('  未达 ' + HARD_TARGET + '/20（不判错）：' + r));
  if (usage.length) { console.log('heldout_gate 用法错 ❌'); return 2; }
  if (reds.length) { console.log('heldout_gate ❌ 红 ' + reds.length + ' 项（基线未动）'); return 1; }
  if (argv.indexOf('--update') >= 0) { fs.writeFileSync(BASE, JSON.stringify(ev.next, null, 2) + '\n'); console.log('  基线已更新到第 ' + round + ' 轮'); }
  console.log('heldout_gate ✅ 第 ' + round + ' 轮：分数未降' + (ev.notReached.length ? '，' + ev.notReached.length + ' 卷未达 ' + HARD_TARGET + '/20' : '，两卷都已达 ' + HARD_TARGET + '/20'));
  return 0;
}
module.exports = { staticCheck350, evaluate350, LIMIT: { HARD_TARGET, MIN_PAPER, SEED, RATIO, ROUND_STEP }, holdoutIds, staticCheck, evaluate, parseScore, selfcheck, main, BASE };
if (require.main === module) process.exit(main(process.argv.slice(2)));
