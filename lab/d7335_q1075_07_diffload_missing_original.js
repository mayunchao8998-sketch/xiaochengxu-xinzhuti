// -*- coding: utf-8 -*-
// ============ 演练 d7335 · 2026-11-14 问1075-07：diffLoad 原单取不到时库管拒绝，不再按 undefined 放行 ============
// 反证：集采库管打开一件指向「不存在的出库单」的差异案 → 拒（旧代码 keeperBookDenied(undefined) 返回 false 放行）。
// 正证：原单在本账 → 读得到；原单在他账 → 仍拒；运维不受影响。
const fs = require('fs');
const { load, S, as, stub } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (openid, ev) => { as(openid); return await api.main(ev); };
const JC = '集采分公司', BB = '物资贸易总部';
const dc = (id, bizId) => ({ _id: id, status: 'open', bizType: 'order', bizId: bizId, kind: '少', handlerOpenid: '', createdAt: new Date(), events: [] });
(async function () {
  console.log('\n【d7335】问1075-07 diffLoad 原单缺失');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  stub.__clearSent();
  S.users = [
    { _id: 'u-k', _openid: 'o-k', name: '集采库管', role: 'keeper', status: 'active', orgUnit: JC },
    { _id: 'u-a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active' }
  ];
  S.orders = [
    { _id: 'ord-jc', code: 'CK1', mode: 'out', stockOwner: JC, voided: false, items: [], logs: [] },
    { _id: 'ord-bb', code: 'CK2', mode: 'out', stockOwner: BB, voided: false, items: [], logs: [] }
  ];
  S.diff_cases = [dc('d-missing', 'ord-gone'), dc('d-jc', 'ord-jc'), dc('d-bb', 'ord-bb')];
  let r = await call('o-k', { action: 'qDiffCase', id: 'd-missing' });
  ok(r.ok === false, '集采库管读「原单已不存在」的差异案：拒：' + (r.msg || ''));
  r = await call('o-k', { action: 'qDiffCase', id: 'd-jc' });
  ok(r.ok === true, '反证：原单在本账：读得到' + (r.ok ? '' : '：' + r.msg));
  r = await call('o-k', { action: 'qDiffCase', id: 'd-bb' });
  ok(r.ok === false, '反证：原单在他账：仍拒：' + (r.msg || ''));
  r = await call('o-a', { action: 'qDiffCase', id: 'd-missing' });
  ok(r.ok === true, '运维读原单缺失的案：不受影响（只限库管）' + (r.ok ? '' : '：' + r.msg));
  const src = fs.readFileSync(require('path').join(__dirname, '../cloudfunctions/api/index.js'), 'utf8');
  ok(src.indexOf('if (!(sg && sg.data) || keeperBookDenied(me, sg.data, false)) return null;') >= 0, '锚点：diffLoad 原单缺失即拒的那一行在');
  console.log(bad ? '\n❌ d7335 有 ' + bad + ' 处不对' : '\n✅ d7335 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
