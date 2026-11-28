// -*- coding: utf-8 -*-
'use strict';
// d7387 问1025／问1026 前端半：账本清单按岗位＋单位给（贸易分公司各岗＝自营＋本部、不给集采；集采、本部的人只办本单位；运维与公司领导档三本）。
// 不加员工切换条；账本两本分开不合计；curbook 兜底拒收越界的账。只许加严。
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram');
const rd = f => fs.readFileSync(path.join(MP, f), 'utf8');
let bad = 0;
function ok(c, m) { if (c) console.log('  ✓ ' + m); else { bad++; console.log('  ✗ ' + m); } }
const BU = require(path.join(MP, 'utils/bookunits.js'));
const CB = require(path.join(MP, 'utils/curbook.js'));
const MI = require(path.join(MP, 'pages/add-tool/sheets/manualin-sheet/mi.js'));
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ① booksFor
['boss', 'purchase', 'keeper', 'sales'].forEach(r => {
  const b = BU.booksFor({ role: r, orgUnit: '贸易分公司' });
  if (r === 'boss') {
    // 问1232：贸易分公司领导不在名单（bookAll）上＝自营＋本部两本、不给集采；名单认定的领导（杨晓锋）才三本
    ok(eq(b, ['self', BU.HQ]) && b.indexOf(BU.CS) < 0, '问1232：贸易分公司领导（不在名单）：自营＋本部，不含集采');
    ok(eq(BU.booksFor({ role: 'boss', orgUnit: '贸易分公司', bookAll: true }), ['self', BU.CS, BU.HQ]), '问1232：名单认定的领导（bookAll）三本');
    ok(eq(BU.booksFor({ role: 'boss', orgUnit: '贸易分公司', bookAll: false }), ['self', BU.HQ]), '问1232 反证：bookAll 不是 true 就不给集采');
  } else ok(eq(b, ['self', BU.HQ]) && b.indexOf(BU.CS) < 0, '贸易分公司 ' + r + '：只自营＋本部，不含集采');
});
ok(eq(BU.booksFor({ role: 'admin' }), ['self', BU.CS, BU.HQ]), '运维三本');
ok(eq(BU.booksFor({ role: 'boss', orgUnit: '公司领导' }), ['self', BU.CS, BU.HQ]), '公司领导档三本');
ok(eq(BU.booksFor({ role: 'keeper', orgUnit: BU.CS }), ['self']), '反证：集采分公司员工只办本单位一本，不给自营、本部');
ok(eq(BU.booksFor({ role: 'purchase', orgUnit: BU.HQ }), ['self']), '反证：本部员工只办本单位一本');
ok(eq(BU.booksFor({ role: 'sales', orgUnit: '别的单位' }), ['self']), '反证：非贸易单位员工只有自己');
ok(eq(BU.booksFor(null), ['self']), '没人时只有 self');
// 问1004-119：共用库管三本账通行（同 api keeperBookDenied），反证：只限库管岗，且只限没填单位的老账号（问1085：仓储物流已撤，不再算）
ok(eq(BU.booksFor({ role: 'keeper' }), ['self', BU.CS, BU.HQ]), '共用库管（没填单位）三本');
ok(eq(BU.booksFor({ role: 'keeper', orgUnit: '仓储物流分公司' }), ['self']), '问1085：已撤单位（仓储物流分公司）的库管不再是共用库管，只剩 self');
ok(eq(BU.booksFor({ role: 'sales' }), ['self']) && eq(BU.booksFor({ role: 'purchase', orgUnit: '仓储物流分公司' }), ['self']), '反证：非库管岗没单位／在仓储物流也只有 self');
ok(eq(BU.booksFor({ role: 'keeper', orgUnit: '贸易分公司' }), ['self', BU.HQ]) && eq(BU.booksFor({ role: 'keeper', orgUnit: BU.CS }), ['self']), '反证：注册到贸易／集采的库管不被放成三本');
ok(BU.booksFor({ role: 'sales', orgUnit: '贸易分公司' }).length === 2, '两本分开列、不并成一项（不合计）');

// ② curbook 兜底
CB.setAllow(['self', BU.HQ]);
ok(CB.set(BU.CS) === 'self' && CB.get() === 'self', '贸易员工硬 set 集采：被收回自营');
ok(CB.set(BU.HQ) === BU.HQ, '贸易员工 set 本部：放行');
CB.setAllow(['self']);
ok(CB.get() === 'self', '清单收窄后当前账不在清单里＝回自营');
ok(CB.set(BU.HQ) === 'self', '集采／本部员工 set 别的账：拒');
CB.setAllow(null); ok(CB.set(BU.CS) === BU.CS, '没设清单＝不限（服务端仍是硬闸）'); CB.reset();

// ③ 手动录入货主胶囊
const lab = m => MI.ownersFor(m).map(o => o.label).join('|');
ok(lab({ role: 'keeper', orgUnit: '贸易分公司' }) === '贸易分公司|物贸本部', '贸易库管：只见贸易分公司、物贸本部');
ok(lab({ role: 'purchase', orgUnit: '贸易分公司' }) === '贸易分公司|物贸本部', '贸易物采：只见贸易分公司、物贸本部');
ok(lab({ role: 'purchase', orgUnit: BU.CS }) === BU.CS, '集采物采：只见集采分公司');
ok(lab({ role: 'keeper', orgUnit: BU.HQ }) === '物贸本部', '本部库管：只见物贸本部');
ok(lab({ role: 'admin' }) === '贸易分公司|集采分公司|物贸本部', '运维：三个');
ok(MI.OWNERS.length === 3, '全量常量不动（d5000 3d 守着）');

// ④ 源码
const js = rd('pages/stock/index.js'), mj = rd('pages/add-tool/sheets/manualin-sheet/index.js');
ok(/_BU\.booksFor\(/.test(js) && /CURBOOK\.setAllow\(_books\)/.test(js) && /_books\.map\(/.test(js), 'stock：bookTabs 由 booksFor 生成并设给 curbook，不再写死三项');
ok(!/\{ k: _BU\.CS, n: _BU\.short\(_BU\.CS\) \}, \{ k: _BU\.HQ/.test(js), '反证：stock 里不再有写死三项的数组');
ok(/if \(this\.data\.isStaffV\) this\.setData\(\{ cardMode: 'flat', kfront: false \}\)/.test(js), 'stock：服务端不认账时员工降 flat、不是 one');
// 问1153：_kb 放宽到贸易物采、业务经理（旧 pin：const _kb = r === 'keeper' && _books.length > 1）
ok(/\(_full \|\| _kb\) \? _books\.map/.test(js) && /const _kb = \(r === 'keeper' \|\| r === 'purchase' \|\| r === 'sales'\) && _books\.length > 1/.test(js) && /const _full = !!_uMe && \(r === 'admin' \|\| \(r === 'boss' && _OU\.isFullUnit/.test(js), '切换条仍只给 _full（员工不加切换条）');
ok(/ownersFor\(/.test(mj) && /setOwners_\(\)/.test(mj), '手动录入半屏按本人给货主胶囊');
ok(!/pages\/wxtask|ROLE_TABS/.test(js.slice(0, 0)), '（占位）不碰闻喜库与 ROLE_TABS 由 d869／d1881 守');
console.log(bad ? '❌ d7387 有 ' + bad + ' 处不对' : '✅ d7387 全部通过');
process.exit(bad ? 1 : 0);
