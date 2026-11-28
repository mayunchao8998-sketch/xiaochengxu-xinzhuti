// -*- coding: utf-8 -*-
// d7953 · 问1228-05：三账本 × 角色 × 导出口，程序批量出题、独立算标准答案（问1226 余项一、二）
//   标准答案只看一张独立的「谁能导哪本账」表（BOOKS_OF，照问1025／问1233-02／问1232-06 口径另写，不调被测代码）：
//     运维 a、公司领导 gl、贸易 bookAll yx＝三本；贸易分公司四岗＝自营＋本部；集采四岗＝集采；本部四岗＝本部
//   逐单出口（outbill／salebill／jtoutbill／finrecon／tracks）× 三张出库单：单所在账不在本人表里→必须拒；带 unit 且与单所在账不同→必须拒；
//     能导时：表里只出该账记号、抬头写该账全称（自营＝山晋全称，寄存＝单位名）、文件名带该账简称（山晋／集采／本部）
//   区间出口（flow／ledger／sfc／inbill／arrival／pickup／binder）× unit（空／山晋自营／集采分公司／物资贸易总部）：点名的账不在表里→必须拒；
//     能导时：出现的账 ⊆ 表 ∩ 所点账；点了某本账则只许出那一本；文件名带每一本出现的账的简称
//   单位对账 unitrecon：运维按「贸易分公司」对账，只出自营账的单（贸易分公司开的本部寄存单不混进来）
//   应收 ar：集采、本部只本家；贸易只本部；运维两家
//   每日邮件 dailyExportMail：三本各一封，收件人取各自环境变量、主题写该账全称、附件名带简称、附件里只有本账的数
//   防全拒假绿：MUST 清单里的组合必须能导出
//   反证（D7430_MUT，临时改源码、退出恢复）：1 撤整段选账闸（问1233-02 表闸） 2 撤逐单账本闸 3 简称写死山晋 4 撤单位对账的账本过滤 5 撤按账过滤（点哪本都出三本） 6 不分页路文件名按所点的账起（内容是默认那本）
//     6 撤「不分页路点了别的账」闸（公司领导点集采导流水回自营数）→ 各自应变红
require('./_replace_gate');
'use strict';
const MUT = Number(process.env.D7430_MUT || 0);
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const fs = require('fs'), path = require('path'), Module = require('module');
const ROOT = path.join(__dirname, '..');
const FA = path.join(ROOT, 'cloudfunctions/export/index.js'); const BAK = fs.readFileSync(FA, 'utf8');
process.on('exit', () => { if (MUT) fs.writeFileSync(FA, BAK); });
function swap(a, b) { if (BAK.indexOf(a) < 0) { console.log('撤修锚点没找到：' + a.slice(0, 60)); process.exit(2); } fs.writeFileSync(FA, BAK.replace(a, b)); }
if (MUT === 1) swap("if (type !== 'unitrecon' && event && (event.unit === '集采分公司'", "if (false && type !== 'unitrecon' && event && (event.unit === '集采分公司'");
if (MUT === 2) swap("if (oBk && (bookAllowOf(_role, _u.data[0], CSU).indexOf(oBk) < 0 ||", "if (false && (bookAllowOf(_role, _u.data[0], CSU).indexOf(oBk) < 0 ||");
if (MUT === 3) swap("const BOOK_TAG = { [SELF_BOOK]: '山晋', 集采分公司: '集采', 物资贸易总部: '本部' };", "const BOOK_TAG = { [SELF_BOOK]: '山晋', 集采分公司: '山晋', 物资贸易总部: '山晋' };");
if (MUT === 4) swap(": (String(o.orgUnit || '') === scope && inBookOf(o) === '')", ": (String(o.orgUnit || '') === scope)");
if (MUT === 6) swap("if (type !== 'unitrecon' && !ADMIN_BOOKS && !CSU && event && (event.unit === '集采分公司' || event.unit === '物资贸易总部')) CSU = event.unit;", "");   // 撤问1226-12：不分页路点了别本又回到出默认账
if (MUT === 5) swap("  if (OUb.isConsignUnit(u)) return [u];\n  if (u === SELF_BOOK || u === ORG) return [''];\n", "");

// 每日邮件用假发信器、假 zip（照 d454）
const MAILS = [];
const FAKE_MAILER = { createTransport: () => ({ sendMail: async m => { MAILS.push(m); return { messageId: 'lab' }; } }) };
function FakeZip() { this.files = {}; }
FakeZip.prototype.file = function (n, c) { this.files[n] = c; return this; };
FakeZip.prototype.generateAsync = async function () { return Buffer.from('zip'); };
const _load = Module._load;
Module._load = function (req) { if (req === 'nodemailer') return FAKE_MAILER; if (req === 'jszip') return FakeZip; return _load.apply(this, arguments); };

const Q = require('./q452_fixture');
const { L, S, as, H, J, reset, TOK, SPEC, TRUCK } = Q;
const XLSX = require('xlsx-js-style');
const files = {};
L.stub.uploadFile = async o => { files[o.cloudPath] = o.fileContent; return { fileID: 'cloud://lab/' + o.cloudPath }; };
L.stub.downloadFile = async () => ({ fileContent: Buffer.from('img') });
const mod = L.load('cloudfunctions/export/index.js', { drop: [L.FORMAL_OFF].filter(Boolean) });
const errs0 = console.error; console.error = function () {};

// ── 标准答案（独立表）──
const SELF = '山晋自营';
const B = { '': SELF, [J]: J, [H]: H };                    // 账本键 → event.unit 叫法
const FULL = { [SELF]: '山晋国际贸易（海南）有限公司', [J]: J, [H]: H };
const TAG = { [SELF]: '山晋', [J]: '集采', [H]: '本部' };
const ALL3 = [SELF, J, H];
const BOOKS_OF = { 'o-a': ALL3, 'o-gl': ALL3, 'o-yx': ALL3 };
['sb', 'pb', 'kb', 'bb'].forEach(x => { BOOKS_OF['o-' + x] = [SELF, H]; });
['sj', 'pj', 'kj', 'bj'].forEach(x => { BOOKS_OF['o-' + x] = [J]; });
['sh', 'ph', 'kh', 'bh'].forEach(x => { BOOKS_OF['o-' + x] = [H]; });
const WHO = Object.keys(BOOKS_OF);
const OWN = {}; WHO.forEach(w => { OWN[w] = /^o-.j$/.test(w) ? J : /^o-.h$/.test(w) ? H : SELF; });   // 不分页路的默认账：集采、本部的人＝本单位，其余＝自营
const SUBST = [];

const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
function seed() {
  reset(); S.__env = 'labenv';
  S.users.push(U('yx', 'boss', { orgUnit: '贸易分公司', bookAll: true, planUnits: ['物资贸易总部'] }), U('gl', 'boss', { orgUnit: '公司领导' }));
  S.orders.forEach(o => { if (o.mode === 'out') { o.saleSettleStatus = 'settled'; o.saleCode = 'SC' + o.code; o.payStatus = 'unpaid'; o.items.forEach(it => { it.salePrice = 3555; it.saleAmount = 3555 * it.weight; }); o.carMedia = { x: { tracks: ['cloud://labenv.bkt/track/a.jpg'] } }; } });
  // 贸易分公司开的本部寄存单：单位对账按开单单位取数时不许混进自营账（标记照本部）
  S.orders.push({ _id: 'oX' + TOK[H], mode: 'out', code: 'CKX' + TOK[H], orgUnit: '贸易分公司', stockOwner: H, date: '2026-10-21', createTime: new Date(2026, 9, 21), _openid: 'o-sb', salesOpenid: 'o-sb', wxStatus: 'done', truck: TRUCK[H], customer: 'CUX' + TOK[H], customerName: 'CUX' + TOK[H], items: [{ spec: SPEC[H], weight: 2, unitPrice: 3555, price: 3555, costPrice: 3111 }], totalWeight: 2 });
  S.exports = []; S.binder_marks = []; S.millstock = []; S.ar_entries = []; S.ar_follow = [];
  S.switches = [{ _id: 'formalReport', open: true }];
}
const textOf = r => { const b = files[String(r.fileID).replace('cloud://lab/', '')]; if (!b || !/\.xlsx$/.test(String(r.fileName || ''))) return ''; const wb = XLSX.read(b, { type: 'buffer' }); return wb.SheetNames.map(n => n + JSON.stringify(XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '' }))).join('\n'); };
const FAMS = ['', J, H];
const seenIn = t => FAMS.filter(o => t.indexOf(TOK[o]) >= 0 || t.indexOf(SPEC[o]) >= 0 || t.indexOf(TRUCK[o]) >= 0).map(o => B[o]);
async function run(oid, ev) { seed(); as(oid); let r; try { r = await mod.main(Object.assign({ start: '2026-10-01', end: '2026-10-31' }, ev)); } catch (e) { r = { thrown: e.message }; } return r || {}; }
let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('  ✗ ' + m); } }
const sub = (a, b) => a.every(x => b.indexOf(x) >= 0);
const PER = ['outbill', 'salebill', 'jtoutbill', 'finrecon', 'tracks'];
const RANGE = { flow: { type: 'flow' }, ledger: { type: 'ledger' }, sfc: { type: 'sfc' }, inbill: { type: 'inbill' }, arrival: { type: 'arrival' }, pickup: { type: 'pickup' }, binder: { type: 'binder', ym: '2026-10' } };
const UNITS = ['', SELF, J, H];

(async () => {
  console.log('\n【d7953】问1228-05 三账本×角色×导出口' + (MUT ? '（反证 M' + MUT + '）' : ''));
  const okSet = {};   // 记下能导的组合，给 MUST 清单用
  // 一、逐单出口
  for (const who of WHO) for (const t of PER) for (const fam of FAMS) for (const un of ['', SELF, J, H]) {
    if (un && who !== 'o-a') continue;   // 带 unit 的逐单题只出给运维（三本都有权，只考「点的账与单不符」）
    const bk = B[fam], r = await run(who, { type: t, orderId: 'o' + TOK[fam], unit: un || undefined });
    const tag = who + ' ' + t + ' 单在[' + bk + ']' + (un ? ' 点[' + un + ']' : '');
    const mustNo = BOOKS_OF[who].indexOf(bk) < 0 || (un && un !== bk);
    if (mustNo) { ok(!r.ok, tag + ' 必须拒（回 ' + (r.ok ? '能导 ' + r.fileName : r.msg) + '）'); continue; }
    if (!r.ok) continue;
    okSet[who + '|' + t + '|' + fam + '|' + un] = 1;
    ok(String(r.fileName || '').indexOf('-' + TAG[bk]) >= 0, tag + ' 文件名带简称「' + TAG[bk] + '」（' + r.fileName + '）');
    ALL3.filter(x => x !== bk).forEach(x => ok(String(r.fileName || '').indexOf('-' + TAG[x] + '-') < 0 && !new RegExp('-' + TAG[x] + '\\.zip$').test(r.fileName || ''), tag + ' 文件名不带别账简称「' + TAG[x] + '」（' + r.fileName + '）'));
    if (t === 'tracks') continue;
    const tx = textOf(r), sn = seenIn(tx);
    ok(sn.length === 1 && sn[0] === bk, tag + ' 表里只出本账（出[' + sn.join('') + ']）');
    ok(tx.indexOf(FULL[bk]) >= 0, tag + ' 抬头写该账全称「' + FULL[bk] + '」');
    if (bk !== SELF) ok(tx.indexOf(FULL[SELF]) < 0, tag + ' 寄存账单据不写山晋全称');
  }
  // 二、区间出口
  for (const who of WHO) for (const t of Object.keys(RANGE)) for (const un of UNITS) {
    const r = await run(who, Object.assign({}, RANGE[t], un ? { unit: un } : {}));
    const tag = who + ' ' + t + (un ? ' 点[' + un + ']' : ' 不点账');
    if (un && BOOKS_OF[who].indexOf(un) < 0) { ok(!r.ok, tag + ' 必须拒（回 ' + (r.ok ? '能导 ' + r.fileName : r.msg) + '）'); continue; }
    if (!r.ok) continue;
    okSet[who + '|' + t + '|' + un] = 1;
    const tx = textOf(r), sn = seenIn(tx);
    // 问1226-12（审核裁 11-21）：不分页的路点了本人有权的另一本账，就真出那一本（不再出默认账）；没权的上面已断言必拒。
    const sub1 = false;
    const lim = sub1 ? [OWN[who]] : un ? [un] : BOOKS_OF[who];
    ok(sub(sn, lim), tag + ' 出现的账 ⊆ [' + lim.join('、') + ']（出[' + sn.join('、') + ']）');
    sn.forEach(x => ok(String(r.fileName || '').indexOf(TAG[x]) >= 0, tag + ' 文件名带出现的账「' + TAG[x] + '」（' + r.fileName + '）'));
    if (who === 'o-a' && t === 'flow') ok(sn.length === lim.length && sub(lim, sn), tag + ' 运维流水所点范围的账都在（出[' + sn.join('、') + ']）');
  }
  // 三、单位对账：运维按贸易分公司对账只出自营账
  { const r = await run('o-a', { type: 'unitrecon', unit: '贸易分公司' }); const sn = r.ok ? seenIn(textOf(r)) : null;
    ok(r.ok && sn.join('') === SELF, '运维 unitrecon 贸易分公司 只出自营账（出[' + (sn || []).join('、') + ']）'); }
  for (const who of ['o-bj', 'o-bh', 'o-bb']) { const r = await run(who, { type: 'unitrecon' }); if (!r.ok) continue; const sn = seenIn(textOf(r)); ok(sub(sn, BOOKS_OF[who]) && sn.length <= 1, who + ' unitrecon 只出一本且在表内（出[' + sn.join('、') + ']）'); }
  // 四、应收
  const AR_OF = { 'o-a': [J, H], 'o-gl': [J, H], 'o-yx': [J, H], 'o-bb': [H], 'o-bj': [J], 'o-sj': [J], 'o-bh': [H], 'o-sh': [H] };
  for (const who of Object.keys(AR_OF)) for (const ou of [J, H]) {
    const r = await run(who, { type: 'ar', kind: 'ledger', ownerUnit: ou });
    if (AR_OF[who].indexOf(ou) < 0) ok(!r.ok, who + ' ar ' + ou + ' 必须拒'); else { if (r.ok) okSet[who + '|ar|' + ou] = 1; if (r.ok) ok(String(r.fileName || '').indexOf(TAG[ou]) >= 0, who + ' ar ' + ou + ' 文件名带简称（' + r.fileName + '）'); }
  }
  // 五、防全拒假绿
  const MUST = ['o-a|outbill||', 'o-a|outbill|' + J + '|', 'o-a|outbill|' + H + '|', 'o-a|outbill|' + J + '|' + J, 'o-a|salebill|' + H + '|', 'o-a|tracks|' + J + '|',
    'o-kb|outbill||', 'o-kb|outbill|' + H + '|', 'o-kh|outbill|' + H + '|', 'o-a|tracks||', 'o-bj|outbill|' + J + '|', 'o-bh|outbill|' + H + '|',
    'o-a|flow|', 'o-a|flow|' + SELF, 'o-a|flow|' + J, 'o-a|flow|' + H, 'o-a|inbill|' + J, 'o-a|ledger|' + H, 'o-a|sfc|' + J,
    'o-bb|flow|', 'o-bb|flow|' + H, 'o-bj|flow|', 'o-bj|flow|' + J, 'o-bh|flow|' + H, 'o-a|ar|' + J, 'o-bj|ar|' + J, 'o-bb|ar|' + H];
  MUST.forEach(k => ok(!!okSet[k], '必须能导：' + k));
  // 六、每日邮件三账各一封
  {
    const mail = L.load('cloudfunctions/dailyExportMail/index.js');
    seed(); S.users = []; S.plans = []; S.customer_stock_ledger = []; S.diff_cases = [];
    const tday = new Date(Date.now() + 8 * 3600e3 - 86400e3).toISOString().slice(0, 10);
    S.orders.forEach(o => { o.date = tday; o.createTime = new Date(Date.now() - 86400e3); });
    S.__openid = ''; as('');
    const ENV = { MAIL_TO: 'self@lab', MAIL_TO_CS: 'cs@lab', MAIL_TO_HQ: 'hq@lab', SMTP_HOST: 'h', SMTP_USER: 'u', SMTP_PASS: 'p' };
    Object.assign(process.env, ENV);
    MAILS.length = 0;
    let r; try { r = await mail.main({}); } catch (e) { r = { thrown: e.message }; }
    const flowM = MAILS.filter(m => /流水表/.test(m.subject || ''));
    ok(flowM.length === 3, '每日邮件：三本账各一封流水表（实发 ' + flowM.length + ' 封' + (r && r.thrown ? '，抛 ' + r.thrown : '') + '）');
    const WANT = [[SELF, 'self@lab'], [J, 'cs@lab'], [H, 'hq@lab']];
    for (const [bk, to] of WANT) {
      const m = flowM.find(x => String(x.subject || '').indexOf(FULL[bk]) === 0);
      ok(!!m, '邮件 ' + bk + '：主题以该账全称开头');
      if (!m) continue;
      ok(String(m.to || '').indexOf(to) >= 0 && WANT.filter(w => w[1] !== to).every(w => String(m.to || '').indexOf(w[1]) < 0), '邮件 ' + bk + '：收件人只有 ' + to + '（实为 ' + m.to + '）');
      const xa = (m.attachments || []).find(a => /\.xlsx$/.test(a.filename || ''));
      ok(!!xa && xa.filename.indexOf('-' + TAG[bk] + '-') >= 0, '邮件 ' + bk + '：附件名带简称（' + (xa && xa.filename) + '）');
      if (xa) { const wb = XLSX.read(xa.content, { type: 'buffer' }); const tx = wb.SheetNames.map(n => JSON.stringify(XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '' }))).join('\n'); const sn = seenIn(tx); ok(sn.length === 1 && sn[0] === bk, '邮件 ' + bk + '：附件只出本账（出[' + sn.join('、') + ']）'); }
    }
    Object.keys(ENV).forEach(k => delete process.env[k]);
  }
  console.error = errs0;
  console.log('  （不分页路点别本、实出默认账 ' + SUBST.length + ' 处：' + SUBST.join('；') + '）');
  console.log(fail ? '❌ d7953 有 ' + fail + ' 处不对（共 ' + (pass + fail) + ' 项）' : '✅ d7953 全部通过（' + pass + ' 项）');
  process.exit(fail ? 1 : 0);
})();
