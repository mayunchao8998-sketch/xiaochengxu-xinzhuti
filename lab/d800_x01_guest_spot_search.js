// d800 · 2026-10-04 X-01（K-02）客户现货页搜索专项：有货型号、不存在的型号、清空、页脚文案；页面真本 + 真 api 桩
// 样本一律 FAKE_ 前缀（单位、人名）；本地桩，不连线上
const path = require('path'), fs = require('fs');
const H = require('./h83_common');
const { S, as, seed, call } = H;
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const flush = () => new Promise(r => setTimeout(r, 40));
const R = p => fs.readFileSync(path.join(__dirname, '..', 'miniprogram', p), 'utf8');
const CO = 'FAKE_甲公司';
(async () => {
  console.log('\n【d800】X-01 客户现货搜索');
  seed('open');
  S.users = S.users.filter(u => u._id !== 'u-g' && u._id !== 'u-h');
  S.users.push(H.U('g', 'guest', { name: 'FAKE_客户', company: CO, companyKey: CO, companyRole: 'owner' }));
  S.orders = [{ _id: 'in1', code: 'RK-F1', mode: 'in', voided: false, verified: true, date: '2026-09-01', createTime: new Date(), settleStatus: 'none',
    items: [{ spec: 'Φ14×9000', pieces: 40, weight: 100, costPrice: 3000 }, { spec: 'Φ16×9000', pieces: 30, weight: 80, costPrice: 3000 }, { spec: 'Φ22×12000', pieces: 20, weight: 60, costPrice: 3000 }], totalWeight: 240 }];
  global.wx.setStorageSync('user_role', 'guest');
  as('o-g'); const me = (await H.api.main({ action: 'me' })).data.user;
  const srv = await call('o-g', { action: 'qGuestStock' });
  ok(srv.ok && srv.data.specs.length === 3, '服务端造数：客户读到 3 个有货规格（' + (srv.ok ? srv.data.specs.map(s => s.spec) : srv.msg) + '）');
  const open = async () => {
    const pg = mkPage('pages/customer/index.js', { me: me, modal() {}, alert() {}, call: async (action, data) => { as('o-g'); const x = await H.api.main(Object.assign({ action }, data || {})); if (!x.ok) throw new Error(x.msg); return x.data; } });
    pg.onLoad({}); pg.onShow(); await flush(); await flush(); await flush();
    return pg;
  };
  const pg = await open();
  const type = async v => { pg.onSearch({ detail: { value: v } }); await flush(); };
  ok(pg.data.shown.length === 3 && pg.data.kinds === 3, '无关键词：列出全部 3 个规格');
  await type('Φ16×9000');
  ok(pg.data.shown.length === 1 && pg.data.shown[0].spec === 'Φ16×9000', '输入有货型号：只列出该型号（' + pg.data.shown.map(s => s.spec) + '）');
  await type('f22');
  ok(pg.data.shown.length === 1 && pg.data.shown[0].spec === 'Φ22×12000', '拉丁 f22 归一到 Φ22：命中 Φ22×12000');
  await type('14');
  ok(pg.data.shown.length === 1 && pg.data.shown[0].spec === 'Φ14×9000', '纯数字 14 当直径匹配（不把定尺里带 14 的捞出来）');
  await type('12');
  ok(pg.data.shown.length === 0, '纯数字 12 是直径 12，不能把 Φ22×12000 的定尺 12000 捞出来（' + pg.data.shown.map(s => s.spec) + '）');
  await type('Φ99×9999');
  ok(pg.data.shown.length === 0 && pg.data.kw === 'Φ99×9999' && pg.data.loading === false, '输入不存在的型号：列表空，kw 保留（给「没找到」那行用）');
  pg.clearKw(); await flush();
  ok(pg.data.kw === '' && pg.data.shown.length === 3, '清空（✕）：回到全部 3 个规格');
  // 模板：空态文案与页脚（静态读真本；两份模板逐字一致由 preflight 把关，这里两份都核）
  for (const f of ['pages/customer/index.wxml', 'components/pg-spot/index.wxml']) {
    const w = R(f);
    ok(/wx:if="\{\{!loading && shown\.length === 0 && kw\}\}">没找到「\{\{kw\}\}」的现货</.test(w), f + '：无货且有关键词 → 「没找到「{关键词}」的现货」');
    ok(/wx:if="\{\{kw\}\}"[^>]*bindtap="clearKw"/.test(w) && /placeholder="查型号看余量"/.test(w), f + '：有关键词才出清空钮；占位「查型号看余量」');
    ok(/\{\{kw \? '查询结果' : '各规格现货'\}\}/.test(w), f + '：标题有关键词「查询结果」、无关键词「各规格现货」');
    ok(/class="foot">数量实时变动，以实际发货为准</.test(w), f + '：页脚「数量实时变动，以实际发货为准」');
  }
  console.log(bad ? '\n❌ d800 有 ' + bad + ' 条不过' : '\n✅ d800 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
