// -*- coding: utf-8 -*-
// d4656 · 问088补 L413 款到状态用真实台账字段：草稿卡的 payState 由 cust_credit_ledger 汇总（state／availableFen）得出，不靠假设字段。
// 判什么：①没有任何流水（none）→ 不标；②有预付且有余额 → 不标（应付金额要提交时才判，降级）；③预付全被占用（可用 0）→ 'wait'；
//   ④流水对不平（unknown）→ 不标；⑤公司键空或以 # 开头 → 不标；⑥只给客户本人的草稿接线、读失败降级不抛；⑦反证：把「可用≤0」改成永不 wait，第 ③ 项变红；
//   把 unknown 也当 wait，第 ④ 项变红。末行「共 N 项，通过 M，失败 K」。
'use strict';
const fs = require('fs'), path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const CF = path.join(__dirname, '..', 'cloudfunctions', 'ai');
const rq = m => m.charAt(0) === '.' ? require(path.join(CF, m)) : require(m);
const load = src => { const m = { exports: {} }; new Function('module', 'exports', 'require', src)(m, m.exports, rq); return m.exports; };
const src = fs.readFileSync(path.join(CF, 'paystate.js'), 'utf8'), asrc = fs.readFileSync(path.join(CF, 'assistant.js'), 'utf8');
const K1 = 'co1';
const row = (id, kind, fen, ref) => ({ _id: id, companyKey: K1, kind, amountFen: fen, date: '2026-10-01', refCode: ref || '' });
function suite(P) {
  const r = {};
  r.none = P.stateFor([], K1);
  r.spare = P.stateFor([row('a', 'deposit', 1000000)], K1);
  r.full = P.stateFor([row('a', 'deposit', 1000000), row('b', 'occupy', 1000000, 'CK-1')], K1);
  r.unk = P.stateFor([row('a', 'release', 500, 'CK-9')], K1);
  r.nokey = P.stateFor([row('a', 'deposit', 0)], '');
  r.hash = P.stateFor([], '#x');
  return r;
}
const r = suite(load(src));
ok(r.none === null, '1 没有任何流水（none）不标');
ok(r.spare === null, '2 有预付且有余额，应付金额未知，不标（降级）');
ok(r.full === 'wait', '3 预付全被占用（可用 0）标 wait');
ok(r.unk === null, '4 流水对不平（unknown）不标');
ok(r.nokey === null && r.hash === null, '5 公司键为空或 # 开头不标');
ok(/me\.role === 'guest'/.test(asrc.split('paystate.js')[0].slice(-400)) && /catch \(e\) \{ \/\* 台账读不出/.test(asrc), '6 只给客户本人的草稿接线，读失败降级不抛');
ok(/draft\.payState = ps/.test(asrc), '6b 草稿带 payState 字段');
const b1 = suite(load(src.replace("sum.availableFen <= 0 ? 'wait' : null", "false ? 'wait' : null")));
ok(b1.full !== 'wait', '7 撤修反证：永不 wait 时第 3 项会变红');
const b2 = suite(load(src.replace("if (!sum || sum.state !== 'ok') return null;", "if (!sum) return null; if (sum.state !== 'ok') return 'wait';")));
ok(b2.unk === 'wait', '8 撤修反证：unknown 也当 wait 时第 4 项会变红');
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K); process.exit(K ? 1 : 0);
