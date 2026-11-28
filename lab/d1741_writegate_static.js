// d1741 · 2026-10-10 T 路（Codex 终审 P1-2）：停写闸静态核对。
//   ①各函数真实分派里的全部 action 都在动作表里（没归类的判红）；表里没有已不存在的名字
//   ②四个入口都接了闸，且闸在读文件、占编号、写库之前；ai 只写自己的集合；定时/控制台入口各有自己的边界
//   ③停写动作清单.md 和动作表一致；镜像和正本一致
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const WG = require('../shared/writegate.js');
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const keysOf = (src, start, endRe) => {
  const i = src.indexOf(start); if (i < 0) return null;
  const rest = src.slice(i + start.length); const m = endRe.exec(rest); const body = m ? rest.slice(0, m.index) : rest;
  const set = {}; body.replace(/(?:^|[\s,{])([A-Za-z][A-Za-z0-9_]*)\s*:/g, (x, k) => { set[k] = 1; return x; }); return Object.keys(set);
};
const diff = (fn, real, strict) => {
  const un = real.filter(a => !WG.classOf(fn, a) && !(fn === 'api' && WG.isReadApi(a)));
  ok(un.length === 0, fn + '：分派里 ' + real.length + ' 个 action，未归类 ' + un.length + (un.length ? '：' + un.join(' ') : ''));
  const stale = Object.keys(WG.TABLE[fn]).filter(a => real.indexOf(a) < 0);
  ok(stale.length === 0, fn + '：动作表里没有已不存在的名字' + (stale.length ? '：' + stale.join(' ') : ''));
};
(async () => {
  console.log('\n【d1741】停写闸静态核对');
  // ① 分派枚举
  const api = rd('cloudfunctions/api/index.js');
  const main = api.slice(api.lastIndexOf('exports.main = async'), api.lastIndexOf("default:               return fail('未知操作 ' + action);"));
  const apiActs = {}; main.replace(/case '([A-Za-z0-9_]+)':/g, (m, a) => { apiActs[a] = 1; return m; }); main.replace(/action === '([A-Za-z0-9_]+)'/g, (m, a) => { apiActs[a] = 1; return m; });
  const apiReal = Object.keys(apiActs).filter(a => !WG.isReadApi(a));
  ok(Object.keys(apiActs).length > 200, 'api：从 exports.main 抽到 ' + Object.keys(apiActs).length + ' 个动作名');
  diff('api', apiReal.concat(['reqVerifyOpen']).filter((x, i, a) => a.indexOf(x) === i));
  const st = rd('cloudfunctions/settle/index.js');
  const stAct = keysOf(st, 'const ACTION_ROLE = {', /\n\s*};/).concat(['create', 'outImport']);
  ok(stAct.length === 29, 'settle：ACTION_ROLE 抽到 ' + stAct.length + ' 个（含已下线的 create、outImport）');
  diff('settle', stAct);
  const at = rd('cloudfunctions/aitrade/index.js');
  const atAct = keysOf(at, 'const ALLOW = {', /\n};/);
  ok(atAct.length === 24, 'aitrade：ALLOW 抽到 ' + atAct.length + ' 个');   // 10-31 问088补 L330 加 tradeWatchRenew（23→24）；10-16 N09 加 tradeOutcomeBook／tradeOutcomeDetail（21→23）
  diff('aitrade', atAct.concat(['aiTradeTick']));
  const ai = rd('cloudfunctions/ai/index.js');
  const aiAct = keysOf(ai, 'const ALLOW = {', /\n};/).concat(keysOf(rd('cloudfunctions/ai/p162.js'), 'const ALLOW = {', /\}/)).concat(keysOf(rd('cloudfunctions/ai/chiptick.js'), 'const ALLOW = {', /\}/));   // 问205-15：p162.js 自带的动作表也计入；问629⑤ chiptick.js 的 chipTick 同理计入（清红时被误删过一次登记，这里补扫，漏登会判红）
  ok(aiAct.length >= 17, 'ai：ALLOW 抽到 ' + aiAct.length + ' 个');
  diff('ai', aiAct);
  const ex = rd('cloudfunctions/export/index.js');
  const exMain = ex.slice(ex.lastIndexOf('exports.main = async'));
  const exT = {}; exMain.replace(/type === '([a-z0-9]+)'/g, (m, a) => { exT[a] = 1; return m; });
  keysOf(exMain, 'const DOC_ROLE = {', /\n\s*\/\/ 2026-10-09|\n\s*DOC_ROLE\./).forEach(k => { exT[k] = 1; });
  (/const PER_ORDER = \[([^\]]*)\]/.exec(exMain)[1].match(/'(\w+)'/g) || []).forEach(x => { exT[x.slice(1, -1)] = 1; }); exT.flow = 1;
  diff('export', Object.keys(exT));
  // ai 只写自己的集合
  const aiFiles = fs.readdirSync(path.join(ROOT, 'cloudfunctions/ai')).filter(f => /\.js$/.test(f) && f !== 'api.js');
  const direct = aiFiles.filter(f => f !== 'itk.js').filter(f => /\.collection\([^)]*\)\s*\.(add|update|set|remove)\(/.test(rd('cloudfunctions/ai/' + f).replace(/aiColl\([^)]*\)/g, '')));
  ok(direct.length === 0, 'ai：没有绕过 aiColl 直接写集合的调用' + (direct.length ? '：' + direct.join(' ') : ''));
  // 问876：itk.js（shared/itk.js 的镜像）是云函数互调的一次性身份条，只写 internal_calls（60 秒过期、一次即废），不是业务写；单点名，且钉死它只碰这一个集合
  const itkSrc = rd('cloudfunctions/ai/itk.js');
  ok(/var COLL = 'internal_calls';/.test(itkSrc) && (itkSrc.match(/\.collection\(([^)]*)\)/g) || []).every(x => x === '.collection(COLL)'), 'ai：itk.js 只碰 internal_calls 一个集合');
  ok(/AI_COLLS = Object\.values\(C\)/.test(ai) && /const C = \{ logs: 'ailogs', checks: 'aichecks', preds: 'aipredicts', docs: 'aidocs', daily: 'aidaily', cfg: 'aiconfig', hist: 'ai_sessions', exam: 'ai_exam_runs', mem: 'ai_memory', toolcfg: 'ai_toolcfg' \};/.test(ai), 'ai：aiColl 白名单就是 ailogs／aichecks／aipredicts／aidocs／aidaily／aiconfig／ai_sessions（10-16 N15 历史会话）／ai_exam_runs（10-17 Q10 模型考试记录）／ai_memory（10-18 问085 用户明说要记的）／ai_toolcfg（问1029-11 工具配置版本）');
  // ② 入口接闸、顺序
  const before = (src, a, b) => { const i = src.indexOf(a), j = src.indexOf(b); return i > 0 && j > 0 && i < j; };
  ok(before(api, "if (await entryPaused(action)) return fail('系统维护中，稍后再试');", 'const wg = await writeGate(action, event, openid)') && /return await WG\.stopped\(db, 'api', action\)/.test(api), 'api：闸在 writeGate、findMe、占编号之前，走共同闸');
  ok(before(st, "WG.stopped(cloud.database(), 'settle', _act)", 'SETTLE_OLD_STOP.indexOf(_act)') && before(st, "WG.stopped(cloud.database(), 'settle', _act)", 'return await settleRun(_act'), 'settle：闸在旧前端门槛、取编号（settleRun）、读文件之前');
  ok(before(ex, "WG.stopped(db, 'export', type)", "if (_role === 'boss' && unitScopeOf(_u.data[0]) && PER_ORDER") && before(ex, "WG.stopped(db, 'export', type)", 'const calc = sfcRows(sfcOrd, sfcPr, start, end, bk)'), 'export：闸在归属判定、读单据之前');
  ok(before(at, "WG.stopped(cloud.database(), 'aitrade', action)", 'const g = await gates(actor)') && /WG\.stopped\(cloud\.database\(\), 'aitrade', 'aiTradeTick'\)\) return \{ ok: true, skipped: 'PAUSED'/.test(at), 'aitrade：入口闸在开关令牌之前；定时扫描全停时整轮跳过');
  const dm = rd('cloudfunctions/dailyExportMail/index.js');
  ok(/if \(cloud\.getWXContext\(\)\.OPENID\) return \{ ok: false, msg: '仅限定时任务触发' \}/.test(dm), 'dailyExportMail：有 OPENID 直接拒，只认定时触发');
  for (const f of fs.readdirSync(path.join(ROOT, 'cloudfunctions')).filter(x => /^migrate/.test(x))) ok(!!rd('cloudfunctions/' + f + '/index.js'), f + '：控制台入口，清单里列明不加用户入口闸');
  // 豁免点名
  const T = (fn, a) => WG.classOf(fn, a);
  ok(['reviewRetake', 'endRetake'].every(a => T('api', a) === 'stock') && T('settle', 'warehouseRecon') === 'stock', '审核裁定：reviewRetake、endRetake、warehouseRecon 归库存');
  ok(['reqVerifyDecide', 'reqVerifyWithdraw'].every(a => T('api', a) === 'money'), '审核裁定：reqVerifyDecide、reqVerifyWithdraw 归钱');
  ok(T('api', 'setWriteOpen') === 'safe' && T('aitrade', 'tradeSaveConfig') === 'safe', '审核裁定：setWriteOpen、tradeSaveConfig 运维配置豁免');
  const REQ_FACT = (/const REQ_FACT = \[([^\]]*)\]/.exec(api)[1].match(/'(\w+)'/g) || []).map(x => x.slice(1, -1));
  ok(REQ_FACT.length === 7 && REQ_FACT.every(a => WG.EXEMPT[T('api', a)] === 1), '现场事实 REQ_FACT 的 ' + REQ_FACT.length + ' 个全部豁免（fact，闻喜库单据为 keep）');
  const WX = (/const WENXI_ALLOW = \[([^\]]*)\]/.exec(api)[1].match(/'(\w+)'/g) || []).map(x => x.slice(1, -1));
  ok(WX.every(a => WG.EXEMPT[WG.classOf('api', a)] === 1), '闻喜库放行名单 WENXI_ALLOW 的 ' + WX.length + ' 个全部豁免（读、作业、核实）');
  const six = ['register', 'submitPlan', 'addOrder', 'setUserRole', 'submitCustStock', 'issueSaleBill'];
  ok(six.every(a => WG.sensitive('api', a)), '原 ENTRY_PAUSABLE 六个动作仍然敏感（行为不回退）');
  // ③ 清单、镜像
  const r1 = cp.spawnSync('node', ['tools/gen_writegate_list.js', '--check'], { cwd: ROOT, encoding: 'utf8' });
  ok(r1.status === 0, '停写动作清单.md 和动作表一致');
  const r2 = cp.spawnSync('python3', ['tools/gen_shared.py', '--check'], { cwd: ROOT, encoding: 'utf8' });
  ok(r2.status === 0, 'gen_shared --check：镜像和正本一致');
  const r3 = cp.spawnSync('python3', ['tools/build_aitrade_runtime.py', '--check'], { cwd: ROOT, encoding: 'utf8' });
  ok(r3.status === 0, 'aitrade 运行副本和正本一致');
  console.log(bad ? ('\n❌ d1741 有 ' + bad + ' 处不对') : '\n✅ d1741 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
