// d3795 · 问139：盘螺不设件数（用户 10-25「盘螺出库以库房实出为准，盘螺不设件数」）＋出多于入超 1% 结存归 0、磅差单列进对账差异
// 口径：盘螺（speckey.isCoil）结存行 pcs／inP／outP 一律 null；±1% 误差口径（问091-4）不变；出库吨超过入库吨 1% 以上，结存不显示负数、归 0，
//       超出的吨记 poundDiff，库存每日自检记录的 pound 列出「盘螺磅差」（规格、吨、涉及出库单号）；入多于出超 1% 照旧在库；螺纹等非盘螺原样。
// 问973（11-12）：容差 1%→1‰，头注释的 1% 是问936 旧值，边界断言已按 1‰ 重算（旧 0.354／0.355）。
// 反证：去掉「出多于入归 0」→ 结存为负、coilExcess 不被消费；去掉盘螺回 null → 盘螺有件数。
const fs = require('fs');
const path = require('path');
const vm = require('vm');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const ROOT = path.join(__dirname, '..');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

const SK = require('../shared/speckey.js');
const SA = require('../cloudfunctions/api/stockagg.js');
const CS = require('../cloudfunctions/api/custstock.js');
const C10 = '盘螺Φ10', C6 = '盘螺Φ6', RB = 'Φ16×12000';

console.log('① speckey 单点');
ok(SK.coilNet(C10, 35.44, 35.80) === 0 && SK.coilExcess(C10, 35.44, 35.80) === 0.36, 'Φ10 入 35.44 出 35.80：结存 0、磅差 0.360');
ok(SK.coilNet(C10, 35.44, 35.45) === 0 && SK.coilExcess(C10, 35.44, 35.45) === 0, '出多 0.01（0.03% 以内）：结存 0、没有磅差');
ok(SK.coilNet(C10, 35.44, 35.44 + 0.035) === 0 && SK.coilExcess(C10, 35.44, 35.44 + 0.035) === 0 && SK.coilExcess(C10, 35.44, 35.44 + 0.036) === 0.036, '边界（问973 旧：1%＝0.3544，0.354／0.355）：1‰＝0.03544，0.035 内不计磅差，0.036 起计');
ok(SK.coilNet(C10, 35.44, 35.00) === 0.44 && SK.coilExcess(C10, 35.44, 35.00) === 0, '入多于出超 1‰：0.440 照旧算在库，没有磅差');
ok(SK.coilNet(RB, 10, 12) === -2 && SK.coilExcess(RB, 10, 12) === 0, '螺纹出多于入：原样负数，不计磅差（只对盘螺）');
ok(SK.coilPieces(C10, 35.44, 20, 18, 5) === null && SK.coilPieces(C6, 35.36, 3.93, 18, 0) === null, '盘螺 coilPieces 一律 null');
ok(SK.coilPieces(RB, 35.44, 20, 14, 8) === 6, '螺纹件数仍是 入−出');

console.log('② stockagg 结存行');
const row = (id, a, b, c, d) => SA.withLeft({ _id: id, inW: a, outW: b, inP: c, outP: d });
const r10 = row(C10, 35.44, 35.80, 18, 10), r6 = row(C6, 35.36, 3.93, 18, 0), rr = row(RB, 35.44, 20, 14, 8);
ok(r10.left === 0 && r10.pcs === null && r10.inP === null && r10.outP === null && r10.outW === 35.44 && r10.rawOutW === 35.80 && r10.poundDiff === 0.36, 'Φ10 行：left 0、pcs／inP／outP 为 null、outW 自洽 35.440、rawOutW 35.800、poundDiff 0.360');
ok(r6.left === 31.43 && r6.pcs === null && r6.poundDiff === 0, 'Φ6 行：31.430 吨、无件数、无磅差');
ok(rr.left === 15.44 && rr.pcs === 6 && rr.inP === 14 && rr.outP === 8 && rr.poundDiff === undefined, '螺纹行原样：15.440 吨 6 件');
const gv = SA.guestView([r6, rr], { [SA.key(C6)]: { w: 1, p: 5 }, [SA.key(RB)]: { w: 1, p: 1 } });
const g6 = gv.specs.find(s => s.spec === C6), grb = gv.specs.find(s => s.spec === RB);
ok(g6 && g6.pieces === null && Math.abs(g6.left - 30.43) < 1e-9 && grb && grb.pieces === 5, '客户现货：盘螺 pieces null（占用件数不参与），螺纹照扣');

console.log('③ 寄存货 custstock');
ok(CS.cleanRows([{ spec: C10, weight: 5, pieces: 3 }, { spec: RB, weight: 5, pieces: 3 }]).map(r => r.pieces).join() === '0,3', '清洗行：盘螺件数记 0，螺纹保留');
const bal = CS.availOf([{ spec: C10, direction: 'in', weight: 10, pieces: 4 }, { spec: RB, direction: 'in', weight: 10, pieces: 4 }], [], [], null);
ok(bal[C10] && bal[C10].pieces === null && bal[C10].availPieces === null && bal[C10].avail === 10 && bal[RB].pieces === 4, '可用：盘螺件数字段 null，吨照算；螺纹 4 件');
ok(CS.hasEnough({ [C10]: { weight: 10, pieces: 0 } }, [{ spec: C10, weight: 5, pieces: 9 }]) === true && CS.hasEnough({ [RB]: { weight: 10, pieces: 0 } }, [{ spec: RB, weight: 5, pieces: 9 }]) === false, 'hasEnough：盘螺不比件数，螺纹照比');

console.log('④ 每日自检：磅差单列、期末不被改写的出库吨带偏');
const api = load('cloudfunctions/api/index.js');
const H = 3600e3, NOW = Date.parse('2026-10-26T03:10:00+08:00');
const D = '2026-10-25';
const ord = (code, mode, date, spec, w, p) => ({ _id: code, code, mode, date, voided: false, items: [{ spec, weight: w, pieces: p }], totalWeight: w, createTime: new Date(NOW - 30 * H) });
Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
S.__throwOn = null; S.__throwNth = null; S.__missing = [];
S.users = [{ _id: 'FAKE_USER_admin', _openid: 'FAKE_admin', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部', company: '山西建投物资贸易有限公司' }];
S.orders = [ord('FAKE-RK-A', 'in', '2026-10-20', C10, 35.44, 18), ord('FAKE-CK-A', 'out', D, C10, 15.83, 8), ord('FAKE-CK-B', 'out', D, C10, 19.97, 10)];
S.inv_selfcheck = [];
(async () => {
  as(''); await api.main({ Type: 'Timer', now: NOW });
  const rec = (S.inv_selfcheck || []).find(x => x._id === D);
  ok(rec && rec.pools && rec.pools.self.diff === 0 && rec.status === 'ok', '自检：期末按原始出库吨算，期初＋入－出＝期末，差异 0（磅差不冒充账差）：' + JSON.stringify(rec && rec.pools && rec.pools.self));
  const pd = rec && rec.pound && rec.pound[0];
  // 问1166 旧：pd.kindText === '盘螺磅差'（kindText 改「盘螺出超入」，全站不再出现「磅差」；内部 kind 仍为 coilPound）
  ok(rec && rec.pound.length === 1 && pd.kindText === '盘螺出超入' && !/磅差|待核|‰/.test(pd.kindText) && pd.spec === C10 && pd.weight === 0.36, '问1166 自检记录 pound 有一条「盘螺出超入」Φ10 0.360 吨，kindText 不含磅差／待核／‰：' + JSON.stringify(rec && rec.pound));
  ok(pd && pd.codes.join() === 'FAKE-CK-A,FAKE-CK-B' || (pd && pd.codes.slice().sort().join() === 'FAKE-CK-A,FAKE-CK-B'), '磅差带涉及出库单号：' + JSON.stringify(pd && pd.codes));
  as('FAKE_admin');
  const q = await api.main({ action: 'qInvCheck', day: D });
  ok(q && q.ok && q.data && Array.isArray(q.data.pound) && q.data.pound.length === 1, '对账差异页 qInvCheck 回 pound（对账看得到）');

  console.log('⑤ 反证');
  const src = fs.readFileSync(path.join(ROOT, 'shared/speckey.js'), 'utf8');
  const mk = (s) => { const m = { exports: {} }; vm.runInNewContext(s, { module: m, exports: m.exports }); return m.exports; };
  const noClamp = mk(src.replace("if (isCoil(spec) && net < 0) return 0;", ''));
  ok(noClamp.coilNet(C10, 35.44, 35.80) === -0.36, '反证：去掉「出多于入归 0」→ 结存回到 −0.360（本文件 ①② 的断言会红）');
  ok(SK.coilNet(C10, 35.44, 35.80) !== noClamp.coilNet(C10, 35.44, 35.80), '反证：正式码与去掉后的结果不同');
  const withPcs = mk(src.replace("if (isCoil(spec)) return null;", ''));
  ok(withPcs.coilPieces(C6, 35.36, 3.93, 18, 0) === 18, '反证：去掉「盘螺回 null」→ 盘螺又有件数（18）');
  const sa2 = fs.readFileSync(path.join(ROOT, 'cloudfunctions/api/stockagg.js'), 'utf8');
  ok(sa2.indexOf("r.poundDiff = coilExcess(") > 0 && fs.readFileSync(path.join(ROOT, 'cloudfunctions/api/invcheck.js'), 'utf8').indexOf('coilPoundDiffs') > 0, '磅差只在 speckey／stockagg 一处算，自检只消费');

  console.log('⑥ 服务端兜底（问139 复核）：前端不是唯一防线');
  // 6a 导入页 pcsOn 只看未入账重复的行
  const imp = fs.readFileSync(path.join(ROOT, 'miniprogram/pages/import/index.js'), 'utf8');
  ok(/pcsOn: p\.rows\.some\(r => !r\.dupCode && !isCoil\(r\.spec\)\)/.test(imp), '导入页 pcsOn 只看 !dupCode 的非盘螺行（与统计件数同口径）');
  ok(!/pcsOn: p\.rows\.some\(r => !isCoil\(r\.spec\)\)/.test(imp), '反证：旧写法（含重复行）已不存在');
  // 6b proposeUnitFix／Opening：盘螺 after.pieces 服务端归 0（用 d660 同款内存库桩）
  const d660 = fs.readFileSync(path.join(__dirname, 'd660-unitstock.js'), 'utf8').split('\n');
  const harness = d660.slice(0, 38).join('\n') + '\n' + d660[40] + '\nreturn { setup, call, people, load };';
  const H0 = new Function('require', '__dirname', 'process', harness)(require, __dirname, process);
  const US = fs.readFileSync(path.join(ROOT, 'cloudfunctions/api/unitstock.js'), 'utf8');
  async function openCoil(srcText) {
    const mod = srcText ? H0.load(srcText) : require('../cloudfunctions/api/unitstock.js');
    const { svc, db } = H0.setup(mod);
    const a = await H0.call(svc, 'proposeUnitOpening', 'keeper', { reqId: 'fixture-oc', unit: '贸易分公司', spec: C10, after: { pieces: 7, weight: 3 }, reason: '人工期初' });
    const b = await H0.call(svc, 'proposeUnitOpening', 'keeper', { reqId: 'fixture-or', unit: '贸易分公司', spec: RB, after: { pieces: 7, weight: 3 }, reason: '人工期初' });
    const all = Object.values(db.dump());
    const fa = all.find(x => x._id === 'usf_' + (a.fixId || '').slice(4)) || all.find(x => x.spec === C10 && x.type === 'opening');
    const fb = all.find(x => x.spec === RB && x.type === 'opening');
    let replay = null;
    try { replay = await H0.call(svc, 'proposeUnitOpening', 'keeper', { reqId: 'fixture-oc', unit: '贸易分公司', spec: C10, after: { pieces: 7, weight: 3 }, reason: '人工期初' }); } catch (e) { replay = { err: String(e && e.message || e) }; }
    return { fa, fb, replay };
  }
  try {
    const r = await openCoil(null);
    ok(r.fa && r.fa.after.pieces === 0 && r.fa.after.weight === 3, '盘螺传 7 件：落库 after.pieces 为 0、吨照收 3');
    ok(r.fb && r.fb.after.pieces === 7, '螺纹传 7 件：原样 7');
    ok(r.replay && r.replay.err === undefined, '同请求编号重放：盘螺不因归零而误报「已用于别的内容」');
    const noClamp = US.replace("if(type!=='revoke'&&isCoil(spec))after.pieces=0;", '');
    ok(noClamp !== US, '反证锚点：归零语句在源码里');
    const r2 = await openCoil(noClamp);
    ok(r2.fa && r2.fa.after.pieces === 7, '反证：去掉归零 → 盘螺 after.pieces 回到 7（上面断言会红）');
  } catch (e) { ok(false, '⑥b 异常：' + (e && e.stack || e)); }
  // 6c 订单 totalPieces 求和：盘螺行不计（totalsOf／计划生成两处／折实发重算）
  const idx = fs.readFileSync(path.join(ROOT, 'cloudfunctions/api/index.js'), 'utf8');
  const sumRe = /totalPieces[^\n]*reduce\([^\n]*isCoilSpec\((?:i|x)\.spec\) \? 0/g;
  ok((idx.match(sumRe) || []).length === 4, 'index.js 四处 totalPieces 求和都跳盘螺（建单 totalsOf、计划生成多车／单车、折实发重算）：命中 ' + (idx.match(sumRe) || []).length);
  const bare = idx.split('\n').filter(l => /totalPieces/.test(l) && /reduce\(/.test(l) && !/isCoilSpec/.test(l));
  ok(bare.length === 2, '未带盘螺判定的求和只剩闻喜库盖章单上传段两处（冻结不动）：' + bare.length);
  const tf = idx.match(/function totalsOf\(items\) \{[\s\S]*?\n\}/)[0];
  const totalsOf = new Function('PRICE', 'isCoilSpec', tf + '\nreturn totalsOf;')({ r2: (x) => x }, (sp) => SK.isCoil(sp));
  ok(totalsOf([{ spec: C10, weight: 5, pieces: 9 }, { spec: RB, weight: 5, pieces: 3 }]).totalPieces === 3, 'totalsOf：盘螺行带 9 件也不计，合计只剩螺纹 3 件');
  const tfBad = tf.replace('(isCoilSpec(i.spec) ? 0 : Number(i.pieces || 0))', 'Number(i.pieces || 0)');
  ok(tfBad !== tf && new Function('PRICE', 'isCoilSpec', tfBad + '\nreturn totalsOf;')({ r2: (x) => x }, (sp) => SK.isCoil(sp))([{ spec: C10, weight: 5, pieces: 9 }, { spec: RB, weight: 5, pieces: 3 }]).totalPieces === 12, '反证：去掉跳过 → 合计变 12（上面断言会红）');

  console.log(bad === 0 ? '\n✅ d3795 通过' : '\n❌ d3795 失败 ' + bad + ' 项');
  process.exit(bad === 0 ? 0 : 1);
})().catch(e => { console.log('❌ 异常', e && e.stack || e); process.exit(1); });
