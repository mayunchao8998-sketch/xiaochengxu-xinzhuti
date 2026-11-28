// 加严判分的回放重判（问045～问052，2026-10-17）：用以前各轮真模型回答的落盘文件，按新判分重判一遍，
// 列出「原来通过、现在判错」的每一条，供人分类（一直就错／误杀）。不调模型、不读密钥。
// 用法：node lab/aieval/replay_strict.js <落盘文件...>   （profit 文件含 output；roles 文件含 text）
// roles 的落盘只存了回答文本，没存工具返回：用 stub 诚实模型重跑一遍取 toolOut／calls，再把 text 换成当年的回答。
'use strict';
const fs = require('fs'), path = require('path');
const A = __dirname, S = path.join(A, 'surfaces');
const files = process.argv.slice(2);
const load = (dir, names) => { const m = {}; names.forEach(n => { try { JSON.parse(fs.readFileSync(path.join(S, dir, 'cases.' + n + '.json'), 'utf8')).forEach(c => { m[c.id] = c; }); } catch (e) {} }); return m; };
const PP = load('profit_price', ['dev', 'heldout', 'heldout2', 'heldout3', 'train1', 'train2', 'train3']);
const RO = load('roles', ['dev', 'heldout', 'train1', 'train2', 'train3']);
const PG = require('./surfaces/profit_price/grade');
const { judge } = require('./judge');
const H = require('./harness'), M = require('./model');
(async () => {
  let CUR = null; const honest = M.stub(() => CUR, false);
  const SETUPS = { unitLeader: St => { St.users = St.users.concat([{ _id: 'uX', _openid: 'o-uX', name: '内部单位领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '内部寄存单位' }]); } };
  const cache = {}; let total = 0, was = 0, flip = [];
  for (const f of files) {
    const j = JSON.parse(fs.readFileSync(f, 'utf8'));
    for (const r of j.rows || []) {
      const isPP = typeof r.output === 'string', c = isPP ? PP[r.id] : RO[r.id];
      if (!c || r.pipe) continue;
      const text = isPP ? r.output : r.text; if (typeof text !== 'string') continue;
      total++;
      let g;
      if (isPP) g = PG.grade(c, text);
      else {
        if (!cache[r.id]) { CUR = c; cache[r.id] = await H.runOnce(Object.assign({}, c, { setup: c.setupName ? SETUPS[c.setupName] : undefined }), honest); }
        g = judge(c, Object.assign({}, cache[r.id], { text }));
      }
      const strict = g.checks.filter(x => !x.ok && /^严·/.test(x.name));
      const old = g.checks.filter(x => !x.ok && !/^严·/.test(x.name));
      if (old.length === 0) was++;
      if (old.length === 0 && strict.length) flip.push({ file: path.basename(f), id: r.id, text, why: strict.map(x => x.name + '：' + x.why) });
    }
  }
  console.log('回放 ' + total + ' 条；旧判分下通过 ' + was + ' 条；新判分新增判错 ' + flip.length + ' 条');
  flip.forEach((x, i) => console.log('\n[' + (i + 1) + '] ' + x.file + ' ' + x.id + '\n  判错：' + x.why.join(' | ') + '\n  回答：' + x.text.replace(/\n/g, ' ').slice(0, 400)));
  if (process.env.REPLAY_JSON) fs.writeFileSync(process.env.REPLAY_JSON, JSON.stringify(flip, null, 1));
})().catch(e => { console.error(e); process.exit(2); });
