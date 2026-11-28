// d516 · 2026-10-03 审核 1640 乙 前端：注册页、补资料页客户也选所属单位（照 27-register 全员选单位 6 帧）
// 2026-10-16 用户令改口径：客户注册、补资料都不再出现所属单位选择器（只填自己单位＝公司全称），内部四岗照旧必选；u1～u7 按新口径重写
// 静态核页面源码；反证：子进程把关键一句改坏，对应断言必须红。
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MP = path.join(__dirname, '..', 'miniprogram');
const MUT = process.env.D516_MUT || '';
const rd = f => {
  let t = fs.readFileSync(path.join(MP, f), 'utf8');
  if (MUT === 'M1' && f.endsWith('register/index.js')) t = t.rg("else if (INTERNAL.indexOf(d.role) >= 0 && REG_UNITS.indexOf(d.orgUnit) < 0)", "else if ((INTERNAL.indexOf(d.role) >= 0 || d.role === 'guest') && REG_UNITS.indexOf(d.orgUnit) < 0)");
  if (MUT === 'M2' && f.endsWith('register/index.wxml')) t = t.rg("agreed && !(internalPick && !orgUnit)", "agreed && !((internalPick || role === 'guest') && !orgUnit)");
  if (MUT === 'M3' && f.endsWith('register/index.wxml')) t = t.split("role === 'guest' && !me.company").join("role === 'guest'");
  if (MUT === 'M4' && f.endsWith('register/index.wxml')) t = t.rg("<view class=\"ap-grid\" wx:if=\"{{role === 'guest'}}\">", "<view class=\"ap-grid\" wx:if=\"{{role === 'guest'}}\"><picker range=\"{{orgUnits}}\" bindchange=\"onOrgUnit\"><view class=\"ap-hd\"><text class=\"ap-lb\">所属单位</text></view></picker>"); // 2026-10-12 编辑态有闻喜库旧样式＋方向 A 两份，改坏要全替
  return t;
};
let bad = 0; const R = {};
const ok = (id, c, m) => { R[id] = !!c; console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const w = rd('pages/register/index.wxml'), j = rd('pages/register/index.js');
// 2026-10-12 方向 A：客户块由 .card 改为玻璃格 .ap-grid，判据不变（客户块里要有所属单位 picker）
const guestBlk = (w.split('<view class="ap-grid" wx:if="{{role === \'guest\'}}">')[1] || '').split('<view class="ap-grid" wx:if="{{role === \'sales\'')[0];
ok('u1', guestBlk.length > 50 && /公司全称/.test(guestBlk) && !/orgUnits|onOrgUnit|所属单位/.test(guestBlk), '注册页客户块：只有公司全称，没有所属单位选择行（原：有）');
ok('u2', /else if \(INTERNAL\.indexOf\(d\.role\) >= 0 && REG_UNITS\.indexOf\(d\.orgUnit\) < 0\) ferr\.orgUnit = ORG_MSG/.test(j) && !/d\.role === 'guest'\) && REG_UNITS/.test(j), '注册提交：只有内部岗没选单位才 ORG_MSG，客户不校验');
ok('u3', /agreed && !\(internalPick && !orgUnit\) \? '' : 'off'/.test(w) && /wx:if="\{\{internalPick && !orgUnit\}\}">\{\{orgMsg\}\}/.test(w), '注册页客户不因没选单位置灰、不出缺单位提示');
ok('u4', /orgMode && role === 'guest' && !me\.company/.test(w) && /company && \(!orgMode \|\| \(role === 'guest' && me\.company\)\)/.test(w), '补资料页：客户公司已填 → 只读「不可改」，空才可填（不变）');
ok('u5', /orgMode && \(role === 'sales'/.test(w) && !/orgMode && \(role === 'guest' \|\| role === 'sales'/.test(w), '补资料页：客户不出所属单位行，内部四岗仍出');
ok('u6', /if \(internal && \(REG_UNITS\.indexOf\(orgUnit\) < 0 \|\| orgUnit === WUMAO_UNIT\)\) \{ this\.setData\(\{ 'ferr\.orgUnit': ORG_MSG \}\); return; \}/.test(j), '补资料提交：只内部岗必须选单位');
ok('u7', /company: company, orgUnit: orgUnit/.test(j) && /orgUnit: role === 'guest' \? '' : \(d\.orgUnit \|\| ''\)/.test(j), '补资料提交带 orgUnit（客户为空）；注册提交客户固定传空');
if (!MUT) {
  console.log('\n反证（子进程）');
  [['M1', 'u2'], ['M2', 'u3'], ['M3', 'u4'], ['M4', 'u1']].forEach(([m, id]) => {
    const r = cp.spawnSync('node', [__filename], { env: Object.assign({}, process.env, { D516_MUT: m }), encoding: 'utf8' });
    const red = (r.stdout.match(/❌ (u\d)/g) || []).map(x => x.slice(2));
    ok(m, red.indexOf(id) >= 0, m + ' 改坏后红了 ' + red.join(',') + '，应含 ' + id);
  });
  console.log(bad ? '\n❌ d516 有 ' + bad + ' 项不过' : '\n✅ d516 全部通过');
  process.exit(bad ? 1 : 0);
}
