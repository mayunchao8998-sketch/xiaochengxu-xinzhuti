// -*- coding: utf-8 -*-
// d7955 · 问1192-07：周报扩展事实 reportExt 按所点的账收窄；点名别家账不回落自营
//   A 行为：同一份来源，自营入库 30 吨、集采账入库 50 吨——bookSources 后扩展事实只算集采那 50 吨
//   B 源码：api qWeeklyReport 的 ext 段按 event.book 取 bookSources，点名账但 me.orgUnit 不是该账则拒（EXT_BOOK_DENIED），不回落
// 反证（D7955_MUT=1）：ext 段不换账本来源、去掉点名闸 → 必红
const fs = require('fs'), path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const MUT = !!process.env.D7955_MUT;
const W = require('../cloudfunctions/api/weeklyreport.js');
let n = 0, bad = 0; const t = (m, c) => { n++; if (!c) { bad++; console.log('  ❌ ' + m); } else console.log('  ✅ ' + m); };
const J = '集采分公司', SPEC = 'HRB400E-16';
const mk = rows => ({ rows, complete: true, stable: true });
const inO = (id, owner, w) => ({ _id: id, code: id.toUpperCase(), mode: 'in', date: '2026-11-17', orgUnit: '贸易分公司', stockOwner: owner, items: [{ spec: SPEC, weight: w, costAmount: w * 3000, costPrice: 3000, settled: true }] });
const all = [inO('si', '', 30), inO('ji', J, 50)];
const src = { orders: Object.assign(mk(all), { consignRows: all.filter(x => x.stockOwner) }), prices: mk([]), plans: mk([]), users: mk([]), millstock: mk([]) };
const ext = s => W.reportExt({ sources: s, period: { kind: 'week' }, today: '2026-11-21' });
let api = fs.readFileSync(path.join(__dirname, '../cloudfunctions/api/index.js'), 'utf8');
if (MUT) { api = api.replace('WREPORT.bookSources(srcs0, named)', 'srcs0').replace("if (named && me.orgUnit !== named) throw new Error('EXT_BOOK_DENIED');", ''); }
console.log('\n【d7955】问1192-07 周报扩展事实按账收窄');
const e0 = ext(src), e1 = ext(MUT ? src : W.bookSources(src, J));
t('自营来源：入库 30 吨', e0.weekly[0].inMilli === 30000);
t('集采账来源：只算集采 50 吨，不含自营', e1.weekly[0].inMilli === 50000 && e1.weekly[0].inTrucks === 1);
const seg = (api.match(/if \(event && event\.reportExt === true && report\.ready\) \{[\s\S]*?return done\(report\)/) || [''])[0];
t('ext 段按点名账换来源', /WREPORT\.bookSources\(srcs0, named\)/.test(seg) && /BOOK_UNITS\.indexOf\(event\.book\) >= 0/.test(seg));
t('点名账与本人账不符 → 拒，不回落自营', /if \(named && me\.orgUnit !== named\) throw new Error\('EXT_BOOK_DENIED'\)/.test(seg) && /EXT_FAILED|unavailable: true/.test(seg));
t('拒后回包 ext.unavailable，不带自营数据', /report\.ext = \{ ver: null, unavailable: true/.test(seg));
console.log(bad ? '❌ d7955 ' + bad + ' 项不过' : '✅ d7955 全过（' + n + ' 项）');
process.exit(bad ? 1 : 0);
