// -*- coding: utf-8 -*-
// d6062 · 问666 ③：G18「螺纹这周价格走势」——askfirst 规则 3 走势／价格类能合理假设就不反问：默认取主销规格，首句说明取的哪个规格。
//   1 「螺纹这周价格走势」：不再反问，返回 narrow（规格取主销 Φ18×12000，首句写明），问句尾带规格；「盘螺最近一周走势」取盘螺Φ8
//   2 问句点了直径（螺纹18走势）：取候选里的 12 米；问了合计／全部：照旧反问（不动）
//   3 别的先问规格的场景不动：批次明细（螺纹进价批次）仍反问「查哪个规格？」；问句已点规格的不处理
//   4 有常看规格时仍按常看规格（问261-5 优先），不被主销规格盖掉
// 反证 D6062_MUT=noassume（撤假设）→ 1、2 红。末行「共 N 项，通过 M，失败 K」。
'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const path = require('path'), fs = require('fs');
const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
function hook(MUT, table) {
  if (!MUT) return;
  const rd = fs.readFileSync; let hit = false;
  fs.readFileSync = function (f, ...r) {
    const t = rd.call(this, f, ...r); const m = table[MUT];
    if (!m) { console.log('未知撤修 ' + MUT); process.exit(3); }
    if (String(f) !== path.join(AI, m[0]) || typeof t !== 'string') return t;
    if (t.indexOf(m[1]) < 0) { console.log('撤修没生效：锚点不在'); process.exit(3); }
    hit = true; return t.replace(m[1], m[2]);
  };
  process.on('exit', () => { if (!hit) console.log('撤修没生效：没读到 ' + table[MUT][0]); });
}
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const fin = () => { console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K); process.exit(K ? 1 : 0); };
const tc = (id, name, a) => ({ id, type: 'function', function: { name, arguments: JSON.stringify(a || {}) } });
const say = (msgs, t) => ({ text: t, messages: msgs.concat([{ role: 'assistant', content: t }]), usage: { total_tokens: 1 } });
const call = (msgs, list, tag) => ({ text: '', messages: msgs.concat([{ role: 'assistant', content: '', tool_calls: list.map((a, i) => tc(tag + i, a[0], a[1])) }]), usage: { total_tokens: 1 } });
const strip = lt => lt.replace(/【[^】]*】[^\n]*\n?/g, '').slice(0, 200) || '好的。';
hook(process.env.D6062_MUT || '', { noassume: ['askfirst.js', "sTool === 'getPriceHistory' && !AGG_RE.test(q)", "sTool === 'getPriceHistory' && false"] });
const af = require(path.join(AI, 'askfirst.js'));
const D = (q, extra) => af.detect(q, { role: 'boss' }, Object.assign({ allowed: ['getPriceHistory', 'getInboundBatches'], today: '2026-11-07', staff: [], custNames: [], history: [], mainSpec: { 螺纹钢: 'Φ18×12000', 盘螺: '盘螺Φ8' } }, extra || {}));   // mainSpec 为演练给定（真实由本单位近 30 天出库定，见 d6064）
let r = D('螺纹这周价格走势');
ok(!!r && !r.pick && !!r.narrow && r.narrow.spec === 'Φ18×12000' && /出库最多的规格 Φ18×12000/.test(r.narrow.lead) && /Φ18×12000/.test(r.narrow.q) && r.narrow.tool === 'getPriceHistory', '1 螺纹走势不反问，取主销规格且首句写明');
r = D('盘螺最近一周价格走势');
ok(!!r && !!r.narrow && r.narrow.spec === '盘螺Φ8', '1b 盘螺走势取盘螺Φ8');
r = D('螺纹18这周价格走势');
ok(!!r && !!r.narrow && r.narrow.spec === 'Φ18×12000', '2 点了直径取候选里的 12 米');
r = D('螺纹价格走势合计');
ok(!!r && !!r.pick && r.pick.lead === '查哪个规格？', '2b 问合计仍反问');
r = D('螺纹进价批次');
ok(!!r && !!r.pick && r.pick.lead === '查哪个规格？', '3 批次明细仍反问规格');
r = D('Φ20×12000 这周价格走势');
ok(r === null, '3b 已点规格的不处理');
r = D('螺纹这周价格走势', { fav: 'Φ20×12000' });
ok(!!r && !!r.narrow && r.narrow.spec === 'Φ20×12000' && /常看/.test(r.narrow.lead), '4 有常看规格按常看规格');
fin();
