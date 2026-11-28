// 单位寄存货页（pages/unitstock）冻结面钉死：对集成起点 ff8f10aa 只许多出下列已定改动，逐行原文／新文，其余文件零差异。
// 2026-10-24 登记（判定不放宽，仍是逐字比对）：
//  ① 问092-21（a79007c4）：主包体积回到线内，utils/unitStock.js、utils/lite.js 的用法挪进分包——pages/unitstock 六个 js 的 require 路径一行换路径，
//     并新增 pages/unitstock/unitStock.js（与 a79007c4^ 的 utils/unitStock.js 逐字同，仅两处 require 路径改成 ../../utils/）；
//  ② 问092-22（913d572b，Pb路 b12411a3 的减弱动态效果）：apply／opening／orders 三个 wxss 各末尾多一行 prefers-reduced-motion 段（三处原文逐字同）；
//  ③ 问091-1（cb0324ef）：index.js 的 UNITS 过滤多排除「建投物贸用户」一行。
//  ④ F2-02（8f023c5b，Fable 第二轮必修·五优先通知直达）：index.js 的 onLoad 收 query 落定位钥匙、onShow 取钥匙直达寄存单详情，删 1 行增 7 行（逐字见 F2_02）。
//  ⑤ 问095（0647149c，底部渐进模糊 fade-blur 按「带上沿＝最高悬浮条上沿、没有悬浮条不挂」收口，2026-10-25 问107-06 登记）：apply／detail／fixes／index／opening 五个 wxml 各一行 fade-blur，加 wx:if 并重算 anchor（逐字见 EXPECT）；无动效与按压变量，wxss／js 零差异。
const path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const NEWB = 'ff8f10aa';
const D = 'miniprogram/pages/unitstock/';
const REQ_OLD = "const U = require('../../utils/unitStock.js');", REQ_NEW = "const U = require('./unitStock.js');";
const UNITS_OLD = "const UNITS = ORG_UNITS.filter(function (u) { return u !== '公司领导'; });", UNITS_NEW = "const UNITS = ORG_UNITS.filter(function (u) { return u !== '公司领导' && u !== '建投物贸用户'; });";
const F2_02 = ["-  onLoad: function () { this.setData({ lite: U.lite() }); },", "+  onLoad: function (q) {", "+    this.setData({ lite: U.lite() });", "+    require('../../utils/todolocate.js').locateFromQuery('unitstock', q);   // F2-02：服务通知直达，落钥匙", "+    this._bizType = q && q.bizType ? String(q.bizType) : ''; this._bizId = q && q.bizId ? decodeURIComponent(String(q.bizId)) : '';", "+  },", "+    const loc = require('../../utils/todolocate.js').takeLocate('unitstock');   // F2-02：寄存入库／出库单通知直达详情（更正单 usf 另有页，不在此开）", "+    if (loc && loc.open && this._bizType === 'us' && this._bizId) require('../../utils/todolocate.js').openAfterFocus('unitstock', loc, loc.codes[0], '/pages/unitstock/detail?id=' + encodeURIComponent(this._bizId));"];
const RM = "@media (prefers-reduced-motion:reduce){ .page view,.page text,.page image{animation-duration:.001s !important;animation-delay:0s !important;animation-iteration-count:1 !important;transition-property:opacity !important;transition-duration:120ms !important;} .page{animation:rmin 180ms ease both;} }";
const git = a => cp.execSync('git ' + a, { cwd: ROOT, maxBuffer: 1 << 26 }).toString();
// 2026-10-25 问113-C/D（09398767／752f7d81）按规范只改了 wxss 里的 border-radius、font-size 两项值（已逐文件核：改动行去掉这两项后与原行逐字相同）；
// 比对前两边都去掉这两项声明再 diff，其余一字不差仍照红（判定不放宽，只让这两项值不再算差异）
const os = require('os'), fs = require('fs');
const strip = t => t.split('\n').map(l => l.replace(/(border-radius|font-size)\s*:\s*[^;}]*;?/g, '')).join('\n');
const lines = f => {
  if (!/\.wxss$/.test(f)) return git('diff -U0 ' + NEWB + ' -- ' + D + f).split('\n').filter(l => /^[-+]/.test(l) && !/^(---|\+\+\+)/.test(l));
  const a = path.join(os.tmpdir(), 'usp_a_' + process.pid + '_' + f), b = path.join(os.tmpdir(), 'usp_b_' + process.pid + '_' + f);
  fs.writeFileSync(a, strip(git('show ' + NEWB + ':' + D + f))); fs.writeFileSync(b, strip(fs.readFileSync(path.join(ROOT, D + f), 'utf8')));
  let out = ''; try { out = cp.execSync('git diff --no-index -U0 ' + a + ' ' + b, { cwd: ROOT, maxBuffer: 1 << 26 }).toString(); } catch (e) { out = e.stdout ? e.stdout.toString() : ''; }
  try { fs.unlinkSync(a); fs.unlinkSync(b); } catch (e) {}
  return out.split('\n').filter(l => /^[-+]/.test(l) && !/^(---|\+\+\+)/.test(l));
};
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// 问139（用户 10-25 定：盘螺不设件数，出库以闻喜库填数为准）在寄存货页新增的差异，逐行原文／新文逐字登记（判定仍逐字，不放宽）；
// 每个文件的数组 = 该文件对 ff8f10aa 的全部差异行（含此前已登记的 require 路径、fade-blur 行），按 git diff -U0 出现顺序。
const P139 = {
  'apply.js': [
    "-const U = require('../../utils/unitStock.js');",
    "+const U = require('./unitStock.js');",
    "+const { isCoil } = require('../../utils/speckey.js');   // 问139：盘螺不设件数",
    "-function blank() { return { spec: '', pieces: '', weight: '' }; }",
    "+function blank() { return { spec: '', coil: false, pieces: '', weight: '' }; }",
    "+    const coil = isCoil(spec);   // 问139：盘螺行不要件数、不校验件数",
    "-    if (!String(r.pieces || '').trim() || !(Number.isSafeInteger(p) && p >= 0)) return { err: '第 ' + (i + 1) + ' 行件数要是整数' };",
    "+    if (!coil && (!String(r.pieces || '').trim() || !(Number.isSafeInteger(p) && p >= 0))) return { err: '第 ' + (i + 1) + ' 行件数要是整数' };",
    "-    if (!p && !Math.round(w * 1000)) return { err: '第 ' + (i + 1) + ' 行件数吨数不能都是 0' };",
    "-    rows.push({ spec: spec, pieces: p, weight: Math.round(w * 1000) / 1000 });",
    "+    if (!coil && !p && !Math.round(w * 1000)) return { err: '第 ' + (i + 1) + ' 行件数吨数不能都是 0' };",
    "+    if (coil && !Math.round(w * 1000)) return { err: '第 ' + (i + 1) + ' 行吨数不能是 0' };",
    "+    rows.push({ spec: spec, pieces: coil ? 0 : p, weight: Math.round(w * 1000) / 1000 });",
    "-        rows: j.rows.length ? j.rows.map(function (r) { return { spec: String(r.spec || ''), pieces: r.pieces === null || r.pieces === undefined ? '' : String(r.pieces), weight: r.weight === null || r.weight === undefined ? '' : String(r.weight) }; }) : [blank()]",
    "+        rows: j.rows.length ? j.rows.map(function (r) { return { spec: String(r.spec || ''), coil: isCoil(r.spec), pieces: r.pieces === null || isCoil(r.spec) || r.pieces === undefined ? '' : String(r.pieces), weight: r.weight === null || r.weight === undefined ? '' : String(r.weight) }; }) : [blank()]",
    "-    this.setData({ ['rows[' + d.i + '].' + d.f]: e.detail.value });",
    "+    const set = { ['rows[' + d.i + '].' + d.f]: e.detail.value };",
    "+    if (d.f === 'spec') { set['rows[' + d.i + '].coil'] = isCoil(e.detail.value); if (isCoil(e.detail.value)) set['rows[' + d.i + '].pieces'] = ''; }   // 问139",
    "+    this.setData(set);"
  ],
  'detail.js': [
    "-const U = require('../../utils/unitStock.js');",
    "+const U = require('./unitStock.js');",
    "+const { isCoil } = require('../../utils/speckey.js');   // 问139：盘螺不设件数",
    "-      const rows = (j.rows || []).map(function (r) { return { spec: String(r.spec || ''), pieces: U.pcs(r.pieces), weight: U.tons(r.weight) }; });",
    "+      const rows = ((j.direction === 'out' && Array.isArray(j.actualRows) && j.actualRows.length) ? j.actualRows : (j.rows || [])).map(function (r) { return { spec: String(r.spec || ''), pieces: U.pcs(r.pieces), weight: U.tons(r.weight) }; });   // 问363：出库单闻喜库填了数后规格明细用闻喜库的数",
    "-          code: c.code, typeText: c.typeText, tons: c.tons, pieces: c.pieces, truck: c.truck, unit: c.unit, date: c.date, byName: c.byName,",
    "+          code: c.code, typeText: c.typeText, tons: c.tons, pieces: c.pieces, pcsOn: c.pcsOn, truck: c.truck, unit: c.unit, date: c.date, byName: c.byName,",
    "-      f.rows = (j.rows || []).map(function (r, i) { return { i: i, spec: String(r.spec || ''), gp: U.pcs(r.pieces), gw: U.tons(r.weight), p: '', w: '' }; });",
    "+      f.rows = (j.rows || []).map(function (r, i) { return { i: i, spec: String(r.spec || ''), coil: isCoil(r.spec), gp: U.pcs(r.pieces), gw: U.tons(r.weight), p: '', w: '' }; });",
    "-      f = { n: rs.length, tons: U.tons(U.sum(rs, 'weight')), pieces: U.pcs(U.sumInt(rs, 'pieces')) };",
    "+      f = { n: rs.length, tons: U.tons(U.sum(rs, 'weight')), pieces: U.pcs(U.sumInt(U.noCoil(rs), 'pieces')), pcsOn: U.noCoil(rs).length > 0 };",
    "-      f = { tons: U.tons(U.sum(left, 'weight')), pieces: U.pcs(U.sumInt(left, 'pieces')), photos: [], reason: '' };",
    "+      f = { tons: U.tons(U.sum(left, 'weight')), pieces: U.pcs(U.sumInt(U.noCoil(left), 'pieces')), pcsOn: U.noCoil(left).length > 0, photos: [], reason: '' };",
    "-        const r = f.rows[i], p = qtyOf(r.p, false), w = qtyOf(r.w, true);",
    "+        const r = f.rows[i], p = r.coil ? 0 : qtyOf(r.p, false), w = qtyOf(r.w, true);",
    "-        rows.push({ spec: r.spec, pieces: p, weight: w });",
    "+        rows.push({ spec: r.spec, pieces: r.coil ? 0 : p, weight: w });"
  ],
  'fixes.js': [
    "-const U = require('../../utils/unitStock.js');",
    "+const U = require('./unitStock.js');",
    "+const { isCoil } = require('../../utils/speckey.js');   // 问139：盘螺不设件数",
    "-    this.setData({ sh: 'fix', f: { refId: ref.refId, spec: ref.spec, reqId: req, bp: '…', bw: '…', p: '', w: '', reason: '', ok: false } });",
    "+    this.setData({ sh: 'fix', f: { refId: ref.refId, spec: ref.spec, coil: isCoil(ref.spec), reqId: req, bp: '…', bw: '…', p: '', w: '', reason: '', ok: false } });",
    "-      const p = qtyOf(f.p, false), w = qtyOf(f.w, true), why = String(f.reason || '').trim();",
    "+      const p = f.coil ? 0 : qtyOf(f.p, false), w = qtyOf(f.w, true), why = String(f.reason || '').trim();"
  ],
  'opening.js': [
    "-const U = require('../../utils/unitStock.js');",
    "+const U = require('./unitStock.js');",
    "+const { isCoil } = require('../../utils/speckey.js');   // 问139：盘螺不设件数",
    "-function blank() { return { spec: '', pieces: '', weight: '', reason: '' }; }",
    "+function blank() { return { spec: '', coil: false, pieces: '', weight: '', reason: '' }; }",
    "-  const p = Number(ps), w = Number(ws);",
    "+  const coil = isCoil(spec), p = coil ? 0 : Number(ps), w = Number(ws);   // 问139：盘螺不要件数",
    "-  if (!ps || !(Number.isSafeInteger(p) && p >= 0)) return { err: '件数要是整数' };",
    "+  if (!coil && (!ps || !(Number.isSafeInteger(p) && p >= 0))) return { err: '件数要是整数' };",
    "-  if (!p && !Math.round(w * 1000)) return { err: '件数吨数不能都是 0' };",
    "+  if (!p && !Math.round(w * 1000)) return { err: coil ? '吨数不能是 0' : '件数吨数不能都是 0' };",
    "-  const c = { spec: String(v.spec || ''), tons: U.tons(src.weight), pieces: U.pcs(src.pieces), date: U.md(v.at), byName: String(v.byName || '—'), unitName: String(v.unit || ''), reason: String(v.reason || ''), why: '', waitKey: '', waitVal: '' };",
    "+  const c = { spec: String(v.spec || ''), tons: U.tons(src.weight), pieces: U.pcs(src.pieces), coil: isCoil(v.spec), date: U.md(v.at), byName: String(v.byName || '—'), unitName: String(v.unit || ''), reason: String(v.reason || ''), why: '', waitKey: '', waitVal: '' };",
    "-  input: function (e) { const k = e.currentTarget.dataset.f, set = { ['f.' + k]: e.detail.value }; if (k === 'spec') { set.hasAcct = false; set.err = ''; } this.setData(set); },",
    "+  input: function (e) { const k = e.currentTarget.dataset.f, set = { ['f.' + k]: e.detail.value }; if (k === 'spec') { set.hasAcct = false; set.err = ''; set['f.coil'] = isCoil(e.detail.value); if (isCoil(e.detail.value)) set['f.pieces'] = ''; } this.setData(set); },",
    "-        if (b) set.bal = { spec: String(b.spec || v.spec || ''), pieces: U.pcs(b.bookPieces), book: U.tons(b.book), avail: U.tons(b.available) };",
    "+        if (b) set.bal = { spec: String(b.spec || v.spec || ''), coil: isCoil(b.spec || v.spec), pieces: U.pcs(b.bookPieces), book: U.tons(b.book), avail: U.tons(b.available) };",
    "-    this.setData({ mode: 'form', err: '', hasAcct: false, fresh: false, fixId: '', f: { spec: String(this.data.card.spec || ''), pieces: String(src.pieces === undefined ? '' : src.pieces), weight: String(src.weight === undefined ? '' : src.weight), reason: String(this.data.card.reason || '') }, card: null, rv: false, canRedo: false, bal: null });",
    "+    this.setData({ mode: 'form', err: '', hasAcct: false, fresh: false, fixId: '', f: { spec: String(this.data.card.spec || ''), coil: isCoil(this.data.card.spec), pieces: String(src.pieces === undefined || isCoil(this.data.card.spec) ? '' : src.pieces), weight: String(src.weight === undefined ? '' : src.weight), reason: String(this.data.card.reason || '') }, card: null, rv: false, canRedo: false, bal: null });"
  ],
  'apply.wxml': [
    "-      <view class=\"field\"><text class=\"fl\">件数</text><input cursor-spacing=\"100\" type=\"number\" value=\"{{item.pieces}}\" data-i=\"{{index}}\" data-f=\"pieces\" bindinput=\"rowInput\" placeholder=\"件数\" /></view>",
    "+      <view class=\"field\" wx:if=\"{{!item.coil}}\"><text class=\"fl\">件数</text><input cursor-spacing=\"100\" type=\"number\" value=\"{{item.pieces}}\" data-i=\"{{index}}\" data-f=\"pieces\" bindinput=\"rowInput\" placeholder=\"件数\" /></view>",
    "-  <fade-blur anchor=\"132\" />",
    "+  <fade-blur wx:if=\"{{reState === 'ok'}}\" anchor=\"116\" />"
  ],
  'detail.wxml': [
    "-      <view class=\"cbot\"><text>{{d.unit}}</text><text>{{d.pieces}} 件</text></view>",
    "+      <view class=\"cbot\"><text>{{d.unit}}</text><text wx:if=\"{{d.pcsOn}}\">{{d.pieces}} 件</text></view>",
    "-    <view class=\"nmg stg\"><view class=\"nmc\"><text class=\"nmk\">件数</text><text class=\"nmv\">{{d.pieces}}<text class=\"nmu\">件</text></text></view><view class=\"nmc\"><text class=\"nmk\">吨数</text><text class=\"nmv\">{{d.tons}}<text class=\"nmu\">吨</text></text></view><view class=\"nmc\" wx:if=\"{{d.out}}\"><text class=\"nmk\">已发</text><text class=\"nmv\">{{d.sent}}<text class=\"nmu\" wx:if=\"{{d.sent !== '—'}}\">吨</text></text></view></view>",
    "+    <view class=\"nmg stg\"><view class=\"nmc\" wx:if=\"{{d.pcsOn}}\"><text class=\"nmk\">件数</text><text class=\"nmv\">{{d.pieces}}<text class=\"nmu\">件</text></text></view><view class=\"nmc\"><text class=\"nmk\">吨数</text><text class=\"nmv\">{{d.tons}}<text class=\"nmu\">吨</text></text></view><view class=\"nmc\" wx:if=\"{{d.out}}\"><text class=\"nmk\">已发</text><text class=\"nmv\">{{d.sent}}<text class=\"nmu\" wx:if=\"{{d.sent !== '—'}}\">吨</text></text></view></view>",
    "-<fade-blur anchor=\"132\" />",
    "+<fade-blur wx:if=\"{{state === 'ok' && dock}}\" anchor=\"144\" />",
    "-        <view class=\"qs\"><text class=\"qn\">{{item.spec}}</text><view class=\"qc\"><text class=\"gl\">申请件数</text><text class=\"qv\">{{item.gp}}<text class=\"u\">件</text></text></view><view class=\"qc\"><text class=\"gl\">申请吨数</text><text class=\"qv\">{{item.gw}}<text class=\"u\">吨</text></text></view></view>",
    "-        <view class=\"qi\"><input cursor-spacing=\"100\" type=\"number\" placeholder=\"件数\" value=\"{{item.p}}\" data-i=\"{{index}}\" data-f=\"p\" bindinput=\"onCin\" /><text class=\"u\">件</text></view>",
    "+        <view class=\"qs\"><text class=\"qn\">{{item.spec}}</text><view class=\"qc\" wx:if=\"{{!item.coil}}\"><text class=\"gl\">申请件数</text><text class=\"qv\">{{item.gp}}<text class=\"u\">件</text></text></view><view class=\"qc\"><text class=\"gl\">申请吨数</text><text class=\"qv\">{{item.gw}}<text class=\"u\">吨</text></text></view></view>",
    "+        <view class=\"qi\" wx:if=\"{{!item.coil}}\"><input cursor-spacing=\"100\" type=\"number\" placeholder=\"件数\" value=\"{{item.p}}\" data-i=\"{{index}}\" data-f=\"p\" bindinput=\"onCin\" /><text class=\"u\">件</text></view>",
    "-    <view class=\"cells\" wx:if=\"{{sh === 'exp' || sh === 'cout' || sh === 'cancel'}}\"><view class=\"cell\"><text class=\"gl\">规格</text><text class=\"qv\">{{f.n}}<text class=\"u\">项</text></text></view><view class=\"cell\"><text class=\"gl\">件数</text><text class=\"qv\">{{f.pieces}}<text class=\"u\">件</text></text></view><view class=\"cell\"><text class=\"gl\">吨数</text><text class=\"qv\">{{f.tons}}<text class=\"u\">吨</text></text></view></view>",
    "+    <view class=\"cells\" wx:if=\"{{sh === 'exp' || sh === 'cout' || sh === 'cancel'}}\"><view class=\"cell\"><text class=\"gl\">规格</text><text class=\"qv\">{{f.n}}<text class=\"u\">项</text></text></view><view class=\"cell\" wx:if=\"{{f.pcsOn}}\"><text class=\"gl\">件数</text><text class=\"qv\">{{f.pieces}}<text class=\"u\">件</text></text></view><view class=\"cell\"><text class=\"gl\">吨数</text><text class=\"qv\">{{f.tons}}<text class=\"u\">吨</text></text></view></view>",
    "-      <view class=\"cells\"><view class=\"cell\"><text class=\"gl\">余量</text><text class=\"qv\">{{f.tons}}<text class=\"u\">吨</text></text></view><view class=\"cell\"><text class=\"gl\">余件</text><text class=\"qv\">{{f.pieces}}<text class=\"u\">件</text></text></view></view>",
    "+      <view class=\"cells\"><view class=\"cell\"><text class=\"gl\">余量</text><text class=\"qv\">{{f.tons}}<text class=\"u\">吨</text></text></view><view class=\"cell\" wx:if=\"{{f.pcsOn}}\"><text class=\"gl\">余件</text><text class=\"qv\">{{f.pieces}}<text class=\"u\">件</text></text></view></view>"
  ],
  'fixes.wxml': [
    "-<fade-blur anchor=\"88\" />",
    "+<fade-blur wx:if=\"{{state === 'ok' && canFix}}\" anchor=\"112\" />",
    "-      <view class=\"nq\"><view class=\"nc\"><text class=\"gl\">账面件数</text><text class=\"gv\">{{f.bp}}<text class=\"u\">件</text></text></view><view class=\"nc\"><text class=\"gl\">账面吨数</text><text class=\"gv\">{{f.bw}}<text class=\"u\">吨</text></text></view></view>",
    "-      <view class=\"qi2\"><input cursor-spacing=\"100\" type=\"number\" placeholder=\"更正后件数\" value=\"{{f.p}}\" data-k=\"p\" bindinput=\"onText\" /><text class=\"u\">件</text></view>",
    "+      <view class=\"nq\"><view class=\"nc\" wx:if=\"{{!f.coil}}\"><text class=\"gl\">账面件数</text><text class=\"gv\">{{f.bp}}<text class=\"u\">件</text></text></view><view class=\"nc\"><text class=\"gl\">账面吨数</text><text class=\"gv\">{{f.bw}}<text class=\"u\">吨</text></text></view></view>",
    "+      <view class=\"qi2\" wx:if=\"{{!f.coil}}\"><input cursor-spacing=\"100\" type=\"number\" placeholder=\"更正后件数\" value=\"{{f.p}}\" data-k=\"p\" bindinput=\"onText\" /><text class=\"u\">件</text></view>"
  ],
  'index.wxml': [
    "-          <view class=\"cell\"><text class=\"cl\">件数</text><text class=\"cv\">{{item.bookPieces}}<text class=\"u\">件</text></text></view>",
    "+          <view class=\"cell\" wx:if=\"{{!item.coil}}\"><text class=\"cl\">件数</text><text class=\"cv\">{{item.bookPieces}}<text class=\"u\">件</text></text></view>",
    "-          <view class=\"cell\"><text class=\"cl\">件数</text><text class=\"cv\">{{item.pieces}}<text class=\"u\">件</text></text></view>",
    "+          <view class=\"cell\" wx:if=\"{{!item.coil}}\"><text class=\"cl\">件数</text><text class=\"cv\">{{item.pieces}}<text class=\"u\">件</text></text></view>",
    "-  <fade-blur anchor=\"132\" />",
    "+  <fade-blur wx:if=\"{{seg === 'bal' && (canSubmit || canOpen)}}\" anchor=\"116\" />"
  ],
  'opening.wxml': [
    "-      <view class=\"fd\"><text class=\"l\">件数</text><input class=\"i\" cursor-spacing=\"100\" type=\"number\" value=\"{{f.pieces}}\" data-f=\"pieces\" bindinput=\"input\" placeholder=\"件数\" placeholder-class=\"ph\" /><text class=\"e\">件</text></view>",
    "+      <view class=\"fd\" wx:if=\"{{!f.coil}}\"><text class=\"l\">件数</text><input class=\"i\" cursor-spacing=\"100\" type=\"number\" value=\"{{f.pieces}}\" data-f=\"pieces\" bindinput=\"input\" placeholder=\"件数\" placeholder-class=\"ph\" /><text class=\"e\">件</text></view>",
    "-          <view class=\"cc\"><text class=\"k\">件数</text><text class=\"v\">{{card.pieces}}<text class=\"un\">件</text></text></view>",
    "+          <view class=\"cc\" wx:if=\"{{!card.coil}}\"><text class=\"k\">件数</text><text class=\"v\">{{card.pieces}}<text class=\"un\">件</text></text></view>",
    "-            <view class=\"cc\"><text class=\"k\">件数</text><text class=\"v\">{{bal.pieces}}<text class=\"un\">件</text></text></view>",
    "+            <view class=\"cc\" wx:if=\"{{!bal.coil}}\"><text class=\"k\">件数</text><text class=\"v\">{{bal.pieces}}<text class=\"un\">件</text></text></view>",
    "-<fade-blur anchor=\"132\" />",
    "+<fade-blur wx:if=\"{{mode === 'form' || (mode === 'card' && state === 'ok' && (fresh || canRedo || rv))}}\" anchor=\"116\" />"
  ],
  'orders.wxml': [
    "-        <view class=\"cell\"><text class=\"cl\">件数</text><text class=\"cv\">{{item.pieces}}<text class=\"u\">件</text></text></view>",
    "+        <view class=\"cell\" wx:if=\"{{item.pcsOn}}\"><text class=\"cl\">件数</text><text class=\"cv\">{{item.pieces}}<text class=\"u\">件</text></text></view>"
  ],
};
// 2026-11-16 问1093-17 退回一 审核授权（d2198 重钉）：index.wxml 一份只换指纹，判据不变；出处 7228e9a78（问1093-25 问1043 操作钮去文字改中性玻璃圆钮）；上一钉 index.wxml 97e45e61…
// 2026-11-15 问1081-45 d2198 重钉：detail.js／apply.wxml／apply.wxss 三份在 P139／问384 登记行之外，另有已提交的授权改动，现逐行原文／新文逐字登记（整份相等，多一行少一行即红；P139 与问384 原登记行全部仍在其中）：
//   detail.js：1c4171928（问1004-128，data 首项 nm＝bookunits.DISPLAY，去手写单位名）；
//   apply.wxml：2372779bc（问807 增加规格改遮罩图标）、476af8a0e（问814）、eb78eeab8／81e67f92c（问395 二轮 G3：chip→upill、bt→bmsg）；
//   apply.wxss：同上 chip→upill、bt→bmsg，及 b191a08bd（问1061-03 .btn.main 改染色玻璃＋var(--cel-ink)）。
const W1081 = {
  'detail.js': [
    "-const U = require('../../utils/unitStock.js');",
    "+const U = require('./unitStock.js');",
    "+const { isCoil } = require('../../utils/speckey.js');   // 问139：盘螺不设件数",
    "-  data: { lite: false, state: 'wait', d: null, ops: [], prog: [], dock: null, sh: '', saving: false, f: {} },",
    "+  data: { nm: require('../../utils/bookunits.js').DISPLAY, lite: false, state: 'wait', d: null, ops: [], prog: [], dock: null, sh: '', saving: false, f: {} },",
    "-      const rows = (j.rows || []).map(function (r) { return { spec: String(r.spec || ''), pieces: U.pcs(r.pieces), weight: U.tons(r.weight) }; });",
    "+      const rows = ((j.direction === 'out' && Array.isArray(j.actualRows) && j.actualRows.length) ? j.actualRows : (j.rows || [])).map(function (r) { return { spec: String(r.spec || ''), pieces: U.pcs(r.pieces), weight: U.tons(r.weight) }; });   // 问363：出库单闻喜库填了数后规格明细用闻喜库的数",
    "-          code: c.code, typeText: c.typeText, tons: c.tons, pieces: c.pieces, truck: c.truck, unit: c.unit, date: c.date, byName: c.byName,",
    "+          code: c.code, typeText: c.typeText, tons: c.tons, pieces: c.pieces, pcsOn: c.pcsOn, truck: c.truck, unit: c.unit, date: c.date, byName: c.byName,",
    "-      f.rows = (j.rows || []).map(function (r, i) { return { i: i, spec: String(r.spec || ''), gp: U.pcs(r.pieces), gw: U.tons(r.weight), p: '', w: '' }; });",
    "+      f.rows = (j.rows || []).map(function (r, i) { return { i: i, spec: String(r.spec || ''), coil: isCoil(r.spec), gp: U.pcs(r.pieces), gw: U.tons(r.weight), p: '', w: '' }; });",
    "-      f = { n: rs.length, tons: U.tons(U.sum(rs, 'weight')), pieces: U.pcs(U.sumInt(rs, 'pieces')) };",
    "+      f = { n: rs.length, tons: U.tons(U.sum(rs, 'weight')), pieces: U.pcs(U.sumInt(U.noCoil(rs), 'pieces')), pcsOn: U.noCoil(rs).length > 0 };",
    "-      f = { tons: U.tons(U.sum(left, 'weight')), pieces: U.pcs(U.sumInt(left, 'pieces')), photos: [], reason: '' };",
    "+      f = { tons: U.tons(U.sum(left, 'weight')), pieces: U.pcs(U.sumInt(U.noCoil(left), 'pieces')), pcsOn: U.noCoil(left).length > 0, photos: [], reason: '' };",
    "-        const r = f.rows[i], p = qtyOf(r.p, false), w = qtyOf(r.w, true);",
    "+        const r = f.rows[i], p = r.coil ? 0 : qtyOf(r.p, false), w = qtyOf(r.w, true);",
    "-        rows.push({ spec: r.spec, pieces: p, weight: w });",
    "+        rows.push({ spec: r.spec, pieces: r.coil ? 0 : p, weight: w });"
  ],
  'apply.wxml': [
    "-  <view class=\"chip\"><text>{{unit || '—'}}</text></view>",
    "-  <view class=\"bad\" wx:if=\"{{reState === 'fail'}}\"><text class=\"bt\">读取失败</text><text class=\"rf\" bindtap=\"retry\">重试</text></view>",
    "-  <view class=\"bad\" wx:if=\"{{reState === 'no'}}\"><text class=\"bt\">无权限</text></view>",
    "+  <view class=\"upill\"><text>{{unit || '—'}}</text></view>",
    "+  <view class=\"bad\" wx:if=\"{{reState === 'fail'}}\"><text class=\"bmsg\">读取失败</text><text class=\"rf\" bindtap=\"retry\">重试</text></view>",
    "+  <view class=\"bad\" wx:if=\"{{reState === 'no'}}\"><text class=\"bmsg\">无权限</text></view>",
    "-      <view class=\"field\"><text class=\"fl\">件数</text><input cursor-spacing=\"100\" type=\"number\" value=\"{{item.pieces}}\" data-i=\"{{index}}\" data-f=\"pieces\" bindinput=\"rowInput\" placeholder=\"件数\" /></view>",
    "+      <view class=\"field\" wx:if=\"{{!item.coil}}\"><text class=\"fl\">件数</text><input cursor-spacing=\"100\" type=\"number\" value=\"{{item.pieces}}\" data-i=\"{{index}}\" data-f=\"pieces\" bindinput=\"rowInput\" placeholder=\"件数\" /></view>",
    "-    <view class=\"add\" bindtap=\"addRow\">＋ 增加规格</view>",
    "+    <view class=\"add\" bindtap=\"addRow\"><text class=\"zp\"></text> 增加规格</view>",
    "-  <fade-blur anchor=\"132\" />",
    "+  <fade-blur wx:if=\"{{reState === 'ok'}}\" anchor=\"116\" />"
  ],
  'apply.wxss': [
    "-.chip{ display:inline-block; margin:0 16rpx 32rpx; padding:8rpx 32rpx;   color:var(--ink); background:rgba(255,255,255,.7); box-shadow:0 0 0 1rpx rgba(120,108,92,.18); }",
    "+.upill{ display:inline-block; margin:0 16rpx 32rpx; padding:8rpx 32rpx;   color:var(--ink); background:rgba(255,255,255,.7); box-shadow:0 0 0 1rpx rgba(120,108,92,.18); }",
    "-.btn.main{ background:linear-gradient(180deg,#8FA08C,#6E8270); color:var(--ondark); box-shadow:0 10rpx 30rpx -10rpx rgba(60,50,40,.2); }",
    "+.btn.main{ color:var(--cel-ink); background:var(--kbp); box-shadow:var(--kshp); }",
    "-.lite .chip{ box-shadow:none; border:1rpx solid #D9D5CC; background:#FAF8F4; }",
    "-.lite .btn.main{ background:#5E7260; box-shadow:none; }",
    "+.lite .upill{ box-shadow:none; border:1rpx solid #D9D5CC; background:#FAF8F4; }",
    "-.bad .bt{ flex:1; }",
    "+.bad .bmsg{ flex:1; }",
    "+@media (prefers-reduced-motion:reduce){ .page view,.page text,.page image{animation-duration:.001s !important;animation-delay:0s !important;animation-iteration-count:1 !important;transition-property:opacity !important;transition-duration:120ms !important;} .page{animation:rmin 180ms ease both;} }",
    "+",
    "+/* 问384-5：输入框撑满行高 96rpx、删除本行热区 ≥88rpx；长文字换行不出页宽 */",
    "+.field input{ height:96rpx; min-width:0; }",
    "+.fl{ flex:none; }",
    "+.del{ min-height:88rpx; line-height:88rpx; box-sizing:border-box; padding:0; }",
    "+.add{ min-height:88rpx; box-sizing:border-box; }"
  ]
};
// 2026-11-15 问1089-05 重钉：apply.js／apply.wxml／apply.json 在 P139／W1081 登记行之外，另有问1089-02（审核令已批）的改动，现逐行原文／新文逐字登记（整份相等，多一行少一行即红）：
//   入库确认半屏（apply.js 的 cfOpen／cfRows／cfBack／cfOk 与 submit 前升半屏；apply.wxml 的 sheet＋inconfirm；apply.json 登记 sheet、inconfirm 两个组件）、
//   单位显示名（apply.js 引 bookunits.DISPLAY 出 unitShow；apply.wxml 的 upill 与 inconfirm 用 unitShow）。其余登记行（问139、问1081-45）原样都在。
// 2026-11-15 问1089-15：问1089-11 去掉 apply.wxml 确认半屏 sheet 上的 hide-close（d6400 口径：确认半屏自带「返回修改」，宿主不传 hide-close），下面 W1089 的 sheet 行逐字同步，其余行不动，判据不变。
const W1089 = {
  "apply.js": [
    "-const U = require('../../utils/unitStock.js');",
    "+const U = require('./unitStock.js');",
    "+const { isCoil } = require('../../utils/speckey.js');   // 问139：盘螺不设件数",
    "+const BU = require('../../utils/bookunits.js');",
    "+const unitShow = u => BU.DISPLAY[u] || String(u || '');   // 问1015：本部叫「物贸本部」",
    "-function blank() { return { spec: '', pieces: '', weight: '' }; }",
    "+function blank() { return { spec: '', coil: false, pieces: '', weight: '' }; }",
    "+    const coil = isCoil(spec);   // 问139：盘螺行不要件数、不校验件数",
    "-    if (!String(r.pieces || '').trim() || !(Number.isSafeInteger(p) && p >= 0)) return { err: '第 ' + (i + 1) + ' 行件数要是整数' };",
    "+    if (!coil && (!String(r.pieces || '').trim() || !(Number.isSafeInteger(p) && p >= 0))) return { err: '第 ' + (i + 1) + ' 行件数要是整数' };",
    "-    if (!p && !Math.round(w * 1000)) return { err: '第 ' + (i + 1) + ' 行件数吨数不能都是 0' };",
    "-    rows.push({ spec: spec, pieces: p, weight: Math.round(w * 1000) / 1000 });",
    "+    if (!coil && !p && !Math.round(w * 1000)) return { err: '第 ' + (i + 1) + ' 行件数吨数不能都是 0' };",
    "+    if (coil && !Math.round(w * 1000)) return { err: '第 ' + (i + 1) + ' 行吨数不能是 0' };",
    "+    rows.push({ spec: spec, pieces: coil ? 0 : p, weight: Math.round(w * 1000) / 1000 });",
    "-  data: { lite: false, dir: 'in', unit: '', truck: '', driver: '', driverPhone: '', billNo: '', rows: [blank()], saving: false, overMsg: '', re: '', reState: 'wait' },",
    "+  data: { lite: false, dir: 'in', unit: '', unitShow: '', cfOpen: false, cfRows: [], truck: '', driver: '', driverPhone: '', billNo: '', rows: [blank()], saving: false, overMsg: '', re: '', reState: 'wait' },",
    "-    this.setData({ lite: U.lite(), dir: dir, unit: decodeURIComponent(q.unit || ''), re: re, reState: 'wait', truck: '', driver: '', driverPhone: '', billNo: '', rows: [blank()], saving: false, overMsg: '' });",
    "+    this.setData({ lite: U.lite(), dir: dir, unit: decodeURIComponent(q.unit || ''), unitShow: unitShow(decodeURIComponent(q.unit || '')), re: re, reState: 'wait', truck: '', driver: '', driverPhone: '', billNo: '', rows: [blank()], saving: false, overMsg: '' });",
    "-        if (Array.isArray(us) && us.length && cp.submit === true && cp.opening === true) { me.setData({ unit: us[0] }); return me.loadCaps(); }",
    "+        if (Array.isArray(us) && us.length && cp.submit === true && cp.opening === true) { me.setData({ unit: us[0], unitShow: unitShow(us[0]) }); return me.loadCaps(); }",
    "-        reState: 'ok', dir: j.direction === 'out' ? 'out' : 'in', unit: String(j.unit || me.data.unit || ''),",
    "+        reState: 'ok', dir: j.direction === 'out' ? 'out' : 'in', unit: String(j.unit || me.data.unit || ''), unitShow: unitShow(String(j.unit || me.data.unit || '')),",
    "-        rows: j.rows.length ? j.rows.map(function (r) { return { spec: String(r.spec || ''), pieces: r.pieces === null || r.pieces === undefined ? '' : String(r.pieces), weight: r.weight === null || r.weight === undefined ? '' : String(r.weight) }; }) : [blank()]",
    "+        rows: j.rows.length ? j.rows.map(function (r) { return { spec: String(r.spec || ''), coil: isCoil(r.spec), pieces: r.pieces === null || isCoil(r.spec) || r.pieces === undefined ? '' : String(r.pieces), weight: r.weight === null || r.weight === undefined ? '' : String(r.weight) }; }) : [blank()]",
    "-    this.setData({ ['rows[' + d.i + '].' + d.f]: e.detail.value });",
    "+    const set = { ['rows[' + d.i + '].' + d.f]: e.detail.value };",
    "+    if (d.f === 'spec') { set['rows[' + d.i + '].coil'] = isCoil(e.detail.value); if (isCoil(e.detail.value)) set['rows[' + d.i + '].pieces'] = ''; }   // 问139",
    "+    this.setData(set);",
    "+  cfBack: function () { this.setData({ cfOpen: false }); },",
    "+  cfOk: function () { if (this.data.saving) return; this.setData({ cfOpen: false }); this._cfGo = true; this.submit(); },",
    "+    // 问1015／问1027：入库申请提交前升「确认入库」半屏（单位大块＋规格｜吨）；确认后才提交，返回修改回到表单",
    "+    if (d.dir === 'in' && !this._cfGo) {",
    "+      this.setData({ cfOpen: true, cfRows: b.rows.map(function (r) { return { spec: r.spec, tons: Number(r.weight).toFixed(3) }; }) });",
    "+      return;",
    "+    }",
    "+    this._cfGo = false;"
  ],
  "apply.wxml": [
    "-  <view class=\"chip\"><text>{{unit || '—'}}</text></view>",
    "-  <view class=\"bad\" wx:if=\"{{reState === 'fail'}}\"><text class=\"bt\">读取失败</text><text class=\"rf\" bindtap=\"retry\">重试</text></view>",
    "-  <view class=\"bad\" wx:if=\"{{reState === 'no'}}\"><text class=\"bt\">无权限</text></view>",
    "+  <view class=\"upill\"><text>{{unitShow || '—'}}</text></view>",
    "+  <view class=\"bad\" wx:if=\"{{reState === 'fail'}}\"><text class=\"bmsg\">读取失败</text><text class=\"rf\" bindtap=\"retry\">重试</text></view>",
    "+  <view class=\"bad\" wx:if=\"{{reState === 'no'}}\"><text class=\"bmsg\">无权限</text></view>",
    "-      <view class=\"field\"><text class=\"fl\">件数</text><input cursor-spacing=\"100\" type=\"number\" value=\"{{item.pieces}}\" data-i=\"{{index}}\" data-f=\"pieces\" bindinput=\"rowInput\" placeholder=\"件数\" /></view>",
    "+      <view class=\"field\" wx:if=\"{{!item.coil}}\"><text class=\"fl\">件数</text><input cursor-spacing=\"100\" type=\"number\" value=\"{{item.pieces}}\" data-i=\"{{index}}\" data-f=\"pieces\" bindinput=\"rowInput\" placeholder=\"件数\" /></view>",
    "-    <view class=\"add\" bindtap=\"addRow\">＋ 增加规格</view>",
    "+    <view class=\"add\" bindtap=\"addRow\"><text class=\"zp\"></text> 增加规格</view>",
    "-  <fade-blur anchor=\"132\" />",
    "+  <fade-blur wx:if=\"{{reState === 'ok'}}\" anchor=\"116\" />",
    "+  <sheet neutral=\"{{true}}\" lite=\"{{lite}}\" show=\"{{cfOpen}}\" title=\"确认入库\" has-foot=\"{{false}}\" mask-close=\"{{false}}\" bind:close=\"cfBack\">",
    "+    <inconfirm unit=\"{{unitShow}}\" rows=\"{{cfRows}}\" busy=\"{{saving}}\" lite=\"{{lite}}\" bind:back=\"cfBack\" bind:ok=\"cfOk\" />",
    "+  </sheet>"
  ],
  "apply.json": [
    "-  \"usingComponents\": {\"fade-blur\": \"/components/fade-blur/index\"}",
    "+  \"usingComponents\": {\"sheet\": \"/components/sheet/index\", \"inconfirm\": \"/components/inconfirm/index\", \"fade-blur\": \"/components/fade-blur/index\"}"
  ]
};
const EXPECT = {
  'apply.js': W1089['apply.js'], 'detail.js': W1081['detail.js'], 'fixes.js': P139['fixes.js'],
  'opening.js': P139['opening.js'], 'orders.js': ['-' + REQ_OLD, '+' + REQ_NEW],
  'apply.wxml': W1089['apply.wxml'], 'apply.json': W1089['apply.json'],
  // 问384 换钉：apply.wxss 另登记 5 行（输入框 96rpx、删除热区 88rpx），判据不变
  'apply.wxss': W1081['apply.wxss'],
};
const P384 = ['+' + RM, '+', '+/* 问384-5：输入框撑满行高 96rpx、删除本行热区 ≥88rpx；长文字换行不出页宽 */', '+.field input{ height:96rpx; min-width:0; }', '+.fl{ flex:none; }', '+.del{ min-height:88rpx; line-height:88rpx; box-sizing:border-box; padding:0; }', '+.add{ min-height:88rpx; box-sizing:border-box; }'];   // 问384 原登记 7 行，须全部仍在 W1081 内（见 checks）
// 2026-10-31 问347② 寄存货第三版（用户逐帧批过的 19 帧）整页重写 index／owners／detail／orders／fixes／opening 六页的 wxml／wxss 与 index.js、owners.js，
// 新增共享样式 n347.wxss。这些文件已不是 ff8f10aa 的「逐行差异」可描述的改动，改按内容指纹钉死（sha256，改一个字符即红，比逐行登记更严）；
// 同时保留问139（盘螺不设件数）、fade-blur 带上沿、reduced-motion 三类旧判据为文本断言，不放宽。指纹由 lab/d5040 的同一份内容落定后一次算出（问383-1 index.js 合计取全后重算一次，判据不变）。
// 2026-11-01 问384 换钉：detail.wxml（底栏换行类名、正文让位类名）、fixes.wxss（.qi2 高 88rpx）只换指纹，判据不变；上一钉 detail.wxml 3a13ffb2…、fixes.wxss ea1f6827…
// 2026-11-05 问589 d720 换钉：七份 wxss（index／owners／detail／fixes／opening／orders／n347）去死样式，只删不增，改前改后 375 渲染逐像素一致；只换指纹，判据不变；上一钉 index.wxss a4cf6340…、owners.wxss dcb65cca…、detail.wxss e89769f2…、fixes.wxss 14c4ae9d…、opening.wxss d72fe722…、orders.wxss f8ce7485…、n347.wxss 495f2072…
// 2026-11-13 问1028 换钉：七份 wxss 只把青底上的青字色（#1F5A5C 等字面色）换成 var(--cel-ink)（＝#4A4F4E 深灰），不增删规则、不动结构与动效；只换指纹，判据不变
// 2026-11-14 问1061-03 换钉：detail／fixes／opening／orders／n347 五份 wxss 删无字宿主死规则（.n3-av*、.n3-hk i、.lite .db.yes、.lite .ft .bt.main），.dav／.forr.on 与 apply .btn.main 改染色玻璃＋var(--cel-ink)；只换指纹，判据不变
// 11-13 问1004-128：寄存货页 index/owners/detail 三 wxml 与 index/owners 两 js 去手写单位名（wxs 不写单位名，js 取 bookunits.DISPLAY 经 data nm 传入），只换这五份指纹，判据不变
// 2026-11-15 问1081-45 d2198 重钉：fixes／opening／orders 三份 wxml 只换指纹，判据不变；出处 2372779bc（问807 小图标换遮罩）、476af8a0e（问814 textarea，fixes）、eb78eeab8／81e67f92c（问395 二轮 G3）、dc65737e6（d2420 间距）；上一钉 fixes 2babd42e…、opening dea471ab…、orders 53deb2a0…
// 2026-11-17 问1144 重钉：寄存货页 index.js 只换指纹，判据不变；出处 8d45d011f（问1116＋06：UNITS 初始候选多扣 ORG_ALIAS 别名单位，改一行；依据问1085 分公司只留三家、d1793 US_1115 已同步重钉）；上一钉 89bfd745…
const SHA347 = {
  'index.js': '9bd276eb18056130d532fe0f0f9b12675919498c30062db2fd9c1bacc3938e00',
  'owners.js': '44cf948d1ec5d54e0466d460a205868227546ae2c307c6819a84b9baa42b22d0',
  'index.wxml': '46d4b35cf578f5605d14fd958394e5d5318a57dae4a292ec2e23d85935831cc5',
  'owners.wxml': 'cd142b521902de5ee46169058e5d41477fe39c353250e1af51f91f0b22b1681d',
  'detail.wxml': '6bed83fdb975928f667e335dfce395f74efd0bdcba8b279d9e9dcd614c2e1591',
  'fixes.wxml': 'a663a1f44597a39a48f59c13b79bba98359d5e17c725cf8338c15151b6412e10',
  'opening.wxml': 'bb7084bc0b6e15167206e7628ee3a633e2205d7bc28b7b258df544e8227ad256',
  'orders.wxml': 'f3436512448e389cb7ab9d59310a156513d401e307cc22571a1fff66ec2a644d',
  'index.wxss': '50d7c3e55acb2aa6cdf080a9372db4aa22a7264c212f7a8f9821ec3735558a11',
  'owners.wxss': 'b5261e4f62d45a4d332b5731200d125d61a87c8fa07b3c88d00a6ecc90120d66',
  'detail.wxss': '263b6029171661f8381d7b21b5015a7b4a8a82fd4aba508f2afbc08815b4f742',
  'fixes.wxss': '2cea7ef1343c46e30264c2bb00e56797b3c0ae4b61c8d5575c4265c3eabecdc2',
  'opening.wxss': '161547a28a7d43c3cd466913404195d9f53bae39446739665056d40fb9758ce2',
  'orders.wxss': '9b9c4c5882007dc20ec178be88bdab09bc2d5523de3cfaeabd0d36f8f78ff189',
  'n347.wxss': '61a79e502f0eceea56a260ac2a65a4b6bebd31bea8e933a5c572c511f271a5e0'
};
const KEEP347 = [
  ['index.wxml', /wx:if="\{\{!item\.coil\}\}"/, '问139 盘螺不显件数（index）'], ['index.wxml', /<fade-blur wx:if="\{\{seg === 'bal' && \(canSubmit \|\| canOpen\)\}\}" anchor="116" \/>/, 'fade-blur 带上沿（index）'],
  ['detail.wxml', /d\.pcsOn/, '问139（detail）'], ['detail.wxml', /<fade-blur wx:if="\{\{state === 'ok' && dock\}\}"/, 'fade-blur（detail）'],
  ['fixes.wxml', /wx:if="\{\{!f\.coil\}\}"/, '问139（fixes）'], ['fixes.wxml', /<fade-blur wx:if="\{\{state === 'ok' && canFix\}\}"/, 'fade-blur（fixes）'],
  ['opening.wxml', /wx:if="\{\{!card\.coil\}\}"/, '问139（opening 卡）'], ['opening.wxml', /wx:if="\{\{!bal\.coil\}\}"/, '问139（opening 结存）'], ['opening.wxml', /wx:if="\{\{!f\.coil\}\}"/, '问139（opening 表单）'],
  ['opening.wxml', /<fade-blur wx:if="\{\{mode === 'form' \|\| /, 'fade-blur（opening）'],
  ['orders.wxml', /item\.pcsOn/, '问139（orders）'],
  ['orders.wxss', /prefers-reduced-motion:reduce/, '减弱动效（orders）'], ['opening.wxss', /prefers-reduced-motion:reduce/, '减弱动效（opening）'], ['fixes.wxss', /prefers-reduced-motion:reduce/, '减弱动效（fixes）']
];
//  ⑥ 问139（用户 10-25 定：盘螺不设件数，出库以闻喜库填数为准）：apply／detail／fixes／opening 四个 js、apply／detail／fixes／index／opening／orders 六个 wxml、分包内 unitStock.js 多出盘螺不填件数的改动，逐行原文／新文逐字见 P139 与 unitStock.js 的 R139。
// 返回 [[名称, 是否通过], ...]
function checks() {
  const out = [];
  for (const f of Object.keys(EXPECT)) out.push(['寄存货页 ' + f + ' 对 ' + NEWB + ' 的差异恰为已登记行（原文／新文逐字）', eq(lines(f), EXPECT[f])]);
  out.push(['寄存货页 apply.wxss 的问384 原登记 7 行仍全在登记差异内', P384.every(l => EXPECT['apply.wxss'].includes(l))]);
  out.push(['寄存货页 apply.js 的问139 原登记行仍全在登记差异内', P139['apply.js'].every(l => EXPECT['apply.js'].includes(l))]);
  out.push(['寄存货页 apply.wxml 的问1081-45 原登记行除 upill 一行（改用 unitShow）外仍全在登记差异内', W1081['apply.wxml'].filter(l => l !== "+  <view class=\"upill\"><text>{{unit || '—'}}</text></view>").every(l => EXPECT['apply.wxml'].includes(l))]);
  out.push(['寄存货页 apply.wxml／detail.js 的问139 原登记行仍全在登记差异内', ['apply.wxml', 'detail.js'].every(f => P139[f].every(l => EXPECT[f].includes(l)))]);
  let cmp = false;
  try {
    const old = git('show a79007c4^:miniprogram/utils/unitStock.js');
    const now = require('fs').readFileSync(path.join(ROOT, D + 'unitStock.js'), 'utf8');
    // 问139（盘螺不设件数）在该文件的七处改动，逐处原文→新文逐字登记；每处必须恰命中一次，否则判不过
    const R139 = [
      ["const api = require('../../utils/api.js');\n", "const api = require('../../utils/api.js');\nconst { isCoil } = require('../../utils/speckey.js');   // 问139：盘螺不设件数，凡件数一律不含盘螺行\n"],
      ["function sumInt(rows, k) {", "function noCoil(rows) { return (Array.isArray(rows) ? rows : []).filter(function (r) { return !isCoil(r && r.spec); }); }   // 问139\nfunction sumInt(rows, k) {"],
      ["spec: String((b && b.spec) || ''), checking: checking,", "spec: String((b && b.spec) || ''), coil: isCoil(b && b.spec), checking: checking,"],
      ["tons: tons(sum(rows, 'weight')), pieces: pcs(sumInt(rows, 'pieces')),", "tons: tons(sum(rows, 'weight')), pieces: pcs(sumInt(noCoil(rows), 'pieces')), pcsOn: noCoil(rows).length > 0,"],
      ["  if (num(b.pieces) !== num(a.pieces)) cells.push(", "  if (!isCoil(f && f.spec) && num(b.pieces) !== num(a.pieces)) cells.push("],
      ["spec: String((l && l.spec) || ''), code: String((l && l.code) || ''),", "spec: String((l && l.spec) || ''), coil: isCoil(l && l.spec), code: String((l && l.code) || ''),"],
      ["ledgerRow: ledgerRow, read: read, pageRows: pageRows, lite: lite, sum: sum, sumInt: sumInt };", "ledgerRow: ledgerRow, read: read, pageRows: pageRows, lite: lite, sum: sum, sumInt: sumInt, noCoil: noCoil };"],
      ["  const first = rows[0] || {};\n", "  const first = rows[0] || {};\n  const shown = (j && j.direction === 'out' && Array.isArray(j.actualRows) && j.actualRows.length) ? j.actualRows : rows;\n"],
      ["    tons: tons(sum(rows, 'weight')), pieces: pcs(sumInt(noCoil(rows), 'pieces')), pcsOn: noCoil(rows).length > 0,\n", "    // 问363（用户：出库最后必须以闻喜库为准）：出库单闻喜库填了数（actualRows）后，吨数、件数一律用闻喜库填的数，不再用申请数；没填之前仍是申请数\n    tons: tons(sum(shown, 'weight')), pieces: pcs(sumInt(noCoil(shown), 'pieces')), pcsOn: noCoil(shown).length > 0,\n"],
      // 问1081-45 重钉（出处 e459f48a2 问385 G3 385-26：流水负重量符号，出库行重量取绝对值）：恰命中一次，多一处少一处即红
      ["pieces: pcs(l && l.pieces), weight: tons(l && l.weight), neg:", "pieces: pcs(l && l.pieces), weight: tons(num(l && l.weight) === null ? null : Math.abs(l.weight)), neg:"]
    ];
    let exp = old.replace("require('./api.js')", "require('../../utils/api.js')").replace("require('./lite.js')", "require('../../utils/lite.js')");
    let hit = true;
    R139.forEach(function (r) { if (exp.split(r[0]).length !== 2) hit = false; exp = exp.replace(r[0], function () { return r[1]; }); });
    cmp = hit && now === exp && now.length > 1000;
  } catch (e) { cmp = false; }
  out.push(['寄存货页 unitStock.js 与 a79007c4^ 的 utils/unitStock.js 逐字同（仅两处 require 路径）', cmp]);
  // 其余 wxss：去掉圆角／字号两项后仍须零差异
  // 2026-10-29 问163（单位对账选单位，用户令）新增 owners.{js,json,wxml,wxss}，工作区未提交、NEWB 无此文件；新增面只认这四个，多一个文件或换名即红，判据不放宽
  // 问347② 指纹与保留判据
  const crypto = require('crypto');
  for (const f of Object.keys(SHA347)) {
    let h = '';
    try { h = crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, D + f))).digest('hex'); } catch (e) {}
    out.push(['寄存货页 ' + f + ' 内容指纹＝问347② 落定版', h === SHA347[f]]);
  }
  KEEP347.forEach(function (k) { let t = ''; try { t = fs.readFileSync(path.join(ROOT, D + k[0]), 'utf8'); } catch (e) {} out.push(['寄存货页 ' + k[0] + ' 保留旧判据：' + k[2], k[1].test(t)]); });
  const NEWF = ['owners.js', 'owners.json', 'owners.wxml', 'owners.wxss', 'unitStock.js', 'n347.wxss'];
  const isNew = f => { try { git('cat-file -e ' + NEWB + ':' + D + f); return false; } catch (e) { return true; } };
  out.push(['寄存货页相对 ' + NEWB + ' 新增文件恰为问163 的 owners 四件、已逐字核过的 unitStock.js、问347② 的共享样式 n347.wxss', eq(fs.readdirSync(path.join(ROOT, D)).filter(isNew).sort(), NEWF.slice().sort())]);
  fs.readdirSync(path.join(ROOT, D)).filter(f => /\.wxss$/.test(f) && !EXPECT[f] && !SHA347[f] && !NEWF.includes(f)).forEach(f => out.push(['寄存货页 ' + f + ' 对 ' + NEWB + ' 零差异（圆角／字号两项除外）', lines(f).length === 0]));
  const rest = Object.keys(EXPECT).concat(Object.keys(SHA347)).map(f => "':!" + D + f + "'").concat("':!" + D + 'unitStock.js' + "'").concat(['owners.js', 'owners.json', 'owners.wxml'].map(f => "':!" + D + f + "'")).concat("':!" + D + '*.wxss' + "'").join(' ');   // 2026-10-31 问163 的 owners 三件随 fb2a2a75 进了提交，新增面已由上一项「新增文件恰为…」钉名，这里只把它们从「其余零差异」里剔出（多一个文件仍红）
  let z = 'ERR'; try { z = git('diff --stat ' + NEWB + ' -- miniprogram/pages/unitstock ' + rest).trim(); } catch (e) {}
  out.push(['寄存货页其余文件对 ' + NEWB + ' 零差异', z === '']);
  return out;
}
module.exports = { checks, NEWB };
