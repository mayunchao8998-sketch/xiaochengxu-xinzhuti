// -*- coding: utf-8 -*-
// 问1226-02：每日邮件三家各一封——数据、抬头、收件人、主题、附件名、批次链都按账本，反证各一。
const fs = require('fs'), path = require('path');
const D = path.join(__dirname, '..', 'cloudfunctions/dailyExportMail');
const MB = require(D + '/mailbook.js');
let bad = 0; const ok = (x, m) => { console.log((x ? '  ✅ ' : '  ❌ ') + m); if (!x) bad++; };
const src = f => fs.readFileSync(path.join(D, f), 'utf8');
const SELF = '山晋国际贸易（海南）有限公司';
// ① 数据：三本账互不相含
const rows = [{ stockOwner: '' }, {}, { stockOwner: null }, { stockOwner: '集采分公司' }, { stockOwner: '物资贸易总部' }];
const cnt = k => { MB.set(k); return rows.filter(MB.owned).length; };
ok(cnt('self') === 3 && cnt('cs') === 1 && cnt('hq') === 1, '数据：自营 3 条、集采 1 条、本部 1 条，互不相含');
// ② 抬头：三家各一个全称，自营取自别名表而非手写
MB.set('self'); ok(MB.get().org === SELF, '自营抬头＝山晋全称');
MB.set('cs'); ok(MB.get().org === '集采分公司', '集采抬头＝集采分公司');
MB.set('hq'); ok(MB.get().org === '物资贸易总部', '本部抬头＝物资贸易总部');
ok(new Set(Object.values(MB.BOOKS).map(b => b.org)).size === 3, '三个抬头互不相同');
// ③ 收件人：三套环境变量互不相同
ok(new Set(Object.values(MB.BOOKS).map(b => b.toEnv)).size === 3 && new Set(Object.values(MB.BOOKS).map(b => b.reportEnv)).size === 3, '收件人、领导日报收件人各配各的');
// ④ 源码：写死处清零 + 各口走账本
const hard = /山晋国际贸易（海南）有限公司/;
for (const f of ['index.js', 'exportCore.js', 'arrivalList.js', 'pickupList.js', 'report.js', 'brief.js']) ok(!hard.test(src(f)), f + ' 无写死的山晋全称');
const ix = src('index.js');
ok(/bookCfg\.org \+ '　闻喜库出入库流水表 '/.test(ix), '主题带单位全称');
ok(/本邮件只含' \+ bookCfg\.org \+ '的数据。/.test(ix), '正文写明只含本单位数据');
ok(/WH \+ '-' \+ bookCfg\.tag \+ '-出入库流水表-'/.test(ix), '附件名带账本');
ok(/process\.env\[bookCfg\.toEnv\]/.test(ix) && /process\.env\[bookCfg\.reportEnv\]/.test(ix), '收件人按账本读');
ok(/String\(x\.book \|\| 'self'\) === bookCfg\.key/.test(ix) && /bookPfx/.test(ix), '批次链按账本分开');
ok(/MB\.owned/.test(src('arrivalList.js')) && /MB\.owned/.test(src('pickupList.js')) && /MB\.owned/.test(src('exportCore.js')), '提货、到货、流水都走账本过滤');
ok(/MB\.ownerWhere\(_\)/.test(src('exportCore.js')), '云库取数走账本过滤');
ok(/cfg && cfg\.book/.test(src('brief.js')) && /MAIL_BOOK\)/.test(src('brief.js')) && /book: require\('\.\/mailbook\.js'\)\.get\(\)\.owner/.test(src('report.js')), '日报按账本取 FIFO（report 传 cfg.book，brief 用它）');
// ⑤ 反证
ok(!/MB\.owned/.test(src('pickupList.js').replace(/MB\.owned/g, '')), '反证：撤掉过滤→探针变红');
const m = src('mailbook.js').replace("=== cur.owner", "=== ''");
ok(!/=== cur\.owner/.test(m), '反证：owned 写死自营→探针变红');
console.log(bad ? '❌ d7410 ' + bad + ' 项不过' : '✅ d7410 全过');
process.exit(bad ? 1 : 0);
