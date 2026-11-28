// d1420 · P044 六岗入口三处（Pc2路，10-10）：①范围副标题随服务端 scopeLabel（不写死）②库管胶囊不分类型全计 ③业务经理宫格名照图「山晋智能体建议」
const fs = require('fs'), path = require('path');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const MP = path.join(__dirname, '..', 'miniprogram');
const reg = (rel, exp) => { const p = require.resolve(path.join(MP, rel)); require.cache[p] = { id: p, filename: p, loaded: true, exports: exp }; };
let storedRole = '';
global.wx = { getDeviceInfo: () => ({ benchmarkLevel: 50 }), getStorageSync: k => (k === 'user_role' ? storedRole : '') };
(async () => {
  console.log('【d1420】');
  let cfg, lst, asks = [];
  reg('utils/aiTrade.js', { read: (a, d) => { if (a === 'tradeConfig') return Promise.resolve(cfg); asks.push(d); return Promise.resolve(lst); } });
  reg('utils/role.js', { getRole: () => storedRole });
  let def = null; global.Component = d => { def = d; };
  require(path.join(MP, 'components/ai-entry/index.js'));
  const run = async (forRole, scope, list) => {
    storedRole = forRole; cfg = { ok: true, data: { role: forRole, scopeLabel: scope } }; lst = list; asks = [];
    const o = Object.assign({}, def.methods, { data: JSON.parse(JSON.stringify(def.data)), properties: { for: forRole }, setData(x) { Object.assign(this.data, x); } });
    await o.refresh(); return o.data;
  };
  let d = await run('boss', '山西分公司', { ok: true, data: { counts: { mine: 2 } } });
  ok(d.scope === '山西分公司', '①单位领导：副标题＝服务端给的本单位名');
  d = await run('boss', '公司范围', { ok: true, data: { counts: { mine: 2 } } });
  ok(d.scope === '公司范围', '①公司领导：公司范围（服务端值）');
  d = await run('keeper', '某某范围', { ok: false, code: 'LIST_READ_FAILED' });
  ok(d.show && d.scope === '某某范围' && d.cap === '', '①列表读不到：仍用服务端给的范围，不回落写死串');
  d = await run('keeper', '', { ok: true, data: { counts: { mine: 1 } } });
  ok(d.scope === '', '①服务端没给范围：不出副标题，不自拟');
  d = await run('keeper', '公司范围', { ok: true, data: { counts: { mine: 6 } } });
  ok(!('type' in asks[0]) && d.cap.indexOf('6 ') === 0, '②库管胶囊不带类型，数服务端下发的全部待办');
  const mj = fs.readFileSync(path.join(MP, 'pages/mine/index.js'), 'utf8');
  ok(/aiName: '山晋智能体建议'/.test(mj) && mj.indexOf("'AI建议'") < 0, '③我的页宫格名：各岗一律「山晋智能体建议」');
  console.log(bad ? '\n有 ' + bad + ' 项不过' : '\n全部通过'); process.exit(bad ? 1 : 0);
})();
