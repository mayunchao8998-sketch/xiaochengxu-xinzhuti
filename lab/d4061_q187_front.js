// d4061 · 2026-10-31 问205-19～26（问187）：前端接 exportBrief（brief187.js＋aiask 最小接线）
//   1 can：只有带取数签名、出完的回答，boss／admin／sales 能导；guest、keeper、purchase、无签名、未出完都不能
//   2 kindOf：周报研判卡（wk）→ weekly，其余空；request 发 exportBrief 并带 bx、bsig、kind
//   3 fileOf／addTo：报告变文件卡（same、dx）；同一 fileID 不重复放
//   4 openDoc：下载→openDocument(fileType docx、showMenu true)；fileTap 用 menuOf；表格文件不带菜单
//   5 接线：index.js 引 brief187、有 exportBrief／exportBriefPanel、openPanel 设 panel.br；wxml 有抽屉「正式报告（Word）」行和回答行 i-ex 入口
//   6 brief187.js 不算数、不连云（无 cloud.callFunction、无金额运算）
const fs = require('fs'), path = require('path');
let bad = 0;
const ok = (id, c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const dir = path.join(__dirname, '..', 'miniprogram', 'pages', 'aiask');
const B = require(path.join(dir, 'brief187.js'));
const idx = fs.readFileSync(path.join(dir, 'index.js'), 'utf8'), wx = fs.readFileSync(path.join(dir, 'index.wxml'), 'utf8'), src = fs.readFileSync(path.join(dir, 'brief187.js'), 'utf8');
const m0 = { kind: 'answer', done: true, bsig: 's1', bx: { from: '2026-10-01', to: '2026-10-31' } };
['boss', 'admin', 'sales'].forEach(r => ok('1-' + r, B.can(m0, r) === true, r + ' 能导'));
['guest', 'keeper', 'purchase', '', undefined].forEach(r => ok('1-no-' + r, B.can(m0, r) === false, String(r || '空') + ' 不能导'));
ok('1a', !B.can(Object.assign({}, m0, { bsig: '' }), 'boss') && !B.can(Object.assign({}, m0, { bx: null }), 'boss') && !B.can(Object.assign({}, m0, { done: false }), 'boss') && !B.can(Object.assign({}, m0, { kind: 'user' }), 'boss') && !B.can(null, 'boss'), '无签名、无期间、未出完、非回答、空消息都不能导');
ok('2a', B.kindOf(Object.assign({}, m0, { wk: { x: 1 } })) === 'weekly' && B.kindOf(m0) === '', '周报研判卡 → weekly，其余空');
let seen = null;
B.request((a, p) => { seen = { a, p }; return Promise.resolve({ ok: true }); }, Object.assign({}, m0, { wk: {} }));
ok('2b', seen && seen.a === 'exportBrief' && seen.p.bsig === 's1' && seen.p.bx === m0.bx && seen.p.kind === 'weekly', 'request 发 exportBrief，带 bx、bsig、kind');
const rep = { fileID: 'cloud://x/r.docx', fileName: 'r.docx', title: 't' };
const f = B.fileOf({ ok: true, data: { report: rep } });
ok('3a', f && f.same === true && f.dx === true && f.fileID === rep.fileID && B.fileOf({ ok: false }) === null && B.fileOf({ ok: true, data: {} }) === null, 'fileOf：报告 → 文件卡（same、dx）；失败或无报告 → null');
ok('3b', B.addTo([f], f).length === 1 && B.addTo([], f).length === 1 && B.addTo(null, f).length === 1 && B.addTo([f], Object.assign({}, f, { fileID: 'b' })).length === 2, 'addTo：同一 fileID 不重复');
ok('4a', B.menuOf(f) === true && B.menuOf({ fileID: 'x' }) === false && B.menuOf(null) === false, 'menuOf：报告带菜单，表格文件不带');
const log = [];
const wxo = { env: { USER_DATA_PATH: '/u' }, cloud: { downloadFile: o => { log.push(['dl', o.fileID]); return Promise.resolve({ tempFilePath: '/t/a' }); } }, showLoading() {}, hideLoading() {}, getFileSystemManager: () => ({ copyFileSync: (a, b) => log.push(['cp', a, b]) }), openDocument: o => log.push(['open', o.filePath, o.fileType, o.showMenu]) };
(async () => {
  global.wx = wxo;   // 问870：openDoc 经 utils/dlfile 用全局 wx.cloud.downloadFile 下载，演练须设全局 wx
  await B.openDoc(wxo, f, () => log.push(['fail']));
  ok('4b', JSON.stringify(log) === JSON.stringify([['dl', rep.fileID], ['cp', '/t/a', '/u/r.docx'], ['open', '/u/r.docx', 'docx', true]]), 'openDoc：下载→复制规范名→openDocument(docx、showMenu true)');
  { const fl = []; const slow = Object.assign({}, wxo, { cloud: { downloadFile: () => Promise.reject(Object.assign(new Error('下载超时'), { timeout: true })) } }); global.wx = slow;
    await B.openDoc(slow, f, m => fl.push(m)); global.wx = wxo;
    ok('4d', fl.length === 1 && fl[0] === '网络慢，稍后再试', 'openDoc：下载超时 → 回「网络慢，稍后再试」'); }
  ok('4c', /showMenu: BR\.menuOf\(f\)/.test(idx), 'fileTap 的 openDocument 用 menuOf 定 showMenu');
  ok('5a', /require\('\.\/brief187\.js'\)/.test(idx) && /\bexportBrief\(e\)/.test(idx) && /\bexportBriefPanel\(e\)/.test(idx) && /'panel\.br': BR\.can\(m, getRole\(\)\)/.test(idx), 'index.js：引 brief187、两个入口方法、openPanel 设 panel.br');
  ok('5b', /正式报告（Word）/.test(wx) && /bindtap="exportBriefPanel"/.test(wx) && /bindtap="exportBrief"/.test(wx) && /panel\.ex \|\| panel\.br/.test(wx), 'wxml：抽屉「正式报告（Word）」行、回答行 i-ex 入口、顶栏导出图标');
  ok('5c', /wx:if="\{\{item\.bsig && !item\.tsig\}\}"/.test(wx), '回答行入口只给有取数签名、没有表签名的回答（有表的走抽屉）');
  ok('6', !/callFunction|\bcloud\.init\b/.test(src) && !/\*\s*1e4|toFixed|万元/.test(src), 'brief187.js 不连云、不算数');
  console.log(bad ? 'd4061 ❌ ' + bad + ' 项不过' : 'd4061 ✅ 全过'); process.exit(bad ? 1 : 0);
})();
