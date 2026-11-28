'use strict';
// -*- coding: utf-8 -*-
// d3993 · 问235：回答行「已核对」只在整条回答没有未核准的数、也没撤回过句子时才出
//   判据：sfOf(d).chk 为空当且仅当 d.unverified 非空，或 d.retracted>0，或 d.chk.ok 不真。
//   同类扫：前端除 aiask 回答行（wxml sf.chk）外，没有别处显示「已核对」去表示 AI 回答核过（list/plandraft/reqverify 是单据、计划核对，不属此类）。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d3993_q235_checked_label.js
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); c ? pass++ : fail++; };
function sfFn(src) {
  const m = /function sfOf\(d\) \{[\s\S]*?\n\}\n/.exec(src);
  if (!m) return null;
  const ctx = { SF_GO: ['/pages/plan/index', '/pages/list/index', '/pages/prices/index'] };
  vm.createContext(ctx);
  try { vm.runInContext(m[0] + ';this.sfOf = sfOf;', ctx); } catch (e) { return null; }
  return ctx.sfOf;
}
const SRC = fs.readFileSync(path.join(ROOT, 'miniprogram/pages/aiask/index.js'), 'utf8');
function run(src) {
  const f = sfFn(src);
  if (!f) { ok(false, '能取出 sfOf'); return null; }
  const base = { chk: { ok: true, segs: 3 } };
  const has = d => { const o = f(Object.assign({}, base, d)); return !!(o && o.chk); };
  return {
    clean: has({}),
    unv: has({ unverified: ['12.5'] }),
    ret1: has({ retracted: 1 }),
    ret0: has({ retracted: 0 }),
    emptyUnv: has({ unverified: [] }),
    noOk: !!(f({ chk: { ok: false, segs: 1 } }) || {}).chk,
    noChk: !!(f({}) || {}).chk
  };
}
const r = run(SRC);
if (r) {
  ok(r.clean === true, '全核准、没撤回：出「已核对」');
  ok(r.emptyUnv === true && r.ret0 === true, 'unverified 为空数组、retracted 为 0：仍出');
  ok(r.unv === false, '有没核准的数：不出「已核对」');
  ok(r.ret1 === false, '撤回过一句：不出「已核对」');
  ok(r.noOk === false && r.noChk === false, '服务端没给 chk 或 ok 不真：不出');
}
// 同类：前端出「已核对」且表示 AI 回答核过的地方，只能挂在 sf.chk 上
const wxml = fs.readFileSync(path.join(ROOT, 'miniprogram/pages/aiask/index.wxml'), 'utf8');
ok(/wx:if="\{\{item\.sf\.chk\}\}">已核对</.test(wxml), '回答行「已核对」只挂在 item.sf.chk');
const hits = [];
(function walk(d) { for (const n of fs.readdirSync(d)) { const p = path.join(d, n); const st = fs.statSync(p); if (st.isDirectory()) { if (!/wxtask|node_modules/.test(n)) walk(p); } else if (/\.wxml$/.test(n) && /pages\/(ai|docedit|recap)/.test(p)) { const t = fs.readFileSync(p, 'utf8').replace(/<!--[\s\S]*?-->/g, ''); if (/已核对|已核\b/.test(t)) hits.push(path.relative(ROOT, p)); } } })(path.join(ROOT, 'miniprogram/pages'));
ok(hits.length === 1 && /aiask\/index\.wxml$/.test(hits[0]), 'AI 系页面里出「已核对」的 wxml 只有 aiask/index.wxml（实际：' + hits.join('、') + '）');
// 变异：改回只看 d.chk.ok，上面应当变红
const mut = SRC.rg(/chk: d\.chk && d\.chk\.ok && [^?]*\?/, 'chk: d.chk && d.chk.ok ?');
const rm = mut !== SRC ? run(mut) : null;
ok(!!rm && (rm.unv === true || rm.ret1 === true), '反证：撤回判据后，有未核准的数也出「已核对」（断言会变红）');
console.log(fail ? '\n❌ d3993 有 ' + fail + ' 处不对' : '\n✅ d3993 全部通过（' + pass + ' 项）');
process.exit(fail ? 1 : 0);
