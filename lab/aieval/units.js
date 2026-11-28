// 单元级自检（node lab/aieval/units.js）：聊天入口够不到的纯函数，直接调。只读云函数，不改。
// 带 known 的是「当前代码本来就红」，不计失败；变绿了会提示去掉标记。
const path = require('path'); const R = p => require(path.join(__dirname, '..', '..', 'cloudfunctions', 'ai', p));
const O = R('remind_order'); const TR = R('remind_trend');
let bad = 0, redKnown = 0, greenUnexpected = 0;
const t = (name, fn, known) => { let ok = false, why = ''; try { const r = fn(); ok = r === true || r === undefined; if (!ok) why = String(r); } catch (e) { why = '抛错：' + e.message; }
  if (known) { if (ok) { greenUnexpected++; console.log('⚠ 意外变绿（去掉 known）' + name); } else { redKnown++; console.log('🟥 已知红 ' + name + '  ' + why + '  [' + known + ']'); } return; }
  console.log((ok ? '✓ ' : '✗ ') + name + (ok ? '' : '  ' + why)); if (!ok) bad++; };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b) || ('得 ' + JSON.stringify(a) + ' 应 ' + JSON.stringify(b));
const it = [{ id: 'a', key: 'a', mag: 5 }, { id: 'b', key: 'b', mag: -9 }, { id: 'c', key: 'c', mag: 1 }, { id: 'd', key: 'd', mag: 3 }];
const ids = r => r.items.map(x => x.id).join('');

console.log('== remind_order.pickToday：每人每天最多 3 条、按金额绝对值从大到小、22 点到次日 7 点不出 ==');
t('10 点：取 b,a,d，其余 1 条记在 more', () => eq([ids(O.pickToday(it, { hour: 10 })), O.pickToday(it, { hour: 10 }).more], ['bad', 1]));
t('今天已推 2 条，只再出 1 条', () => eq(ids(O.pickToday(it, { hour: 10, sentToday: 2 })), 'b'));
t('今天已推满 3 条，不再出', () => eq(O.pickToday(it, { hour: 10, sentToday: 3 }).items.length, 0));
t('22 点安静', () => O.pickToday(it, { hour: 22 }).quiet === true);
t('21 点不安静', () => O.pickToday(it, { hour: 21 }).quiet === false);
t('6 点安静，7 点不安静', () => O.pickToday(it, { hour: 6 }).quiet === true && O.pickToday(it, { hour: 7 }).quiet === false);
t('cap 为负不出现负数 slice', () => eq(O.pickToday(it, { hour: 10, cap: -1 }).items.length, 0));
t('同金额按 key 定序（稳定）', () => eq(ids(O.pickToday([{ id: 'y', key: 'y', mag: 5 }, { id: 'x', key: 'x', mag: 5 }], { hour: 10 })), 'xy'));
t('缺 hour（未知时刻）不得照常推', () => O.pickToday(it, {}).quiet === true);

console.log('\n== remind_order.patchCfg：门槛改值要在范围内、原型链名不算 ==');
const cur = {};
t('范围内可改', () => O.patchCfg(cur, { lowPrice: 50 }).ok === true);
t('低于下限被拒', () => O.patchCfg(cur, { lowPrice: 0 }).ok === false);
t('高于上限被拒', () => O.patchCfg(cur, { lowPrice: 5001 }).ok === false);
t('NaN 被拒', () => O.patchCfg(cur, { lowPrice: 'abc' }).ok === false);
t('Infinity 被拒', () => O.patchCfg(cur, { lowPrice: Infinity }).ok === false);
t('原型链名 constructor 被拒', () => O.patchCfg(cur, { constructor: 1 }).ok === false);
t('空补丁被拒', () => O.patchCfg(cur, {}).ok === false);
t('开关值非布尔被拒', () => O.patchCfg(cur, { off: { lowPrice: 'yes' } }).ok === false);
t('freightShare 上限 100（百分数不可超 100）', () => O.patchCfg(cur, { freightShare: 101 }).ok === false);

console.log('\n== remind_trend.quiet ==');
t('趋势提醒同样 22～7 点安静', () => TR.quiet(22) === true && TR.quiet(6) === true && TR.quiet(7) === false);

console.log('\n' + (bad ? '单元自检失败 ' + bad + ' 项' : '单元自检全部符合预期') + '；已知红 ' + redKnown + ' 项；意外变绿 ' + greenUnexpected + ' 项');
process.exit(bad || greenUnexpected ? 1 : 0);
