// -*- coding: utf-8 -*-
// 问1091-05：描述变更闸（选工具词表层的体温计）。工具目录、各工具描述与参数、guide.js／guide_shots.json 的内容指纹，与 aieval/描述指纹.json 封存值比：
//   ① 没变＝过；② 变了的「项」（每个工具算一项、守则两个文件合算一项）超过 1 个＝拒（一次提交只改一个工具的描述）；
//   ③ 变了 1 项＝必须在 aieval/描述变更记录.json 里有一条记录：item 对得上、toHash＝现在的指纹、附专考矩阵前后差（matrix 路径非空、基线稳定题数＞0、
//      稳定题对转错＝0 且是整数）——问1091-04 定死：基线稳定题红了一律回退，所以这里不留「净增」的余量，对转错＞0 即拒；
//   ④ 守则指纹还要和 guidewatch 的封存值一致（顺带治「改了守则回归卷绿了却忘了 --seal」，问1081-38-05），不一致＝拒。
// 只读本地文件，不连线上、不读密钥。通过后用 --seal 封存（封存本身再过一遍上面的判）。
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
process.env.NODE_PATH = [path.join(__dirname, '..', '..', 'node_modules'), path.join(__dirname, '..', '..', 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
require(path.join(__dirname, '..', '..', 'aitrade', 'fixtures'));
const AIDIR = path.join(__dirname, '..', '..', '..', 'cloudfunctions', 'ai');
const FP = path.join(__dirname, '..', '描述指纹.json'), REC = path.join(__dirname, '..', '描述变更记录.json');
const sha = s => crypto.createHash('sha256').update(typeof s === 'string' || Buffer.isBuffer(s) ? s : JSON.stringify(s)).digest('hex').slice(0, 16);
function current(dir) {
  dir = dir || AIDIR;
  const A = require(path.join(dir, 'assistant.js'));
  const tools = {}; Object.keys(A.TOOLS).sort().forEach(n => { tools[n] = sha({ d: A.TOOLS[n].description, p: A.TOOLS[n].parameters, i: A.TOOLS[n].intent }); });
  const guest = {}; Object.keys(A.GUEST_DESC || {}).sort().forEach(n => { guest[n] = sha(A.GUEST_DESC[n]); });
  const rd = f => { try { return sha(fs.readFileSync(path.join(dir, f))); } catch (e) { return null; } };
  return { tools, guest, guide: { 'guide.js': rd('guide.js'), 'guide_shots.json': rd('guide_shots.json') }, catalog: sha(Object.keys(A.TOOLS).sort()) };
}
// 把指纹摊平成「项」：tool:名、guest:名、guide、catalog
function flat(f) {
  const o = {}; Object.keys(f.tools || {}).forEach(n => { o['tool:' + n] = f.tools[n]; });
  Object.keys(f.guest || {}).forEach(n => { o['guest:' + n] = f.guest[n]; });
  o.guide = sha(f.guide || {}); o.catalog = f.catalog || '';
  return o;
}
function changed(cur, base) {
  const a = flat(cur), b = flat(base || {}), k = {}; Object.keys(a).concat(Object.keys(b)).forEach(x => { k[x] = 1; });
  return Object.keys(k).filter(x => a[x] !== b[x]).sort();
}
// 目录增删只会同时带出 tool:名 与 catalog，算一项；其余各自一项
function items(ch) { const s = ch.filter(x => x !== 'catalog' || !ch.some(y => y.indexOf('tool:') === 0)); return s; }
function judge(cur, base, records, guideBase) {
  const out = [], ch = changed(cur, base), its = items(ch);
  const gb = guideBase || null;
  if (gb) { ['guide.js', 'guide_shots.json'].forEach(f => { if (!cur.guide[f]) out.push(f + ' 读不到'); else if (gb[f] !== cur.guide[f]) out.push('守则指纹没重封（' + f + '：封存 ' + (gb[f] || '无') + '，现在 ' + cur.guide[f] + '）：全卷回归通过后跑 guidewatch.js --seal'); }); }
  if (its.length === 0) return out;
  if (its.length > 1) { out.push('一次提交只许改一个工具（或守则）的描述，这次变了 ' + its.length + ' 项：' + its.slice(0, 8).join('、')); return out; }
  const it = its[0], hash = flat(cur)[it] || '', r = (records || []).filter(x => x && x.item === it && x.toHash === hash)[0];
  if (!r) { out.push('描述变了（' + it + '）但没有附专考矩阵前后差：在 描述变更记录.json 记 item、toHash（' + hash + '）、matrix、稳定题数、对转错'); return out; }
  if (!(typeof r.matrix === 'string' && r.matrix.trim())) out.push(it + ' 的记录没写专考矩阵前后差的落点（matrix）');
  if (!(Number.isInteger(r.stable) && r.stable > 0)) out.push(it + ' 的记录没写基线稳定题数（须正整数）');
  if (!(Number.isInteger(r.stableToWrong) && r.stableToWrong === 0)) out.push(it + ' 稳定题对转错须为 0（问1091-04：基线全对的题红了一律回退），记录是 ' + r.stableToWrong);
  return out;
}
module.exports = { AIDIR, FP, REC, sha, current, flat, changed, items, judge };
if (require.main === module) {
  const gw = require('./guidewatch.js');
  const cur = current(), base = fs.existsSync(FP) ? JSON.parse(fs.readFileSync(FP, 'utf8')) : null;
  const recs = fs.existsSync(REC) ? JSON.parse(fs.readFileSync(REC, 'utf8')) : [];
  const gbase = fs.existsSync(gw.FP) ? JSON.parse(fs.readFileSync(gw.FP, 'utf8')) : {};
  const bad = base ? judge(cur, base, recs, gbase) : ['没有封存的描述指纹（先 --seal）'];
  if (process.argv.includes('--seal')) {
    const first = !base, b2 = judge(cur, first ? cur : base, recs, null);
    if (b2.length) { console.log('拒绝封存：' + b2.join('；')); process.exit(1); }
    fs.writeFileSync(FP, JSON.stringify(cur, null, 1) + '\n'); console.log('封存描述指纹：工具 ' + Object.keys(cur.tools).length + ' 个，目录 ' + cur.catalog); process.exit(0);
  }
  console.log(bad.length ? '描述变更闸：' + bad.join('；') : '描述变更闸：工具目录、描述与守则指纹和封存值一致（或变更已附矩阵前后差）');
  process.exit(bad.length ? 1 : 0);
}
