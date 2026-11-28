// 2026-10-12 用户令「任务中心，加。用 A 版」：任务中心本版做进去（分包 pages/taskcenter + 「我的」页一行入口），原①「小程序端无任务中心」作废，改为「只在这三处、闻喜库无入口」；②③ 加急后移不变。
// d1461 · E8（上线逐条现状 八之二「任务中心不开入口、加急规则后移」；出处：docs/待用户定-擅自推后与增减-20261004.md 第 40 条用户 10-05 原话
//   「新任务中心未完整验收则不开入口，不影响原待办；新加急、规则配置和效率统计可后移」、§236～237）
//   ① 小程序端（js／wxml／wxss／json）没有任何 qTaskIndex／任务中心／任务索引 引用；app.json 的页面、分包、tabBar 里没有任务中心页
//   ② 小程序端、云端、shared 没有加急入口、加急冷却、加急次数（后移项没有偷偷落地）
//   ③ 扫描器自检：往合成文件里塞这些词，扫描器必须报出来（撤修等价：有人加了入口，本演练转红）
//   服务端 qTaskIndex 保留（只读索引，d707～d719 守），不属本演练；ROLE_TABS／待办原入口不在此改动，由 d1190 系与 preflight 守
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
let bad = 0, total = 0;
const ok = (c, m) => { total++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? (/^(node_modules|miniprogram_npm)$/.test(e.name) ? [] : walk(path.join(d, e.name))) : [path.join(d, e.name)]);
const TASK = /qTaskIndex|taskindex|taskIndex|任务中心|任务索引|taskcenter|taskCenter/;
const URGE = /加急|urgeTask|expedite|urgeCount|urgeCool/;
const scan = (files, re) => files.filter(f => re.test(typeof f === 'string' ? fs.readFileSync(f, 'utf8') : f.text)).map(f => typeof f === 'string' ? path.relative(ROOT, f) : f.name);
const MP = walk(path.join(ROOT, 'miniprogram')).filter(f => /\.(js|wxml|wxss|json)$/.test(f));
const CF = walk(path.join(ROOT, 'cloudfunctions')).filter(f => /\.js$/.test(f)).concat(walk(path.join(ROOT, 'shared')).filter(f => /\.js$/.test(f)));
(async () => {
  console.log('\n【d1461】任务中心不开入口、加急后移');
  const OPEN = ['miniprogram/app.json', 'miniprogram/pages/taskcenter/'];   // 问911：「我的」页入口已去掉，不再白名单
  // 2026-10-24 d1461：问088 L334 预览通过（docs/设计/编号预览-20261019-问088/L334-回答动作流转），问 AI 页回答动作条可「交任务中心」。只白名单两个文件，且文件里提到任务中心的行只许是 g2Task／g2TcGo 两个入口（或 L334 注释行）
  const L334 = ['miniprogram/pages/aiask/index.wxml', 'miniprogram/pages/aiask/x088_g2.js'];
  const l334Bad = (text, rel) => text.split('\n').filter(ln => TASK.test(ln) && !(/bindtap="g2Task"|bindtap="g2TcGo"/.test(ln) || (/\.js$/.test(rel) && (/^\s*\/\/.*L334/.test(ln) || /^\s*g2TcGo\(\) \{ require\('\.\.\/\.\.\/utils\/go\.js'\)\.go\('navigateTo', '\/pages\/taskcenter\/index', \{ what: '任务中心' \}\); \},?\s*$/.test(ln))))).length;
  const l334Left = L334.map(f => [f, l334Bad(fs.readFileSync(path.join(ROOT, f), 'utf8'), f)]).filter(x => x[1] > 0).map(x => x[0] + '×' + x[1]);
  ok(l334Left.length === 0, '① L334 回答动作条白名单：index.wxml、x088_g2.js 里提到任务中心的行只有 g2Task／g2TcGo（越界行：' + (l334Left.join(',') || '无') + '）');
  ok(l334Bad('<view bindtap="other">去任务中心</view>', 'x.wxml') === 1 && l334Bad('a.go("/pages/taskcenter/index")', 'x088_g2.js') === 1, '① 自检：白名单文件里别处新增任务中心引用会被报出来');
  // 问1300-FOLLOW：账本跟随表里的 qTaskIndex 是只读取数声明，不是入口；该文件里提到任务索引的行只许是表里那一项，别处新增照红
  const CBF = 'miniprogram/utils/curbook.js', cbBad = t => t.split('\n').filter(ln => TASK.test(ln) && !/^\s*qTaskIndex: 1, qTempGrants: 1, qTriDiff: 1, qLeadStrip: 1 \};/.test(ln)).length;
  ok(cbBad(fs.readFileSync(path.join(ROOT, CBF), 'utf8')) === 0 && cbBad('x\nfoo.go("/pages/taskcenter/index")') === 1, '① 账本跟随表白名单：curbook.js 里提到任务索引的行只有表里那一项（并自检别处新增会被报出）');
  const a = scan(MP, TASK).filter(f => !OPEN.some(o => f === o || (o.endsWith('/') && f.startsWith(o))) && L334.indexOf(f) < 0 && f !== CBF);
  ok(a.length === 0, '① 任务中心引用只在 app.json、「我的」页入口、pages/taskcenter 分包页（其他命中：' + (a.join(',') || '无') + '）');
  const app = JSON.parse(fs.readFileSync(path.join(ROOT, 'miniprogram/app.json'), 'utf8'));
  const subs = app.subpackages || app.subPackages || [];
  ok(subs.some(s => s.root === 'pages/taskcenter') && !(app.pages || []).some(p => /taskcenter/.test(p)), '① 任务中心页在分包（不占主包）');
  ok(!((app.tabBar || {}).list || []).some(t => /task/i.test(t.pagePath.replace(/wxtask/, ''))), '① 任务中心不进页签条');
  const wx = JSON.stringify(subs.filter(s => /wxtask/.test(JSON.stringify(s)))) + fs.readFileSync(path.join(ROOT, 'miniprogram/pages/wxtask/index.js'), 'utf8') + fs.readFileSync(path.join(ROOT, 'miniprogram/pages/wxtask/index.wxml'), 'utf8');
  ok(!TASK.test(wx.replace(/wxtask/g, '')), '① 闻喜库页不引用任务中心');
  const b = scan(MP.concat(CF), URGE); ok(b.length === 0, '② 小程序、云端、shared 无加急（命中：' + (b.join(',') || '无') + '）');
  ok(scan(CF, TASK).length > 0, '前提：服务端 qTaskIndex 仍在（只读索引保留，扫描范围确实包含云端）');
  const syn = [{ name: 'syn1', text: "api.call('qTaskIndex', {})" }, { name: 'syn2', text: '<view>任务中心</view>' }];
  ok(scan(syn, TASK).length === 2, '③ 自检：合成的 qTaskIndex／任务中心 引用扫描器都报出来');
  ok(scan([{ name: 'syn3', text: '加急' }, { name: 'syn4', text: 'urgeTask()' }], URGE).length === 2, '③ 自检：合成的加急引用扫描器报出来');
  console.log(bad ? '\n❌ d1461 有 ' + bad + ' 处不对（共 ' + total + ' 项）' : '\n✅ d1461 全部通过（' + total + ' 项）');
  process.exit(bad ? 1 : 0);
})();
