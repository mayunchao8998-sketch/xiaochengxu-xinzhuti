// -*- coding: utf-8 -*-
// d7332 · 问1072：expertIngest 写入前校验 org 是机构名；人名 → 退回站点名；站点名也不行 → 拒收（rule 7）。
// 问1155：org／summary 等由 Muse 随请求给（不再经混元桩）；空 org 在请求层就 400。
// 带反证：把 core.js 里的 org 校验块撤掉，本演练必红（见末尾变异段）。
const fs = require('fs'), path = require('path');
let n = 0; const ok = (c, m) => { n++; if (!c) { console.log('FAIL ' + m); process.exitCode = 1; throw new Error(m); } };
const SRC = path.join(__dirname, '..', 'cloudfunctions/expertIngest/core.js');
const NOW = Date.UTC(2026, 10, 14, 4), KEY = 'stub-key-for-drill';
const mk = (code) => { const m = { exports: {} }; new Function('module', 'exports', 'require', '__dirname', code)(m, m.exports, p => require(p.startsWith('.') ? path.join(path.dirname(SRC), p) : p), path.dirname(SRC)); return m.exports; };
const mem = () => { const t = {}; const col = c => (t[c] = t[c] || {}); return { t, collection: c => ({ doc: id => ({ get: async () => { if (!col(c)[id]) throw new Error('nf'); return { data: col(c)[id] }; }, set: async o => { col(c)[id] = Object.assign({}, o.data); } }) }) }; };
const base = { url: 'https://example.com/w', siteName: 'Mysteel', title: 'Mysteel周报：晋陕蒙建筑钢材（11.6-11.13）', text: '本周晋陕蒙建筑钢材社会库存下降 5.2%。', publishedAt: '2026-11-13', author: '陈丹丹' };
const gotOf = org => ({ summary: '库存下降，价格或走强', org, publishedAt: '2026-11-13', direction: '涨' });
async function ingest(C, b, org) {
  const db = mem();
  const r = await C.handle({ httpMethod: 'POST', headers: { 'x-ingest-key': KEY }, body: JSON.stringify(Object.assign({}, base, gotOf(org), b)) }, { db, key: KEY, now: NOW });
  return { res: JSON.parse(r.body), v: Object.values(db.t.expert_views || {})[0], rj: Object.values(db.t.expert_rejected || {})[0] };
}
async function suite(C, tag) {
  // 一、人名：站点名是机构 → 退回站点名，上架
  let x = await ingest(C, {}, '陈丹丹');
  ok(x.res.status === '在架' && x.v.org === 'Mysteel', tag + '人名 → 退回站点名 Mysteel');
  x = await ingest(C, { siteName: '我的钢铁网', author: '张三丰' }, '张三丰');
  ok(x.v && x.v.org === '我的钢铁网', tag + '另一个人名同样退回站点名（非特判）');
  // 二、人名且站点名也认不出机构（站点名本身像人名）→ 拒收 rule 7
  x = await ingest(C, { siteName: '老李说钢' }, '李四');
  ok(x.res.rejected && x.res.rule === 7 && !x.v && x.rj && x.rj.rule === 7 && /不是机构名/.test(x.rj.reason), tag + '人名且站点名也不是机构 → 拒收 rule 7 并写原因');
  // 三、机构名：原样保留
  for (const o of ['某某研究院', '中钢协', '兰格钢铁网', '山西建龙实业有限公司', 'Mysteel']) {
    x = await ingest(C, {}, o);
    ok(x.v && x.v.org === o, tag + '机构名原样保留：' + o);
  }
  // 四、站点栏目署名：org 与站点名互含 → 保留
  x = await ingest(C, { siteName: '钢材早知道' }, '钢材早知道');
  ok(x.v && x.v.org === '钢材早知道', tag + '站点栏目署名即站点 → 保留');
  // 五、不放宽现有校验：空 org 在请求层就 400（缺字段：org），不写库
  x = await ingest(C, {}, '');
  ok(x.res.ok === false && /缺字段：org/.test(x.res.error) && !x.v && !x.rj, tag + '空 org 400 缺字段、不上架不进退回表');
}
// 问1075-06／08：券商期货机构名不被误杀；单字词尾人名不放行；判不准保留原 org 并标待核（不用站点名顶替）
async function suite2(C, tag) {
  for (const o of ['国泰君安', '中信建投', '五矿经易', '我的钢铁', '华泰', '永安期货', 'Mysteel']) {
    const x = await ingest(C, { siteName: '某资讯站' }, o);
    ok(x.v && x.v.org === o && !x.v.orgCheck, tag + '已知机构原样保留且不标待核：' + o);
  }
  for (const o of ['赵会', '高台', '王华']) {
    const x = await ingest(C, {}, o);
    ok(x.v && x.v.org === 'Mysteel' && !x.v.orgCheck, tag + '单字词尾人名不放行、退回站点名：' + o);
  }
  for (const o of ['John Smith', 'Windy Smith', '欧阳修远']) {
    const x = await ingest(C, {}, o);
    ok(x.v && x.v.org === o && x.v.orgCheck === '待核', tag + '判不准保留原 org 并标待核、不顶替：' + o);
  }
  const y = await ingest(C, {}, 'Wind');
  ok(y.v && y.v.org === 'Wind' && !y.v.orgCheck, tag + '英文已知机构按词边界认');
}
(async () => {
  console.log('\n【d7332】问1072 org 不是人名');
  const src = fs.readFileSync(SRC, 'utf8');
  await suite(mk(src), '');
  await suite2(mk(src), '');
  // 反证：撤掉 org 校验块（orgKind 恒回机构），人名应混进库 → 套件必红
  const mut = src.replace('function orgKind(org, siteName) {', 'function orgKind(org, siteName) { return String(org || "").trim() ? "org" : "empty";');
  ok(mut !== src, '变异替换生效');
  let red = false; const save = process.exitCode; try { await suite(mk(mut), '[撤修]'); } catch (e) { red = true; }
  process.exitCode = save;
  ok(red, '反证：撤修后演练变红');
  // 反证二：判不准也顶替/误杀（orgKind 把 unsure 当 person）→ 第二套件必红
  const mut2 = src.replace("else if (kind === 'unsure') orgCheck = '待核';", "else if (kind === 'unsure') { orgFinal = String(r.siteName).trim(); }");
  ok(mut2 !== src, '变异二替换生效');
  red = false; try { await suite2(mk(mut2), '[撤修二]'); } catch (e) { red = true; }
  process.exitCode = save;
  ok(red, '反证二：判不准改顶替后演练变红');
  const mut3 = src.replace('\\b(Mysteel|SMM|Wind|', '(Mysteel|SMM|Wind|').replace(')\\b/i;', ')/i;');
  ok(mut3 !== src, '变异三替换生效');
  red = false; try { await suite2(mk(mut3), '[撤修三]'); } catch (e) { red = true; }
  process.exitCode = save;
  ok(red, '反证三：英文已知机构去词边界后演练变红');
  console.log('d7332 通过 ' + n + ' 项');
})().catch(e => { console.log('ERR ' + e.message); process.exitCode = 1; });
