// -*- coding: utf-8 -*-
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const path = require('path'), fs = require('fs'), cp = require('child_process');
const P = path.join(__dirname, '..', 'cloudfunctions', 'ai', 'index.js');
const MUT = process.env.MUT || '';
const MUTS = { nostrip: ['if (sk && sk !== safe.party) safe.party = sk;', ''] };
if (MUT) {
  if (!MUTS[MUT]) { console.log('未知撤修 ' + MUT); process.exit(3); }
  const rd = fs.readFileSync; let hit = false;
  fs.readFileSync = function (f, ...r) {
    const t = rd.call(this, f, ...r);
    if (String(f) !== P || typeof t !== 'string') return t;
    if (t.indexOf(MUTS[MUT][0]) < 0) { console.log('撤修没生效：锚点不在'); process.exit(3); }
    hit = true; return t.replace(MUTS[MUT][0], MUTS[MUT][1]);
  };
  process.on('exit', () => { if (!hit) console.log('撤修没生效：没读到 index.js'); });
}
const H = require('./aieval/harness.js');
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log((c ? '通过 ' : '失败 ') + m); };
const say = (m, t) => ({ text: t, messages: m.concat([{ role: 'assistant', content: t }]), usage: { total_tokens: 1 } });
const call = (m, n, a) => ({ text: '', messages: m.concat([{ role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: n, arguments: JSON.stringify(a) } }] }]), usage: { total_tokens: 1 } });
// 脚本模型：先调一次工具，之后不管工具回什么都自己改写成一句（用来证明最终句子是程序出的、不是模型措辞）
const mk = (n, a) => { let d = 0; return async p => { const m = p.messages; if (!d) { d = 1; return call(m, n, a); } return say(m, '模型自己改写的一句话。'); }; };
// d5971 · 问652-②：「X家客户」是「名字＋客户」的口语说法，通则：剥掉末尾「客户」再去客户册里认名（不绑「甲」，换名也成立）。
// 正例：客户册里叫「甲家」「戊记」，用户说「甲家客户」「戊记这家客户」，工具按「甲家」「戊记」查到，不再追问「没找到」。
// 反例：客户册里真有叫「丙家客户」的不剥；只剩一个字不剥。撤修 nostrip（不剥）→ 正例变红。
async function main() {
  console.log('\n【d5971】X家客户剥「客户」认名');
  const rename = (from, to) => S => { S.orders.forEach(o => { if (o.party === from || o.customerName === from) { if (o.party === from) o.party = to; if (o.customerName === from) o.customerName = to; } }); };
  const T = [['甲家', '甲家客户'], ['戊记', '戊记这家客户'], ['己源', '己源的客户']];
  for (const [nm, said] of T) {
    const r = await H.runOnce({ id: 'd5971-' + nm, who: 'o-sA', q: said + '上月提了多少', history: [], seed: [], setup: rename('甲家客户有限公司', nm) }, mk('getCustomer', { party: said }));
    const t = String(r.text || '');
    ok(!/没找到/.test(t) && !(r.raw && r.raw.pick), '「' + said + '」按「' + nm + '」认到，不追问（text=' + t.slice(0, 30) + '）');
  }
  const NR = require(path.join(__dirname, '..', 'cloudfunctions', 'ai', 'nameres.js'));
  ok(NR.stripKehu('丙家客户', ['丙家客户']) === '丙家客户', '客户册里真有「丙家客户」不剥');
  ok(NR.stripKehu('客户', []) === '客户' && NR.stripKehu('家客户', []) === '家客户', '剥完不足两个字不剥');
  ok(NR.stripKehu('甲家客户', ['甲家']) === '甲家' && NR.stripKehu('张三', []) === '张三', '通则：剥「客户」，别的名字原样');
}

if (!MUT) {
  (async () => {
    await main();
    for (const k of Object.keys(MUTS)) {
      const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { MUT: k }), encoding: 'utf8', timeout: 280000 });
      const out = String(r.stdout || ''), reds = (out.match(/^失败 /gm) || []).length;
      ok(r.status === 1 && reds >= 1, '撤修 ' + k + ' 应变红（退出码 ' + r.status + '，红 ' + reds + ' 项）');
    }
    console.log(bad ? '共有 ' + bad + ' 项失败' : '全部通过');
    process.exit(bad ? 1 : 0);
  })().catch(e => { console.log('出错 ' + (e && e.stack || e)); process.exit(2); });
} else main().then(() => process.exit(bad ? 1 : 0)).catch(e => { console.log('出错 ' + (e && e.stack || e)); process.exit(2); });
