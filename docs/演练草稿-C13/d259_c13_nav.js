// d259 · C13 全站导航（2026-09-26 设计：62 补运行时 N9～N11，底子是 lab 版；规格-全站导航地图 R1～R13、§七之二 N1～N9；演练断言-C2批 §十；设计 09-24 草稿，给代码抄进 lab/）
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
  const RL_OK = /^(app\.js|custom-tab-bar\/index\.js|utils\/role\.js|utils\/api\.js|utils\/user\.js|pages\/(register|mine|browse|welcome|wxtask|myplan)\/(index|logic)\.js|pages\/detail\/index\.js)$/;   /* detail：空栈深链重建（R9 第四种） */   /* 2026-09-24 C2：logic.js 是 pgmod 从 index.js 生成的同一份 */
  const badRl = calls.filter(c => /reLaunch/.test(c.meth) && !RL_OK.test(c.rel));
  ok(badRl.length === 0, 'N3 R9 reLaunch 只在白名单文件（越界：' + (badRl.map(c => c.rel + ':' + c.line).join('、') || '无') + '）');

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
  ok(/planEdit = \{ id: id, mode: 'lockfill' \}/.test(lf) && /goTab\('\/pages\/plan\/index'\)/.test(lf) && !/reLaunch|navigateTo/.test(lf), 'N4 myplan 补司机：暂存 planEdit（lockfill）+ goTab，不 navigateTo / reLaunch（审核 09-24 定）');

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

  // ── 2026-09-26 审核 5y 第 62 条：运行时断言（上面以静态扫为主，路径拼错、switchTab 到非页签页、页签表写错都红不了） ──
  // 跳转一律经 rtguard 的真机路由规则：目标没注册 / navigateTo 进页签页 / switchTab 进非页签页 / switchTab 带参数 → fail 且计红
  {
    const { mkPage } = require('./mpload');
    const RT = require('./rtguard');
    const R = require(path.join(MP, 'utils/role.js')), SL = require(path.join(MP, 'utils/slot.js'));
    const ROLES = Object.keys(R.ROLE_TABS);
    let navs = [];
    RT.installRouter((fn, url, e) => navs.push({ fn, url, e }));
    wx.showToast = function () {};
    wx.showModal = function (o) { o && o.success && o.success({ confirm: true, cancel: false }); };   // N10 里弹框一律点「确定」，确认后的跳转也点得到
    wx.showActionSheet = function (o) { o && o.success && o.success({ tapIndex: 0 }); };
    const slotSet = role => new Set(R.tabsOf(role).map(t => SL.slotOf(t.path, role)));
    // reLaunch 落点（R9）：本岗页签槽，或启动 / 登录 / 退出这几页；切视角 / 退出类方法（名字带 Preview、logout、switchRole）不按本岗核
    const RL_TO = new Set(['/pages/browse/index', '/pages/register/index', '/pages/welcome/index']);

    // N9 底栏逐格真点：每岗 × 每格，点下去的跳转真机走得通、落在本岗页签槽
    RT.at('N9 底栏');
    const tb0 = mkPage('custom-tab-bar/index.js', { call: () => Promise.resolve({ total: 0, mine: [] }) });
    const tb = Object.assign(tb0, tb0.methods || {});
    const tabBad = [];
    let tabN = 0;
    for (const role of ROLES) {
      wx.setStorageSync('user_role', role);
      globalThis.getCurrentPages = () => [{ route: 'pages/__none__/index' }];
      const list = R.tabsOf(role);
      list.forEach((t, i) => {
        tb.data.list = list; tb.data.selected = -1; navs = [];
        tb._tabGo(i); tabN++;
        const n = navs[0];
        if (!n) tabBad.push(role + '·' + t.text + ' 点了没跳');
        else if (n.e) tabBad.push(role + '·' + t.text + ' ' + n.e);
        else if (!slotSet(role).has(n.url.split('?')[0])) tabBad.push(role + '·' + t.text + ' 落到 ' + n.url + '（不在本岗页签槽）');
      });
    }
    ok(tabN >= 20 && tabBad.length === 0, 'N9 底栏每岗每格真点：跳得过去、落在本岗页签槽（点了 ' + tabN + ' 格；' + (tabBad.slice(0, 3).join('；') || '全通') + '）');
    RT.take();   // 底栏本身的取数错不在这里核（d269 核）

    // N10 页面内跳转真点：每页按「归属岗位」加载，逐个点 wxml 里绑的、会跳转的方法；
    //     跳转真机走得通、reLaunch 只落本岗页签槽或启动 / 登录页；触发到的跳转处数不许比基线少（判据不许悄悄变空）
    const APPJ = JSON.parse(fs.readFileSync(path.join(MP, 'app.json'), 'utf8'));
    const owner = pg => ROLES.filter(r => R.tabsOf(r).some(t => t.path === '/' + pg || SL.slotOf(t.path, r) === '/' + pg));
    const EV = { currentTarget: { dataset: { id: 'x1', i: 0, idx: 0, index: 0, code: 'X-1', tab: 0, k: 'x', go: 'list', path: '', url: '' } }, target: { dataset: {} }, detail: { value: '' } };
    const hit = [], navBad = [], skipped = [];
    for (const pg of APPJ.pages) {
      const wxml = (() => { try { return fs.readFileSync(path.join(MP, pg + '.wxml'), 'utf8'); } catch (e) { return ''; } })();
      const bound = [...new Set((wxml.match(/(?:bind|catch):?tap="(\w+)"/g) || []).map(s => s.replace(/.*="(\w+)"/, '$1')))];
      for (const role of (owner(pg).length ? owner(pg) : ['admin'])) {
        let inst;
        try { wx.setStorageSync('user_role', role); globalThis.getCurrentPages = () => [{ route: 'pages/__prev__/index' }, { route: pg }]; inst = mkPage(pg + '.js', { call: () => Promise.resolve([]), me: { _id: 'u', role, status: 'active', name: role } }); } catch (e) { skipped.push(pg + '（加载失败 ' + e.message.slice(0, 30) + '）'); break; }
        inst.route = pg; inst.getTabBar = () => null; inst.data = Object.assign({ list: [], rows: [] }, inst.data);
        for (const m of bound) {
          if (typeof inst[m] !== 'function' || !/\bgo\(|goTab\(|goHome\(|wx\.(navigateTo|redirectTo|reLaunch|switchTab)/.test(inst[m].toString())) continue;
          navs = []; RT.at('N10 ' + role + '·' + pg + '·' + m); wx.setStorageSync('user_role', role); wx.removeStorageSync('role_preview');   // 每点一下复位岗位（切视角类方法会改它）
          try { const r = inst[m](JSON.parse(JSON.stringify(EV))); if (r && r.then) await r.catch(() => {}); } catch (e) { /* 空事件点不动的不算跳转错 */ }
          await new Promise(r => setTimeout(r, 0));
          RT.take();   // 空事件引起的页面内错不算（只核跳转）
          navs.forEach(n => {
            hit.push(pg + '·' + m);
            if (n.e) navBad.push(role + '·' + pg.replace('pages/', '').replace('/index', '') + '·' + m + ' ' + n.e);
            else if (n.fn === 'reLaunch' && !/Preview|logout|Logout|switchRole/.test(m) && !slotSet(role).has(n.url.split('?')[0]) && !RL_TO.has(n.url.split('?')[0])) navBad.push(role + '·' + pg.replace('pages/', '').replace('/index', '') + '·' + m + ' reLaunch 到 ' + n.url + '（不在本岗页签、也不是启动 / 登录页）');
          });
        }
      }
    }
    const N10_FLOOR = 75;   // 09-26 设计在当前树实测触发 75 处；只许往上调，往下调要报审核（加了页面跳转、点到的多了就把它抬上去）
    const uniq = new Set(hit).size;
    ok(navBad.length === 0, 'N10 页面内跳转真点：真机走得通、reLaunch 只落本岗页签或启动页（触发 ' + uniq + ' 处；' + (navBad.slice(0, 3).join('；') || '全通') + '）');
    ok(uniq > 0 && uniq >= N10_FLOOR, 'N10 触发到的跳转处数不低于基线 ' + N10_FLOOR + '（现在 ' + uniq + '；判据变空会在这里红）');
    // N11 兜底（点不到的分支）：静态扫到的每处**字面量**跳转目标，按同一套真机路由规则核一遍。
    //     只核「目标存在、跳法对」，不替代 N9 / N10 的真点；拼出来的 URL 取第一段字面量
    const litBad = calls.map(c => { if (/^\s*(\/\/|\*)/.test(c.text)) return null;   /* 整行注释（如 go.js:38 用法示例）不算 */
      const m = c.text.match(/['"`](\/pages\/[\w-]+\/index)(\?[^'"`]*)?['"`]?/); if (!m) return null;
      const fn = /goTab|goHome/.test(c.meth) ? null : c.meth.replace(/^(wx|go)\./, ''); if (!fn) return null;
      const e = RT.routeErr(fn, m[1] + (fn === 'switchTab' && m[2] ? m[2] : '')); return e ? c.rel.replace('pages/', '').replace(/\/(index|logic)\.js/, '') + ':' + c.line + ' ' + e : null; }).filter(Boolean);
    ok(litBad.length === 0, 'N11 字面量跳转目标都已注册、跳法对（navigateTo 不进页签页、switchTab 只进页签页）（' + (litBad.slice(0, 3).join('；') || '全对') + '）');
    RT.at('收尾'); RT.final(ok);
  }

  console.log(bad ? '\n❌ d259 有 ' + bad + ' 处不对' : '\n✅ d259 全部通过');
  process.exit(bad ? 1 : 0);
})();
