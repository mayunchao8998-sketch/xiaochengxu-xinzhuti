// d2022 · 2026-10-16 用户令：客户注册时不填建投物贸的科室，只写自己单位（公司全称）
// 判据：注册页客户块没有所属单位选择；客户没选单位也能提交（按钮不置灰、不报缺单位、请求里 orgUnit 固定为空）；内部四岗仍要选
// 反证（子进程）：M1 客户块加回 picker → 红；M2 提交校验对客户也要单位 → 红；M3 请求里把客户的 orgUnit 带出去 → 红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D2022_MUT || '';
const orig = fs.readFileSync;
if (MUT) fs.readFileSync = function (f, enc) {
  const s = orig.apply(fs, arguments), p = typeof f === 'string' ? f.replace(/\\/g, '/') : '';
  if (!p.endsWith('pages/register/index.js') && !p.endsWith('pages/register/index.wxml')) return s;
  let t = String(s), a, b;
  if (MUT === 'M1' && p.endsWith('.wxml')) { a = '<view class="ap-grid" wx:if="{{role === \'guest\'}}">'; b = a + '<picker range="{{orgUnits}}" bindchange="onOrgUnit"><view>所属单位</view></picker>'; }
  if (MUT === 'M2' && p.endsWith('.js')) { a = 'else if (INTERNAL.indexOf(d.role) >= 0 && REG_UNITS.indexOf(d.orgUnit) < 0)'; b = 'else if (REG_UNITS.indexOf(d.orgUnit) < 0)'; }
  if (MUT === 'M3' && p.endsWith('.js')) { a = "orgUnit: role === 'guest' ? '' : (d.orgUnit || '')"; b = "orgUnit: d.orgUnit || '2'"; }
  if (!a || t.indexOf(a) < 0) { console.log('反证锚点没找到'); process.exit(3); }
  t = t.split(a).join(b);
  return enc ? t : Buffer.from(t);
};
const { mkPage } = require('./mpload');
const MP = path.join(__dirname, '..', 'miniprogram');
const tick = () => new Promise(r => setImmediate(r));
let bad = 0;
const ok = (id, c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
(async () => {
  const w = orig(path.join(MP, 'pages/register/index.wxml'), 'utf8');
  const wx = MUT === 'M1' ? fs.readFileSync(path.join(MP, 'pages/register/index.wxml'), 'utf8') : w;
  const blk = (wx.split('<view class="ap-grid" wx:if="{{role === \'guest\'}}">')[1] || '').split('<view class="ap-grid" wx:if="{{role === \'sales\'')[0];
  ok('a1', blk.length > 50 && /公司全称/.test(blk) && !/<picker|orgUnits|onOrgUnit|所属单位/.test(blk), '注册页客户块：有公司全称，没有所属单位选择器');
  const reg = (role, extra) => {
    const writes = [];
    const p = mkPage('pages/register/index.js', { call: async (a, q) => { writes.push([a, q]); return { first: false, user: null }; }, modal: o => o.success && o.success({ confirm: true }), alert: () => {}, fetchMe: async () => null });
    Object.assign(p.data, { name: '合成姓名', phone: '13000000000', phoneVerified: true, phoneSig: 'sig', role, company: '合成单位有限公司', agreed: true, orgUnit: '' }, extra || {});
    return { p, writes };
  };
  let { p, writes } = reg('guest'); p.submit(); await tick(); await tick();
  const reg1 = writes.filter(x => x[0] === 'register' || /register/i.test(x[0]));
  ok('a2', !p.data.ferr.orgUnit && reg1.length === 1 && reg1[0][1] && reg1[0][1].orgUnit === '', '客户不选单位：不报缺单位，注册请求发出且 orgUnit 为空（请求数 ' + reg1.length + '）');
  ({ p, writes } = reg('guest', { orgUnit: '电商分公司' })); p.submit(); await tick(); await tick();
  const reg2 = writes.filter(x => /register/i.test(x[0]));
  ok('a3', reg2.length === 1 && reg2[0][1].orgUnit === '', '客户即使页面数据里残留单位，请求也不带');
  ({ p, writes } = reg('sales')); p.submit(); await tick();
  ok('a4', p.data.ferr.orgUnit === p.data.orgMsg && !writes.some(x => /register/i.test(x[0])), '内部岗没选单位：仍报缺单位、不发请求');
  ({ p, writes } = reg('keeper', { orgUnit: '贸易分公司' })); p.submit(); await tick(); await tick();
  ok('a5', !p.data.ferr.orgUnit && writes.some(x => /register/i.test(x[0]) && x[1].orgUnit === '贸易分公司'), '内部岗选了单位：放行并带单位');
  if (!MUT) {
    console.log('\n反证（子进程）');
    [['M1', 'a1'], ['M2', 'a2'], ['M3', 'a3']].forEach(([m, id]) => {
      const r = cp.spawnSync('node', [__filename], { env: Object.assign({}, process.env, { D2022_MUT: m }), encoding: 'utf8' });
      const red = (r.stdout.match(/❌ (a\d)/g) || []).map(x => x.slice(2));
      ok(m, red.indexOf(id) >= 0, m + ' 改坏后红了 ' + red.join(',') + '，应含 ' + id);
    });
    console.log(bad ? '\n❌ d2022 有 ' + bad + ' 项不过' : '\n✅ d2022 全部通过');
    process.exit(bad ? 1 : 0);
  }
})();
