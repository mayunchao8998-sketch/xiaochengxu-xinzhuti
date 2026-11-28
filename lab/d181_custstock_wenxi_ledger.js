// d181 · 待办 5.5 闻喜库任务带货权标识 + 客户存货业务编号（闻喜库页面不改）；5.6 没有任何人工改客户存货余额的入口（含运维）（2026-09-23）
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };
const ROOT = path.join(__dirname, '..');

(async () => {
  console.log('\n【d181】闻喜库任务标识 / 客户存货余额只能照业务走');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'u-w', _openid: 'o-w', name: '承岳库房', role: 'wenxi', status: 'active', phoneVerified: true },
    { _id: 'u-a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true }
  ];
  S.orders = [{ _id: 'o1', code: 'SJTH-1', mode: 'out', exported: true, wxStatus: 'pending', voided: false, truck: '晋LA0446', party: '山西立昂钢铁有限公司', items: [{ spec: 'Φ14×9000', pieces: 9, weight: 23.427, truck: '晋LA0446' }], logs: [] }];
  S.customer_stock_jobs = [{ _id: 'j1', code: 'KC-202609-001', direction: 'in', status: 'wenxi_pending', exported: true, customerOpenid: 'o-g', customerName: '张客户', company: '山西立昂钢铁有限公司', truck: '晋M05377', rows: [{ spec: 'Φ14×9000', pieces: 9, weight: 23.427 }], date: '2026-09-23' }];
  S.customer_stock_ledger = [];

  console.log('\n5.5 闻喜库任务');
  const r = await call('o-w', { action: 'qWenxiTasks' });
  const cs = r.data.find(t => t.sourceType === 'customer_stock'), co = r.data.find(t => t._id === 'o1');
  ok(cs && cs.code === 'KC-202609-001' && cs.taskLabel === '客户存货入库', '客户存货任务：带业务编号 KC-… 和「客户存货入库」标识');
  ok(cs && cs.party === '山西立昂钢铁有限公司' && !JSON.stringify(cs).includes('张客户'), '只写公司名，不带客户姓名');
  ok(co && !co.taskLabel, '公司货的任务不带标识（页面上那句是「· 客户货权」，公司货不能挂）');
  const W = fs.readFileSync(path.join(ROOT, 'miniprogram', 'pages', 'wxtask', 'index.wxml'), 'utf8');
  ok(/\{\{t\.taskLabel\}\} · 客户货权/.test(W) && /\{\{t\.code\}\}/.test(W), '闻喜库页面照原样显示标识和编号（页面不改）');

  console.log('\n5.6 客户存货余额只能照业务走');
  // 静态：全部云函数里，写 customer_stock_ledger 的只有「确认入账」那一处 add，没有 update / remove / set
  const hits = [];
  for (const fn of fs.readdirSync(path.join(ROOT, 'cloudfunctions'))) {
    const dir = path.join(ROOT, 'cloudfunctions', fn);
    if (!fs.statSync(dir).isDirectory() || fn === '_to_delete') continue;
    for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.js'))) {
      const src = fs.readFileSync(path.join(dir, f), 'utf8');
      const re = /collection\((CUST_STOCK_LEDGER|'customer_stock_ledger')\)[^;]*?\.(add|update|remove|set)\(/g; let m;
      while ((m = re.exec(src)) !== null) hits.push(fn + '/' + f + ':' + m[2] + '@' + src.slice(0, m.index).split('\n').length);
    }
  }
  // 2026-09-23 5.4 返修（审核定「库区是不动账字段，改业务单 + 台账追加『库区更正』留痕行」）：第二处 add 只许是改库区那条留痕行——
  // 它必须 spec 空、吨件 0（余额按规格累加，这一行进不了任何余额），且只在 actFixCustZone 里
  const apiSrc0 = fs.readFileSync(path.join(ROOT, 'cloudfunctions', 'api', 'index.js'), 'utf8');
  const zfFn = apiSrc0.slice(apiSrc0.indexOf('async function actFixCustZone'), apiSrc0.indexOf('\n}\n', apiSrc0.indexOf('async function actFixCustZone')));
  const zfLine = zfFn ? apiSrc0.slice(0, apiSrc0.indexOf('async function actFixCustZone')).split('\n').length : -1;
  const zfEnd = zfLine + zfFn.split('\n').length;
  // 2026-09-24 第 3-4 批 4-4（施工单：差异处置「维持 / 补发 / 退库 / 调整都生成新流水、原单不改」）：第三处 add 只许在 actResolveDiff 里，
  // 且紧跟 add 的必须是 kind:'diffCase' + diffId（关联一件差异事项、复核把关）——其余地方写台账照旧不许
  // 2026-09-24 返修 15（审核 5d-15 方案 b，d181 跟着收紧）：差异处置的流水改由 diffLedgerAdd 一处写——固定 _id（差异号 + 第几次处置，冲回再加 _rev）、kind diffCase / diffCaseRev + diffId；
  //   写不进第二次（重复 _id 回 false）。actResolveDiff / actReviewDiff 本身不再直接写台账
  // 2026-09-27 U11（第十一轮落实单；Codex E1）：补认批次 / 运维补账 / 差异处置（带开关时）改走 ledgerAddGated——同一事务里复查开关、按固定 _id 查已有再 add。
  //   它是唯一一处「写传进来的行」的地方：全部云函数里只在 api 定义一次、那一个 add、先按 d._id 查已有；调用只许三处，各在 diffLedgerAdd / actFixBatchUnknown / actRepairCustLedger 里，
  //   行在调用方用字面量写死 _id + kind（下面各条按调用方核）；别处多调一次、或把它当值传出去，都红
  const gaFn = apiSrc0.slice(apiSrc0.indexOf('async function ledgerAddGated'), apiSrc0.indexOf('\n}\n', apiSrc0.indexOf('async function ledgerAddGated')));
  const gaLine = gaFn ? apiSrc0.slice(0, apiSrc0.indexOf('async function ledgerAddGated')).split('\n').length : -1;
  const gaEnd = gaLine + gaFn.split('\n').length;
  const inGa = h => { const ln = Number(h.split('@')[1]); return /^api\/index\.js:add@/.test(h) && ln >= gaLine && ln <= gaEnd; };
  const gaRefs = [];
  for (const fn of fs.readdirSync(path.join(ROOT, 'cloudfunctions'))) {
    const dir = path.join(ROOT, 'cloudfunctions', fn);
    if (!fs.statSync(dir).isDirectory() || fn === '_to_delete') continue;
    for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.js'))) {
      const src = fs.readFileSync(path.join(dir, f), 'utf8').replace(/\/\/[^\n]*/g, '');
      const re = /\bledgerAddGated\b(\s*\()?/g; let m;
      while ((m = re.exec(src)) !== null) gaRefs.push({ at: fn + '/' + f, ln: src.slice(0, m.index).split('\n').length, call: !!m[1], def: /async function\s*$/.test(src.slice(Math.max(0, m.index - 20), m.index)) });
    }
  }
  const gaCalls = (lo, hi) => gaRefs.filter(r => r.at === 'api/index.js' && r.call && !r.def && r.ln >= lo && r.ln <= hi).length;
  ok(gaRefs.filter(r => r.def).length === 1 && gaRefs.filter(r => r.def)[0].at === 'api/index.js' && hits.filter(inGa).length === 1
    && /const has = await tx\.collection\(CUST_STOCK_LEDGER\)\.doc\(d\._id\)\.get\(\)[^\n]*\n\s*if \(has\) continue;\n\s*await tx\.collection\(CUST_STOCK_LEDGER\)\.add\(\{ data: d \}\);/.test(gaFn)
    && gaRefs.filter(r => !r.def).length === 3 && gaRefs.every(r => r.def || r.call),
    'ledgerAddGated 只定义一处、一个 add、先按固定 _id 查已有；全部云函数里只被调 3 次、不当值传（U11；' + gaRefs.map(r => r.at + ':' + r.ln).join('；') + '）');
  const rdFn = apiSrc0.slice(apiSrc0.indexOf('async function diffLedgerAdd'), apiSrc0.indexOf('\n}\n', apiSrc0.indexOf('async function diffLedgerAdd')));
  const rdLine = rdFn ? apiSrc0.slice(0, apiSrc0.indexOf('async function diffLedgerAdd')).split('\n').length : -1;
  const rdEnd = rdLine + rdFn.split('\n').length;
  // 4-12 运维补账：第四处 add 只许在 actRepairCustLedger 里，紧跟 _id 固定键 + kind:'repair' + repairKey（唯一业务键防重）
  const rpFn = apiSrc0.slice(apiSrc0.indexOf('async function actRepairCustLedger'), apiSrc0.indexOf('\n}\n', apiSrc0.indexOf('async function actRepairCustLedger')));
  const rpLine = rpFn ? apiSrc0.slice(0, apiSrc0.indexOf('async function actRepairCustLedger')).split('\n').length : -1;
  const rpEnd = rpLine + rpFn.split('\n').length;
  // 返修 27：补账被退回的冲回只许在 repairRevert 里，紧跟固定 _id（原行 + _rev）+ kind repairRev + repairKey
  const rvFn = apiSrc0.slice(apiSrc0.indexOf('async function repairRevert'), apiSrc0.indexOf('\n}\n', apiSrc0.indexOf('async function repairRevert')));
  const rvLine = rvFn ? apiSrc0.slice(0, apiSrc0.indexOf('async function repairRevert')).split('\n').length : -1;
  const rvEnd = rvLine + rvFn.split('\n').length;
  const inRv = h => { const ln = Number(h.split('@')[1]); return /^api\/index\.js:add@/.test(h) && ln >= rvLine && ln <= rvEnd; };
  ok(hits.filter(inRv).length === 1 && /CUST_STOCK_LEDGER\)\.add\(\{ data: \{ _id: String\(x\._id\) \+ '_rev', kind: 'repairRev', repairKey: x\.repairKey,/.test(rvFn), '补账冲回那一处只在 repairRevert、固定 _id + kind repairRev + repairKey（返修 27；2026-09-26 57 口径：键取那条补账自己的）');
  // 2026-09-24 第 6 批 D1（审核 #249）批次不明补认：第五处 add 只许在 actFixBatchUnknown 里，紧跟固定 _id（bfix_单_序_方向）+ kind:'batchFix' + fixOf（成对冲回 / 扣批次，规格总账不变）
  const bfFn = apiSrc0.slice(apiSrc0.indexOf('async function actFixBatchUnknown'), apiSrc0.indexOf('\n}\n', apiSrc0.indexOf('async function actFixBatchUnknown')));
  const bfLine = bfFn ? apiSrc0.slice(0, apiSrc0.indexOf('async function actFixBatchUnknown')).split('\n').length : -1;
  const bfEnd = bfLine + bfFn.split('\n').length;
  const inBf = h => { const ln = Number(h.split('@')[1]); return /^api\/index\.js:add@/.test(h) && ln >= bfLine && ln <= bfEnd; };
  // 2026-09-27 U11：行在 bdocs 里写死 _id + kind，交 ledgerAddGated 一处写；本函数不直接写台账
  ok(hits.filter(inBf).length === 0 && gaCalls(bfLine, bfEnd) === 1 && /ledgerAddGated\(\['custOut'\], bdocs\)/.test(bfFn) && (bfFn.match(/bdocs\.push\(/g) || []).length === 1 && !/bdocs\s*=(?!\s*\[\];)|\._id\s*=[^=]|\.kind\s*=[^=]/.test(bfFn)
    && /bdocs\.push\(\{ _id: 'bfix_' \+ j\._id \+ '_' \+ i \+ '_' \+ side, kind: 'batchFix', fixOf: String\(j\._id\),/.test(bfFn), '补认批次那一处只在 actFixBatchUnknown、固定 _id + kind batchFix + fixOf（第 6 批 D1；U11 经 ledgerAddGated）');
  const inRp = h => { const ln = Number(h.split('@')[1]); return (/^api\/index\.js:add@/.test(h) && ln >= rpLine && ln <= rpEnd) || inBf(h) || inRv(h); };
  const inRd = h => { const ln = Number(h.split('@')[1]); return (/^api\/index\.js:add@/.test(h) && ln >= rdLine && ln <= rdEnd) || inRp(h); };
  ok(hits.filter(h => inRp(h) && !inBf(h) && !inRv(h)).length === 0 && gaCalls(rpLine, rpEnd) === 1 && /ledgerAddGated\(\['repairLedger'\][^\n]*, rdocs\)/.test(rpFn) && (rpFn.match(/rdocs\.push\(/g) || []).length === 1 && !/rdocs\s*=(?!\s*\[\];)|\._id\s*=[^=]|\.kind\s*=[^=]/.test(rpFn)
    && /rdocs\.push\(\{ _id: l\.repairKey \+ '#' \+ l\.paired, kind: 'repair', repairKey: l\.repairKey,/.test(rpFn), '运维补账那一处只在 actRepairCustLedger、固定 _id + kind repair + repairKey（第 3-4 批 4-12；2026-09-26 57 口径：_id = 业务键 + 已配对冲回笔数，审核 5bt ①）');
  const bal = hits.filter(h => { const ln = Number(h.split('@')[1]); return !(/^api\/index\.js:add@/.test(h) && ln >= zfLine && ln <= zfEnd) && !inRd(h) && !inGa(h); });
  const cfAt = apiSrc0.indexOf('async function actConfirmCustStock'), cfLine = apiSrc0.slice(0, cfAt).split('\n').length, cfEnd = cfLine + apiSrc0.slice(cfAt, apiSrc0.indexOf('\n}\n', cfAt)).split('\n').length;
  ok(bal.length === 1 && /^api\/index\.js:add@/.test(bal[0]) && Number(bal[0].split('@')[1]) >= cfLine && Number(bal[0].split('@')[1]) <= cfEnd, '动余额的台账写入只有一处：api 确认入账里的 add（' + bal.join('；') + '）');
  // 2026-09-27 U11：行先写成 const row（固定 _id + kind + diffId），带开关交 ledgerAddGated、不带照直接 add 这一行；row 不许再改
  ok(hits.filter(inRd).length === 2 && gaCalls(rdLine, rdEnd) === 1 && /const row = \{ _id: fid, kind: kind, diffId: d\._id,/.test(rdFn) && /ledgerAddGated\(gateKeys, \[row\]\)/.test(rdFn)
    && /CUST_STOCK_LEDGER\)\.add\(\{ data: row \}\)/.test(rdFn) && !/\brow\.\w+\s*=[^=]|\brow\s*=[^=]/.test(rdFn.replace('const row =', '')) && apiSrc0.indexOf('async function actResolveDiff') >= 0 && !/CUST_STOCK_LEDGER/.test(apiSrc0.slice(apiSrc0.indexOf('async function actResolveDiff'), apiSrc0.indexOf('\n}\n', apiSrc0.indexOf('async function actResolveDiff')))),   // 2026-10-05 终版合并期望值改：wa16 ee67d117 C21 删了 actReviewDiff，原来拿它当右界，indexOf -1 会切到文件末尾；改为切到 actResolveDiff 本函数结束
    '差异处置那一处只在 diffLedgerAdd、紧跟固定 _id + kind + diffId；actResolveDiff 不直接写台账（返修 15）');
  // 1.11 返修三 ④（审核）：留痕行的字段必须**紧跟**在那一处 add({ data: { 后面——不能是函数里别处凑巧出现的字样
  ok(hits.length === 5 && /CUST_STOCK_LEDGER\)\.add\(\{ data: \{\s*kind: 'zoneFix',[^}]{0,300}spec: '', pieces: 0, weight: 0,/.test(zfFn), '另一处只是改库区的留痕行（紧跟 add 的就是 kind zoneFix、spec 空、吨件 0，进不了余额）');
  // 用变量别名写台账（const L = CUST_STOCK_LEDGER / 'customer_stock_ledger' 另起名字）会绕过上面按名字数的检查——一处都不许有
  const alias = [];
  for (const fn of fs.readdirSync(path.join(ROOT, 'cloudfunctions'))) {
    const dir = path.join(ROOT, 'cloudfunctions', fn);
    if (!fs.statSync(dir).isDirectory() || fn === '_to_delete') continue;
    for (const f2 of fs.readdirSync(dir).filter(x => x.endsWith('.js'))) {
      const src = fs.readFileSync(path.join(dir, f2), 'utf8').replace(/\/\/[^\n]*/g, '');
      let lit = (src.match(/['"]customer_stock_ledger['"]/g) || []).length - (/const CUST_STOCK_LEDGER = ['"]customer_stock_ledger['"]/.test(src) ? 1 : 0);
      // 2026-09-24 审核定（口径 3）：I8 回填迁移（一次性）要点名台账集合——不跳过本检查，而是逐个核它的写法：
      // 只许 .update({ data: { companyKey / companyKeyFrom / companyKeyAt } }) 字面量；抓 .add / .set / 集合级 .remove()（含 .where(..).remove().catch(..)）/ update({ data: 变量 })
      if (fn === 'migrateCompanyKey0923' && lit > 0) {
        const bad2 = [];
        if (/\.add\(|\.set\(/.test(src)) bad2.push('add / set');
        if (/\)\s*\.remove\(\)/.test(src)) bad2.push('集合级 remove');
        if (/update\(\s*\{\s*data\s*:\s*[A-Za-z_$]/.test(src)) bad2.push('update({ data: 变量 })');
        const upd = src.match(/\.update\(\{\s*data\s*:\s*\{[^}]*\}\s*\}\)/g) || [];
        upd.forEach(function (u) { const keys = (u.match(/\{\s*data\s*:\s*\{([^}]*)\}/)[1].match(/(\w+)\s*:/g) || []).map(k => k.replace(/\s*:/, '')); if (keys.some(k => ['companyKey', 'companyKeyFrom', 'companyKeyAt'].indexOf(k) < 0)) bad2.push('update 带了 companyKey 以外的字段：' + keys.join(',')); });
        if (!upd.length) bad2.push('找不到 update');
        if (!bad2.length) lit = 0;   // 写法全合规：这几处字面量只用来补 / 撤标签
        else alias.push(fn + '/' + f2 + '：迁移写法不合规（' + bad2.join('；') + '）');
      }
      if (lit > 0) alias.push(fn + '/' + f2 + '：字面量 customer_stock_ledger ' + lit + ' 处');
      if (/[=(,:]\s*CUST_STOCK_LEDGER\s*[;,)}\n]/.test(src.replace(/collection\(CUST_STOCK_LEDGER\)/g, ''))) alias.push(fn + '/' + f2 + '：CUST_STOCK_LEDGER 被赋给别的名字 / 当参数传');
    }
  }
  ok(alias.length === 0, '没有用变量别名写客户存货台账' + (alias.length ? '：' + alias.join('；') : ''));
  const apiSrc = fs.readFileSync(path.join(ROOT, 'cloudfunctions', 'api', 'index.js'), 'utf8');
  const confirmFn = apiSrc.slice(apiSrc.indexOf('async function actConfirmCustStock'), apiSrc.indexOf('\n}\n', apiSrc.indexOf('async function actConfirmCustStock')));
  ok(/CUST_STOCK_LEDGER\)\.add\(/.test(confirmFn), '那一处在确认入账 / 出账里（按闻喜库现场数量，事务里写）');
  // 2026-11-07 问716：问641 加的 setCustLimit／setCustMgr 是客户额度与负责人，不动存货，确切名字排除；别的 Cust 动作仍红
  ok(!/case '(adjust|fix|set|edit|patch)Cust(?!Zone'|Limit'|Mgr')\w*'/i.test(apiSrc), '没有「调整 / 修正客户存货」这类动作（fixCustZone 只改库区、不动余额，见上一条）');
  // 运维拿各种名字试：都进不去
  for (const a of ['adjustCustStock', 'setCustBalance', 'fixCustStockLedger']) {
    const x = await call('o-a', { action: a, customerOpenid: 'o-g', spec: 'Φ14×9000', weight: 100 });
    ok(!x.ok && (S.customer_stock_ledger || []).length === 0, '运维调 ' + a + '：拒，台账没多一行');
  }
  const AI = fs.readFileSync(path.join(ROOT, 'cloudfunctions', 'ai', 'index.js'), 'utf8');
  ok(/if \(AI_COLLS\.indexOf\(name\) < 0\) throw new Error\('AI 不写业务集合/.test(AI), 'AI 只写自己的集合（业务集合一律拒）');

  console.log(bad ? ('\n❌ d181 有 ' + bad + ' 处不对') : '\n✅ d181 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
