// -*- coding: utf-8 -*-
// d3480 · 问058-2：事后改入库价（costPrice）要留痕——人工结算与结算回填两条写入路径，日志都带原价与新价（原来没有记「无」）。
// 静态断言钉住两处源码；每条各有撤修反证。本文件只写不跑全量。
const L = require('./lib_d313x');
L.mutate({
  apiold: ['cloudfunctions/api/index.js', "'；原入库价 ' + oldCost + ' → 新入库价 ' + price", "''"],
  apinone: ['cloudfunctions/api/index.js', "? '无' : Number(it.costPrice);", "? 0 : Number(it.costPrice);"],
  setold: ['cloudfunctions/settle/index.js', "' 原入库价 ' + oldCost + ' → 新入库价 ' + it.costPrice", "''"],
  setnote: ['cloudfunctions/settle/index.js', "+ priceLogs.join('；')).slice(0, 2000) }]);", "+ '').slice(0, 2000) }]);"],   // 2026-10-24 审核：结算备注加了 2000 字封顶，锚点随改（原串落空＝假过）
  setorder: ['cloudfunctions/settle/index.js', "const oldCost = (it.costPrice", "const oldCostX = (it.costPrice"]
});
const api = L.src('cloudfunctions/api/index.js');
const st = L.src('cloudfunctions/settle/index.js');

// ---------- 人工结算（api actSettleItem） ----------
const a0 = api.indexOf('async function actSettleItem'), a1 = api.indexOf('// ---------- 需用计划', a0);
const A = api.slice(a0, a1);
L.ok(a0 > 0 && a1 > a0, '1 找到 actSettleItem 函数体');
L.ok(/const oldCost = \(it\.costPrice == null[^\n]*\? '无' : Number\(it\.costPrice\);/.test(A), '2 人工结算：先取该行原 costPrice，没有就记「无」');
L.ok(A.indexOf('const oldCost') > 0 && A.indexOf('const oldCost') < A.indexOf('costPrice: price,'), '3 人工结算：原价在被新价覆盖之前取');
L.ok(/logOf\(me, '采购人工结算',[\s\S]*?原入库价 ' \+ oldCost \+ ' → 新入库价 ' \+ price\)/.test(A), '4 人工结算：日志带原入库价和新入库价');

// ---------- 结算回填（settle applyRows） ----------
const s0 = st.indexOf('const priceLogs = []'), s1 = st.indexOf("act: '结算回填'", s0);
const S = st.slice(s0, s1 + 300);
L.ok(s0 > 0 && s1 > s0, '5 找到结算回填写日志的位置');
L.ok(S.indexOf('const oldCost =') > 0 && S.indexOf('const oldCost =') < S.indexOf('it.costPrice = x.row.priceTax'), '6 结算回填：原价在 costPrice 被覆盖之前取（含红冲后修正行覆盖）');
L.ok(/\? '无' : Number\(it\.costPrice\)/.test(S), '7 结算回填：原来没有就记「无」');
L.ok(/priceLogs\.push\([^\n]*原入库价 ' \+ oldCost \+ ' → 新入库价 ' \+ it\.costPrice\)/.test(S), '8 结算回填：每个贴上的行记原价→新价（新价取最终落库值）');
L.ok(/act: '结算回填', note: [^\n]*priceLogs\.join\('；'\)/.test(S), '9 结算回填日志的 note 带上所有行的原价与新价');
// 不放宽：既有校验原样在
L.ok(/该行已结算，不覆盖/.test(st) && /已封账，不能红冲覆盖/.test(st) && /这一行已经结算过了/.test(api), '10 既有校验原样保留（已结算不覆盖、封账、人工结算不覆盖已结算行）');
L.done(__filename, { apiold: 1, apinone: 1, setold: 1, setnote: 1, setorder: 1 });
