// d2323 · 2026-10-17 Q10 混元评测入口：考 heldout／heldout2 不进示范库、不碰任何别的集合
// 钉住：①整场考完 heldout、heldout2（假模型）后 cloudfunctions/ai/guide_shots.json 内容不变 ②考试只写 ai_exam_runs，别的集合一条不动
//       ③示范库里没有 heldout2 的题；和 heldout／dev 原题相同的示范必须全标「仅参考」（线上与考试都不注入）
//       ④build() 给任何一题选的示范都不含该题本身 ⑤exam*.js 里没有写文件、没有往示范库加的代码，也没有读公司集合的字样
// 反证：D2323_MUT=<k>
const path = require('path'), fs = require('fs'), crypto = require('crypto');
const C = require('./d2320_common');
const MUTS = {
  lib_leak: ['cloudfunctions/ai/guide_shots.json', '"仅参考"', '"x仅参考"'],
  writes_lib: ['cloudfunctions/ai/exam.js', "const asst = require('./assistant.js');", "const asst = require('./assistant.js');\nrequire('fs').appendFileSync(__dirname + '/guide_shots.json', '');"],
  reads_company: ['cloudfunctions/ai/examrun.js', "'use strict';", "'use strict';\n// d.coll('inbound_orders')"]
};
const R = C.mk('D2323_MUT', MUTS, __filename, 'd2323');
const ok = R.ok;
const { stub, S } = require('./load');
(async () => {
  const E = require(path.join(C.root, 'cloudfunctions/ai/exam.js'));
  const X = require(path.join(C.root, 'cloudfunctions/ai/examrun.js'));
  const G = require(path.join(C.root, 'cloudfunctions/ai/guide.js'));
  const libPath = path.join(C.root, 'cloudfunctions/ai/guide_shots.json');
  const hash = () => crypto.createHash('sha1').update(fs.readFileSync(libPath)).digest('hex');
  const h0 = hash();
  const db = stub.database();
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.ai_exam_runs = []; S.inbound_orders = [{ _id: 'i1', n: 1 }]; S.users = [{ _id: 'u1', role: 'admin' }];
  const snap = JSON.stringify({ i: S.inbound_orders, u: S.users });
  let n = 0, clock = 1800000000000;
  const llm = { chat: async () => { n++; return { text: '好的。', usage: { total_tokens: 100 }, provider: 'cloudbase', model: 'hy3', ms: 1 }; } };
  const D = () => ({ coll: x => db.collection(x), cmd: db.command, C: { exam: 'ai_exam_runs' }, tokensTodayAll: async () => 0, dayTokenCap: 2000000, llm, now: () => clock });
  const me = { _openid: 'o-ad', name: '运维', role: 'admin' };
  for (const sp of ['heldout', 'heldout2']) {
    clock += 100000;
    const s = await X.start(D(), me, { split: sp });
    let r; for (let i = 0; i < 10; i++) { r = await X.step(D(), me, s.data.runId, { calls: [] }); if (r.data.status !== 'running') break; clock += 1000; }
    ok(r.data.status === 'done' && r.data.done === E.total(sp), '1a ' + sp + ' 整场考完（' + r.data.done + ' 题）');
  }
  ok(hash() === h0, '1b 考完 heldout／heldout2 后示范库文件内容不变');
  const names = Object.keys(S).filter(k => !/^__/.test(k) && Array.isArray(S[k]) && S[k].length).sort();
  ok(names.join(',') === 'ai_exam_runs,inbound_orders,users' && JSON.stringify({ i: S.inbound_orders, u: S.users }) === snap, '2 只有 ai_exam_runs 有新记录，别的集合原样（' + names.join('、') + '）');
  // ③ 库里的题
  const lib = JSON.parse(fs.readFileSync(libPath, 'utf8'));
  const labQ = {}; E.SPLITS.forEach(s => { labQ[s] = new Set(JSON.parse(R.read('lab/aieval/surfaces/profit_price/cases.' + s + '.json')).map(c => c.input.q)); });
  const in2 = lib.filter(e => labQ.heldout2.has(e['问题']));
  ok(in2.length === 0, '3a 示范库里没有 heldout2 的题（' + in2.length + '）');
  const same = lib.filter(e => labQ.heldout.has(e['问题']) || labQ.dev.has(e['问题']));
  ok(same.length > 0 && same.every(e => e['仅参考']), '3b 示范库里与 dev／heldout 原题相同的 ' + same.length + ' 条全标「仅参考」');
  // ④ 选示范不含本题
  let self = 0, picked = 0;
  for (const sp of E.SPLITS) for (const c of E.cases(sp)) {
    const sel = G.selectShots({ role: c.role, q: c.input.q, data: c.input.data });
    (sel.shots || sel.items || []).forEach(s => { picked++; if ((s['问题'] || s.q) === c.input.q) self++; });
    if ((sel.idx || []).some(i => lib[i - 1] && lib[i - 1]['问题'] === c.input.q)) self++;
  }
  ok(self === 0, '4 三份题集共 ' + E.cases('dev').length + '+' + E.cases('heldout').length + '+' + E.cases('heldout2').length + ' 题，选出的示范没有一条是本题自己');
  // ⑤ 源码
  const src = R.read('cloudfunctions/ai/exam.js') + R.read('cloudfunctions/ai/examrun.js');
  ok(!/writeFile|appendFile|createWriteStream|renameSync|guide_shots/.test(src.replace(/\/\/.*$/gm, '')), '5a exam.js／examrun.js 没有写文件、没有引用示范库文件');
  const colls = (R.read('cloudfunctions/ai/examrun.js').match(/d\.coll\(([^)]*)\)/g) || []).map(x => x.replace(/\s/g, ''));
  ok(colls.length > 0 && colls.every(x => x === 'd.coll(d.C.exam)'), '5b examrun.js 里所有 d.coll(...) 都是考试集合 d.C.exam（' + colls.length + ' 处）');
  R.finish();
})().catch(e => { console.error(e); process.exit(2); });
