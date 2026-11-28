// -*- coding: utf-8 -*-
// d5163 · 问355-3 治慢：名册读取提前开跑、改写重问的上一条留痕与回答并行读；收尾 finishLog 的更新与 tokBump 有先后（更新失败不能照加用量），保持串行。
// 判什么：① 改写重问记号行为不变（换说法再问仍记 rephrase:true，首问不记）；② 收尾阶段读写库次数比改前少（同树串行版对比）；
//   ③ 逐题答案与改前一致；④ 源码顺序：rpxP 在 HANDLERS 调用前发起、名册预读在 ctx.staffList 读取前发起；⑤ 判分不降。
// 反证：D5163_MUT=1 把「现版」换成同树串行版去判，②④ 必须变红。末行「共 N 项，通过 M，失败 K」。
const path = require('path'), fs = require('fs'), os = require('os'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const R = path.join(__dirname, '..'), IDX = path.join(R, 'cloudfunctions/ai/index.js');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const MUT = process.env.D5163_MUT === '1';
// 问1091-17-01 审核裁定：改前参照＝现树同夹具、关掉两处并行（名册预读、rpxP 上一条留痕预读）后走串行路径；不再对比旧 HEAD
const serialIdx = () => { const L = fs.readFileSync(IDX, 'utf8').split('\n');
  const a = L.findIndex(l => l.includes('Promise.resolve(env.staff()).catch')), b = L.findIndex(l => l.includes('ctx.rpxP = aiColl(C.logs)'));
  if (a < 0 || b < 0) throw new Error('找不到并行锚点，无法造串行参照'); L[a] = ''; L[b] = ''; return L.join('\n'); };
const probe = tag => {
  const out = require('./_tmpclean.js').track(path.join(os.tmpdir(), 'd5163_' + tag + '_' + process.pid + '.json'));
  const o = cp.spawnSync('node', [path.join(R, 'lab/aieval/speedprobe.js'), '--n', '8', '--db', '10', '--out', out], { encoding: 'utf8', timeout: 240000, env: process.env, maxBuffer: 1 << 26 });
  const j = JSON.parse(fs.readFileSync(out, 'utf8')); fs.unlinkSync(out);
  return { j, score: (/总分 (\d+)\/(\d+)/.exec(o.stdout) || [])[0] || '' };
};
const cur0 = fs.readFileSync(IDX, 'utf8');
let cur, base;
try {
  cur = probe('cur');
  fs.writeFileSync(IDX, serialIdx()); base = probe('base');
} finally { fs.writeFileSync(IDX, cur0); }
const used = MUT ? base : cur;
const postN = x => x.j.sum.后处理.均读写库次数;
console.log('收尾读写库次数 改前 ' + postN(base) + ' 改后 ' + postN(cur) + '；' + cur.score);
ok(postN(used) < postN(base), '收尾阶段读写库次数严格少于改前（实测 ' + postN(used) + '，改前 ' + postN(base) + '）');
const a = {}; base.j.per.forEach(r => a[r.id] = r.ans);
ok(cur.j.per.length === base.j.per.length && cur.j.per.every(r => a[r.id] === r.ans), '逐题答案与改前一致（' + cur.j.per.length + ' 题）');
ok(cur.score === base.score && /总分 8\/8/.test(cur.score), '判分不降：' + cur.score);
const src = MUT ? serialIdx() : cur0;
const iR = src.indexOf('ctx.rpxP = '), iH = src.indexOf('HANDLERS[action](me, e, ctx)');
ok(iR > 0 && iH > 0 && iR < iH, '改写重问的上一条留痕在调用 HANDLERS 之前就发起读取');
const iS = src.indexOf('Promise.resolve(env.staff()).catch'), iL = src.indexOf("ctx.staffList = await env.staff(); } catch (eS)");
ok(iS > 0 && iL > 0 && iS < iL, '名册读取在 ctx.staffList 读取之前就发起');
// ① 行为：换说法再问记 rephrase（现版真跑，不依赖反证开关）
{
  const { load, S, as } = require('./load');
  process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter); require('module').Module._initPaths();
  const ai = load('cloudfunctions/ai/index.js'), llm = require(path.join(R, 'cloudfunctions/ai/llm.js'));
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  const U = (id, role) => ({ _id: id, _openid: 'o-' + id, name: id, role, status: 'active', phoneVerified: true });
  S.users = [U('s', 'sales')]; S.orders = []; S.prices = []; S.config = []; S.ailogs = []; S.aidaily = []; S.aipredicts = []; S.aichecks = []; S.counters = []; S.requests = []; S.plans = [];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: false }]; as('o-s');
  llm._setModel(async p => ({ text: '好', messages: p.messages.concat([{ role: 'assistant', content: '好' }]), usage: { total_tokens: 5 } }));
  (async () => {
    await ai.main({ action: 'assistant', question: '你好吗' });
    await ai.main({ action: 'assistant', question: '我是说你今天好吗' });
    const L = (S.ailogs || []).filter(l => l.action === 'assistant' && !l.pending).sort((x, y) => new Date(x.at) - new Date(y.at));
    ok(L.length === 2 && !L[0].rephrase && L[1].rephrase === true, '首问不记、改口再问记 rephrase:true（留痕 ' + L.length + ' 条）');
    console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
    process.exit(K ? 1 : 0);
  })().catch(e => { console.log('失败 异常 ' + (e && e.stack || e)); process.exit(1); });
}
