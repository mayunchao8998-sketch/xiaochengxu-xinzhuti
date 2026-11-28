// d1460 · E8（上线逐条现状 五·请求中断与生命周期「草稿不跨账号」）：改了一半、1 秒存草稿的定时器还没到，身份先换了，
//   定时器到点（或页面 onHide）不得把前一个人填的内容存到新身份名下；新身份进同一页看不到前一个人填的。
//   ① 提计划（plan）② 录单（add）③ 待导出补车辆（planexport，自带定时器）④ register／request 同走 draftbar.attach → draft.watch（静态）
//   ⑤ 同身份照存（防「一律不存」的过修）⑥ 草稿键全部带身份（静态：pages 里没有绕开 draft.js 直写 draft_ 键）
//   修前红：f0ca3b14 树（1 秒后 B 名下出现 A 的草稿，B 进页出「接着填」）；撤修再红：本文件 --revert 在内存里去掉两处守卫（标记 D1460-GUARD）
// 跑法：node lab/d1460_draft_identity_switch_inflight.js     自带撤修：node lab/d1460_...js --revert（应红、退出码非 0）
const fs = require('fs'), path = require('path');
const REV = process.argv.includes('--revert');
if (REV) {
  const rf = fs.readFileSync;
  fs.readFileSync = function (f, ...a) {
    const r = rf.call(this, f, ...a);
    if (typeof r === 'string' && /D1460-GUARD/.test(r) && /(utils[\\/]draft|pages[\\/]planexport[\\/]index)\.js$/.test(String(f))) return r.split('\n').filter(l => l.indexOf('D1460-GUARD') < 0).join('\n');
    return r;
  };
}
const { mkPage } = require('./mpload');
let bad = 0, total = 0;
const ok = (c, m) => { total++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const flush = () => new Promise(r => setTimeout(r, 0));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ME_A = { _id: 'u-gA', _openid: 'o-gA', role: 'guest', status: 'active', name: '客户甲', company: '山西测试甲钢铁有限公司', phoneVerified: true };
const ME_B = { _id: 'u-gB', _openid: 'o-gB', role: 'guest', status: 'active', name: '客户乙', company: '山西测试乙路桥有限公司', phoneVerified: true };
const CAR = { plate: '晋测A0001', driver: '测司机', rows: [{ spec: 'Φ12×12', pieces: 10 }] };
const drafts = () => Object.keys(wx._store).filter(k => /^draft_(?!owner)/.test(k));
const open = (page, h) => { const pg = mkPage('pages/' + page + '/index.js', h); pg.onLoad({}); pg.onShow && pg.onShow(); return pg; };
(async () => {
  console.log('\n【d1460】草稿：改了一半身份换了' + (REV ? '（撤修副本）' : ''));

  console.log('\n① 提计划');
  wx._store = {};
  let h = { call: async () => ({}), me: ME_A };
  let pg = open('plan', h); await flush();
  pg.setData({ cars: [CAR], carCount: 1 });
  h.me = ME_B;                       // 定时器没到，身份换了
  await sleep(1200);
  ok(drafts().length === 0, '定时器到点：B 身份下没存出任何草稿（' + drafts().join(',') + '）');
  pg.onHide && pg.onHide(); await flush();
  ok(drafts().length === 0, '页面 onHide（身份已换）：也不存');
  let pgB = open('plan', { call: async () => ({}), me: ME_B }); await flush();
  ok(!pgB.data.draftBar && !(pgB.data.cars && pgB.data.cars[0] && pgB.data.cars[0].plate), 'B 进提计划：没有 A 的「接着填」、没有 A 的车');

  console.log('\n② 录单');
  wx._store = {};
  h = { call: async () => ({}), me: ME_A };
  pg = open('add', h); await flush();
  pg.setData({ truck: '晋测A0002', party: '甲的收货单位' });
  h.me = ME_B;
  await sleep(1200);
  ok(drafts().length === 0, '定时器到点：B 身份下没存出任何草稿（' + drafts().join(',') + '）');
  pgB = open('add', { call: async () => ({}), me: ME_B }); await flush();
  ok(!pgB.data.draftBar && pgB.data.truck !== '晋测A0002' && pgB.data.party !== '甲的收货单位', 'B 进录单页：没有 A 的车号和单位');

  console.log('\n③ 待导出补车辆（自带定时器）');
  wx._store = {};
  h = { call: async () => ({}), me: ME_A };
  pg = open('planexport', h); await flush();
  pg.setData({ list: [{ _id: 'p1', cars: [{ plate: '晋测A0003', driver: '甲司机' }], rows: [] }] });
  pg._markDirty('E', 0);
  h.me = ME_B;
  await sleep(1200);
  ok(drafts().length === 0, '定时器到点：B 身份下没存出任何草稿（' + drafts().join(',') + '）');

  console.log('\n⑤ 同身份照存（防过修）');
  wx._store = {};
  h = { call: async () => ({}), me: ME_A };
  pg = open('plan', h); await flush();
  pg.setData({ cars: [CAR], carCount: 1 });
  await sleep(1200);
  ok(drafts().length === 1, '提计划：身份没变，1 秒后存了 1 份');
  pg = open('add', h); await flush();
  pg.setData({ truck: '晋测A0004', party: '甲的单位' });
  await sleep(1200);
  ok(drafts().some(k => /^draft_add_/.test(k)), '录单：身份没变，1 秒后存了');
  wx._store = {};
  pg = open('planexport', h); await flush();
  pg.setData({ list: [{ _id: 'p1', cars: [{ plate: '晋测A0003', driver: '甲司机' }], rows: [] }] });
  pg._markDirty('E', 0);
  await sleep(1200);
  ok(drafts().some(k => /^draft_pickup_/.test(k)), '待导出：身份没变，1 秒后存了');

  console.log('\n④⑥ 静态');
  const MP = path.join(__dirname, '..', 'miniprogram');
  const src = p => fs.readFileSync(path.join(MP, p), 'utf8');
  ok(/draft\.watch\(pg, keys/.test(src('utils/draftbar.js')) && /DB\.attach\(/.test(src('pages/register/index.js')) && /DB\.attach\(/.test(src('pages/request/index.js')), 'register、request 的草稿都经 draftbar.attach → draft.watch（守卫在 watch 里）');
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? (e.name === 'node_modules' ? [] : walk(path.join(d, e.name))) : [path.join(d, e.name)]);
  const raw = walk(path.join(MP, 'pages')).filter(f => /\.js$/.test(f)).filter(f => /(set|get|remove)Storage(Sync)?\(\s*['"`]draft_/.test(fs.readFileSync(f, 'utf8')));
  ok(raw.length === 0, '页面里没有绕开 draft.js 直写 draft_ 键的（' + (raw.map(f => path.relative(MP, f)).join(',') || '无') + '）');

  console.log(bad ? '\n❌ d1460 有 ' + bad + ' 处不对（共 ' + total + ' 项）' : '\n✅ d1460 全部通过（' + total + ' 项）');
  process.exit(bad ? 1 : 0);
})();
