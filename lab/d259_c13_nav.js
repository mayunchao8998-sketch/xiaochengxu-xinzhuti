// d259 · C13 全站导航（规格-全站导航地图 R1～R13、§七之二 N1～N9；演练断言-C2批 §十；设计 09-24 草稿，给代码抄进 lab/）
// 以静态扫为主（全站 navigateTo / redirectTo / reLaunch / switchTab / go(...) 逐处核），go.js 失败分支用假 wx 动态核
// 草稿：现在跑会红（N1 详情标题、N2 from=、N5、N6、N8 还没改）——先红后绿
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? (e.name === 'node_modules' ? [] : walk(path.join(d, e.name))) : [path.join(d, e.name)]);
const JS = walk(MP).filter(f => f.endsWith('.js'));
const RE = /(wx\.(navigateTo|redirectTo|reLaunch|switchTab)\s*\(\s*\{\s*url\s*:\s*([^,}]+))|(go\s*\(\s*['"](navigateTo|redirectTo|reLaunch|switchTab|goTab)['"]\s*,\s*([^,)]+))/g;
const calls = [];
for (const f of JS) {
  const rel = path.relative(MP, f);
  fs.readFileSync(f, 'utf8').split('\n').forEach((l, i) => {
    let m; RE.lastIndex = 0;
    while ((m = RE.exec(l))) {
      const meth = m[2] ? 'wx.' + m[2] : 'go.' + m[5], tgt = (m[3] || m[6]).trim();
      const pg = (tgt.match(/\/pages\/([a-zA-Z]+)\/index/) || [])[1] || '?';
      calls.push({ rel, line: i + 1, meth, pg, text: l.replace(/\s\/\/ .*$/, '') });   // 2026-09-24 代码：去掉行尾注释再核（注释里写了 from= 会冒充）
    }
  });
}
(async () => {
  console.log('\n【d259】C13 全站导航（' + calls.length + ' 处跳转）');

  // N1 / R3：详情标题随对象和状态变
  const dj = fs.readFileSync(path.join(MP, 'pages/detail/index.js'), 'utf8');
  ok(/setNavigationBarTitle/.test(dj), 'N1 R3 详情页按「对象 · 短状态」设标题（现在没有 setNavigationBarTitle，json 写死「单据详情」）');

  // 2026-09-24 代码补：N1 标题短状态（utils/stview.short）实跑
  { const STV = require(path.join(MP, 'utils/stview.js'));
    ok(STV.short({ code: 'pending_approval', label: '待审批' }) === '待审批' && STV.short({ code: 'keeper_export', label: '待库管导出' }) === '待导出'
      && STV.short({ code: 'wenxi_pending', label: '待现场核实' }, 'out') === '执行中' && STV.short({ code: 'wenxi_pending', label: '待现场核实' }, 'in') === '核实中'
      && STV.short({ code: 'to_submit', label: '待业务经理确认' }) === '待确认' && STV.short({ code: 'settle_pending', label: '待销售结算' }) === '待结算',
      'N1 短状态照地图 §4.0（待导出、执行中 / 核实中、待确认、待结算）');
    ok(/_setTitle\('提货计划'/.test(dj) && /'出库单'/.test(dj) && /'存货入库'/.test(dj) && !/单据详情/.test(fs.readFileSync(path.join(MP, 'pages/detail/index.json'), 'utf8')), 'N1 计划、出入库单、客户存货各设标题；json 不再写死「单据详情」'); }

  // N2 / R4：进详情一律带 from=
  const noFrom = calls.filter(c => /navigateTo/.test(c.meth) && c.pg === 'detail' && !/from=/.test(c.text));
  ok(noFrom.length === 0, 'N2 R4 进详情都带 from=（还缺 ' + noFrom.length + ' 处：' + noFrom.map(c => c.rel.replace('pages/', '').replace('/index.js', '') + ':' + c.line).join('、') + '）');

  // N3 / R9：reLaunch 只许 §3.8（启动、登录、退出、切视角）
  // 2026-09-29 审核（体验版真机）：slothost 切视角后 onShow 自愈重开本页——仍属「切视角」
  const RL_OK = /^(app\.js|custom-tab-bar\/index\.js|utils\/role\.js|utils\/api\.js|utils\/go\.js|utils\/user\.js|utils\/slothost\.js|pages\/(register|mine|browse|welcome|wxtask|myplan)\/(index|logic)\.js|pages\/list-tool\/logic-myplan\.js|pages\/detail\/index\.js)$/;   /* detail：空栈深链重建（R9 第四种） */   /* 2026-09-24 C2：logic.js 是 pgmod 从 index.js 生成的同一份 */
  const badRl = calls.filter(c => /reLaunch/.test(c.meth) && !RL_OK.test(c.rel));
  ok(badRl.length === 0, 'N3 R9 reLaunch 只在白名单文件（越界：' + (badRl.map(c => c.rel + ':' + c.line).join('、') || '无') + '）');
  // 问492：go.js 进了白名单，同时钉死扫描到的 reLaunch 调用在 go.js 里只有 goFreshHome 内一处（比原来更严）
  { const gl = fs.readFileSync(path.join(MP, 'utils', 'go.js'), 'utf8').split('\n');
    const hits = calls.filter(c => /reLaunch/.test(c.meth) && c.rel === 'utils/go.js');
    const a0 = gl.findIndex(l => /^function goFreshHome\b/.test(l)); let e0 = a0; while (e0 < gl.length && !/^}/.test(gl[e0])) e0++;
    ok(a0 >= 0 && hits.length === 1 && hits[0].line > a0 && hits[0].line <= e0 + 1, 'N3 R9 go.js 里 reLaunch 只有 goFreshHome 内一处（实际 ' + hits.length + ' 处' + (hits.length ? '：第 ' + hits.map(h => h.line).join('、') + ' 行' : '') + '）'); }

  // N4 / R10：失败兜底不清栈；栈满走 redirectTo
  const failRl = calls.filter(c => /navigateTo/.test(c.meth) && /fail\s*:[^}]*reLaunch/.test(c.text));
  ok(failRl.length === 0, 'N4 R10 没有 navigateTo … fail → reLaunch（' + (failRl.map(c => c.rel + ':' + c.line).join('、') || '无') + '）');
  global.wx = { calls: [], navigateTo(o) { this.calls.push(['navigateTo', o.url]); o.fail && o.fail({ errMsg: 'navigateTo:fail webview count limit exceed' }); },
    redirectTo(o) { this.calls.push(['redirectTo', o.url]); }, reLaunch(o) { this.calls.push(['reLaunch', o.url]); }, showToast() {}, showModal() {} };
  const { go } = require(path.join(MP, 'utils/go.js'));
  go('navigateTo', '/pages/detail/index?id=x&from=list', { what: '单据' });
  ok(wx.calls.some(c => c[0] === 'redirectTo' && /detail/.test(c[1])) && !wx.calls.some(c => c[0] === 'reLaunch'), 'N4 栈满：go.js 改 redirectTo 同一页，不 reLaunch（审核 09-24 定）');
  // 2026-09-24 代码对齐：C13 清单第 5 条（审核 09-24 定）补司机也走页签 + 一次性暂存参数，不再 navigateTo … edit=（原断言要 go('navigateTo', …edit=)，和 N6 冲突）
  const mpAll = fs.readFileSync(path.join(MP, 'pages/myplan/index.js'), 'utf8');
  const lf = (mpAll.match(/goLockFill\(e\) \{[\s\S]*?\n  \},/) || [''])[0];
  ok(/planEdit = \{ id: id, mode: 'lockfill' \}/.test(lf) && (/goTab\('\/pages\/plan\/index'\)/.test(lf) || (/goTab0\(\)/.test(lf) && /goTab0 = \(\) => require\('\.\.\/\.\.\/utils\/go\.js'\)\.goTab\('\/pages\/plan\/index'\)/.test(mpAll))) && !/reLaunch|navigateTo/.test(lf), 'N4 myplan 补司机：暂存 planEdit（lockfill）+ goTab，不 navigateTo / reLaunch（审核 09-24 定）');

  // N5：失败兜底别写死看板
  const toStock = calls.filter(c => /switchTab/.test(c.meth) && c.pg === 'stock' && /fail/.test(c.text));
  ok(toStock.length === 0, 'N5 navigateBack 失败兜底不写死 switchTab 看板（' + (toStock.map(c => c.rel + ':' + c.line).join('、') || '无') + '）');

  // N6 / R11：客户自己的页签（提计划）只按页签进
  const cust = calls.filter(c => /navigateTo/.test(c.meth) && c.pg === 'plan' && /customer\//.test(c.rel));
  ok(cust.length === 0, 'N6 R11 客户现货 → 提计划走 goTab，不 navigateTo（' + (cust.map(c => c.rel + ':' + c.line).join('、') || '无') + '）');

  // N6（审核 09-24 定）：「我的计划」改单也一律 goTab，改哪张用一次性暂存参数带过去（TODO 名字按代码：app.globalData.planEdit）
  const myEdit = calls.filter(c => /navigateTo|redirectTo|reLaunch/.test(c.meth) && c.pg === 'plan' && /myplan\//.test(c.rel));
  ok(myEdit.length === 0, 'N6 我的计划 → 提计划改单走 goTab，不 navigateTo … edit=（' + (myEdit.map(c => c.rel + ':' + c.line).join('、') || '无') + '）');
  const planJs = fs.readFileSync(path.join(MP, 'pages/plan/index.js'), 'utf8');
  ok(/globalData\.\w*[Ee]dit/.test(planJs) && /delete\s+[\w.]*globalData\.\w*[Ee]dit|globalData\.\w*[Ee]dit\s*=\s*(null|undefined|'')/.test(planJs), 'N6 提计划页读一次性暂存参数、读完即清（TODO 名字按代码定）');

  // N8：原生 wx.navigateTo 一律改走 go.js
  const raw = calls.filter(c => c.meth === 'wx.navigateTo' && c.rel !== 'utils/go.js');
  ok(raw.length === 0, 'N8 不直接用 wx.navigateTo（' + (raw.map(c => c.rel + ':' + c.line).join('、') || '无') + '）');

  console.log(bad ? '\n❌ d259 有 ' + bad + ' 处不对' : '\n✅ d259 全部通过');
  process.exit(bad ? 1 : 0);
})();
