// d1191 · 2026-10-10 K 路 K-3（Codex 0003 §一 K-3）：AI 库存问答「在库」主数＝账面净结存（同库存页／周报在库吨），有超卖时分列正库存、超卖
//   旧：assistant.js 把正吨合计 tot 叫「在库」——与库存页／周报的净吨不同名同义
//   手算 S1（Codex 样本）：Φ20 入 10 出 15、Φ22 入 5 → 正库存 5、超卖 5、账面净结存 0
//     全部规格：「全部规格在库 0.000 吨（账面净结存），其中正库存 5.000 吨（1 个规格）、超卖 5.000 吨（1 个规格）。」
//     表：Φ20 在库吨 -5.000、超卖吨 5.000；Φ22 在库吨 5.000、超卖吨 ''
//     单问 Φ20：「Φ20×9000在库 -5.000 吨（账面净结存），其中正库存 0.000 吨、超卖 5.000 吨。」
//   手算 S2（无超卖，只 Φ22 入 5）：「全部规格在库 5.000 吨（1 个规格）。」——无超卖不出额外字样，措辞同旧
//   S3：分公司领导（UB 档位表）同 S1 文字与净吨表
//   核的是 answer() 返回的完整问答文字＋表，不只 core 对象
//   反证（子进程内存替换，不碰磁盘）：主数改回正吨合计、去掉正库存／超卖分列、表里在库吨改回正吨，各自必须红
// 用法：node lab/d1191_k3_ai_stock_net_wording.js
'use strict';
// 问1004-87 配套：问1004-87 起回包末行带「（以上数据取自：xx账）」，整串比对前先剥掉；尾行必须在（更严）
function body(r) { var t = String(r.text || ''); var m = t.match(/\n（以上数据取自：[^）]+）$/); return m ? t.slice(0, m.index) : t + '\u0000缺账本尾行'; }

const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D1191_MUT ? JSON.parse(process.env.D1191_MUT) : null;
if (MUT) {
  const M = require('module'), js = M._extensions['.js'], orig = fs.readFileSync;
  M._extensions['.js'] = function (mod, filename) {
    const fp = filename.replace(/\\/g, '/'), hit = MUT.list.filter(m => fp.endsWith(m.file));
    if (!hit.length) return js(mod, filename);
    let t = orig.call(fs, filename, 'utf8');
    for (const m of hit) { if (t.indexOf(m.from) < 0) { console.log('反证锚点没找到：' + m.file + ' ' + m.from.slice(0, 60)); process.exit(3); } t = t.split(m.from).join(m.to); }
    mod._compile(t, filename);
  };
}
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const ROOTP = path.join(__dirname, '..');
const P = require(path.join(ROOTP, 'cloudfunctions/ai/price.js'));
const asst = require(path.join(ROOTP, 'cloudfunctions/ai/assistant.js'));
const R = {}; let bad = 0;
const ok = (id, c, m) => { if (R[id] === undefined) R[id] = true; R[id] = R[id] && !!c; console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const TODAY = '2026-10-20', A = 'Φ20×9000', B = 'Φ22×9000';
const inn = (id, d, spec, w) => ({ _id: id, code: 'RK-' + id, mode: 'in', date: d, items: [{ spec, weight: w, settled: true, costPrice: 3000, costAmount: w * 3000 }] });
const out = (id, d, spec, w) => ({ _id: id, code: 'CK-' + id, mode: 'out', wbConfirmed: true, date: d, orgUnit: '公司领导', items: [{ spec, weight: w, salePrice: 4000, saleAmount: w * 4000 }] });
const S1 = [inn('a1', '2026-10-02', A, 10), out('a2', '2026-10-05', A, 15), inn('b1', '2026-10-03', B, 5)];
const S2 = [inn('b1', '2026-10-03', B, 5)];
const envOf = os => ({ orders: async () => os, prices: async () => P.expandPrices([]), plans: async () => [] });
const BOSS = { _openid: 'o-b', role: 'boss', status: 'active', orgUnit: '公司领导', name: '总经理' };
const UBOSS = { _openid: 'o-bE', role: 'boss', status: 'active', orgUnit: '贸易分公司', name: '贸易领导' };
const row = (r, sp) => (r.table || []).find(x => x.规格 === sp) || {};
async function main() {
  {
    const r = await asst.answer(Object.assign({}, BOSS), 'stock', {}, TODAY, envOf(S1));
    const want = '全部规格在库 0.000 吨（账面净结存），其中正库存 5.000 吨（1 个规格）、超卖 5.000 吨（1 个规格）。';
    ok('S1.全部文字', body(r) === want, '实得「' + r.text + '」（手算「' + want + '」）');
    ok('S1.表', row(r, A).在库吨 === '-5.000' && row(r, A).超卖吨 === '5.000' && row(r, B).在库吨 === '5.000' && row(r, B).超卖吨 === '',
      '表 ' + JSON.stringify(r.table) + '（手算 Φ20 -5.000／5.000，Φ22 5.000／空）');
    const r1 = await asst.answer(Object.assign({}, BOSS), 'stock', { spec: A }, TODAY, envOf(S1));
    const want1 = A + '在库 -5.000 吨（账面净结存），其中正库存 0.000 吨、超卖 5.000 吨。';
    ok('S1.单规格', body(r1) === want1, '实得「' + r1.text + '」（手算「' + want1 + '」）');
  }
  {
    const r = await asst.answer(Object.assign({}, BOSS), 'stock', {}, TODAY, envOf(S2));
    const want = '全部规格在库 5.000 吨（1 个规格）。';
    ok('S2.无超卖', body(r) === want && !/超卖|正库存|净结存/.test(r.text) && row(r, B).在库吨 === '5.000' && row(r, B).超卖吨 === undefined,
      '实得「' + r.text + '」表 ' + JSON.stringify(r.table) + '（手算「' + want + '」，无超卖列）');
  }
  {
    const r = await asst.answer(Object.assign({}, UBOSS), 'stock', {}, TODAY, envOf(S1));
    const want = '全部规格在库 0.000 吨（账面净结存），其中正库存 5.000 吨（1 个规格）、超卖 5.000 吨（1 个规格）。';
    ok('S3.分公司领导', body(r) === want && row(r, A).在库吨 === '-5.000' && row(r, A).库龄 !== undefined, '实得「' + r.text + '」表 ' + JSON.stringify(r.table));
  }
  console.log('RESULT ' + JSON.stringify(R));
  if (MUT) process.exit(0);
  const F = 'cloudfunctions/ai/assistant.js';
  const CASES = [
    { id: 'X1 主数改回正吨合计', from: "'在库 ' + t3(net) + ' 吨' + (ovR.length", to: "'在库 ' + t3(tot) + ' 吨' + (ovR.length", want: ['S1.全部文字', 'S1.单规格', 'S3.分公司领导'] },
    { id: 'X2 不分列正库存超卖', from: "(ovR.length\n        ? '（账面净结存）", to: "(false\n        ? '（账面净结存）", want: ['S1.全部文字', 'S1.单规格'] },
    { id: 'X3 表里在库吨改回正吨', from: "在库吨: t3(x.bal - (x.over || 0)), 库龄天", to: '在库吨: t3(x.bal), 库龄天', want: ['S1.表'] }
  ];
  for (const c of CASES) {
    const env = Object.assign({}, process.env, { D1191_MUT: JSON.stringify({ list: [{ file: F, from: c.from, to: c.to }] }) });
    const o = cp.spawnSync(process.execPath, [__filename], { env, encoding: 'utf8', maxBuffer: 64 << 20 });
    const m = /RESULT (\{.*\})/.exec(o.stdout || ''), got = m ? JSON.parse(m[1]) : null, red = got ? Object.keys(got).filter(k => !got[k]) : [];
    ok(c.id, got && c.want.every(k => red.indexOf(k) >= 0), '反证应红 ' + c.want.join('、') + '，实红 ' + (red.join('、') || (got ? '无' : '子进程没跑完：' + String(o.stdout || o.stderr).slice(-200))));
  }
  console.log(bad ? '❌ d1191 ' + bad + ' 项不过' : '✅ d1191 全过（三组五项＋反证 ' + CASES.length + ' 条）');
  process.exit(bad ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(1); });
