// d4621 · 2026-10-31 问155-04／问033／问195-训练：留出卷判分脚本 lab/aieval/heldout_gate.js 与基线 heldout_baseline.json
// 判什么：①分数相对基线下降 → 红（退出 1）；持平、上升 → 过 ②18/20 未到只报未达、不判错；到了记达成 ③轮次必须 10 的倍数且递增（用法错 2）
//   ④留出卷题集被改（sha）、题数变 → 红 ⑤留出卷与同功能其余题集 id／题面重叠 → 红 ⑥基线目标调低、种子被改 → 红
//   ⑦--update 只升不降，红时不动基线 ⑧固定种子抽样 20%，结果可复现 ⑨--out 只读 rate.heldout 的 N/M
//   ⑩真实基线＋真实题集静态检查全过；基线记的是 10-19 的 盈利 10/20、角色 14/20
// 反证：D4621_MUT=<k> 把对应判断放松，必须有断言变红（本文件自己逐个跑）
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const C = require('./d2320_common');
const G_ = 'lab/aieval/heldout_gate.js';
const MUTS = {
  drop_ok: [G_, 'if (s.pass < p.pass) red.push', 'if (s.pass < p.pass - 100) red.push'],
  no_round: [G_, 'round % ROUND_STEP !== 0', 'false'],
  stale_round: [G_, 'else if (round <= base.lastRound)', 'else if (false)'],
  no_sha: [G_, 'if (sha(f) !== p.sha)', 'if (false)'],
  no_total: [G_, 'if (s.total !== p.total) {', 'if (false) {'],
  no_dup_id: [G_, 'if (dupId) red.push', 'if (false) red.push'],
  no_dup_q: [G_, 'if (dupQ) red.push', 'if (false) red.push'],
  target_loose: [G_, 'if (!(base.target >= HARD_TARGET))', 'if (false)'],
  seed_loose: [G_, 'if (base.seed !== SEED)', 'if (false)'],
  hard_loose: [G_, 'const HARD_TARGET = 18;', 'const HARD_TARGET = 1;'],
  update_lower: [G_, 'if (s.pass > p.pass) next.papers[name].pass = s.pass;', 'next.papers[name].pass = s.pass;'],
  unseeded: [G_, 'const r = rng(seed === undefined ? SEED : seed)', 'const r = Math.random'],
  min_paper: [G_, 'const MIN_PAPER = 20;', 'const MIN_PAPER = 1;']
};
const R = C.mk('D4621_MUT', MUTS, __filename, 'd4621');
const ok = R.ok;
const AE = path.join(C.root, 'lab/aieval');
const G = require(path.join(C.root, G_));
const base0 = JSON.parse(fs.readFileSync(path.join(AE, 'heldout_baseline.json'), 'utf8'));
const clone = o => JSON.parse(JSON.stringify(o));
const sc = (a, b) => ({ 盈利: { pass: a, total: 20 }, 角色: { pass: b, total: 20 } });
const run = (args, env) => cp.spawnSync(process.execPath, [path.join(AE, 'heldout_gate.js')].concat(args), { cwd: AE, env: Object.assign({}, process.env, env || {}), encoding: 'utf8' });

// ⑩ 真实基线、真实题集
const st = G.staticCheck(base0, AE);
ok(st.red.length === 0, '10a 真实基线＋真实题集静态检查无红' + (st.red.length ? '：' + st.red.join('；') : ''));
ok(base0.papers.盈利.pass === 10 && base0.papers.角色.pass === 14 && base0.target === 18 && base0.papers.盈利.split === 'heldout3' && base0.papers.角色.split === 'heldout2', '10b 基线记的是 10-19 盈利 heldout3 10/20、角色 heldout2 14/20、目标 18');
ok(Object.keys(base0.papers).length === 2, '10c 两卷都在基线里');

// ① 降分红、持平升分过
ok(G.evaluate(base0, sc(10, 14), 70).red.length === 0, '1a 持平：不红');
ok(G.evaluate(base0, sc(9, 14), 70).red.length === 1, '1b 盈利降 1 分：红');
ok(G.evaluate(base0, sc(10, 13), 70).red.length === 1, '1c 角色降 1 分：红');
ok(G.evaluate(base0, sc(0, 0), 70).red.length === 2, '1d 两卷都崩：两项红');
const up = G.evaluate(base0, sc(12, 16), 70);
ok(up.red.length === 0 && up.next.papers.盈利.pass === 12 && up.next.papers.角色.pass === 16 && up.next.lastRound === 70, '1e 升分：不红，基线升、轮次记 70');
ok(G.evaluate(base0, sc(9, 15), 70).next.papers.盈利.pass === 10 && G.evaluate(base0, sc(9, 15), 70).next.papers.角色.pass === 15 && G.evaluate(base0, sc(9, 15), 70).next.lastRound === 64, '7a 一卷降一卷升：下一版基线里降的那卷不被拉低、升的升；红时轮次不动');
// ② 18/20
const e2 = G.evaluate(base0, sc(17, 18), 70);
ok(!e2.red.length && e2.reached.length === 1 && e2.notReached.length === 1, '2a 一卷到 18 一卷 17：各记各的，未达不红');
ok(G.evaluate(base0, sc(18, 20), 70).reached.length === 2, '2b 两卷都到：记两卷达成');
ok(G.evaluate(base0, sc(10, 14), 70).notReached.length === 2 && G.evaluate(base0, sc(10, 14), 70).red.length === 0, '2c 都没到：只报未达、不判错');
// ③ 轮次
ok(G.evaluate(base0, sc(10, 14), 65).usage.length === 1, '3a 轮次 65：用法错');
ok(G.evaluate(base0, sc(10, 14), 60).usage.length === 1, '3b 轮次 60（≤上次 64）：用法错');
ok(G.evaluate(base0, sc(10, 14), 64).usage.length === 1, '3c 轮次 64（=上次）：用法错');
ok(G.evaluate(base0, sc(10, 14), 70).usage.length === 0, '3d 轮次 70：合法');
// ④ 题数、少给
ok(G.evaluate(base0, { 盈利: { pass: 19, total: 19 }, 角色: { pass: 14, total: 20 } }, 70).red.length === 1, '4a 题数 19：红');
ok(G.evaluate(base0, { 盈利: { pass: 10, total: 20 } }, 70).red.length === 1, '4b 少给一卷：红');
// ⑥ 基线被动手脚
ok(G.staticCheck(Object.assign(clone(base0), { target: 17 }), AE).red.length >= 1, '6a 基线目标改 17：红');
ok(G.staticCheck(Object.assign(clone(base0), { seed: 1 }), AE).red.length >= 1, '6b 基线种子改：红');
ok(G.staticCheck(Object.assign(clone(base0), { papers: Object.assign(clone(base0.papers), { 盈利: Object.assign(clone(base0.papers.盈利), { pass: 21 }) }) }), AE).red.length >= 1, '6c 基线分超过题数：红');
// 题集被改、重叠：在临时目录里造
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd4621-'));
const mkRoot = name => { const root = path.join(tmp, name); ['profit_price', 'roles'].forEach(s => { const d = path.join(root, 'surfaces', s); fs.mkdirSync(d, { recursive: true }); fs.readdirSync(path.join(AE, 'surfaces', s)).filter(n => /^cases\..+\.json$/.test(n)).forEach(n => fs.copyFileSync(path.join(AE, 'surfaces', s, n), path.join(d, n))); }); return root; };
const sha256 = f => require('crypto').createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const rA = mkRoot('a'), fA = path.join(rA, 'surfaces/profit_price/cases.heldout3.json');
ok(G.staticCheck(base0, rA).red.length === 0, '5a 复制出来的题集未改动：不红（临时目录）');
const ca = JSON.parse(fs.readFileSync(fA, 'utf8')); ca[0].judges = ca[0].judges + '（放水）'; fs.writeFileSync(fA, JSON.stringify(ca, null, 1));
ok(G.staticCheck(base0, rA).red.some(x => /被改动/.test(x)), '5b 改了留出卷一题：sha 不符，红');
const rB = mkRoot('b'), fB = path.join(rB, 'surfaces/profit_price/cases.heldout3.json');
const cb = JSON.parse(fs.readFileSync(fB, 'utf8')), tr = JSON.parse(fs.readFileSync(path.join(rB, 'surfaces/profit_price/cases.train1.json'), 'utf8'));
cb[0].id = tr[0].id; fs.writeFileSync(fB, JSON.stringify(cb));
const bB = clone(base0); bB.papers.盈利.sha = sha256(fB);
ok(G.staticCheck(bB, rB).red.some(x => /id 重叠/.test(x)), '5c 留出卷一题 id 与训练卷相同（sha 已同步）：红');
const rC = mkRoot('c'), fC = path.join(rC, 'surfaces/roles/cases.heldout2.json');
const cc = JSON.parse(fs.readFileSync(fC, 'utf8')), dv = JSON.parse(fs.readFileSync(path.join(rC, 'surfaces/roles/cases.dev.json'), 'utf8'));
cc[0].q = dv[0].q; if (cc[0].input) cc[0].input.q = dv[0].q; fs.writeFileSync(fC, JSON.stringify(cc));
const bC = clone(base0); bC.papers.角色.sha = sha256(fC);
ok(G.staticCheck(bC, rC).red.some(x => /题面重叠/.test(x)), '5d 留出卷一题题面与开发卷相同（sha 已同步）：红');
const rD = mkRoot('d'), fD = path.join(rD, 'surfaces/profit_price/cases.heldout3.json');
const cd = JSON.parse(fs.readFileSync(fD, 'utf8')).slice(0, 15); fs.writeFileSync(fD, JSON.stringify(cd));
const bD = clone(base0); bD.papers.盈利.sha = sha256(fD); bD.papers.盈利.total = 15; bD.papers.盈利.pass = 10;
ok(G.staticCheck(bD, rD).red.some(x => /不足 20 题/.test(x)), '5e 留出卷缩到 15 题（基线同步）：红');

// ⑧ 抽样
const ids = Array.from({ length: 100 }, (_, i) => 'q' + i);
const h1 = G.holdoutIds(ids), h2 = G.holdoutIds(ids.slice().reverse()), h3 = G.holdoutIds(ids, 0.2, 7);
ok(h1.length === 20 && JSON.stringify(h1) === JSON.stringify(h2), '8a 固定种子：100 题取 20，与输入顺序无关、可复现');
ok(JSON.stringify(h1) !== JSON.stringify(h3), '8b 换种子结果不同（种子确实参与）');
ok(G.holdoutIds(ids.slice(0, 11)).length === 3, '8c 11 题取 3（向上取整，不少于 20%）');
ok(JSON.stringify(h1) === JSON.stringify(G.holdoutIds(ids)), '8d 同一进程内重复调用结果相同（没偷用随机）');

// CLI（只在正例跑；反证 child 不起子进程）
if (!R.MUT) {
  const tb = path.join(tmp, 'base.json'); fs.writeFileSync(tb, JSON.stringify(base0, null, 2));
  const E = { HELDOUT_BASE: tb };
  ok(run([]).status === 0, '11a CLI 静态检查：退出 0');
  ok(run(['--selfcheck']).status === 0, '11b CLI --selfcheck：退出 0');
  ok(run(['--score', '盈利=10/20', '--score', '角色=14/20', '--round', '70'], E).status === 0, '11c CLI 持平：退出 0');
  ok(run(['--score', '盈利=9/20', '--score', '角色=14/20', '--round', '70'], E).status === 1, '11d CLI 降分：退出 1');
  ok(run(['--score', '盈利=10/20', '--score', '角色=14/20', '--round', '65'], E).status === 2, '11e CLI 轮次 65：退出 2');
  ok(run(['--score', '盈利=十/20', '--round', '70'], E).status === 2, '11f CLI 分数写法不对：退出 2');
  const r12 = run(['--score', '盈利=12/20', '--score', '角色=16/20', '--round', '70', '--update'], E);
  const nb = JSON.parse(fs.readFileSync(tb, 'utf8'));
  ok(r12.status === 0 && nb.papers.盈利.pass === 12 && nb.papers.角色.pass === 16 && nb.lastRound === 70, '11g CLI --update：基线升到 12/16、轮次 70');
  ok(/未达 18\/20（不判错）/.test(r12.stdout), '11h 未达 18 只报不判');
  ok(run(['--score', '盈利=11/20', '--score', '角色=16/20', '--round', '80', '--update'], E).status === 1 && JSON.parse(fs.readFileSync(tb, 'utf8')).papers.盈利.pass === 12, '11i CLI 降后 --update：红，基线不被拉低');
  ok(run(['--score', '盈利=12/20', '--score', '角色=16/20', '--round', '70'], E).status === 2, '11j 同一轮次重复看分：退出 2');
  const of = path.join(tmp, 'out.json'); fs.writeFileSync(of, JSON.stringify({ rate: { dev: '30/30', heldout: '18/20' }, rows: [] }));
  const r13 = run(['--out', '盈利=' + of, '--score', '角色=17/20', '--round', '90'], E);
  ok(r13.status === 0 && /已达 18\/20：盈利 18\/20/.test(r13.stdout), '11k CLI --out 只读 rate.heldout：盈利 18/20 记已达');
  ok(run(['--out', '盈利=' + path.join(tmp, '不存在.json'), '--round', '100'], E).status === 2, '11l --out 文件不在：退出 2');
  const ol = path.join(tmp, 'out-low.json'); fs.writeFileSync(ol, JSON.stringify({ rate: { heldout: '11/20' } }));
  ok(run(['--out', '盈利=' + ol, '--score', '角色=17/20', '--round', '100'], E).status === 1, '11m CLI --out 低于基线（已升到 18）：退出 1');
}
// 临时目录挪废纸篓（不直接删）
try { const tr2 = path.join(os.homedir(), '.Trash', 'd4621-' + path.basename(tmp)); fs.renameSync(tmp, tr2); } catch (e) { /* 留在系统临时目录由系统清理 */ }
R.finish();
