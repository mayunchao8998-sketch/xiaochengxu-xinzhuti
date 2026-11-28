// -*- coding: utf-8 -*-
// 问205-74（问159）：「最久」用小时（定稿 问094-1-08c）＋建议动作块「去催办」
// 云端 chainPending 要给 maxHours；前端按小时聚合（老数据只有 maxDays 时折成 天×24）；半屏有建议动作与去催办钮
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
let bad = 0;
const ok = (n, c) => { if (!c) { console.log('✗ ' + n); bad++; } else console.log('  ✅ ' + n); };
const cf0 = rd('cloudfunctions/api/index.js'), js0 = rd('miniprogram/pages/report/index.js'), wx0 = rd('miniprogram/pages/report/index.wxml');
function load(js) {
  let pg = null, nav = [];
  const req = p => {
    if (p === '../../utils/ai.js') return { askFull: async () => null, ask: async () => null, onCached() {} };
    if (p === '../../utils/go.js') return { go(a, u) { nav.push(u); }, goTab() {} };
    if (p === '../../utils/route.js') return { open() {}, saveCtx() {} };
    if (p === '../../utils/api.js') return { call: async () => ({ pending: [{ whoName: '物采', n: 3, weight: 138, maxHours: 216, maxDays: 9 }, { whoName: '库管', n: 1, weight: 2, maxDays: 2 }] }), modal() {} };
    try { return require(path.join(root, 'miniprogram/pages/report', p)); } catch (e) { return {}; }
  };
  new Function('Page', 'wx', 'require', 'getApp', js)(o => { pg = o; }, { getStorageSync: () => '', setStorageSync() {}, removeStorageSync() {}, cloud: {}, getSystemInfoSync: () => ({}) }, req, () => ({ globalData: {} }));
  pg.data = Object.assign({}, pg.data, { full: true, kind: 'week', v: { stuck: [] } });
  pg.setData = o => Object.assign(pg.data, o);
  pg._seq = 1; pg._r = {};
  return { pg, nav };
}
async function suite(cf, js, wx) {
  const r = []; const t = (k, c) => r.push([k, !!c]);
  t('云端有 hoursSince 且 pack 给 maxHours', /function hoursSince\(/.test(cf) && /maxHours:\s*list\.length/.test(cf) && /hoursSince\(x\.date\)/.test(cf) && /Math\.floor\(\(Date\.now\(\) - t\) \/ 3600000\)/.test(cf));
  const { pg, nav } = load(js);
  pg.whoLoad(1, ['2026-10-01', '2026-10-29']); await new Promise(x => setTimeout(x, 10));
  const w = pg.data.who || [];
  t('物采取 maxHours 216，库管只有 maxDays 2 折成 48', w.length === 2 && w[0].hours === 216 && w[1].hours === 48);
  pg.dtOpen({ currentTarget: { dataset: { k: 'who', key: '物采' } } });
  const d = pg.data.dt || {};
  t('数格是「最久（小时）」216', (d.seg1 || []).some(c => c.k === '最久（小时）' && c.v === '216') && !(d.seg1 || []).some(c => /（天）/.test(c.k)));
  t('按人表头与行都是小时', d.foldHead && d.foldHead[3] === '最久（小时）' && d.fold[0][3] === '216');
  t('建议动作块：小标、程序句、去催办', d.act && d.act.head === '建议动作' && /物采/.test(d.act.text) && /216小时/.test(d.act.text) && d.act.btn === '去催办');
  t('wxml 画出建议动作与去催办钮（≥88rpx 的 dtk 胶囊）', /wx:if="\{\{dt\.act\}\}"/.test(wx) && /bindtap="dtUrge"[^>]*>\{\{dt\.act\.btn\}\}/.test(wx) && /\.dtk\{[^}]*height:88rpx/.test(rd('miniprogram/pages/report/index.wxss')));
  pg.dtUrge();
  t('去催办带着岗位、单数、小时进 AI 助手', nav.length === 1 && /pages\/aiask\/index\?q=/.test(nav[0]) && decodeURIComponent(nav[0]).indexOf('物采') > 0 && decodeURIComponent(nav[0]).indexOf('216小时') > 0);
  return r;
}
(async () => {
  (await suite(cf0, js0, wx0)).forEach(([k, c]) => ok(k, c));
  const rev = [
    ['云端不给 maxHours', cf0.replace(/maxHours:\s*list\.length/, 'maxHoursX: list.length'), js0, wx0],
    ['前端改回按天', cf0, js0.replace("{ k: '最久（小时）', v: String(me.hours) }", "{ k: '最久（天）', v: String(me.hours) }"), wx0],
    ['去掉建议动作块', cf0, js0, wx0.replace('wx:if="{{dt.act}}"', 'wx:if="{{false}}"')],
    ['去催办不接线', cf0, js0.replace("go('navigateTo', '/pages/aiask/index?q=' + encodeURIComponent(String(a.q)", "void ('x' + encodeURIComponent(String(a.q)"), wx0],
  ];
  for (const [n, a, b, c] of rev) ok('反证：' + n + '须红', (await suite(a, b, c)).some(x => !x[1]));
  console.log((bad ? '✗' : '✓') + ' d4078 失败 ' + bad);
  process.exit(bad ? 1 : 0);
})();
