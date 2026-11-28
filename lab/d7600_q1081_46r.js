// -*- coding: utf-8 -*-
// d7600 · 问1081-46-19～26 复核补丁演练（逐号追加）
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S } = require('./load');
const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
load('cloudfunctions/ai/index.js');
const asst = require(path.join(AI, 'assistant.js')), data = require(path.join(AI, 'data.js'));
const rd = f => fs.readFileSync(path.join(AI, f), 'utf8');
const env = { orders: data.orders, prices: data.prices, plans: data.plans, priceDocs: () => data.all('prices', {}) };
let bad = 0; const ok = (c, m) => { console.log((c ? '  ok  ' : '  红  ') + m); if (!c) bad++; };
(async () => {
  // 46-19：认不得的 unit 不删、不静默查全账
  const idx = rd('index.js');
  ok(!/if \(!nu\) delete a0\.unit/.test(idx), '46-19 源码：index.js 不再 delete 认不得的 unit');
  const boss = { role: 'boss', _openid: 't-boss', name: '测试领导' };
  ok(!!boss, '46-19 取到领导账号');
  const r = await asst.answer(boss, 'stock', { unit: '乱写单位' }, new Date().toISOString().slice(0, 10), env);
  ok(r && r.refused === true && /没认出/.test(String(r.text)) && !(r.table && r.table.length), '46-19 认不得的单位：工具回问、带 refused、不给表（不静默查全账）');
  let r2 = null; try { r2 = await asst.answer(boss, 'stock', {}, new Date().toISOString().slice(0, 10), env); } catch (e) { r2 = { text: String(e) }; }
  ok(!(r2 && /没认出/.test(String(r2.text))), '46-19 反证：没填 unit 不受影响');
  // 46-20：progRun finally 里序列化参数包 try
  { const m = /const progRun = async[\s\S]*?\n/.exec(idx)[0]; ok(/finally \{ progDepth--; let pa; try \{ pa = JSON\.parse\(JSON\.stringify\(args/.test(m) && /catch \(eS\)/.test(m) && /ctx\.calls\.push\(\{ tool: name, args: pa/.test(m), '46-20 源码：progRun finally 里 stringify 包 try，失败只记工具名');
    const ser = args => { let pa; try { pa = JSON.parse(JSON.stringify(args || {}, (k, v) => (typeof v === 'string' ? v.slice(0, 60) : v))); } catch (eS) { pa = { _argsUnserializable: true }; } return pa; };
    const circ = {}; circ.self = circ; const big = { n: 10n };
    ok(ser(circ)._argsUnserializable && ser(big)._argsUnserializable && ser({ a: 'x'.repeat(100) }).a.length === 60, '46-20 同款序列化：循环引用、BigInt 不抛，正常参数照旧截 60'); }
  // 46-21：routeFor 的错字修正认 cfg.typo（库里 typoAdd）
  { const all = asst.toolsFor('boss', { role: 'boss' }, null).map(t => t.name), TS = require(path.join(AI, 'toolsel.js'));
    const cfgTypo = Object.assign({}, TS.TYPO, { '在苦': '在库' });
    const r0 = asst.routeFor('在苦多少吨', all, []), r1 = asst.routeFor('在苦多少吨', all, [], { typo: cfgTypo }), r2 = asst.routeFor('再库多少吨', all, [], { typo: cfgTypo });
    ok(!r0 && r1 && r1.tool === 'getStock', '46-21 库里 typoAdd 的错字（在苦→在库）：不传表不认，传 cfg.typo 路由补调 getStock');
    ok(r2 && r2.tool === 'getStock', '46-21 反证：内置错字（再库→在库）带 cfg.typo 照旧认');
    ok((idx.match(/asst\.routeFor\([^\n]*?typo: ctx\.tcv/g) || []).length >= 4, '46-21 源码：index.js 四处 routeFor 调用都传 cfg.typo'); }
  // 46-22：骨架（lastT、sameT）排除 superseded
  { const sk = /const lastT = outs\.filter\(o => !o\.superseded && o\.result && o\.result\.text\)\.pop\(\)/.test(idx), st = /const sameT = lastT \? outs\.filter\(o => o\.tool === lastT\.tool && !o\.denied && !o\.superseded/.test(idx);
    ok(sk && st, '46-22 源码：lastT、sameT 都排除 superseded');
    const outs = [{ tool: 'a', result: { text: '旧' }, superseded: true }, { tool: 'b', result: { text: '新' } }, { tool: 'c', result: { text: '被换掉的最后一个' }, superseded: true }];
    const last = outs.filter(o => !o.superseded && o.result && o.result.text).pop();
    ok(last && last.tool === 'b', '46-22 同款选法：最后一个未被换掉的才是骨架来源'); }
  // 46-23：tools2 approvals 运维分账用 CONSIGN_UNITS 常量
  { const t2 = rd('tools2.js'); const seg = t2.slice(t2.indexOf('async function approvals')), seg2 = seg.slice(0, seg.indexOf('\nasync function ', 10) > 0 ? seg.indexOf('\nasync function ', 10) : seg.length);
    ok(/\['自营账'\]\.concat\(require\('\.\/orgunits\.js'\)\.CONSIGN_UNITS\.map/.test(seg2) && !/'集采分公司'|'物资贸易总部'/.test(seg2), '46-23 源码：approvals 分账走 CONSIGN_UNITS，不手写单位名');
    ok(!/'集采分公司'|'物资贸易总部'/.test(t2), '46-23 tools2.js 全文不再手写寄存单位名'); }
  // 46-24：runTool 分页分支带 exported，与另一分支对齐
  { const pg = /return \{ text: String\(r\.text \|\| ''\) \+ TG\.pageNote\(pgd\.page\)[^\n]*?\}; \}/.exec(idx), tail = /return \{ text: r\.text, table: r\.table \|\| \[\][^\n]*exported: r\.file \? true : undefined(?:, needSpec: [^\n]*?)? \};/.test(idx);   // 问1184-03：尾部允许 问1081-38-33 加的 needSpec 字段，exported 仍须在
    ok(pg && /exported: r\.file \? true : undefined/.test(pg[0]) && tail, '46-24 源码：分页分支与不分页分支都带 exported'); }
  // 46-25：Φ 正则去重并补 ⌀（U+2300）、Ф（U+0424），归一同步
  { const t2 = rd('tools2.js'), OLD = '[\u03a6\u03c6\u03a6]', NEW = '[\u03a6\u03c6\u0424\u2300]';
    ok(idx.indexOf(OLD) < 0 && t2.indexOf(OLD) < 0, '46-25 源码：重复 Φ 的字符类 [ΦφΦ] 已清');
    ok(idx.split(NEW).length - 1 === 3 && t2.indexOf(NEW) >= 0, '46-25 源码：index.js 三处、tools2.js 一处字符类补了 Ф ⌀');
    ok(/replace\(\/\^\[φФ⌀\]\/, 'Φ'\)/.test(idx), '46-25 源码：归一同步补 Ф ⌀');
    const T2 = require(path.join(AI, 'tools2.js'));
    ['Φ20×12000', 'Ф20×12000', '\u230020×12000', 'φ20×12000'].forEach(w => { const r = T2.specAskLoose(w); ok(r && r.spec === 'Φ20×12000', '46-25 specAskLoose 认「' + w + '」→ Φ20×12000'); });
    const q = '\u230036×12000库存多少', RE = new RegExp(NEW + '\\s*\\d{1,2}(?:\\s*[×x*]\\s*\\d{1,5})?', 'g'); const m0 = q.match(RE) || [];
    ok(m0.length === 1 && m0.map(x => x.replace(/\s+/g, '').replace(/^[φФ⌀]/, 'Φ'))[0] === 'Φ36×12000', '46-25 ⌀36×12000 抓得到、归一成 Φ36×12000'); }
  // 46-26：先核全部「无权限或不存在」回包都带 refused，再删 isEmptyOk 的文本判据
  { const files = fs.readdirSync(AI).filter(f => /\.js$/.test(f) && f !== 'llm.js'), miss = [];
    files.forEach(f => rd(f).split('\n').forEach((l, i) => { if (/^\s*\/\//.test(l)) return; const code = l.replace(/\/\/.*$/, ''); if (/['"]无权限或不存在/.test(code) && !/refused|NOPE_MSG =|return '无权限或不存在。'; *$/.test(code)) miss.push(f + ':' + (i + 1)); }));
    ok(miss.length === 0, '46-26 全部带「无权限或不存在」文本的回包都带 refused（缺：' + miss.join(',') + '）');
    const sp = rd('exportx.js').split('\n').filter(l => /deny\)/.test(l) && /exportFail/.test(l)); ok(sp.length >= 1 && sp.every(l => /refused: true/.test(l)), '46-26 exportx 到货表拒答带 refused');
    const llm = require(path.join(AI, 'llm.js')), eo = (src => src ? new Function(src[0] + '; return isEmptyOk;')() : null)(/function isEmptyOk[^\n]*/.exec(rd('llm.js')));
    ok(!/无权限或不存在/.test(rd('llm.js').split('\n').filter(l => /^function isEmptyOk/.test(l)).join('')), '46-26 源码：isEmptyOk 不再含文本判据');
    if (eo) { ok(eo({ text: '无权限或不存在。', table: [], refused: true }) === false, '46-26 带 refused 的拒答不当成功空表'); ok(eo({ text: '这段没有记录', table: [] }) === true, '46-26 反证：真正的成功空表照旧直答'); } }
  // 46-27：preroute.pick、x088_cd.directRoute 也要把 cfg.typo 递给 routeFor（同 index.js 四处口径）
  { const PRk = require(path.join(AI, 'preroute.js')), CD = require(path.join(AI, 'x088_cd.js')), TS = require(path.join(AI, 'toolsel.js'));
    const all = asst.toolsFor('boss', { role: 'boss' }, null).map(t => t.name), cfgTypo = Object.assign({}, TS.TYPO, { '在苦': '在库' }), td = new Date().toISOString().slice(0, 10);
    const ST = [{ name: '无关人', role: 'sales', orgUnit: '', ids: ['o-x'] }], cfgT2 = Object.assign({}, TS.TYPO, { '未开漂': '未开票' }), pb = { role: 'boss', allowed: all, hasHistory: false, hasFile: false, today: td, asst, staff: ST };
    const p0 = PRk.pick('本月未开漂多少', pb), p1 = PRk.pick('本月未开漂多少', Object.assign({}, pb, { typo: cfgT2 }));
    ok(!p0 && p1 && p1.id === 'unbilled' && p1.calls[0].tool === 'getUnbilled', '46-27 preroute.pick：不传表不认「未开漂」，传 typo 预取 getUnbilled');
    const p2 = PRk.pick('本月毛里多少', Object.assign({}, pb, { typo: cfgT2 })), p3 = PRk.pick('本月未开票多少', pb);
    ok(p2 && p2.id === 'margin' && p3 && p3.id === 'unbilled', '46-27 反证：pick 内置错字（毛里）带 typo 照旧认、无错字问法不受影响');
    const d0 = CD.directRoute({ direct: true }, '在苦多少吨', all, asst, td), d1 = CD.directRoute({ direct: true }, '在苦多少吨', all, asst, td, cfgTypo), d2 = CD.directRoute({ direct: true }, '再库多少吨', all, asst, td, cfgTypo);
    ok(!d0 && d1 && d1.tool === 'getStock', '46-27 x088_cd.directRoute：不传表不认，传 typo 直查 getStock');
    ok(d2 && d2.tool === 'getStock', '46-27 反证：directRoute 内置错字带 typo 照旧认');
    ok(/routeFor\(s, o\.allowed, \[\], \{[^}]*typo: o\.typo/.test(rd('preroute.js')) && /routeFor\(q, allowed, \[\], \{ today, typo \}/.test(rd('x088_cd.js')), '46-27 源码：pick、directRoute 的 routeFor 都传 typo');
    ok((idx.match(/PR\w*\.pick\([^\n]*?typo: ctx\.tcv/g) || []).length >= 2 && /directRoute\(e, q0, allowed, asst, today\(\), ctx\.tcv/.test(idx), '46-27 源码：index.js 两处 pick、一处 directRoute 都传 cfg.typo'); }
  // ===END===
  console.log(bad ? '❌ d7600 红 ' + bad : '✅ d7600 全绿'); process.exit(bad ? 1 : 0);
})();
