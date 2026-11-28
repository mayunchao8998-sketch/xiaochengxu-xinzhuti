// -*- coding: utf-8 -*-
// d3622 · 问088 L363 锁形占位：「我的数」预付额度行、问 AI 回答数格的可用现金
//   1 服务端岗位名来自 INTENTS.credit.roles（boss、admin）→ 领导、运维；业务经理拿到锁形，两类领导和运维不加锁
//   2 库管、物采、客户、闻喜库不加锁；贸易分公司业务经理不动
//   3 回答数格：出了「在库」数格的回答，业务经理多一格可用现金（万元）锁形，格数不超过 3、没有数；其他岗位原样
//   4 库存货值业务经理能看，不加锁；lockslot 前端文件、pages/stock 不动
//   5 前端：数格与预付额度行画锁形＋岗位名，点锁形卡不展开，样式 8 的倍数
// 撤修反证：锁名单写死放宽、去掉岗位判据、前端不画，对应项必须变红
'use strict';
const path = require('path'), fs = require('fs'), cp = require('child_process');
const R = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const LK = path.join(__dirname, '../cloudfunctions/ai/lockslot.js');
let bad = 0;
const ok = (id, c, m) => { if (!c) bad++; console.log('  ' + (c ? '✅' : '❌') + ' ' + id + ' ' + m); };
function suite() {
  const asst = { INTENTS: { credit: { roles: ['boss', 'admin'] } } };
  delete require.cache[LK]; delete require.cache[path.join(__dirname, '../cloudfunctions/ai/policy.js')];
  const L = require(LK);
  const me = (role, orgUnit) => ({ role, orgUnit });
  ok('1a', L.whoOf(asst).join() === '领导,运维', '岗位名取自服务端名单：领导、运维');
  ok('1b', L.needLock(me('sales', '物资贸易总部'), asst) && !L.needLock(me('boss', '公司领导'), asst) && !L.needLock(me('admin'), asst), '业务经理要锁，领导和运维不加锁');
  ok('2', ['keeper', 'purchase', 'guest', 'wenxi'].every(r => !L.needLock(me(r), asst)) && !L.needLock(me('sales', '贸易分公司'), asst), '库管、物采、客户、闻喜库、贸易分公司业务经理不动');
  const mc = L.mineCard(me('sales', '物资贸易总部'), asst);
  ok('1c', mc && mc.key === 'credit' && mc.main === null && !mc.cells.length && mc.lock.join() === '领导,运维' && !L.mineCard(me('boss'), asst), '我的数：业务经理得预付额度锁形卡，没有数；领导不出');
  const g = [{ k: '在库（吨）', v: '86.400' }];
  const c1 = L.cashCell(me('sales', '物资贸易总部'), asst, g);
  ok('3a', c1.length === 2 && c1[1].k === '可用现金（万元）' && c1[1].v === '' && c1[1].lock.join() === '领导,运维', '回答数格：业务经理多一格可用现金锁形，没有数');
  ok('3b', L.cashCell(me('boss'), asst, g) === g && L.cashCell(me('sales'), asst, [{ k: '未回款（单）', v: '3' }]).length === 1 && L.cashCell(me('sales'), asst, [g[0], g[0], g[0]]).length === 3, '领导原样；没出在库数格的不加；满 3 格不加');
  const ix = R('cloudfunctions/ai/index.js'), mn = R('cloudfunctions/ai/mine.js');
  ok('3c', /cells: require\('\.\/lockslot\.js'\)\.cashCell\(me, asst, gcells\.concat\(judgeCells\)\)/.test(ix) && /lockslot\.js'\)\.mineCard\(me, asst\)/.test(mn), '服务端两处接入');
  ok('4', !/股|库存货值/.test(R('cloudfunctions/ai/lockslot.js').replace(/库存货值业务经理能看，不在此处加锁/, '')), '库存货值不加锁');
  const w = R('miniprogram/pages/aiask/index.wxml'), j = R('miniprogram/pages/aiask/index.js'), s = R('miniprogram/pages/aiask/index.wxss'), am = R('miniprogram/pages/aiask/aimine.js');
  ok('5a', !/x88hr|item\.lock/.test(w) && (w.match(/<block wx:if="\{\{g\.lock\}\}"><view class="gv lkv">/g) || []).length === 3 && !/gv lkv" wx:if/.test(w), '前端：问439 已去「我的数」页，预付额度行（x88hr）不再存在、wxml 不得再画；数格在三处（nl 回答、简答数格、详情面板）都画锁，用 block 包住免与 wx:else 错配');
  ok('5b', /Array\.isArray\(c\.lock\)/.test(j) && !/mcTap/.test(j + w) && /lock: lk, color: 'cel'/.test(am), '前端：数格收 lock、我的数卡带 lock（问439 去页后点锁形卡不展开的 mcTap 已无，不得再出现）');
  // 2026-10-29 问164 在锁形块之后又追加了「问164 三：对话页去卡片化」整段：判据范围收到锁形块自己（到下一个 /* 问… 段注释为止），块内取值要求不变（8 的倍数，笔画微调不计）。
  const lk0 = s.indexOf('问088 L363 锁形占位'), lk1 = s.indexOf('/* 问', lk0 + 10), lkSeg = s.slice(lk0, lk1 > 0 ? lk1 : undefined);
  const px = (lkSeg.match(/\d+rpx/g) || []).map(x => parseInt(x, 10));
  ok('5c', px.length > 8 && px.filter(x => ![2, 6, 10, 11, 12, 14].includes(x)).every(x => x % 8 === 0), '锁形样式尺寸 8 的倍数（笔画微调不计）');
  ok('5d', !/pages\/stock/.test(R('cloudfunctions/ai/lockslot.js')) && !/x88lt[^}]*background:\s*#/.test(s), '不碰 pages/stock，岗位名不用实心色块');
}
if (process.argv[2] === '--child') { suite(); process.exit(bad ? 1 : 0); }
else {
  console.log('\n【d3622】L363 锁形占位');
  suite();
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  const src = fs.readFileSync(LK, 'utf8');
  const rev = (name, from, to) => {
    if (src.indexOf(from) < 0) { bad++; console.log('  ❌ 反证目标找不到：' + name); return; }
    fs.writeFileSync(LK, src.replace(from, to));
    let out = ''; try { out = cp.execFileSync('node', [__filename, '--child'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { out = String(e.stdout || '') + String(e.stderr || ''); }
    finally { fs.writeFileSync(LK, src); }
    const red = out.split('\n').filter(l => /❌/.test(l) || /Error/.test(l));
    if (!red.length) bad++;
    console.log('  ' + (red.length ? '✅' : '❌') + ' 反证 ' + name + '：撤回后红了 ' + red.length + ' 条（' + (red[0] || '').trim().slice(0, 50) + '…）');
  };
  rev('别的岗位也加锁（判据放宽）', "me.role === 'sales' && rs.length", "me.role !== 'admin' && rs.length");
  rev('贸易分公司也加锁', " && String(me.orgUnit || '') !== '贸易分公司'", '');
  rev('岗位名写死', 'return rs.map(r => ROLE_NAME[r]).filter(Boolean);', "return ['领导', '运维', '业务经理'];");
  rev('不看在库数格也加', "!l.some(c => c && c.k === '在库（吨）') || ", '');
  rev('超过 3 格也加', ' || l.length >= 3', '');
  console.log(bad ? '\n❌ d3622 有 ' + bad + ' 项红' : '\n✅ d3622 全部通过');
  process.exit(bad ? 1 : 0);
}
