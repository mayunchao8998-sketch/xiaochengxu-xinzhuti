// 问1173-02：业务经理名单（qSalesNames）六处请求都带 owner（所选账：自营传空串，集采／本部传单位名）。
// 服务端按账收窄、越账拒、集采／本部只出该单位业务经理，由 d8130 逐条演；本演练钉六处前端请求体：
//   ① plan 提计划 ② add-tool/logic-plan（plan 的生成镜像） ③ add 记一车（运维代录名单） ④ add-tool/logic（add 的生成镜像）
//   ⑤ outimport 导入出库单 ⑥ opsfix/transfer 转交归属（接手人按原业务经理所在账取）
// 每处一条正向＋变异反证（去掉 owner 必红）。须在仓库根目录跑。
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '../miniprogram');
const OU = require(path.join(MP, 'utils/orgunits.js'));
const [CS, HQ] = OU.CONSIGN_UNITS;
let n = 0, bad = 0;
const ok = (c, m) => { n++; if (!c) bad++; console.log((c ? '  ✅ ' : '  ❌ ') + m); };
const rd = f => fs.readFileSync(path.join(MP, f), 'utf8');
// 取对象字面量里的方法原文（到「\n  },」止）
const meth = (text, name) => { const m = new RegExp('(?:^|\\n)  ' + name + '\\([^)]*\\) \\{[\\s\\S]*?\\n  \\},?\\n').exec(text); if (!m) throw new Error('没找到方法 ' + name); return m[0].replace(/^\n/, '').replace(/,\n$/, '\n'); };
const build = (text, names, deps) => {
  const body = names.map(nm => meth(text, nm).replace(/,?\n$/, '')).join(',\n');
  return new Function(...Object.keys(deps), 'return {' + body + '}')(...Object.values(deps));
};
const tick = () => new Promise(r => setImmediate(r));
(async () => {
  const PEOPLE = { people: [{ uid: 'u1', name: '甲', unit: CS }] };
  const mkCall = calls => (a, p) => { calls.push([a, p]); return Promise.resolve(a === 'qSalesNames' ? (p && p.people ? PEOPLE : ['甲']) : {}); };

  // ① plan／② logic-plan：loadSalesNames 已带 owner（1173-01 起），这里只核两份都在
  for (const f of ['pages/plan/index.js', 'pages/add-tool/logic-plan.js']) {
    const t = rd(f); ok(/useOwner \? \{ owner: this\.ownUnit\(\) \} : \{\}/.test(t), f + '：qSalesNames 带 owner（所选出货单位）');
  }
  // ③④ add／logic：loadPeople
  const addRun = (text, ownersOn, unitName, mode, outMode) => {
    const calls = [];
    const o = build(text, ['loadPeople', '_ownerName'], { call: mkCall(calls) });
    const ctx = Object.assign(o, { data: { owners: ownersOn ? [{ name: unitName }] : [], ownerIdx: 0, mode: mode || 'out', outMode: outMode || 'seg', salesUid: 'u9', salesPeople: [] }, setData(d) { Object.assign(this.data, d); } });
    ctx.loadPeople(); return { calls, ctx };
  };
  for (const f of ['pages/add/index.js', 'pages/add-tool/logic.js']) {
    const t = rd(f);
    let r = addRun(t, false); ok(r.calls[0][1].owner === undefined && r.calls[0][1].people === true, f + '：货主名单没回来时不带 owner（老行为）');
    r = addRun(t, true, CS); ok(r.calls[0][1].owner === CS && r.calls[0][1].people === true, f + '：选集采账传集采分公司');
    r = addRun(t, true, HQ); ok(r.calls[0][1].owner === HQ, f + '：选本部账传物资贸易总部');
    r = addRun(t, true, '', 'out', 'none'); ok(r.calls[0][1].owner === '', f + '：自营账传空串');
    await tick(); r = addRun(t, true, CS); await tick(); ok(r.ctx.data.salesUid === '' , f + '：换账后原选的业务经理不在新名单里就清掉');
    const m = t.replace("{ people: true, owner: owner }", "{ people: true }"); ok(m !== t, f + '：变异命中');
    let red = false; try { const a = addRun(m, true, CS); red = a.calls[0][1].owner !== CS; } catch (e) { red = true; } ok(red, f + '：反证「去掉 owner」红');
  }
  // ⑤ outimport
  { const t = rd('pages/outimport/index.js'); const m = /call\('qSalesNames'(, \{ owner: '' \})?\)/.exec(t);
    ok(m && m[1] === ", { owner: '' }", 'outimport：qSalesNames 带 owner 空串（录单人自己的账）');
    ok(t.replace(", { owner: '' }", '') !== t, 'outimport：反证「去掉 owner」命中即红'); }
  // ⑥ transfer
  { const t = rd('pages/opsfix/transfer.js');
    const run = (text, fromUnit, gone) => {
      const calls = []; const api = { call: mkCall(calls) };
      const o = build(text, ['onFrom', 'mapLive'], { api, OU, whoLabel: (a) => a });
      const lv = [{ uid: 'u1', unit: fromUnit, who: 'x' }];
      const ctx = Object.assign(o, { data: { froms: [{ uid: gone ? 'g1' : 'u1' }], allLive: lv, live: lv }, setData(d) { Object.assign(this.data, d); } });
      ctx.onFrom({ detail: { value: 0 } }); return calls[0];
    };
    let c = run(t, CS); ok(c[0] === 'qSalesNames' && c[1].owner === CS && c[1].people === true, 'transfer：原经理在集采账，接手人名单传 owner=集采分公司');
    c = run(t, HQ); ok(c[1].owner === HQ, 'transfer：原经理在本部账，传物资贸易总部');
    c = run(t, ''); ok(c[1].owner === '', 'transfer：原经理在自营账，传空串');
    c = run(t, CS, true); ok(c[1].owner === undefined, 'transfer：离职的查不到所在账，保持全员名单（不带 owner）');
    const m = t.replace("owner: OU.isConsignUnit(who.unit) ? who.unit : '' }", "x: 1 }"); ok(m !== t, 'transfer：变异命中');
    let red = false; try { red = run(m, CS)[1].owner !== CS; } catch (e) { red = true; } ok(red, 'transfer：反证「去掉 owner」红'); }
  console.log('\n' + (bad ? '❌ d8131 有 ' + bad + ' 项不过' : '✅ d8131 全过') + '（' + n + ' 项）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('崩：' + (e && e.stack || e)); process.exit(2); });
