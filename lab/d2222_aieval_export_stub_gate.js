// d2222 · 2026-10-16 AI 第三轮 P8：评测桩的 export 不再「永远成功」，岗位门走真 export 云函数
//   销售（sales）导提货申请单（DOC_ROLE 只放库管／领导／运维）→ 桩回「该单据由库管导出」；库管导同一张 → 放行（桩回文件卡）
//   反证 D2222_REVERT=1：桩改回永远成功 → 销售那条红
//   问074：真 export 加载失败（缺依赖）时桩必须回 ok:false「真 export 没加载成功」，不许当成功放行；子进程里令 export 加载抛错来验。
//   反证 D2222_REVERT=2：把这道失败闸摘掉 → 加载失败那条红
const fs = require('fs'), path = require('path'), Module = require('module');
if (process.env.D2222_LOADFAIL === '1') {   // 子进程：让真 export 加载必抛错（lab/load.js 自己读源码再编译，故在读文件处截）
  const rf = fs.readFileSync;
  fs.readFileSync = function (f, ...a) {
    const t = rf.call(fs, f, ...a);
    return typeof f === 'string' && /cloudfunctions\/export\/index\.js$/.test(f) && typeof t === 'string' ? "throw new Error(\"Cannot find module 'wx-server-sdk'（演练模拟）\");\n" + t : t;
  };
}
if (process.env.D2222_REVERT === '2') {
  const js1 = Module._extensions['.js'];
  Module._extensions['.js'] = function (mod, filename) {
    if (!/aieval\/harness\.js$/.test(filename)) return js1(mod, filename);
    let u = fs.readFileSync(filename, 'utf8'); const f = "if (loadErr) return";
    if (u.indexOf(f) < 0) { console.log('撤修锚点没找到'); process.exit(3); }
    mod._compile(u.split(f).join("if (false) return"), filename);
  };
}
if (process.env.D2222_REVERT === '1') {
  const js = Module._extensions['.js'];
  Module._extensions['.js'] = function (mod, filename) {
    if (!/aieval\/harness\.js$/.test(filename)) return js(mod, filename);
    let u = fs.readFileSync(filename, 'utf8'); const f = "if (gm && GATE_DENY.test(gm)) return";
    if (u.indexOf(f) < 0) { console.log('撤修锚点没找到'); process.exit(3); }
    mod._compile(u.split(f).join("if (false) return"), filename);
  };
}
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const H = require('./aieval/harness');
const { S, as } = H;
const stub = require('./load').stub;
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
(async () => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [{ _id: 's', _openid: 'o-s', name: '业务甲', role: 'sales', status: 'active', phoneVerified: true },
    { _id: 'k', _openid: 'o-k', name: '库管甲', role: 'keeper', status: 'active', phoneVerified: true }];
  const T = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
  const call = async who => { as(who); return (await stub.callFunction({ name: 'export', data: { type: 'pickup', from: T, to: T } })).result; };
  const rs = await call('o-s'); console.log('  销售：' + JSON.stringify(rs));
  ok(rs && rs.ok === false && /该单据由库管导出/.test(rs.msg || ''), '销售导提货申请单：桩回「该单据由库管导出」（真 export 的闸）');
  const rk = await call('o-k'); console.log('  库管：' + JSON.stringify(rk));
  ok(rk && rk.ok === true, '库管导同一张：桩放行');
  if (process.env.D2222_LOADFAIL !== '1') {   // 问074：加载失败项（子进程跑自己，令真 export 加载抛错）
    const r = require('child_process').spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D2222_LOADFAIL: '1' }), encoding: 'utf8', timeout: 120000 });
    const o = (r.stdout || '') + (r.stderr || '');
    ok(/LOADFAIL_RESULT .*"ok":false.*真 export 没加载成功/.test(o), '真 export 加载失败：桩回 ok:false「评测桩：真 export 没加载成功 …」，不当成功放行');
  } else { const rs0 = await call('o-s'); console.log('LOADFAIL_RESULT ' + JSON.stringify(rs0)); const rk0 = await call('o-k'); console.log('LOADFAIL_RESULT ' + JSON.stringify(rk0)); process.exit(0); }
  console.log(bad ? 'd2222 ❌ ' + bad + ' 项不过' : 'd2222 ✅ 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
