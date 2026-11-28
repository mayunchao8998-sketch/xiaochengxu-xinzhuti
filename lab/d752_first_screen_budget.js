// d752 · 首屏请求数预算（R3；任务书 §3.4「性能与平台」：给请求预算）
// 静态统计：每个注册页面（app.json 全部路由，另加 unitstock/aitrade 的子页）从 onLoad、onShow 出发，
// 沿「同文件内方法 / 同文件顶层函数」的调用链走一遍，数到的云函数调用点（call( / api.call( / U.read( / T.read( ）个数 = 首屏请求数。
//   - 数调用点，不数分支：if/else 两条各一个调用点就算两个（偏保守，宁多不少）。
//   - 只数页面自己的源码（含页面目录里被 require 的 logic.js）；helper（utils/*.js）里发的请求不在内（见文档第 3 节）。
//   - 预算 = 现状值。超出预算 → 红；低于预算 → 绿并提示「可把预算降到现值」。
//   - 要加首屏请求：先在 docs/性能与平台预算-20261004.md 写明理由，再同时改本文件 BUDGET。
//   node lab/d752_first_screen_budget.js          校验
//   node lab/d752_first_screen_budget.js --md     输出 Markdown 表（写文档用）
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', 'miniprogram');

// 现状值（2026-10-04 基线）。键 = 路由（不带 pages/ 与 /index）；值 = [onLoad 起算, onShow 起算, 去重合并后首屏总数]
// 首屏总数 = onLoad 链与 onShow 链的调用点并集（同一方法两边都走只算一次）。
// 2026-10-09 X 路期望值改：planexport/pickup-tool 0,2,2→0,3,3（库管首屏 loadToday 的 qTodo）、search 0,0,0→0,1,1（onShow 恢复搜索条件重发 qSearch）、新增 unitstock/orders 0,1,1；理由写在 docs/性能与平台预算-20261004.md「2026-10-09 补记」
// 2026-10-05 终版合并期望值改：各批已收交付加的首屏请求与新页，理由见 docs/性能与平台预算-20261004.md 第 3 节「终版合并调整」
// 2026-10-16 红演练归因（m1016-red2）：aiask 2,3,3→6,10,10、aitrade/settings 0,1,1→0,2,2、report 5,0,5→7,0,7、新增 remindcfg 0,1,1；理由写在 docs/性能与平台预算-20261004.md「2026-10-16 补记（红演练归因 m1016-red2）」
// 2026-10-10 E17 路：新增 unitstock/opening 0,3,3；理由写在 docs/性能与平台预算-20261004.md「2026-10-10 补记（E17 路）」
// 2026-10-17 审核全量分诊：welcome 1,0,1→2,0,2、list 0,5,5→0,6,6、approve 0,12,12→0,13,13、aiask 6,10,10→7,10,11，新增 aiask/hist 1,1,1、opsfix/health、opsfix/invcheck、opsfix/usage 各 0,1,1；理由写在 docs/性能与平台预算-20261004.md「2026-10-17 补记」
const BUDGET = {"welcome":[2,0,2],
  "stock":[1,1,1],
  "add":[0,6,6],
  "list-tool":[0,6,6],   // 2026-11-11 问866：问837 流水二级页（分包孪生页，与 list 同一套取数），预算按现值立、与 list 同；理由见 docs/性能与平台预算-20261004.md「2026-11-11 补记」
  "list":[0,6,6],   // 审核 10-10：Q 路 ae5f6441 加周报下钻按编号取（_loadRp），与 reload 二选一，运行时最多 4 个；静态计数多 1，同 X 路 10-09 先例
  "settle":[0,5,5],
  "mine":[0,6,6],
  "detail":[5,10,10],
  "register":[0,1,1],
  "customer":[2,3,3],
  "myplan":[1,2,2],
  "approve":[0,12,12],   // 2026-11-11 问866：问841 把审批页 qApproveSug 挪进分包组件 aisug（attached 才取，不在页面首屏调用链），现值 13→12，按现值收紧；理由见 docs/性能与平台预算-20261004.md「2026-11-11 补记」
  "plan":[1,5,5],
  "planapprove":[0,8,8],
  "planexport":[0,3,3],
  "salesplan":[6,6,6],
  "wxtask":[2,1,2],
  "browse":[0,0,0],
  "inventory":[0,3,3],   // 2026-10-25 问141-04～06：库存页领导条 qLeadStrip（仅公司领导／运维、60 秒节流、静默失败），+1

  "prices":[3,0,3],   // 2026-10-25 问141-07：指导价页价差偏离条 qLeadStrip（仅 boss／admin、静默失败），+1
  "prices/news":[0,0,0],   // 2026-11-21 问1192-05：问1253 新页（热点／政策新闻详情，数据由列表页带入，首屏零请求）；理由见 docs/性能与平台预算-20261004.md「2026-11-21 补记」

  "climit":[2,0,2],
  "monthtrial":[1,0,1],"monthtrial/diff":[1,0,1],   // 2026-10-16 N07 月末试结新页：进页只发 qMonthTrial 一次；理由见 docs/性能与平台预算 2026-10-16 补记（N07）
  "import":[0,1,1],
  "outimport":[2,0,2],
  "lookup":[0,0,0],
  "invoice":[0,0,0],
  "saleinvoice":[2,0,2],   // 2026-10-17 P84-5 拍单据带入：onLoad 静态多 1 个调用点（takeSnap 里 this.load → qSaleUninvoiced，仅 from=aisnap 且本人是销项岗时才发）；理由见 docs/性能与平台预算 2026-10-18 补记
  "dayin":[2,0,2],
  "market":[1,0,1],
  "aistats":[4,2,4],   // 2026-10-17 Q10 模型考试块（只运维）：进页多发 examStatus，运维有一场在考时再发 examStep（静态数；数值待审核按 d752 实测校正）；理由见 docs/性能与平台预算 2026-10-17 补记（Q10）
  "aiexam/wrong":[1,0,1],"aiexam/detail":[1,0,1],   // 2026-10-17 Q10 错题页：进页只发 examWrong／examItem 各一次
  "aiask":[9,12,13],   // 2026-10-17 P81/P82 AI 页「今天先办／我的数」：boot 里 todayLoad 多 3 个调用点（qTodo 各岗都发 1 次；qMine 只 领导／业务经理／运维 发；aiStats 只运维发），运行时每人首屏最多多 3 次，多数 1～2 次；理由见 docs/性能与平台预算 2026-10-18 补记   // 2026-10-24 审核裁定（m1024-ff）：问088 L333 选了「本类以后不再问」后，回答带确认卡时自动走 cfmGo 发 exportDo；静态经 run 链算进 onLoad／onShow 各多 1，运行时只在 AI 回答之后才发、进页不发；请求留在页面不挪进 helper 躲计数，同 X 路 10-09／Q 路 10-10 先例照实登记；理由见 docs/性能与平台预算 2026-10-24 补记
  "aiask/hist":[2,2,2],"aiask/hist/sess":[2,0,2],   // 2026-10-19 问088 L388 共享给我的页签回页取 histShared（写在 load 里、只在回页且停在该页签时发，进页时不发；静态计数 onLoad 也算到）；L381～L385 会话内页 histOpen／histSharedGet 二选一，运行时 1 次；理由见 docs/性能与平台预算 2026-10-19 补记
  "aiask/snap":[0,0,0],   // 2026-10-17 P84 拍单据页：进页只开相册，识别在选图后才发（不计首屏）
  "aiprio":[1,0,1],
  "opsfix/plan":[1,0,1],
  "opsfix/expert":[0,1,1],   // 2026-11-16 新页补登（问981 6deab62f8 专家观点运维下架页，仅 admin，onShow 取 expertAdminList 一次）；按现值立、无余量；docs/性能与平台预算-20261004.md 的补记待审核补写
  "opsfix/health":[0,1,1],"opsfix/invcheck":[0,1,1],"opsfix/usage":[0,1,1],"opsfix/plancols":[0,1,1],
  "opsfix/merge":[0,0,0],
  "opsfix/transfer":[2,0,2],
  "opsfix/recent":[0,1,1],
  "opsfix/phone":[1,0,1],
  "unitstock":[0,0,0],
  "taskcenter":[1,1,1],   // 2026-10-12 任务中心新页：首屏只发 qTaskIndex 一次；理由见 docs/性能与平台预算 2026-10-12 补记（任务中心）
  "aitrade/list":[0,3,3],
  "aitrade/detail":[0,1,1],
  "aitrade/settings":[0,1,1],
  "aitrade/remind":[0,0,0],   // 2026-10-24 J05 提醒页自设置页分出：进页只经 loadWatch 取 tradeWatchList 一次；理由见 docs/性能与平台预算 2026-10-24 补记
  "aioutcome":[1,0,1],"aioutcome/detail":[1,0,1],   // 2026-10-16 N09 建议结果账新页：进页只发 tradeOutcomeBook／tradeOutcomeDetail 各一次；理由见 docs/性能与平台预算 2026-10-16 补记（N09）
  "sfc":[0,0,0],
  "binder":[1,0,1],
  "add-tool":[0,6,6],
  "pickup-tool":[0,3,3],
  "notices":[2,2,2],
  "reqverify":[3,0,3],
  "report":[7,0,7],   // 2026-10-16 G05/G07/G08：周报亏损风险 qLossRisk、出账稿 qLedgerDraft、待确认亏损单条数 qLossPending 各 +1（都在 full 领导才取；理由见文档补记）
  "ledgerdraft":[1,0,1],   // 2026-10-16 G07 出账稿全页：只取 qLedgerDraft 一次
  "losspending":[0,1,1],   // 2026-10-16 G08 待我确认的亏损单：onShow 取 qLossPending 一次
  "aimem":[0,1,1],"aimem/remind":[0,3,3],   // 2026-10-18 问085 AI 页第二批：AI 记住的、提醒设置两页，onShow 各取一次（qAiMem／qAiRemindPref）
  "remindcfg":[0,1,1],   // 2026-10-16 G10 提醒门槛页：onShow 取 qRemindCfg 一次
  "agreement":[0,0,0],
  "vehicle":[1,0,1],
  "profit":[0,3,3],
  "request":[1,0,1],
  "search":[0,1,1],
  "millstock":[1,0,1],
  // 2026-10-24 问092 补登记新页（预算按现值立，不超同类页上限；理由写在 docs/性能与平台预算-20261004.md「2026-10-24 补记」）：
  "f088g/cust":[1,0,1],"f088g/contract":[1,0,1],"f088g/talk":[1,0,1],"saleinvoice/draft":[1,0,1],
  "aiqc":[0,0,0],"docedit":[0,0,0],
  "remindcfg/interview":[1,0,1],"remindcfg/draft":[0,1,1],
  "aimem/perm":[0,1,1],"aimem/gate":[0,1,1],
  "aimem/toolset":[0,0,0],"aimem/moretools":[0,0,0],   // 2026-10-26 问117 我的页工具精简二级页：只读本机 mineTools 缓存，不取云
  "aimem/pref":[0,0,0],   // 2026-10-25 问088补 L315 偏好页：只读写本机缓存，不取云
  "aigrant":[1,0,1],"recap":[1,0,1],"marketref":[1,0,1],"opsfix/patrol":[0,1,1],
  "plandraft":[1,0,1],
  // 2026-10-25 W14 外部领导审批（合主仓 6dde3c39 后审核登记，理由写在 docs/性能与平台预算-20261004.md「2026-10-25 补记（W14）」）：ext/mine 1,0,1→4,1,4、ext/unit 1,0,1→2,0,2、新增 ext/plan 1,0,1
  // 2026-11-07 d752 补登 arbook 五页（问499 应收账款）与 custbook 两页（问597 客户额度）；arbook 经 C.call 取数，原正则漏数，已补进 CALL，按补数后实际值立；理由见 docs/性能与平台预算-20261004.md「2026-11-07 补记」
  "arbook/ledger":[0,1,1],"arbook/pay":[2,0,2],"arbook/terms":[0,0,0],"arbook/statement":[0,2,2],"arbook/collect":[0,2,2],
  "custbook":[1,1,1],"planimp":[0,0,0],   // 2026-11-16 问1093-04：集采导入需用计划表（新分包 planimp）；客户名单／价／账期选文件后才取，进页 0 请求
  "custbook/one":[1,0,1]};

// 计入的调用点：call( / api.call( / C.call(（arbook 页经 common.js 取的 call，d752 此前漏数，d752 补记 2026-11-07 起计入）/ U.read( / T.read(（页面直连云函数 api）、ask( / askFull( / config(true（utils/ai.js → 云函数 ai）、fetchMe(true（强制刷新身份）
const CALL = /(?<![\w$.])call\(|\bapi\.call\(|\bC\.call\(|\b[UT]\.read\(|(?<![\w$.])ask\(|\baskFull\(|\bconfig\(\s*true|\bfetchMe\(\s*true/g;
// 不计入预算、另列：fetchMe() 无参（本次启动有缓存，只冷启动第一次发 1 次）、live.start（前台轮询，进页立即拉 1 次再每隔数秒一次）
const ME = /\bfetchMe\(\s*(?!true)/g, LIVE = /\blive\.start\(/g;
const KW = { if: 1, for: 1, while: 1, switch: 1, catch: 1, function: 1, return: 1, else: 1, typeof: 1, new: 1, await: 1, async: 1 };

function stripNoise(src) {   // 去注释；字符串内容换成空格（保留长度，括号才好配）
  let o = '', i = 0; const n = src.length;
  while (i < n) {
    const c = src[i], d = src[i + 1];
    if (c === '/' && d === '/') { while (i < n && src[i] !== '\n') { o += ' '; i++; } continue; }
    if (c === '/' && d === '*') { while (i < n && !(src[i] === '*' && src[i + 1] === '/')) { o += src[i] === '\n' ? '\n' : ' '; i++; } o += '  '; i += 2; continue; }
    // 正则字面量：里头可能有引号（问870 的 /[\\/:*?"<>|]/g），不认就会把后面整段当字符串吞掉、方法表被截断、首屏请求被少数（aiask 量成 5/8/9）
    if (c === '/' && d !== '/' && d !== '*') {
      let j = o.length - 1; while (j >= 0 && (o[j] === ' ' || o[j] === '\t')) j--;
      const pv = j >= 0 ? o[j] : '';
      if (pv === '' || '(,=:[!&|?{};+-*%<>~^'.indexOf(pv) >= 0 || pv === '\n') {
        let k = i + 1, cls = false, okRe = false;
        while (k < n && src[k] !== '\n') { const ch = src[k]; if (ch === '\\') { k += 2; continue; } if (cls) { if (ch === ']') cls = false; } else if (ch === '[') cls = true; else if (ch === '/') { okRe = true; break; } k++; }
        if (okRe) { for (let x = i; x <= k; x++) o += src[x] === '\n' ? '\n' : ' '; i = k + 1; while (i < n && /[a-z]/.test(src[i])) { o += ' '; i++; } continue; }
      }
    }
    if (c === '"' || c === "'" || c === '`') {
      const q = c; o += q; i++;
      while (i < n && src[i] !== q) { if (src[i] === '\\') { o += '  '; i += 2; continue; } o += src[i] === '\n' ? '\n' : ' '; i++; }
      o += q; i++; continue;
    }
    o += c; i++;
  }
  return o;
}
function matchBrace(s, open) { let d = 0; for (let i = open; i < s.length; i++) { if (s[i] === '{') d++; else if (s[i] === '}') { d--; if (d === 0) return i; } } return s.length - 1; }

// 取出 name → 函数体 的表（页面方法 + 顶层函数 + 嵌套命名函数；同名取并集）
function methods(src) {
  const t = stripNoise(src), map = {};
  const re = /(?:^|[\n,;{}])\s*(?:async\s+)?(?:function\s+)?([A-Za-z_$][\w$]*)\s*(?::\s*(?:async\s+)?function\s*)?\(([^()]*)\)\s*\{/g;
  let m;
  while ((m = re.exec(t))) {
    const name = m[1]; if (KW[name]) continue;
    const open = m.index + m[0].length - 1, close = matchBrace(t, open);
    map[name] = (map[name] || '') + '\n' + t.slice(open, close + 1);
  }
  // 箭头函数赋值：const f = (..) => {  /  const f = async x => {
  const re2 = /(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:\([^()]*\)|[A-Za-z_$][\w$]*)\s*=>\s*\{/g;
  while ((m = re2.exec(t))) {
    const open = m.index + m[0].length - 1, close = matchBrace(t, open);
    map[m[1]] = (map[m[1]] || '') + '\n' + t.slice(open, close + 1);
  }
  return { t, map };
}
function reach(map, roots) {
  const seen = new Set(), stack = roots.filter(r => map[r]);
  while (stack.length) {
    const k = stack.pop(); if (seen.has(k)) continue; seen.add(k);
    const body = map[k], re = /(?:\.|(?<![\w$.]))([A-Za-z_$][\w$]*)\s*\(/g; let m;
    while ((m = re.exec(body))) if (map[m[1]] && !seen.has(m[1]) && !KW[m[1]]) stack.push(m[1]);
  }
  return seen;
}
function countCalls(map, names) { let n = 0; names.forEach(k => { const b = map[k].replace(/^[^{]*\{/, ''); n += (b.match(CALL) || []).length; }); return n; }
// 把「自身就是调用点」的方法体扣掉嵌套重复：同名并集已去重，不会重复计数；嵌套函数体被外层包含时会被数两次 —— 用「只数最内层自己的文本」修正
function ownCalls(t, map, names, RE) {
  RE = RE || CALL;
  // 简化：从全文剪掉每个被点名函数体里嵌套的、也在 names 中的函数体后再数
  let total = 0;
  const bodies = [...names].map(k => map[k]);
  names.forEach(k => {
    let b = map[k];
    names.forEach(j => { if (j !== k && b.indexOf(map[j].trim()) > 0 && map[j].length < b.length) b = b.replace(map[j].trim(), ' '); });
    total += (b.match(RE) || []).length;
  });
  return total;
}

function pageFiles(route) {
  const dir = path.join(ROOT, path.dirname(route)), base = path.basename(route);
  const files = [path.join(dir, base + '.js')];
  const rd = f => fs.readFileSync(f, 'utf8');
  const out = []; const seen = new Set();
  (function walk(f) {
    if (seen.has(f) || !fs.existsSync(f)) return; seen.add(f); out.push(f);
    const s = rd(f), re = /require\('(\.{1,2}\/[^']*?(?:logic)(?:\.js)?)'\)/g; let m;
    while ((m = re.exec(s))) { let p = path.resolve(path.dirname(f), m[1]); if (!/\.js$/.test(p)) p += '.js'; walk(p); }
    // 问1009／1010（b8bacb849）：页面壳化后 index.js 只剩 slothost 壳、不再 require logic.js（由 components/pg-approve 加载），
    //   壳页同目录的 logic.js 照旧算这一页的首屏请求，否则壳页量成 0/0/0、预算形同虚设
    if (f === files[0] && /\bslothost\s*\(/.test(s)) walk(path.join(path.dirname(f), 'logic.js'));
  })(files[0]);
  return out;
}

function routes() {
  const app = JSON.parse(fs.readFileSync(path.join(ROOT, 'app.json'), 'utf8'));
  const r = app.pages.slice();
  (app.subpackages || []).forEach(sp => sp.pages.forEach(p => r.push(sp.root + '/' + p)));
  // 非注册但 navigateTo 进入的子页（目录里有 .json 的，且不在上面）
  const extra = [];
  fs.readdirSync(path.join(ROOT, 'pages')).forEach(d => {
    const dd = path.join(ROOT, 'pages', d);
    if (!fs.statSync(dd).isDirectory()) return;
    fs.readdirSync(dd).filter(f => /\.json$/.test(f)).forEach(f => {
      const rt = 'pages/' + d + '/' + f.replace(/\.json$/, '');
      if (r.indexOf(rt) < 0 && fs.existsSync(path.join(dd, f.replace(/\.json$/, '.js')))) extra.push(rt);
    });
  });
  return { reg: r, extra };
}

function measure(route) {
  const files = pageFiles(route);
  let map = {}, t = '';
  files.forEach(f => { const r = methods(fs.readFileSync(f, 'utf8')); t += r.t; Object.keys(r.map).forEach(k => { map[k] = (map[k] || '') + r.map[k]; }); });
  const L = reach(map, ['onLoad']), S = reach(map, ['onShow']);
  const both = new Set([...L, ...S]);
  return { load: ownCalls(t, map, L), show: ownCalls(t, map, S), all: ownCalls(t, map, both), me: ownCalls(t, map, both, ME), live: ownCalls(t, map, both, LIVE), files: files.map(f => path.relative(ROOT, f)) };
}

function key(route) { return route.replace(/^pages\//, '').replace(/\/index$/, ''); }
function run() {
  const { reg, extra } = routes();
  const rows = [];
  reg.concat(extra).forEach(r => { const m = measure(r); rows.push(Object.assign({ route: r, k: key(r), reg: reg.indexOf(r) >= 0 }, m)); });
  return rows;
}

if (process.argv.includes('--md')) {
  run().forEach(r => console.log('| ' + r.route + (r.reg ? '' : '（未注册子页）') + ' | ' + r.load + ' | ' + r.show + ' | ' + r.all + ' | ' + r.me + ' | ' + r.live + ' |'));
  process.exit(0);
}
if (process.argv.includes('--budget')) {
  const o = {}; run().forEach(r => { o[r.k] = [r.load, r.show, r.all]; });
  console.log(JSON.stringify(o).replace(/\],"/g, '],\n  "'));
  process.exit(0);
}

let bad = 0, loose = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
console.log('\nd752 首屏请求数预算（静态：onLoad / onShow 调用链上的云函数调用点）\n');
const rows = run();
rows.forEach(r => {
  const b = BUDGET[r.k];
  if (!b) { ok(false, r.route + '：预算表里没有这一页（新页须先在文档写预算）当前 ' + r.all); return; }
  const over = r.load > b[0] || r.show > b[1] || r.all > b[2];
  ok(!over, r.route + '：onLoad ' + r.load + '/' + b[0] + '，onShow ' + r.show + '/' + b[1] + '，首屏合计 ' + r.all + '/' + b[2] + (over ? '  超预算' : ''));
  if (!over && (r.load < b[0] || r.show < b[1] || r.all < b[2])) { loose++; ok(false, r.route + '：预算比现值宽（问495 起预算须等于现值），应为 ' + [r.load, r.show, r.all].join('/')); }
});
Object.keys(BUDGET).forEach(k => { if (!rows.some(r => r.k === k)) ok(false, '预算表里有、页面里没有：' + k); });
ok(rows.length >= 40, '覆盖页面数 ' + rows.length + '（注册路由 + 未注册子页，应 ≥ 40）');
console.log('\n' + (bad ? '❌ ' + bad + ' 项红' : '✅ 全绿') + (loose ? '（' + loose + ' 页预算可收紧）' : '') + '\n');
process.exit(bad ? 1 : 0);
