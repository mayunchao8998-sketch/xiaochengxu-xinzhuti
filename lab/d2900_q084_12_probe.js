// 问499 用户令改看板，审核 11-03 准重钉：pages/stock 钉点 82fe878a → b8412abe3（看板丙甲），只换基线，判据不变
// 2026-10-29 问108-P4 补齐（问155-02）：pages/stock 基线 eec91ba4 → b62b05dd（本月利润半屏 kx* 样式／wxml 半屏块／js 数格，看板首屏 wxml 与 a051a14e 零差异、wxtask／role.js 零差异，见 d3842／d3855），只换基线，判定条件不变。
// 2026-10-28 问108-P 重放到 a051a14e 之上：pages/stock 基线换成 b62b05dd（stock/index.js 仅 openKpi 本月利润段接 qMoneyHint 并行等齐，wxml／wxss／json 零差异，依据审核裁定），只换基线，判定条件不变。
// d2900 · 问084-⑫ 请求耗时探针
//   前端：开发版／体验版调几次，汇总行格式正确（次数、均值、最长、KB）；正式版／取不到版本号时零输出且不记；探针不改调用的返回值和报错
//   云函数：api 每次处理在日志里带「耗时 动作名 毫秒」，只写动作名和毫秒
//   闻喜库页面零改动；d869 另跑
//   反证：D2900_MUT=off 把前端判定改成恒开（正式版也出）；=noapi 撤掉 api.js 的接线；=nocloud 撤掉云函数耗时日志——对应断言必须红
// 用法：UNITSTOCK_LEGACY_NEW=1 node lab/d2900_q084_12_probe.js
const fs = require('fs'), path = require('path'), Module = require('module');
const ROOT = path.join(__dirname, '..');
const MUT = process.env.D2900_MUT || '';
let bad = 0;
const ok = (id, c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
function loadMod(rel, patch) {
  const file = path.join(ROOT, rel);
  let src = fs.readFileSync(file, 'utf8');
  (patch || []).forEach(p => { if (src.indexOf(p[0]) < 0) { console.log('反证锚点没找到：' + p[0]); process.exit(3); } src = src.split(p[0]).join(p[1]); });
  const m = new Module(file, null); m.filename = file; m.paths = Module._nodeModulePaths(path.dirname(file));
  m._compile(src, file); return m.exports;
}
function capture(fn) { const out = []; const o = console.log; console.log = (...a) => out.push(a.join(' ')); return Promise.resolve().then(fn).then(() => { console.log = o; return out; }, e => { console.log = o; throw e; }); }

const probeSrc = MUT === 'off' ? [["on = v === 'develop' || v === 'trial';", 'on = true;']] : [];
const apiPatch = MUT === 'noapi' ? [['const pt = PROBE.start(action);', 'const pt = null;']] : [];
function freshApi(env, delayMs, body, fail) {
  Object.keys(require.cache).forEach(k => { if (/miniprogram[\\/]utils/.test(k)) delete require.cache[k]; });
  global.getApp = () => ({ globalData: {} }); global.getCurrentPages = () => [];
  global.wx = {
    getAccountInfoSync: env === 'throw' ? () => { throw new Error('x'); } : () => ({ miniProgram: { envVersion: env } }),
    cloud: { callFunction: o => new Promise((res, rej) => setTimeout(() => fail ? rej(new Error('timeout')) : res({ result: { ok: true, data: body(o.data.action) } }), delayMs(o.data.action))) },
    reLaunch() {}, showModal() {}, getStorageSync() { return ''; }, setStorageSync() {}
  };
  const probe = loadMod('miniprogram/utils/probe.js', probeSrc);
  const origReq = Module.prototype.require;
  Module.prototype.require = function (id) { if (id === './probe.js') return probe; return origReq.apply(this, arguments); };
  let api; try { api = loadMod('miniprogram/utils/api.js', apiPatch); } finally { Module.prototype.require = origReq; }
  return { api, probe };
}
const ACT = { qBoot: 30, qOrders: 12, qPrices: 5 };
const bodyOf = a => a === 'qBoot' ? { rows: 'x'.repeat(2048) } : (a === 'qOrders' ? { rows: '汉'.repeat(100) } : 1);

const main = async () => {
  // ---------- 前端 ----------
  for (const env of ['develop', 'trial']) {
    const { api, probe } = freshApi(env, a => ACT[a], bodyOf);
    const out = await capture(async () => {
      await api.call('qBoot', {}); await api.call('qOrders', {}); await api.call('qOrders', { x: 1 }); await api.call('qPrices', {});
      probe.flush();
    });
    const lines = out.filter(l => l.indexOf('[请求耗时]') === 0);
    ok('F1-' + env, lines.length === 1, env + '：打出一行汇总（实得 ' + lines.length + ' 行）');
    const l = lines[0] || '';
    const re = /^\[请求耗时\] 共\d+次 链路\d+ms；(\w+ \d+次 均\d+ms 最长\d+ms 最大[\d.]+KB)(；\w+ \d+次 均\d+ms 最长\d+ms 最大[\d.]+KB)*$/;
    ok('F2-' + env, re.test(l), env + '：格式 共N次 链路Xms；动作 次数 均值 最长 KB，分号隔开：' + l);
    const mq = /qBoot 1次 均(\d+)ms 最长(\d+)ms 最大([\d.]+)KB/.exec(l), mo = /qOrders 2次 均(\d+)ms 最长(\d+)ms 最大([\d.]+)KB/.exec(l);
    ok('F3-' + env, !!mq && +mq[2] >= 28 && +mq[3] >= 2.0 && +mq[3] < 2.3, env + '：qBoot 往返毫秒≥28、返回体约 2KB（' + (mq ? mq[2] + 'ms ' + mq[3] + 'KB' : '没找到') + '）');
    ok('F4-' + env, !!mo && +mo[2] >= 10 && +mo[3] >= 0.3 && +mo[3] < 0.5, env + '：qOrders 两次，汉字按 3 字节计（约 0.3KB，' + (mo ? mo[3] + 'KB' : '没找到') + '）');
    ok('F5-' + env, out.length === 1, env + '：除这一行外无别的输出（共 ' + out.length + ' 行）');
    probe.reset();
  }
  for (const env of ['release', undefined, 'throw']) {
    const { api, probe } = freshApi(env, a => ACT[a], bodyOf);
    const out = await capture(async () => { await api.call('qBoot', {}); await api.call('qOrders', {}); probe.flush(); });
    ok('Z-' + String(env), out.length === 0 && probe.line() === '', '版本 ' + String(env) + '：零输出、内存里也没攒（输出 ' + out.length + ' 行）');
    probe.reset();
  }
  // 不改行为：返回值一致、失败照旧报同样的错（每份先建后用——wx 是全局桩，不能两份同时建）
  {
    const a = freshApi('develop', () => 1, bodyOf); const ra = await a.api.call('qBoot', {}); a.probe.reset();
    const b = freshApi('release', () => 1, bodyOf); const rb = await b.api.call('qBoot', {});
    ok('B1', JSON.stringify(ra) === JSON.stringify(rb) && ra.rows.length === 2048, '开着与关着返回值逐字相同');
    const o = console.error; console.error = () => {};
    let e1, e2;
    const f1 = freshApi('develop', () => 1, bodyOf, true); try { await f1.api.call('qBoot', {}); } catch (e) { e1 = e; }
    const out = await capture(async () => { f1.probe.flush(); }); f1.probe.reset();
    const f2 = freshApi('release', () => 1, bodyOf, true); try { await f2.api.call('qBoot', {}); } catch (e) { e2 = e; }
    console.error = o;
    ok('B2', !!e1 && !!e2 && e1.message === e2.message, '请求失败：开着与关着报同样的错（' + (e1 && e1.message) + '）');
    ok('B3', out.length === 1 && /qBoot 2次 .* 失败2$/.test(out[0]), '失败的读请求按 L321 自动重发一次，两次都计时并标「失败2」：' + out.join('|'));
  }
  // ---------- 云函数 ----------
  const cf = rd('cloudfunctions/api/index.js');
  const cfp = MUT === 'nocloud' ? cf.split("console.log('[api] 耗时', action,").join("void (action,") : cf;
  ok('C1', /console\.log\('\[api\] 耗时', action, \(Date\.now\(\) - __t0\) \+ 'ms'\)/.test(cfp) && /\^\[A-Za-z0-9_\]\{1,40\}\$/.test(cfp), '云函数 finally 里带本次处理耗时，只写动作名（字母数字下划线 ≤40）和毫秒');
  process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
  const { load, as } = require('./load');
  const mod = load('cloudfunctions/api/index.js', MUT === 'nocloud' ? { replace: [{ from: "console.log('[api] 耗时', action,", to: 'void (action,' }] } : {});
  as('');
  const out = await capture(async () => { await mod.main({ action: 'qPublicStock' }); await mod.main({ action: "bad action'; drop" }); });
  const hit = out.filter(l => /^\[api\] 耗时 /.test(l));
  ok('C2', hit.length === 1 && /^\[api\] 耗时 qPublicStock \d+ms$/.test(hit[0]), '真跑 main：合法动作带一行「耗时 动作 N ms」，非法动作名不写（' + hit.join('|') + '）');
  // ---------- 冻结区 ----------
  // 2026-10-25 审核裁定，只换基线（判定条件不变）：pages/stock 的比对起点 0fd0a040 → ba324e88。依据：0fd0a040 以来 pages/stock 的改动都是已定的——问099 d792d88d、问093-6 6db513b0／efe113a1、问108-41 983ee781、问108-13/14/15 8651d34b（Fable 按用户 10-24 令裁 C）、问108-16/18 ba324e88（用户「通过，按编号开工」）；
  //   闻喜库、millstock、role.js 仍对 0fd0a040 零差异（换基线前已用 git diff 证实）。ba324e88 至 HEAD 的 pages/stock 零差异。
  // 2026-10-28 问150 补改钉（判定条件不变）：pages/stock 起点 dcc34c0a → f73ae50d；其间只有问146 8ce6d5f4（授权改看板）与问108-P f73ae50d（用户看过预览开工）两个已定提交
  const gitdiff = require('child_process').execFileSync('git', ['-c', 'core.quotepath=false', 'diff', '--name-only', '0fd0a040'], { cwd: ROOT }).toString().split('\n').filter(Boolean).filter(f => !/^miniprogram\/pages\/stock\//.test(f))
// 2026-10-31 问329（用户通过）：看板 stock 钉点 f5576201 → 15562093，差异只有三本账筛选条 .bookbar／.bkpill 改灰轨道分段；首屏结构、闻喜库、ROLE_TABS 零差异，只换基线，判据不变
    // 2026-10-31 补7（集采胶囊并入 noMoney）：钉点 ea4a5693 → 82fe878a；只换基线，判据不变
    // 问583：重钉，pages/stock 钉点 b8412abe3 → 694f45689，因问548/549/550/564 用户点名改看板 stock 页（提交 0a989821d adaeb4d29 56035a3ff 694f45689），判据不变（零差异）
    .concat(require('child_process').execFileSync('git', ['-c', 'core.quotepath=false', 'diff', '--name-only', require('./_stock_pin.js').BASE, '--', 'miniprogram/pages/stock'], { cwd: ROOT }).toString().split('\n').filter(Boolean))
    .concat(require('child_process').execFileSync('git', ['ls-files', '--others', '--exclude-standard'], { cwd: ROOT }).toString().split('\n').filter(Boolean));
  // 2026-11-15 问1081-43：pages/wxtask 只容许问1017 两笔（b1a54d8ea、9361c6ecf）的那几行「出货单位」，见 lab/_wx1017.js；其余照旧零差异
  const wx1017 = require('./_wx1017.js').only1017('0fd0a040');
  const froz = gitdiff.filter(f => /^miniprogram\/pages\/(wxtask|millstock|stock)\//.test(f) || f === 'miniprogram/utils/role.js').filter(f => !(wx1017 && /^miniprogram\/pages\/wxtask\//.test(f)));
  ok('G1', froz.length === 0, '闻喜库、看板、ROLE_TABS 对集成线零改动' + (froz.length ? '：' + froz.join(' ') : ''));
};
main().then(() => { console.log(bad ? '❌ 有 ' + bad + ' 条没过' : '✅ d2900 全部通过'); process.exit(bad ? 1 : 0); }).catch(e => { console.log('演练出错', e && e.stack || e); process.exit(2); });
