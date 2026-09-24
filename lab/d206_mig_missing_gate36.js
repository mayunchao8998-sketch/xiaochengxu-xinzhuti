// d206 · 2026-09-24
// ① E8 审查（审核）：三个迁移函数碰到集合不存在（线上还没建 customer_stock_jobs / ledger 这类）不报错——当 0 条，报表 missing 写明「集合不存在」，别的集合照跑
// ② preflight【三十六】收窄（审核定）：只抓行尾注释里中文后面紧跟数据库 / Promise 链式调用（.get( .where( .update( .remove( .add( .catch( .then( .count(），空括号也算，// 前空格数不限——误报、漏报各测
const path = require('path'), fs = require('fs'), cp = require('child_process');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S } = require('./load');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
(async () => {
  console.log('\n【d206】迁移遇集合不存在 + 闸门三十六');
  console.log('\n① 迁移函数');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [{ _id: 'u1', _openid: 'o-1', role: 'guest', status: 'active', companyKey: '甲', applyTime: new Date('2026-09-01') }, { _id: 's1', _openid: 'o-s', role: 'sales', status: 'active', name: '业务', orgUnit: '华东分公司' }];
  S.plans = [{ _id: 'P1', _openid: 'o-1', byRole: 'guest', customerName: '甲', schemeCode: 'SH-1', createTime: new Date('2026-09-10') }];
  S.orders = []; S.requests = [];
  S.__missing = ['customer_stock_jobs', 'customer_stock_ledger'];
  S.__openid = '';   // 控制台调用：没有 OPENID
  const M1 = load('cloudfunctions/migrateCompanyKey0923/index.js');
  let r = await M1.main({}).catch(e => ({ ok: false, msg: String(e && e.message || e) }));
  ok(r.ok && r.report.mode === 'dry-run', '★ migrateCompanyKey0923：两个集合不存在也跑完（' + (r.ok ? 'dry-run' : r.msg) + '）');
  ok(r.ok && r.report.missing.length === 2 && r.report.missing.every(x => /集合不存在/.test(x)) && r.report.total.customer_stock_jobs === 0, '　报表写明哪几个集合不存在、按 0 条算（' + (r.ok ? r.report.missing.join('；') : '') + '）');
  ok(r.ok && r.report.willFix.plans === 1, '　别的集合照跑：plans 能补 1');
  r = await M1.main({ key: 'MIG-COKEY-UNDO' }).catch(e => ({ ok: false, msg: String(e && e.message || e) }));
  ok(r.ok, '　撤销（UNDO）碰到不存在的集合也不报错');
  S.__missing = ['orders', 'plans'];
  const M2 = load('cloudfunctions/migrateSalesOwner0923/index.js');
  r = await M2.main({}).catch(e => ({ ok: false, msg: String(e && e.message || e) }));
  ok(r.ok && (r.report.missing || []).length >= 1, '★ migrateSalesOwner0923：集合不存在当 0 条（' + (r.ok ? r.report.missing.join('；') : r.msg) + '）');
  const M3 = load('cloudfunctions/migrateOrgUnit0923/index.js');
  r = await M3.main({}).catch(e => ({ ok: false, msg: String(e && e.message || e) }));
  ok(r.ok && (r.report.missing || []).length >= 1, '★ migrateOrgUnit0923：集合不存在当 0 条（' + (r.ok ? r.report.missing.join('；') : r.msg) + '）');
  S.__missing = [];

  console.log('\n② 闸门三十六的规则');
  const PF = fs.readFileSync(path.join(__dirname, 'preflight.py'), 'utf8');
  const m = PF.match(/_SW_CHAIN = r"([^"]+)"/);
  ok(!!m, '闸门规则是独立常量 _SW_CHAIN');
  const cases = [
    ['漏报·吞了 .get().catch(', "  const cj = x.limit(1000)   // I8 返修 2：客户按单据 companyKey.get().catch(function () {});", true],
    ['漏报·吞了 .catch(', ".then(() => a())   // 口径审查 1：按方向写.catch(err => alert('确认失败', err));", true],
    ['漏报·空括号 .get()', "  x = 1;  // 取数改好了.get()", true],
    ['漏报·// 前一个空格', "a(); // 按单位.where({ a: 1 })", true],
    ['误报·注释里提到 .limit(', "  x = 1;   // 只取一条（.limit(1)）", false],
    ['误报·英文代码注释', "  x = 1;   // uses .get() internally", false],
    ['误报·中文说明后面隔很远才有调用', "  x = 1;   // 这里说明一下口径，后面这段是很长很长很长很长很长很长很长很长的英文 aaaa bbbb cccc dddd eeee ffff gggg hhhh iiii jjjj kkkk .get(", false],
    ['误报·提到函数名不带点', "  x = 1;   // 同 custBalance(me) 一样的口径", false]
  ];
  const py = 'import re,sys,json\nR=' + JSON.stringify(m ? m[1] : '') + '\nfor l in json.loads(sys.stdin.read()):\n  mm=re.search(r"\\S\\s*(//.*)$", l)\n  print(1 if (mm and re.search(R, mm.group(1))) else 0)\n';
  const outp = cp.execFileSync('python3', ['-c', py], { input: JSON.stringify(cases.map(c => c[1])) }).toString().trim().split('\n');
  cases.forEach((c, i) => ok((outp[i] === '1') === c[2], c[0] + '：' + (outp[i] === '1' ? '报' : '不报')));
  console.log(bad ? ('\n❌ d206 有 ' + bad + ' 处不对') : '\n✅ d206 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
