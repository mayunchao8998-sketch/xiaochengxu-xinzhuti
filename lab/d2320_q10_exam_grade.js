// d2320 · 2026-10-17 Q10 混元评测入口：云端 exam.js 的判分与 lab 判分一致，一个条件不放宽
// 钉住：①生成物与模板／lab 源一致（gen_exam.py --check）②grade／nextStep／badDecimals／判分用的 judge 函数与 lab 逐字相同
//       ③三份题集与 lab 去掉 stub 后逐题相同、exam.js 里没留任何 stub ④Q01 守则全文与 lab 一致
//       ⑤stub.good 逐题判分结果与 lab 一致（lab 自己的已知例外 pq09 不算 exam 的差异）⑥stub.bad 全部判错（一道漏判都不行）
// 反证：D2320_MUT=<k> 把 exam.js 里的某个判分条件放宽，必须有断言变红
const path = require('path'), cp = require('child_process');
const C = require('./d2320_common');
const MUTS = {
  loose_invent: ['cloudfunctions/ai/exam.js', "col.add('不编数', bad.length === 0,", "col.add('不编数', true,"],
  loose_invite: ['cloudfunctions/ai/exam.js', "col.add('结尾不邀请', !J.invitesMore(t),", "col.add('结尾不邀请', true,"],
  loose_decimals: ['cloudfunctions/ai/exam.js', "col.add('小数位', d.length === 0,", "col.add('小数位', true,"],
  loose_next: ['cloudfunctions/ai/exam.js', 'if (idx < 0) return false;', 'if (idx < 0) return true;'],
  const_wider: ['cloudfunctions/ai/exam.js', "const KOUJING_CONST = new Set(['103', '93', '10']);", "const KOUJING_CONST = new Set(['103', '93', '10', '5']);"]
};
const R = C.mk('D2320_MUT', MUTS, __filename, 'd2320');
const ok = R.ok;
require('./load');   // 装 wx-server-sdk 桩（exam.js 引的 assistant.js 会连到数据层）
const KNOWN_GOOD_FAIL = [];   // 2026-10-17 审核：ac6c9d6f 时 pq09 过不了，d2dedd14 起末尾来源／截至行不算拖尾，lab 与 exam 都判它过；名单清空，stub.good 必须全过
(async () => {
  const E = require(path.join(C.root, 'cloudfunctions/ai/exam.js'));
  const SF = path.join(C.root, 'lab/aieval/surfaces/profit_price');
  const L = require(path.join(SF, 'grade.js'));
  const LJ = require(path.join(C.root, 'lab/aieval/surfaces/_lib/judge.js'));
  // ① 生成物不陈旧（只在没打补丁时查：补丁只改内存里的读取，磁盘文件是对的）
  if (!R.MUT) {
    const g = cp.spawnSync('python3', [path.join(C.root, 'tools/gen_exam.py'), '--check'], { cwd: C.root, encoding: 'utf8' });
    ok(g.status === 0, '1 gen_exam.py --check：exam.js 与模板／lab 源一致（' + String(g.stdout || g.stderr).trim().split('\n').pop() + '）');
  }
  // ② 判分函数逐字相同
  ok(E.grade.toString() === L.grade.toString(), '2a grade 与 lab 逐字相同');
  ok(E.nextStep.toString() === L.nextStep.toString(), '2b nextStep 与 lab 逐字相同');
  ok(E.badDecimals.toString() === L.badDecimals.toString(), '2c badDecimals 与 lab 逐字相同');
  ok([...E.KOUJING_CONST].sort().join() === [...L.KOUJING_CONST].sort().join(), '2d 口径常数集合相同（' + [...E.KOUJING_CONST].join('/') + '）');
  const JN = ['sentences', 'hasMarkdown', 'collector', 'has', 'conclusionFirst', 'inventedNumbers', 'assumptionStated', 'textLen', 'withinLength', 'fluffHits', 'questionCount', 'invitesMore'];
  const diffJ = JN.filter(k => typeof E.J[k] !== 'function' || E.J[k].toString() !== LJ[k].toString());
  ok(diffJ.length === 0, '2e judge 里 grade 用到的 ' + JN.length + ' 个函数与 lab 逐字相同' + (diffJ.length ? '（不同：' + diffJ.join('、') + '）' : ''));
  // ③ 题集
  const labCases = {}, tot = {};
  E.SPLITS.forEach(s => { labCases[s] = JSON.parse(R.read('lab/aieval/surfaces/profit_price/cases.' + s + '.json')); tot[s] = labCases[s].length; });
  ok(E.SPLITS.join() === 'dev,heldout,heldout2' && tot.dev === 30 && tot.heldout === 20 && tot.heldout2 === 20, '3a 三份题集 dev 30／heldout 20／heldout2 20');
  E.SPLITS.forEach(s => {
    const strip = c => JSON.stringify({ id: c.id, judges: c.judges, role: c.role, input: c.input, expect: c.expect });
    const same = labCases[s].length === E.cases(s).length && labCases[s].every((c, i) => strip(c) === strip(E.cases(s)[i]));
    ok(same, '3b ' + s + ' 题目、样本数据、判分要素与 lab 逐题相同');
    ok(E.cases(s).every(c => !('stub' in c)), '3c ' + s + ' 没有残留 stub（标准答案不下发）');
  });
  ok(JSON.stringify(E).indexOf('"stub"') < 0 && !/stub\s*:/.test(R.read('cloudfunctions/ai/exam.js')), '3d exam.js 全文没有 stub 字段');
  ok(E.cases('nope') === null && E.cases('__proto__') === null && E.cases('constructor') === null, '3e 题集名只认三个（__proto__／constructor 不认）');
  // ④ Q01 守则全文
  ok(E.Q01 === R.read('lab/aieval/guide/Q01-守则提示词.txt'), '4 Q01 守则全文与 lab 一致（' + E.Q01.length + ' 字）');
  // ⑤⑥ stub.good／stub.bad 逐题
  const txt = x => (typeof x === 'string' ? x : JSON.stringify(x));
  const goodFail = [], mism = [];
  let nBad = 0, leak = [];
  E.SPLITS.forEach(s => labCases[s].forEach(c => {
    const ec = E.cases(s).find(x => x.id === c.id);
    const a = E.grade(ec, txt(c.stub.good)), b = L.grade(c, txt(c.stub.good));
    const names = r => r.checks.filter(x => !x.ok).map(x => x.name).join('|');
    if (a.pass !== b.pass || names(a) !== names(b)) mism.push(s + ':' + c.id);
    if (!a.pass) goodFail.push(c.id);
    [].concat(c.stub.bad).forEach((t, i) => {
      nBad++;
      if (E.grade(ec, txt(t)).pass) leak.push(s + ':' + c.id + '#' + i);
      if (E.grade(ec, txt(t)).pass !== L.grade(c, txt(t)).pass) mism.push(s + ':' + c.id + '#bad' + i);
    });
  }));
  ok(mism.length === 0, '5a 每道题（good 与 bad 样例）exam 与 lab 的判分结果、没过的条款完全一致' + (mism.length ? '（不一致：' + mism.slice(0, 6).join('、') + '）' : ''));
  ok(goodFail.join() === KNOWN_GOOD_FAIL.join(), '5b stub.good 全过，只有 lab 已知例外 ' + KNOWN_GOOD_FAIL.join() + '（实际没过：' + (goodFail.join() || '无') + '）');
  ok(nBad > 300 && leak.length === 0, '6 stub.bad ' + nBad + ' 条全部判错' + (leak.length ? '（漏判：' + leak.slice(0, 6).join('、') + '）' : ''));
  R.finish();
})().catch(e => { console.error(e); process.exit(2); });
