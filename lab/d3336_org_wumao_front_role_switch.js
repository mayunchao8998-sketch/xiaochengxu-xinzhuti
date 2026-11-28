// d3336 · 2026-10-23 问091-1：并入后前端靠已有的 setRole 流程换页签——服务端 me 回客户岗位，本机缓存的旧岗位被 app.js 的纠正段改成客户，页签换成客户那套；ROLE_TABS 文件零改动
// 反证（子进程）：M1 服务端不并入（me 仍回业务经理）→ 缓存不会被纠正，红；M2 app.js 的纠正段被拿掉 → 红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D3336_MUT ? JSON.parse(process.env.D3336_MUT) : null;
if (MUT) {
  const orig = fs.readFileSync;
  fs.readFileSync = function (f, enc) {
    const s = orig.apply(fs, arguments);
    if (typeof f !== 'string' || !f.replace(/\\/g, '/').endsWith(MUT.file)) return s;
    const t = String(s);
    if (t.indexOf(MUT.from) < 0) { console.log('反证锚点没找到'); process.exit(3); }
    const u = t.split(MUT.from).join(MUT.to);
    return enc ? u : Buffer.from(u);
  };
}
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as, stub } = require('./load');
const OU = require(path.join(__dirname, '..', 'miniprogram', 'utils', 'orgunits.js'));
let bad = 0;
const ok = (id, c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const IC = OU.INTERNAL_COMPANY, WU = '建投物贸用户';
const Uo = oid => S.users.find(u => u._openid === oid);
const mk = (id, role, unit, extra) => Object.assign({ _id: id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true, phone: '1390000' + String(1000 + id.charCodeAt(0) * 3 + id.length), company: IC, orgUnit: unit }, extra || {});
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__newGate = undefined; S.switches = [];
  S.users = [mk('a', 'admin', ''), mk('s1', 'sales', '电商分公司')];
  S.requests = []; S.counters = []; S.oplogs = []; S.plans = []; S.orders = []; S.prices = [];
}
const MUTS = [
  ['M1', 'f1', { file: 'cloudfunctions/api/index.js', from: "me = await autoToWumao(me);", to: "void autoToWumao;" }],
  ['M2', 'f4', { file: 'miniprogram/app.js', from: "if (me.role && !preview && me.role !== R.getRole()) {", to: "if (false) {" }]
];
(async () => {
  require('./mpload');
  const api = load('cloudfunctions/api/index.js');
  const MP = path.join(__dirname, '..', 'miniprogram');
  const R = require(path.join(MP, 'utils', 'role.js'));
  seed();
  wx.setStorageSync('user_role', 'sales');   // 本机缓存的还是并入前的岗位
  as('o-s1');
  const me = (await api.main({ action: 'me' })).data.user;
  ok('f1', me.role === 'guest' && R.getRole() === 'sales' && me.role !== R.getRole(), '服务端 me 回客户，本机缓存仍是业务经理 → app.js 纠正段的触发条件成立');
  const appSrc = fs.readFileSync(path.join(MP, 'app.js'), 'utf8');
  const guard = appSrc.indexOf("if (me.role && !preview && me.role !== R.getRole()) {");
  ok('f4', guard > 0 && appSrc.indexOf('R.setRole(me.role);', guard) > guard && appSrc.indexOf('getTabBar().refresh()', guard) > guard, 'app.js 的纠正段在：setRole(me.role) 并刷新页签栏');
  R.setRole(me.role);
  const tabs = R.tabsOf(me.role).map(t => t.path);
  const salesTabs = R.tabsOf('sales').map(t => t.path);
  ok('f2', R.getRole() === 'guest' && tabs.length > 0 && tabs.join('|') === R.tabsOf('guest').map(t => t.path).join('|') && tabs.join('|') !== salesTabs.join('|'), '纠正后本机岗位是客户，页签换成客户那套：' + tabs.join('、'));
  const kicked = salesTabs.filter(p => tabs.indexOf(p) < 0);
  ok('f3', kicked.length > 0, '原来业务经理的页签里有客户没有的（会被踢回客户首页签）：' + kicked.join('、'));
  const rolejs = fs.readFileSync(path.join(MP, 'utils', 'role.js'), 'utf8');
  const welcome = fs.readFileSync(path.join(MP, 'pages', 'welcome', 'index.js'), 'utf8');
  ok('f5', /setRole\(role\);/.test(welcome) && /guest/.test(rolejs), '落地页进入时同样 setRole(服务端岗位)');

  if (!process.env.D3336_MUT) {
    console.log('\n反证（子进程）');
    MUTS.forEach(([m, id, mut]) => {
      const r = cp.spawnSync('node', [__filename], { env: Object.assign({}, process.env, { D3336_MUT: JSON.stringify(mut) }), encoding: 'utf8' });
      const red = (r.stdout.match(/❌ (\w+)/g) || []).map(x => x.slice(2));
      ok(m, red.indexOf(id) >= 0 && r.status !== 3, m + ' 改坏后红了 ' + red.join(',') + '，应含 ' + id);
    });
    console.log(bad ? '\n❌ d3336 有 ' + bad + ' 项不过' : '\n✅ d3336 全部通过');
    process.exit(bad ? 1 : 0);
  }
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('❌ 异常', e && e.stack || e); process.exit(2); });
