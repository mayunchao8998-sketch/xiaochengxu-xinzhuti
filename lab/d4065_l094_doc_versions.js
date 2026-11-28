// d4065 · 问205-47 L094 单据更正存新版本、回答引用锁定版本号
//   1 首次引用＝v1；内容没变不涨版本；内容变了＝v2；易变字段（更新时间等）变化不算更正
//   2 vers 形状：code／v／latest／tag／party／cells（v2 起带两版待出吨数，3 位小数）；最多 3 张、同单号去重、不认的类型和坏单号丢掉
//   3 单据读不到（范围外）＝不挂；库写失败＝不挂、不抛
//   4 每张单最多留最近 20 个版本
//   5 docVer 请求形状校验；index.js 在 csrc 之后用提问人看得见的单据建 vers，非客户才挂，回答装饰段下发 r.data.vers
// 撤修反证：指纹不比较、易变字段计入、不限条数、不限版本数、不下发，对应项必须变红
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const DV_F = path.join(ROOT, 'cloudfunctions/ai/docvers.js'), IX_F = path.join(ROOT, 'cloudfunctions/ai/index.js');
let bad = 0;
const ok = (id, c, m) => { if (!c) bad++; console.log('  ' + (c ? '✅' : '❌') + ' ' + id + ' ' + m); };
const mem = (failSet) => { const S = {}; return { S, doc: k => ({ get: async () => (S[k] ? { data: JSON.parse(JSON.stringify(S[k])) } : null), set: async x => { if (failSet) throw new Error('boom'); S[k] = x.data; } }) }; };
async function suite() {
  delete require.cache[DV_F];
  const DV = require(DV_F);
  const c = mem(), rec = { code: 'JH-1012-03', party: '某某钢构', totalWeight: 28, updatedAt: 1 };
  const recOf = (k, id) => (id === 'p1' ? rec : null);
  const it = [{ code: 'JH-1012-03', kind: 'plan', id: 'p1' }];
  const a = await DV.build(c.doc ? c : c, it, recOf, 1);
  const b = await DV.build(c, it, recOf, 2);
  rec.updatedAt = 99; const b2 = await DV.build(c, it, recOf, 3);
  rec.totalWeight = 26; const d = await DV.build(c, it, recOf, 4);
  ok('1', a[0].v === 1 && b[0].v === 1 && b2[0].v === 1 && d[0].v === 2 && d[0].latest === 2, '1 v1 → 不变仍 v1 → 只改更新时间仍 v1 → 改吨数 v2（' + [a[0].v, b[0].v, b2[0].v, d[0].v].join('/') + '）');
  const cl = d[0].cells.map(x => x.k + '=' + x.v).join('；');
  ok('2a', d[0].tag === '提货计划' && d[0].party === '某某钢构' && cl === '待出 v1（吨）=28.000；待出 v2（吨）=26.000', '2a 两版待出吨数 3 位（' + cl + '）');
  const many = ['A1-001', 'A1-002', 'A1-003', 'A1-004', 'A1-001'].map((x, i) => ({ code: x, kind: 'order', id: 'o' + i })).concat([{ code: 'bad code', kind: 'order', id: 'o9' }, { code: 'X1-009', kind: 'weird', id: 'o8' }]);
  const m = await DV.build(mem(), many, () => ({ party: 'X', totalWeight: 1 }), 1);
  ok('2b', m.length === 3 && new Set(m.map(x => x.code)).size === 3, '2b 最多 3 张且去重（' + m.length + '）');
  const x1 = await DV.build(mem(), it, () => null, 1);
  const x2 = await DV.build(mem(true), it, recOf, 1);
  ok('3', x1.length === 0 && x2.length === 0, '3 读不到单据、库写失败都不挂也不抛');
  const c4 = mem(); const r4 = { party: 'P', totalWeight: 1 };
  for (let i = 0; i < 25; i++) { r4.totalWeight = i + 1; await DV.build(c4, [{ code: 'Z1-001', kind: 'order', id: 'z' }], () => r4, i); }
  const doc = Object.keys(c4.S).map(k => c4.S[k])[0];
  ok('4', doc.vers.length === DV.MAX_VERS && doc.vers[doc.vers.length - 1].v === 25, '4 只留最近 ' + DV.MAX_VERS + ' 个版本（' + doc.vers.length + '），版本号照涨到 25');
  const g = DV.docVerOf({ code: 'JH-1012-03', v: 2 }), gb = [DV.docVerOf({ code: 'x', v: 2 }), DV.docVerOf({ code: 'JH-1012-03', v: 0 }), DV.docVerOf({ code: 'JH-1012-03', v: 1.5 }), DV.docVerOf(null), DV.docVerOf('a')];
  ok('5a', g && g.v === 2 && gb.every(x => x === null), '5a docVer 形状校验');
  const ix = fs.readFileSync(IX_F, 'utf8');
  ok('5b', /DV\.build\(aiColl\(C\.docs\)/.test(ix) && /if \(flat\.length && !guest\)/.test(ix) && /r\.data\.vers = ctx\.vers/.test(ix) && /asst\.minePlans/.test(ix) && /asst\.ownOrdersOf\(env, me\)/.test(ix), '5b 建 vers 只用提问人范围内的单据、客户不挂、装饰段下发');
}
if (process.argv[2] === '--child') { suite().then(() => process.exit(bad ? 1 : 0)); }
else (async () => {
  console.log('\n【d4065】单据版本与回答引用锁定');
  await suite();
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  const rev = (name, file, from, to) => {
    const src = fs.readFileSync(file, 'utf8');
    if (src.indexOf(from) < 0) { bad++; console.log('  ❌ 反证目标找不到：' + name); return; }
    fs.writeFileSync(file, src.replace(from, to));
    let out = ''; try { out = cp.execFileSync('node', [__filename, '--child'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { out = String(e.stdout || '') + String(e.stderr || ''); }
    finally { fs.writeFileSync(file, src); }
    const red = out.split('\n').filter(l => /❌/.test(l) || /Error/.test(l));
    if (!red.length) bad++;
    console.log('  ' + (red.length ? '✅' : '❌') + ' 反证 ' + name + '：撤回后红了 ' + red.length + ' 条');
  };
  rev('指纹不比较', DV_F, 'if (last.h === h) return', 'if (false) return');
  rev('易变字段计入指纹', DV_F, "Object.keys(v).filter(k => !VOLATILE.test(k))", 'Object.keys(v)');
  rev('不限张数', DV_F, 'if (out.length >= MAX_ITEMS) break;', '');
  rev('不限版本数', DV_F, 'if (vers.length > MAX_VERS)', 'if (false)');
  rev('回答不下发 vers', IX_F, 'r.data.vers = ctx.vers;', 'void 0;');
  rev('客户也挂 vers', IX_F, 'if (flat.length && !guest)', 'if (flat.length)');
  console.log(bad ? '\n❌ d4065 有 ' + bad + ' 项红' : '\n✅ d4065 全部通过');
  process.exit(bad ? 1 : 0);
})();
