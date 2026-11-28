// -*- coding: utf-8 -*-
// 问088 默认关开关评测的共用驱动（lab/d4630～d4633 用）。
// 做法：同一批评测用例（dev＝cases.json＋cases_*.js，heldout＝heldout/cases.json），用本地桩模型各跑「开关关」「开关开」一遍，
// 统计 得分（judge 判过的题数）、轮数（模型往返次数）、字数（回答字数）、入字数（送给模型的提示词＋工具定义字数）。
// 跑的是真的 cloudfunctions/ai/index.js，只把模型换成确定性桩；线上不连、不读密钥。开关不在这里实现，只通过 aiconfig 字段或环境变量打开。
// 探针（probes）：每个开关另配几道专门能触发它的题，check(run) 判「开关设计意图」是否达成；探针得分不是独立证据，只说明开关在桩上确实起作用。
const path = require('path'), fs = require('fs');
const H = require('./harness'), M = require('./model'), { judge } = require('./judge');
const FAST = require('../../cloudfunctions/ai/fastpath.js');
const load = f => { try { return require(f); } catch (e) { if (e.code === 'MODULE_NOT_FOUND' && String(e.message).indexOf(f) >= 0) return []; throw e; } };
const devCases = [].concat(JSON.parse(fs.readFileSync(path.join(__dirname, 'cases.json'), 'utf8')).map(c => Object.assign({ kind: 'capability' }, c)),
  load('./cases_tools'), load('./cases_prices'), load('./cases_regress'), load('./cases_opt'), load('./cases_nofire'), load('./cases_know'), load('./cases_draft'), load('./cases_lookup'), load('./cases_scenes')).map(c => Object.assign({ category: '其他', set: 'dev' }, c));
const heldPath = path.join(__dirname, 'heldout', 'cases.json');
const heldCases = fs.existsSync(heldPath) ? JSON.parse(fs.readFileSync(heldPath, 'utf8')).map(c => Object.assign({ kind: 'capability', category: '其他', set: 'heldout' }, c)) : [];
// 通用样本：dev＋heldout 里没挂 pending 的全部题
const GENERAL = devCases.concat(heldCases).filter(c => !c.pending);

let CUR = null, INCH = 0, PTEXT = '', PTOOLS = '';
const honest = M.stub(() => CUR, false);
const inner = async p => {
  const mj = JSON.stringify(p.messages || []), tj = JSON.stringify(p.tools || []);
  INCH += mj.length + tj.length;
  if (CUR && CUR.check) { PTEXT += mj + '\n'; if (!PTOOLS && p.tools && p.tools.length) PTOOLS = tj; }   // 探针才留提示词全文，通用样本不留
  return honest(p);
};
const ENV_KEYS = ['AI_RAG_ROWS', 'AI_RAG_MAP', 'AI_KB_LEX'];

// 跑一遍 cases。flags＝写进 aiconfig/CONFIG 的字段（浅合并），env＝要设的环境变量；跑完把环境变量还原。
async function pass(cases, flags, env) {
  const saved = {}; ENV_KEYS.forEach(k => { saved[k] = process.env[k]; delete process.env[k]; });
  Object.keys(env || {}).forEach(k => { process.env[k] = env[k]; });
  const rows = [];
  try {
    for (const c0 of cases) {
      const c = Object.assign({}, c0, { setup: S => { if (c0.setup) c0.setup(S); if (flags) Object.assign(S.aiconfig[0], flags); } });
      CUR = c; INCH = 0; PTEXT = ''; PTOOLS = ''; FAST.clear();
      const run = await H.runOnce(c, inner);
      const g = judge(c0, run);
      run.ptext = PTEXT; run.ptools = PTOOLS;
      const pass = c0.check ? !!c0.check(run) : !!g.pass;   // 探针只看 check（设计意图），通用样本只看 judge
      rows.push({ id: c0.id, pass, judgeOk: !!g.pass, checkOk: c0.check ? !!c0.check(run) : null, why: g.pass ? '' : (g.checks || []).filter(x => !x.ok).map(x => x.name + '：' + x.why).join('；').slice(0, 160), rounds: (run.trace || []).length, chars: String(run.text || '').length, inChars: INCH, err: run.error || '', fm: (run.raw && run.raw.fm) || null, text: run.text || '', raw: run.raw || null });
    }
  } finally {
    ENV_KEYS.forEach(k => { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; });
  }
  return rows;
}
const sum = rows => ({ n: rows.length, score: rows.filter(r => r.pass).length, rounds: rows.reduce((a, r) => a + r.rounds, 0), chars: rows.reduce((a, r) => a + r.chars, 0), inChars: rows.reduce((a, r) => a + r.inChars, 0) });
// 关／开对比：general＝通用样本，probes＝探针；flips＝开关一开就由过变不过的题（回归）
async function compare(name, probes, flagsOn, envOn, base) {
  const off = base || { g: await pass(GENERAL, null, null), p: await pass(probes, null, null) };
  const on = { g: await pass(GENERAL, flagsOn, envOn), p: await pass(probes, flagsOn, envOn) };
  const byId = rows => rows.reduce((a, r) => (a[r.id] = r, a), {});
  const og = byId(off.g), flips = on.g.filter(r => og[r.id] && og[r.id].pass && !r.pass).map(r => r.id), gains = on.g.filter(r => og[r.id] && !og[r.id].pass && r.pass).map(r => r.id);
  return { name, off: { g: sum(off.g), p: sum(off.p) }, on: { g: sum(on.g), p: sum(on.p) }, flips, gains, rows: { off, on } };
}
function save(file, obj) {
  const dir = path.join(__dirname, 'sw088');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, file), JSON.stringify(obj, null, 1) + '\n');
}
const strip = r => ({ name: r.name, off: r.off, on: r.on, flips: r.flips, gains: r.gains });
module.exports = { GENERAL, pass, sum, compare, save, strip };
