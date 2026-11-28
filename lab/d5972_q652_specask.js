// -*- coding: utf-8 -*-
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const path = require('path'), fs = require('fs'), cp = require('child_process');
const P = path.join(__dirname, '..', 'cloudfunctions', 'ai', 'index.js');
const MUT = process.env.MUT || '';
const MUTS = { nospecask: ['sc.length >= 2 ?', 'false ?'] };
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
// d5972 · 问652-③：规格歧义（只说直径、两种定尺都有）——澄清句「是A还是B？」和选项胶囊由程序出，选项只取工具结果里的候选，模型怎么改写都不动；点选按所选规格重查同一个工具。
// 正例：公司领导问「Φ32 还有多少库存」，脚本模型调 getStock{spec:Φ32} 后乱改写，最终文本仍是程序句；pick 选项是两种真实规格，各带重查 calls。
// 反例：问的是明确规格（Φ18×9000）不出澄清。撤修 nospecask（不出 specAsk）→ 正例红。闻喜库不碰（只改 index.js／askfirst.js）。
async function main() {
  console.log('\n【d5972】规格歧义由程序澄清并出选项');
  const r = await H.runOnce({ id: 'd5972a', who: 'o-bT', q: 'Φ32 还有多少库存', history: [], seed: [] }, mk('getStock', { spec: 'Φ32' }));
  const pk = r.raw && r.raw.pick, ts = pk && pk.opts ? pk.opts.filter(o => /^Φ32×\d+$/.test(o.t)) : [], dec = (() => { try { return JSON.parse(Buffer.from(String(pk.pid).split('.')[0], 'base64').toString('utf8')); } catch (e) { return {}; } })(), dc = (dec.o || []).filter(o => o.calls);
  ok(/^是Φ32×\d+还是Φ32×\d+？$/.test(String(r.text || '')), '最终文本是程序澄清句（' + r.text + '）');
  ok(!!pk && pk.kind === 'ask' && ts.length === 2 && dc.length === 2 && dc.every(o => o.calls[0].tool === 'getStock' && o.calls[0].args.spec === o.t), '胶囊是两种真实规格，各带 getStock 重查（' + JSON.stringify(ts.map(o => o.t)) + '）');
  const r2 = await H.runOnce({ id: 'd5972b', who: 'o-bT', q: 'Φ18×9000 还有多少库存', history: [], seed: [] }, mk('getStock', { spec: 'Φ18×9000' }));
  ok(!/还是/.test(String(r2.text || '')) && !(r2.raw && r2.raw.pick && /还是/.test(r2.raw.pick.lead || '')), '明确规格不出澄清（' + String(r2.text).slice(0, 24) + '）');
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
