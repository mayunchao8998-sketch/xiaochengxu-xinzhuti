// -*- coding: utf-8 -*-
// d3470 · 2026-10-24 m1024-l6 问088 补 L175：历史搜索按分区隔离（对话｜寄存货｜已归档，搜索只在当前分区里找）
// 末行「共 N 项，通过 M，失败 K」。每组都带撤修反证：把落地代码改回去（字符串替换后重载），对应判据必须变红。
const fs = require('fs'), path = require('path');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const ROOT = path.join(__dirname, '..'), MP = path.join(ROOT, 'miniprogram', 'pages', 'aiask'), CF = path.join(ROOT, 'cloudfunctions', 'ai');
const rd = p => fs.readFileSync(p, 'utf8');
const load = (src, req) => { const m = { exports: {} }; new Function('module', 'exports', 'require', src)(m, m.exports, req || require); return m.exports; };

const X = load(rd(path.join(MP, 'hist', 'x1024_l6.js')));
const ls = [
  { sid: 'a', title: '盘螺库存查询' }, { sid: 'b', title: '盘螺价格走势' },
  { sid: 'c', title: '寄存货盘螺入库', cons: true }, { sid: 'd', title: '盘螺旧对话', arch: true }, { sid: 'e', title: '寄存盘螺归档', cons: true, arch: true }];
ok(X.segsOf(true, false).map(s => s.n).join('|') === '对话|已归档' && !/寄存/.test(JSON.stringify(X.segsOf(true, true))), '1 内部岗位页签＝对话｜已归档（问1184-04 去寄存货页签，共享位也不带寄存）');
ok(X.segsOf(false, false).map(s => s.n).join('|') === '对话|已归档', '2 客户没有寄存货页签');
ok(X.rowsOf(ls, X.P_CHAT, '盘螺').map(r => r.sid).join() === 'a,b,c', '3 在对话里搜「盘螺」出对话区三条（带寄存标记的旧对话并回对话）');
ok(X.P_CONS === undefined && X.rowsOf(ls, 1, '盘螺').length === 0, '4 不再有寄存货分区（1 号分区没有行）');
ok(X.rowsOf(ls, X.P_ARCH, '盘螺').map(r => r.sid).join() === 'd,e', '5 在已归档里搜只出归档区（归档的寄存货也只在归档里）');
ok(X.rowsOf(ls, X.P_CHAT, '').length === 3, '6 关键词空＝不筛，仍只给当前分区');
ok(X.rowsOf(ls, X.P_CHAT, '盘 螺 价').map(r => r.sid).join() === 'b', '7 空白忽略、大小写忽略');
const wxml = rd(path.join(MP, 'hist', 'index.wxml')), js = rd(path.join(MP, 'hist', 'index.js'));
ok(/class="hsrx"[^>]*bindinput="onSearch"|bindinput="onSearch"/.test(wxml) && /wx:for="{{segs}}"/.test(wxml), '8 页面有搜索框并按 segs 出页签');
ok(/X6\.rowsOf\(/.test(js), '9 页面渲染走分区过滤函数');
// 撤修反证：搜索改成跨区（不比分区）→ 第 3 项会变红
const bad = load(rd(path.join(MP, 'hist', 'x1024_l6.js')).replace('partOf(r) === part && ', ''));
ok(bad.rowsOf(ls, X.P_CHAT, '盘螺').length !== 2, '10 撤修反证：搜索跨区时第 3 项判据会变红');
ok(!/X6\.rowsOf\(/.test(js.replace(/X6\.rowsOf\(/g, 'x(')), '11 撤修反证：页面不走分区过滤时第 9 项会变红');
// 问1184-04 放回即红（审核裁 11-22）：把寄存货页签、寄存货分区放回去，第 1／3／4 项必须变红
{
  const src0 = rd(path.join(MP, 'hist', 'x1024_l6.js'));
  const back1 = load(src0.replace("out.push({ t: P_ARCH, n: '已归档' });", "out.push({ t: 1, n: '寄存货' }); out.push({ t: P_ARCH, n: '已归档' });"));
  ok(back1.segsOf(true, false).map(s => s.n).join('|') !== '对话|已归档' || /寄存/.test(JSON.stringify(back1.segsOf(true, true))), '24 放回即红：页签表加回「寄存货」后，第 1 项判据变红');
  const back3 = load(src0.replace('const partOf = r => r && r.arch === true ? P_ARCH : P_CHAT;', 'const partOf = r => r && r.arch === true ? P_ARCH : (r && r.cons === true ? 1 : P_CHAT);'));
  ok(back3.rowsOf(ls, X.P_CHAT, '盘螺').map(r => r.sid).join() !== 'a,b,c' && back3.rowsOf(ls, 1, '盘螺').length !== 0, '25 放回即红：带寄存标记的会话分回 1 号分区后，第 3、4 项判据变红');
}
// ---- 审核退回补：寄存货分区只认结构信号（调过寄存货类工具／从寄存货入口发起），不按问答文字匹配 ----
const rq = m => m.charAt(0) === '.' ? require(path.join(CF, m)) : require(m);
const hsrc = rd(path.join(CF, 'history.js'));
const H = load(hsrc, rq);
const mkColl = rows => ({
  where: q => ({ limit: () => ({ get: async () => ({ data: rows.filter(r => r.openid === q.openid && r.sid === q.sid) }) }), orderBy: () => ({ limit: () => ({ get: async () => ({ data: rows.filter(r => r.openid === q.openid) }) }) }) }),
  add: async ({ data }) => { rows.push(Object.assign({ _id: 'n' + rows.length }, data)); },
  doc: id => ({ update: async ({ data }) => { Object.assign(rows.find(r => r._id === id), data); }, remove: async () => { rows.splice(rows.findIndex(r => r._id === id), 1); } })
});
const me = { _openid: 'o1', role: 'boss', company: 'A' };
const sv = async (q, d, o, sid) => { const rows = []; await H.save(mkColl(rows), me, sid || 'sess10000001', q, d, o); return rows.filter(r => r.kind !== 'curobj')[0]; };   // 问754：saveCur 另写一条 curobj 墓碑，会话取非墓碑那条
(async () => {
  let r = await sv('不寄存的话库存怎么算', { text: '不寄存的话按在库算。', steps: [{ tool: 'getStock' }] });
  ok(r && r.cons !== true, '12 反例：问答文字里写「不寄存」、没调寄存货工具、不是寄存货入口，不进寄存货分区');
  r = await sv('寄存费多少', { text: '寄存费按合同约定，这里查不到。', steps: [] });
  ok(r && r.cons !== true, '13 反例：「寄存费多少」只在文字里提到寄存，不进寄存货分区');
  r = await sv('导出寄存余额', { text: '已导出。', steps: [{ tool: 'exportFile', denied: false, kind: 'unit_bal' }] });
  ok(r && r.cons === true && r.turns[0].steps[0].kind === 'unit_bal', '14 调过 exportFile 且 kind=unit_bal 的会话进寄存货分区，存档里只多记 kind 一个值');
  r = await sv('导出寄存流水', { text: '已导出。', steps: [{ tool: 'exportFile', denied: false, kind: 'unit_flow' }] }, null, 'sess10000003');
  ok(r && r.cons === true, '15 kind=unit_flow 同样进寄存货分区');
  r = await sv('导出销售单', { text: '已导出。', steps: [{ tool: 'exportFile', denied: false, kind: 'orders' }] }, null, 'sess10000004');
  ok(r && r.cons !== true, '16 反例：kind=orders 的导出不进寄存货分区');
  r = await sv('盘螺还剩多少', { text: '剩 12.000 吨。', steps: [{ tool: 'getUnitStock' }] }, null, 'sess10000005');
  ok(r && r.cons === true, '16b 工具名属寄存货类也算');
  r = await sv('随便导出', { text: '已导出。', steps: [{ tool: 'getStock', kind: 'unit_bal' }] }, null, 'sess10000006');
  ok(r && r.cons !== true && r.turns[0].steps[0].kind === undefined, '16c 反例：别的工具即使带 kind 也不算，也不会被存下来');
  const rows = []; const c = mkColl(rows);
  await H.save(c, me, 'sess10000002', '先问寄存货', { text: '好。', steps: [{ tool: 'exportFile', kind: 'unit_bal' }] });
  await H.save(c, me, 'sess10000002', '再问别的', { text: '好。', steps: [{ tool: 'getStock' }] });
  ok(rows.filter(r => r.kind !== 'curobj')[0].cons === true, '17 已归入寄存货的会话，后面的问答不再把它挪走');
  const ixs = rd(path.join(CF, 'index.js')), pgs = rd(path.join(MP, 'index.js'));
  ok(!/e\.entry\b/.test(ixs) && !/options\.entry/.test(pgs) && !/_entry\b/.test(pgs) && !/entry:/.test(hsrc), '19 entry 参数整条链路已撤：云函数不读、页面不传、存档不收');
  ok(/o\.tool === 'exportFile' && o\.args && \/\^\[a-z_\]\{1,24\}\$\/\.test\(String\(o\.args\.kind/.test(ixs), '20 steps 里 exportFile 一步只带 kind 这一个枚举值');
  const bad = load(hsrc.replace("|| CONS_KIND.test(String(s.kind || ''))", "&& false").replace("(s && s.tool === 'exportFile' && CONS_KIND.test(String(s.kind || '')))", "false"), rq);
  const rows3 = []; await bad.save(mkColl(rows3), me, 'sess10000001', '导出寄存余额', { text: '已导出。', steps: [{ tool: 'exportFile', kind: 'unit_bal' }] }, {});
  ok(rows3.filter(r => r.kind !== 'curobj')[0].cons !== true, '21 撤修反证：撤掉 kind 判据后，第 14 项的正例会变红');
  const bad2 = load(hsrc.replace("const consOf = d => ", "const consOf = d => /寄存/.test(String(d && d.text)) || "), rq);
  const rows2 = []; await bad2.save(mkColl(rows2), me, 'sess10000001', '寄存费多少', { text: '寄存费按合同约定。', steps: [] }, {});
  ok(rows2.filter(r => r.kind !== 'curobj')[0].cons === true, '18 撤修反证：恢复按文字匹配后，第 13 项的反例会变红');
  // 2026-10-24 审核：l6 第二轮在 steps 行尾加注释时把 readAt 吞进注释（同 10-17 452daf04 一类），回答丢「数据截至」。逐行剥行尾注释后再查
  const live = src => src.split('\n').map(l => l.replace(/\s\/\/.*$/, '')).join('\n');
  const doneSeg = src => { const t = live(src), i = t.indexOf("return done(require('./outfmt1031.js').sweep(Object.assign({"); return i < 0 ? '' : t.slice(i, t.indexOf('\n    fups:', i)); };
  ok(/\breadAt: env\.readAt\(\)/.test(doneSeg(ixs)), '22 助手回答对象里 readAt 是活代码（没被行尾注释吞掉）');
  ok(!/\breadAt: env\.readAt\(\)/.test(doneSeg(ixs.replace("return st; }), readAt: env.readAt(),   //", "return st; }),   // 吞 readAt: env.readAt(),"))), '23 撤修反证：把 readAt 挪进注释后第 22 项变红');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})();
