// -*- coding: utf-8 -*-
// 问159：经营报告「卡在谁手里」点开要进按人半屏（定稿 问094-1-08c：谁、单数、吨、最久），不许再借「待核吨」半屏（真机点开显示 0）
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
let bad = 0, n = 0;
const ok = (name, c) => { n++; if (!c) { console.log('✗ ' + name); bad++; } else console.log('  ✅ ' + name); };
const js0 = rd('miniprogram/pages/report/index.js'), wx0 = rd('miniprogram/pages/report/index.wxml');
function load(js, trace) {
  let pg = null;
  const req = p => {
    if (p === '../../utils/ai.js') return { askFull: async () => null, ask: async () => null, onCached() {} };
    if (p === '../../utils/go.js') return { go() {}, goTab() {} };
    if (p === '../../utils/route.js') return { open() {}, saveCtx() {} };
    if (p === '../../utils/api.js') return { call: async a => (a === 'qTrace' ? trace : {}), modal() {} };
    try { return require(path.join(root, 'miniprogram/pages/report', p)); } catch (e) { return {}; }
  };
  new Function('Page', 'wx', 'require', 'getApp', js)(o => { pg = o; }, { getStorageSync: () => '', setStorageSync() {}, removeStorageSync() {}, cloud: {}, getSystemInfoSync: () => ({}) }, req, () => ({ globalData: {} }));
  pg.data = Object.assign({}, pg.data, { full: true, kind: 'week', v: { stuck: [] } });
  pg.setData = o => Object.assign(pg.data, o);
  pg._seq = 1; pg._r = {};
  return pg;
}
const tick = () => new Promise(r => setTimeout(r, 10));
const TRACE = { pending: [
  { whoName: '物采', n: 2, weight: 100, maxDays: 9 }, { whoName: '物采', n: 1, weight: 38, maxDays: 3 },
  { whoName: '库管', n: 20, weight: 26.4, maxDays: 2 }, { whoName: '领导', n: 0, weight: 5, maxDays: 1 }] };
async function suite(js, wx) {
  const r = []; const t = (k, c) => r.push([k, !!c]);
  t('who 行绑 data-k="who" 并带人名', /wx:for="\{\{who\}\}"[^>]*data-k="who" data-key="\{\{item\.name\}\}" bindtap="dtOpen"/.test(wx));
  t('who 行不再绑 pend', !/wx:for="\{\{who\}\}"[^>]*data-k="pend"/.test(wx));
  const pg = load(js, TRACE);
  pg.whoLoad(1, ['2026-10-01', '2026-10-29']); await tick();
  const w = pg.data.who || [];
  t('按人合计：物采 3 单 138.000 吨最久 216 小时；0 单的人不出', w.length === 2 && w[0].name === '物采' && w[0].n === 3 && w[0].wMilli === 138000 && w[0].hours === 216);
  const opened = pg.dtOpen({ currentTarget: { dataset: { k: 'who', key: '库管' } } });
  const d = pg.data.dt || {};
  t('点库管进「卡在谁手里」半屏，不是待核吨', opened && d.kind === 'who' && d.title === '卡在谁手里');
  t('数格：库管（单）20｜库管（吨）26.400｜最久（小时）48｜占比（%）16.06', (d.seg1 || []).map(c => c.k + c.v).join('|') === '库管（单）20|库管（吨）26.400|最久（小时）48|占比（%）16.06');
  t('按人表默认展开，含合计行 23 单 164.400 吨', pg.data.dtFold === true && JSON.stringify(d.foldHead) === JSON.stringify(['谁', '单数（单）', '吨数（吨）', '最久（小时）']) && JSON.stringify(d.fold[d.fold.length - 1]) === JSON.stringify(['合计', '23', '164.400', '']));
  t('不存在的人不开半屏', pg.dtOpen({ currentTarget: { dataset: { k: 'who', key: '路人' } } }) === false);
  return r;
}
(async () => {
  const R = await suite(js0, wx0);
  R.forEach(([k, c]) => ok(k, c));
  // 反证
  const m1 = await suite(js0, wx0.replace('data-k="who" data-key="{{item.name}}"', 'data-k="pend"'));
  ok('反证：行改回 data-k="pend" 须红', m1.some(x => !x[1]));
  const m2 = await suite(js0.replace("else if (kind === 'who') dt = this.dtWho(String(d.key || ''));", ''), wx0);
  ok('反证：去掉 who 分派须红', m2.some(x => !x[1]));
  const m3 = await suite(js0.replace('b.wMilli += Math.round(Number(x.weight || 0) * 1000);', ''), wx0);
  ok('反证：不合计吨须红', m3.some(x => !x[1]));
  console.log((bad ? '✗' : '✓') + ' d3856 共 ' + n + ' 项，失败 ' + bad);
  process.exit(bad ? 1 : 0);
})();
