// d177 · 待办 5.1（C 方案五.3 / 十一）客户存货提交前校验补齐（2026-09-23）：车辆归属、件数吨数对得上、按公司查未完成的同样出库；
// 客户看到的「可用」与提交校验同一口径；卡上写「等谁」。事前可以拦。
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };
const sub = (who, dir, truck, rows) => call(who, { action: 'submitCustStock', direction: dir, truck: truck, rows: rows });

(async () => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'u-g', _openid: 'o-g', name: '张客户', role: 'guest', status: 'active', phoneVerified: true, company: '山西立昂钢铁有限公司', companyKey: '山西立昂钢铁有限公司', companyRole: 'owner' },
    { _id: 'u-g2', _openid: 'o-g2', name: '李别家', role: 'guest', status: 'active', phoneVerified: true, company: '运城别家建材有限公司', companyKey: '运城别家建材有限公司', companyRole: 'owner' },
    { _id: 'u-b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' }
  ];
  S.customer_stock_jobs = []; S.counters = []; S.oplogs = []; S.orders = []; S.plans = [];
  S.customer_stock_ledger = [{ customerOpenid: 'o-g', direction: 'in', spec: 'Φ14×9000', pieces: 40, weight: 104.12 }];
  console.log('\n【d177】客户存货提交前校验');
  let r = await sub('o-g2', 'in', '晋LA0446', [{ spec: 'Φ14×9000', pieces: 9, weight: 23.427 }]);
  ok(r.ok, '别家公司用晋LA0446 提了一张入库（在办）');
  r = await sub('o-g', 'out', '晋LA0446', [{ spec: 'Φ14×9000', pieces: 9, weight: 23.427 }]);
  ok(!r.ok && /别的客户/.test(r.msg), '① 车辆归属：这辆车正给别家办着，拒（' + r.msg + '）');
  r = await sub('o-g', 'out', '晋A11111', [{ spec: 'Φ14×9000', pieces: 30, weight: 23.427 }]);
  ok(!r.ok && /30 件按理约重 \d+\.\d{3} 吨，填的是 23\.427 吨/.test(r.msg), '② 9 件的量填成 30 件：拒，话说清「30 件按理约重多少、填的是多少」（' + r.msg + '）');
  r = await sub('o-g', 'out', '晋A11111', [{ spec: 'Φ14×9000', pieces: 25, weight: 65 }]);
  ok(!r.ok && /60 吨/.test(r.msg), '② 一车 65 吨：拒');
  r = await sub('o-g', 'out', '晋A11111', [{ spec: 'Φ14×9000', pieces: 9, weight: 23.427 }]);
  ok(r.ok, '正常出库申请：收');
  r = await sub('o-g', 'out', '晋A22222', [{ spec: 'Φ14×9000', pieces: 9, weight: 23.427 }]);
  ok(!r.ok && /一样规格吨数的出库申请/.test(r.msg), '③ 换个车号再提一模一样的：拒（多半重复提交）');
  r = await sub('o-g', 'out', '晋A22222', [{ spec: 'Φ14×9000', pieces: 10, weight: 26.03 }]);
  ok(r.ok, '③ 吨数不一样的第二车：收');
  r = await sub('o-g', 'out', '晋A33333', [{ spec: 'Φ螺纹不认识的规格', pieces: 1, weight: 20 }]);
  ok(!r.ok && /可用存货不足/.test(r.msg), '规格认不出的不校件数（照常走余额校验）');

  console.log('\n可用与等谁');
  const l = await call('o-g', { action: 'custStockList' });
  const bal = (l.data.balance || {})['Φ14×9000'];
  ok(bal && Math.abs(bal.weight - (104.12 - 23.427 - 26.03)) < 0.001, '客户看到的可用 = 台账 − 在办出库（' + (bal && bal.weight) + '，与提交校验同口径）');
  const W = fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'pages', 'custstock', 'index.wxml'), 'utf8');
  const J = fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'pages', 'custstock', 'index.js'), 'utf8');
  // 2026-09-24 C6：「等谁」和详情页同一个函数（utils/stview.js wait）
  ok(/\{\{item\.waitText\}\}/.test(W) && /waitText: STV\.wait\(j\.st\)/.test(J), '卡上先说「等谁」（stview.wait，同详情页）');
  const job = l.data.jobs.find(j => j.direction === 'out');
  ok(job && job.st && job.st.role === 'keeper' && job.st.user === '', '出库申请提交后：等 库管（客户只看到岗位）');
  console.log('\n5.2 写死色值、内部话');
  const CSS = fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'pages', 'custstock', 'index.wxss'), 'utf8').replace(/var\([^)]*\)/g, '');
  ok(!/#[0-9a-fA-F]{3,6}\b/.test(CSS), '存货页不再有写死的色值（var() 里的兜底色不算）');
  ok(!/不占公司资金/.test(W.replace(/<!--[\s\S]*?-->/g, '')) && !/寄存在闻喜库的货，可申请入库、出库/.test(W.replace(/<!--[\s\S]*?-->/g, '')), '页头说明整行 1.16 删（D143），「不占公司资金」自然也不在'); // 2026-09-23 待办 1.16（用户定「提示语全部删掉」，清单 docs/清单-删除提示语）：这句删了——与本条旧「留」判定冲突，已报审核裁
  console.log(bad ? ('\n❌ d177 有 ' + bad + ' 处不对') : '\n✅ d177 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
