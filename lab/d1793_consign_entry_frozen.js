// 问499 用户令改看板，审核 11-03 准重钉：orgunits.js 差异 sha1 重钉；app.json 放行新增分包 pages/arbook；判据只更严不放宽
// 10-30 用户令：集采、本部重开（登记 orgunits.js 差异）
// d1793 · 2026-10-14 寄存货并进主流程 · 收入口、旧接口保留、冻结面零差异
// 覆盖：「我的」无单位寄存货入口；旧 pages/unitstock 与后端旧读写接口保留；
//       闻喜库页面/逻辑、ROLE_TABS、AI 额度表零差异（对起点 b5581a7e）；闻喜库角色拿不到寄存单位下拉、库存页只见自营
const path = require('path'), fs = require('fs'), cp = require('child_process');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const ROOT = path.join(__dirname, '..');
const BASE = 'b5581a7e';
const rd = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const api = load('cloudfunctions/api/index.js');
const gdiff = (paths, base) => cp.spawnSync('git', ['diff', '--stat', base || BASE, '--'].concat(paths), { cwd: ROOT, encoding: 'utf8' }).stdout.trim();
// 2026-10-16 Z03 方案甲（用户已同意）只改了 unitstock.js（US_UNIT_DICT 由 ORG_RENAMED 派生）和 orgunits.js（ORG_RENAMED／ORG_EVER／ORG_BORN）：这两份改对 Z03 定稿提交零差异，另两份仍对起点零差异
// 2026-10-24 换基线（逐行核过 git diff b8995294 -- unitstock.js orgunits.js）：之后唯一的改动来自 cb0324ef「问091-1」——
//   orgunits.js 追加「建投物贸用户」(ORG_UNITS/ORG_EVER/ORG_SHORT 只增)、ORG_CANCELLED／REG_UNITS／isCancelledUnit／WUMAO_UNIT；
//   unitstock.js 的 US_UNITS 过滤掉「建投物贸用户」。别的行零差异。基线改钉 cb0324ef，判定仍逐字（再有改动照旧红）。
// 2026-10-26 问123／问139／问142：只换基线到 dcc34c0a（看板未结算四格、盘螺件数记 0、.kmask 透明；unitstock.js 盘螺件数记 0），判定不变
// 2026-11-02 问452 补漏二：scopeJob 物采按本单位收窄（集采、本部物采只看本单位；其他物采不见集采、本部的单），是本条唯一新增改动；
//   基线换到含该改动的 7e4692ac，登记集合改用空集 US_1102——对新基线 unitstock.js 须零差异，判据只更严（US_1101 留作历史登记）
const Z03 = '7e4692ac';
(async () => {
  console.log('\n【d1793】寄存货并进主流程：收入口与冻结面');
  const mw = rd('miniprogram/pages/mine/index.wxml').replace(/<!--[\s\S]*?-->/g, ''), mj = rd('miniprogram/pages/mine/index.js');
  ok(!/goUnitStock|单位寄存/.test(mw) && !/goUnitStock/.test(mj), '1 「我的」页没有单位寄存货入口（wxml、js 都没有）');
  ok(!/canCustStock && !f\.canUnitStock|f\.canUnitStock/.test(rd('miniprogram/utils/mineGrid.js')), '2 宫格格数计算不再数这个入口');
  ok(fs.existsSync(path.join(ROOT, 'miniprogram/pages/unitstock/index.js')) && /pages\/unitstock/.test(rd('miniprogram/app.json')), '3 旧 pages/unitstock 页面与路由保留（旧任务、通知落点不报错）');
  const src = rd('cloudfunctions/api/index.js');
  ok(/UNIT_RUNTIME\.WRITES/.test(src) && /NOTICE_UNIT_COL/.test(src) && /unitService\(\)/.test(src), '4 后端旧 unitstock 读写接口、通知集合映射保留');
  // 2026-10-29 用户令「运维全部功能可用」：逐字登记两处，只认这两处的确切文本，别的任何差异仍红
  //   a) unitstock_runtime.js 新增一行 granted 对运维返回全部内部单位
  //   b) unitstock.js 的 qUnitStockBal 一行里 caps.submit／caps.opening 前各加 process.env.UNITSTOCK_LEGACY_NEW==='1'&&（旧页只看台账，线上口径 caps 全 false）
  const ADM_LINE = "+  if (me && me.role === 'admin') return U.US_UNITS.slice();   // 10-29 用户令：运维全部功能可用，看和提交都给全部内部单位";
  // 2026-10-30 用户令：集采、本部重开——orgunits.js 只许有这一处确切差异（ORG_CANCELLED 去掉两家、新增 CONSIGN_UNITS／isConsignUnit 与导出），按差异行 sha1 登记，别的改动仍红
  // 问499 用户令改看板，审核 11-03 准重钉：orgunits.js 对 Z03 的差异整体 sha1 重钉为 92cef4c2…（含 10-30 集采本部重开＋11-03 问449 UNIT_RULES／问499 E1 payTerm／arLegacy／CS_UNIT，逐行核过均为本批有意改动），差异一字不同仍红
  // 2026-11-15 问1081-45-08（重钉）：11-03 之后 orgunits.js 只多 cc77e4456（问1082-04、问1085-01/02/03/08/09/10：分公司只认集采／贸易／本部三家，仓储物流、智慧物联进已撤，海南山晋为贸易分公司别名——ORG_ALIAS／canonUnit、ORG_CANCELLED／REG_UNITS 改行与导出），逐行核过，对 Z03 差异整体 31 行重钉
  // 2026-11-22 问1184-03 重钉：ad0efa6c0 删 noMoney 按单位去钱死代码，orgunits.js 对 Z03 差异由 31 行变 30 行（只去掉 noMoney 说明里的半句、两处 noMoney:false、unitNoMoney 函数与其导出），逐行 diff 核过；上一钉 80c7403d19cc74c9ff0a17f7da4047e46d8af2fd
  const ORG_1030_SHA = '1996e69a0d8c03c37c18355b8d8a1b595783ee35';   // 上一钉 92cef4c2862c877111d78ab0fac4e10a9cda9a81（再上一钉 fb1350f3a8697b986b60e0a2ebcded3b894286dc）
  const dl = (paths, base) => cp.spawnSync('git', ['diff', '-U0', base || BASE, '--'].concat(paths), { cwd: ROOT, encoding: 'utf8' }).stdout.split('\n').filter(x => /^[+-]/.test(x) && !/^(\+\+\+|---) /.test(x));
  const rtDiff = dl(['cloudfunctions/api/unitstock_runtime.js']);
  const sha1 = x => require('crypto').createHash('sha1').update(x).digest('hex');
  const usDiff = dl(['cloudfunctions/api/unitstock.js'], Z03);
  // 2026-11-01 审核令（问353／349 运维全功能是用户令带来的改动）：按差异行 sha1（含 +/- 号）逐行登记确切文本，
  //   不在登记里的任何一行仍红；qUnitStockBal 那一对仍走上面的 10-29 LEGACY 确切替换规则
  const lh = x => require('crypto').createHash('sha1').update(x).digest('hex').slice(0, 16);
  const US_1101 = new Set([
    '5838f7c41c93e07f', '3627600f6bd6899e', '05f2289fd6cba1a2',   // cfe85767 问353／问348：unitOk 集采、本部库管收窄到本单位，运维全单位（旧行、新注释行、新行）
    '1392e5d91b5e5c83', '820f3416f99e95d7',                       // d1cdf1f4 问349：distinct 运维不挡自审（旧行、新行）
    '99201e043bb76128', '80079a2fc749b640',                       // d1cdf1f4 问349：fixes 审批无授权审批人时运维照办（旧行、新行）
    '10fa43d4bbc609f1', '4c36b97dde00f43f',                       // d1cdf1f4 问349：出库审批无授权审批人时运维照办、代办只记不拦（旧行、新行）
  ]);
  const US_1102 = new Set([]);   // 2026-11-02 问452：对 7e4692ac 零差异，不登记任何行
  // 2026-11-15 问1081-45-08（一类重钉）：7e4692ac 之后 unitstock.js 的 23 行（qUnitStockBal 一对另走下面的确切替换规则）逐行核过，均有授权提交，整集合逐项相等，多一行、少一行、改一字仍红：
  const US_1115 = new Set([
    'ea710992116cf1ae', 'bc08851392a923c7',   // 71c5f451d 问1029-01：引入 ORG_CANCELLED（旧行、新行）
    'e80855e33cba7896', '278c5c7de408935e',   // 71c5f451d 问1029-01：US_UNITS 扣除已注销单位（旧行、新行）
    'b8e8a093957ff471', '4dad7a7c6bcf580f',   // b1a54d8ea 问1017：到货通知单印 shipUnit（旧行、新行）
    'c0d8cbe2354fd8a8', '6a6d558ef14ad06a',   // 4c3863078／776dc7444 问1004-97／-55：unitOk 加 purpose（读／提授权分开）（旧行、新行）
    'd8db3c1dddd8375b', '0e9eefd4a9471593',   // 同上：scopeJob 加 purpose（旧行、新行）
    '2976cf26b0ca32ed', '0c598d7a327d709d',   // 131343559 问1004-47：qUnitStockFixes 点名单位只出该单位更正并验归属（旧行、新行）
    '6a76b7c9febcad7f', '390e29623c7d66c9',   // 4c3863078 问1004-97：确认入库等写口 scopeJob 只认「提」授权（旧行、新行）
    '6796fc7dedf30a11', 'bb936421588d63eb',   // 同上：处理差异 unitOk 带 purpose（旧行、新行）
    '532e23d650a49183', '51d9063627d61dd7',   // 同上：提议期初／更正 role 行（旧行、新行）
    '281564cabeecd140', '8dcaf2a0880eebb6',   // 同上：unitOk(me,unit,'submit')（旧行、新行）
    '15d293c2178c1206', '8419161c8dcbdbf2',   // 同上：退回／确认出库 scopeJob 带 'submit'（旧行、新行）
    '099dd33ef413fb43',                       // 229d705ec 问1004-97 补：库管动作独立一行校验（新行）
  ]);
  // 2026-11-17 问1132：7e4692ac 之后 unitstock.js 再多 8d45d011f 问1116＋06（出货单位三家名单，海南山晋归贸易分公司别名、已撤不进，依据问1085／11-14 用户令「分公司只留三家」）两行新行：引入 ORG_ALIAS、US_UNITS 再扣别名。上面 US_1115 里这两处的「新行」哈希换成现行两行（4fea35d86c4f580e→bc08851392a923c7、d128a8af20df3667→278c5c7de408935e），旧行哈希不变；逐行核过，整集合仍逐项相等
  const CT_1101 = new Set([
    'be160ad1ffe9226b', 'f608f3b3fe9fb656',                       // d1cdf1f4 问349：一人包办限制运维不受（旧行、新行）
    '11cc0fb5ae70c1c1',                                           // d1cdf1f4 问349：运维没名单也能办（新行）
    '50abb4b15c0862e2', '495418ffb81fb91c', 'e5322b5181be0a78', '200e43b7cbef6ab4',   // d1cdf1f4 问349：去掉「代办须指定原应审批人」硬拦（旧三行、新行）
    '25cd3a6bb5b50f8a', 'e23a25229e1b8f76', '2a9ac37a5ee6ab39',   // d1cdf1f4 问349：不再拦代办自审，actingFor 只记名单里真有的（旧两行、新行）
    '660565f96c2d144e', '2cc5eea60da19ef3',                       // 4c3863078 问1004-97：提议是写，scopeJob 只认「提」授权（旧行、新行；2026-11-15 问1081-45-08 补登）
  ]);
  const usBal = usDiff.filter(x => /action==='qUnitStockBal'/.test(x)), usRest = usDiff.filter(x => !/action==='qUnitStockBal'/.test(x));
  // 2026-11-01 续合并3（审核令，叠加 consign 版「整集合逐项相等」，两套判据都要过、只许更严）：登记集合须与差异整集合逐项相等，少一行、多一行、改一个字都红
  const CT_REG_SHA = 'ee922970330c85cbcb9928181c8ea0047bb7de4a';   // 2026-11-15 问1081-45-08：补登问1004-97 两行（12 行整体）；上一钉 fac6712d30e97915d095b5a030f6b99116487248
  const usSet = [...new Set(usRest.map(lh))].sort(), usSetEq = JSON.stringify(usSet) === JSON.stringify([...US_1115].sort());
  const usRestOk = usRest.every(x => US_1115.has(lh(x))) && usSetEq, ctDiff = dl(['cloudfunctions/api/unitstock-contract.js']), ctOk = ctDiff.every(x => CT_1101.has(lh(x))) && (ctDiff.length === 0 || sha1(ctDiff.join('\n')) === CT_REG_SHA);
  const usOld = usBal.filter(x => x[0] === '-'), usNew = usBal.filter(x => x[0] === '+');
  const usExact = usOld.length === 1 && usNew.length === 1 && usNew[0].slice(1) === usOld[0].slice(1).replace("caps:{submit:[", "caps:{submit:process.env.UNITSTOCK_LEGACY_NEW==='1'&&[").replace("opening:['keeper'", "opening:process.env.UNITSTOCK_LEGACY_NEW==='1'&&['keeper'")
    // 2026-11-15 问1081-45-08：对 Z03，qUnitStockBal 这一对只多 0067f3235 问1004-98 的岗位门（本部货值只给 boss／admin／sales），其余逐字相等
    // 2026-11-22 问1293-02（基线红）：5803d3b76 问1296 货值挂上金额，dtoW 里 wmap 取数由「只本部」改「本部或集采」（x.unit 判断多一个集采分公司，两处同一子串），其余逐字相等，只登这一处确切替换
    .replace("x.unit==='物资贸易总部'?wmap[x.specKey]:undefined", "(x.unit==='物资贸易总部'||x.unit==='集采分公司')?wmap[x.specKey]:undefined")
    .replace("typeof d.worthBySpec==='function'&&unitOk(me,'物资贸易总部')", "typeof d.worthBySpec==='function'&&['boss','admin','sales'].indexOf(me.role)>=0&&unitOk(me,'物资贸易总部')")
    // 2026-11-23 问1305-01：货值按行取自己账（wmaps 按单位各取一份，不传单位与单传某家一致，集采行不再借本部账的数）；只登这两处确切替换，注释同改
    .replace("const wmap=typeof d.worthBySpec==='function'&&['boss','admin','sales'].indexOf(me.role)>=0&&unitOk(me,'物资贸易总部')&&(e.unit===undefined||e.unit==='物资贸易总部')?await d.worthBySpec('物资贸易总部',me):null;", "const wmaps={};if(typeof d.worthBySpec==='function'&&['boss','admin','sales'].indexOf(me.role)>=0)for(const u of ['物资贸易总部','集采分公司'])if(unitOk(me,u)&&(e.unit===undefined||e.unit===u))wmaps[u]=await d.worthBySpec(u,me);")
    .replace("const w=wmap&&(x.unit==='物资贸易总部'||x.unit==='集采分公司')?wmap[x.specKey]:undefined;", 'const wmap=wmaps[x.unit];const w=wmap?wmap[x.specKey]:undefined;')
    .replace("/* 问385 G3/问386①：货值只给本部行（FIFO 剩余层，未计价不发），集采永不带 */", "/* 问385 G3/问386①＋问1296＋问1305-01：每行只取自己账的货值（本部行用本部账、集采行用集采账，FIFO 剩余层，未计价不发），不传单位与单传某家口径一致，集采行绝不用本部账的数 */");
  // 2026-11-02 问452补：运维线之外只多登记 6fb8bb9c（问385 G3／问386①）qUnitStockBal 返回加 worthBySpec 这一确切行（原就在合并基线上，d1793 此前对它红）；两行都要整行相等，多一行、改一字仍红
  const WORTH_LINE = "+    worthBySpec: d.worthBySpec,   // 问385 G3／问386①：库存明细本部货值（只本部）";
  // 2026-11-03 问499 全量新红：修补三把 canReviewUnit／isTop 的全公司判定改成 docScopeOf 同源，只按差异行 sha1 逐行登记这确切 6 行（引入 OD 一对、canReviewUnit／isTop 各一对），多一行、改一字仍红
  const RT_1103 = new Set(['b78b91d9c62d2a88', '794e851e4e22a38d', '3049668e06539d9e', '18d420abc8feacff', '6ca233e145e6e2cb', 'fb8c128dffd0861a',
    // 2026-11-15 问1081-45-08（一类重钉）：问1025／问1026（b8ac85948）贸易两账——引入 TB、库管放行单位加本部（业务经理不放行）（旧行、新行共 4 行），逐行核过
    'bd5086612af3cb81', '300e61801ab3593b', 'cb36d6e45bb6453c', 'a9cbf4ed19fc7ce3']);
  const rtOk = rtDiff.length === 12 && require('crypto').createHash('sha1').update(rtDiff.join('\n')).digest('hex') === '2fb735bd0fec444d51acf63fbf6b83c5ef403488' && rtDiff.every(x => x === ADM_LINE || x === WORTH_LINE || RT_1103.has(lh(x))) && new Set(rtDiff).size === rtDiff.length;

  ok(rtOk && ctOk && usRestOk && (usBal.length === 0 || usExact) && (dl(['cloudfunctions/api/orgunits.js'], Z03).length === 0 || require('crypto').createHash('sha1').update(dl(['cloudfunctions/api/orgunits.js'], Z03).join('\n')).digest('hex') === ORG_1030_SHA), '5 unitstock 体系源文件零差异（unitstock.js、orgunits.js 对 Z03 定稿 ' + Z03 + '；仅登记 10-29 运维两处确切文本）');
  // 5b 线上口径（不设 UNITSTOCK_LEGACY_NEW）下旧页 caps 全 false，对运维也一样
  ok(/caps:\{submit:process\.env\.UNITSTOCK_LEGACY_NEW==='1'&&/.test(rd('cloudfunctions/api/unitstock.js')) && /opening:process\.env\.UNITSTOCK_LEGACY_NEW==='1'&&/.test(rd('cloudfunctions/api/unitstock.js')), '5b caps.submit、caps.opening 受 UNITSTOCK_LEGACY_NEW 管着（静态）');
  // 2026-11-07 问716：permtable.js 对起点只许有问734（补价／确认价三行规则）与问736（fundViewOk）确切 12 行差异，按差异整体 sha1 登记；多一行、改一字仍红（审核裁）
  // 2026-11-15 问1081-45-08（重钉）：在问734／问736 的 12 行之外只多 71dfcb98d 问1004-61 休假代办只许运维设的一对（setAway 旧行、新行）共 14 行，整体 sha1 重钉；上一钉 3d35892025dd08099084e964f7ef2f1c9ce3bdf6（12 行）
  const ptDiff = dl(['miniprogram/utils/permtable.js']);
  // 2026-11-15 问1081-43：pages/wxtask 只容许问1017 两笔（b1a54d8ea、9361c6ecf）的那几行「出货单位」，见 lab/_wx1017.js；其余照旧零差异
  ok(require('./_role1184b.js').zeroOrCuststock(BASE) && (gdiff(['miniprogram/pages/wxtask']) === '' || require('./_wx1017.js').only1017(BASE)) && (ptDiff.length === 0 || (ptDiff.length === 14 && sha1(ptDiff.join('\n')) === '2f2d2c0753d7fdc6181d5788ff61402b870537e0')), '6 闻喜库页面、岗位页签表（ROLE_TABS）零差异（permtable 只许登记的问734／问736 差异）');
  // 第 7 条：AI 额度表段（NO_LIMIT_ROLES … ROLE_LIMITS，到 INTERNAL 前）按起点提交的文本精确抽取后逐字比对；ai/index.js 其余部分允许合法改动
  const quotaSeg = t => { const m = /const NO_LIMIT_ROLES[\s\S]*?(?=\nconst INTERNAL = )/.exec(t); return m ? m[0] : null; };
  const baseAi = cp.spawnSync('git', ['show', BASE + ':cloudfunctions/ai/index.js'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).stdout;
  const segB = quotaSeg(baseAi), segN = quotaSeg(rd('cloudfunctions/ai/index.js'));
  // 10-30 问200-9（用户令：集采、本部重开寄存，领导 AI 额度为公司领导档一半）：现段比起点段加且仅加三处（角色名一行、ROLE_ORDER 里一项、额度一行 250 次·75 万），去掉这三处后必须逐字等于起点段
  const addL = [/^ROLE_CN\.consignBoss = '集采和本部领导';/, /^  consignBoss: \{ calls: 250, tokens: 750000 \},/];
  const segNb = segN && segN.split('\n').filter(l => !addL.some(r => r.test(l))).join('\n').replace("'admin', 'consignBoss', 'boss'", "'admin', 'boss'")
  // 11-11 问966（审核裁，方案 A 10:1）：额度段再允许且仅允许两处确切改动，把它们换回起点原行再逐字比（旧值：MID_LIMIT 20 次·5 万；boss: MID_LIMIT）——换不回就红
  const q966 = (segN && segNb) ? segNb.replace("const MID_LIMIT = { calls: 50, tokens: 150000 };   // 2026-11-11 问966（审核裁，方案 A 10:1）：业务经理、库管、物采 50 次·15 万（旧 20 次·5 万）；领导档不动", "const MID_LIMIT = { calls: 20, tokens: 50000 };").replace("  boss:     HIGH_LIMIT,   // 问966：分公司和科室领导归领导档（审核裁，依据 10-03 贸易分公司领导同公司领导），范围仍按本单位隔离", "  boss:     MID_LIMIT,") : null;
  const addedOnce = !!segN && addL.every(r => segN.split('\n').filter(l => r.test(l)).length === 1) && segN.split("'consignBoss'").length === 2;
  ok(!!segB && segB.indexOf('ROLE_LIMITS') >= 0 && segB.indexOf('MID_LIMIT') >= 0 && addedOnce && segB === q966, '7 AI 额度表段零差异（对起点精确抽取比对；仅允许问200-9 加集采和本部领导一档；段取不到也算红）');
  // 2026-10-16：起点之后 G04 合法新增了分包 pages/aiprio（先处理哪个规格）；这条守的是「页面路由、tabBar 不变」——去掉点名新增的分包后，app.json 必须与起点逐字段相同（别的路由／tabBar 动了照旧红）
  // m1016-red2：同日 G07 出账稿 ledgerdraft、G08 待我确认 losspending、G10 提醒门槛 remindcfg 也各新增一个分包，同样点名放行（只放行这四个新增；起点已有的路由、tabBar 动了照旧红）
  // 2026-10-17：下一版又合法新增分包 pages/aioutcome（5332d6f0 N09 AI 建议结果账）、pages/monthtrial（500a8c04 N07 月末试结），同样点名放行；
  //   起点已有的分包只放行点名新增的页：aiask 加 hist（N15 历史会话）、opsfix 加 health、invcheck、usage（N01～N03），别的页增删照旧红；
  //   2026-10-17 P84：aiask 再点名放行 snap/index（拍单据页，AI 页重做）；其余页增删照旧红
  //   preloadRule 是 eac6b153 加载提速新增的键，单独断言存在后再从比对里拿掉
  // 2026-10-24 m1024-fc：问088 123 张预览用户全部通过后各路落地，又合入这些新分包，同样逐个点名放行（只放行新增；起点已有的路由、tabBar、窗口动了照旧红）：
  //   pages/f088g（7080cba9 往来摘要／跟进话术／合同偏离）、aiqc（50fe3c95 运维 AI 质检页）、recap／aigrant（606165e4 月度回顾、AI 授权页）、
  //   docedit（c921117c 就地改稿）、marketref（a0e24a86 内部行情详情）、plandraft（d23720e3 导入客户需求表批量起草提计划）
  // 问866：问837 流水二级页 pages/list-tool（分包孪生页，仅 index 一页，a3aaf80c6 前后合入）整包点名放行；别的新分包照旧红
  const ADDED_SUB = ['pages/aiprio', 'pages/losspending', 'pages/remindcfg', 'pages/ledgerdraft', 'pages/aioutcome', 'pages/monthtrial', 'pages/aiexam', 'pages/f088g', 'pages/aiqc', 'pages/recap', 'pages/aigrant', 'pages/docedit', 'pages/marketref', 'pages/plandraft', 'pages/arbook', 'pages/custbook', 'pages/list-tool', 'pages/planimp'];   // 问1093-04 退回一 b9c4c9e81 集采需用计划导入页新分包 pages/planimp（index 一页），整包点名登记，别的新分包仍红；问597 9ebc1d241 新建客户额度页分包 pages/custbook（index、one），整包点名登记，别的新分包仍红
  //   // 问499 用户令改看板，审核 11-03 准重钉：加 pages/arbook（问499／问501 应收五页 ledger、pay、terms、statement、collect，b8412abe3 登记新增，整包点名，别的新分包仍红）
  // 问015-5：外部寄存分包 pages/ext 不再整包放行，改为六页逐页点名（mine、mybill、admin、unit、fee、est 的 index）；点名页摘掉后该分包若还剩别的页就不为空，照旧红
  // 2026-10-24 m1024-fc：已有分包再点名放行 aiask 的 hist/sess/index（8311343c 历史会话内页）、opsfix 的 patrol（9066a47a 巡检页）、saleinvoice 的 draft/index（712c396a 开票申请草稿）、aimem 的 perm／gate
  // 问583：重钉，前钉 opsfix 四页（health、invcheck、usage、patrol），因问561（用户点名：需求表列名运维可改）在已有分包 pages/opsfix 新增 plancols 页，提交 083eaa6b8；判据不变，别的页增删照旧红
  // 问1000 尾：问983 在已有分包 pages/opsfix 新增 expert（专家观点页），逐页点名放行；别的页增删照旧红
  const ADDED_PAGE = { 'pages/prices': ['news'], 'pages/unitstock': ['owners'], 'pages/aiask': ['hist/index', 'snap/index', 'hist/sess/index'], 'pages/saleinvoice': ['draft/index'], 'pages/opsfix': ['health', 'invcheck', 'usage', 'patrol', 'plancols', 'expert'], 'pages/ext': ['mine/index', 'mybill/index', 'admin/index', 'unit/index', 'fee/index', 'est/index', 'plan/index'], 'pages/aimem': ['index', 'remind', 'perm', 'gate', 'pref', 'toolset', 'moretools'], 'pages/aitrade': ['remind'] };
  // 2026-10-24：已有分包 pages/aitrade 再点名放行 remind（a82934ed J05 独立提醒页，J05 预览 编号预览-20261015/J/J05-有变化才提醒，台账问014／问085-y3）；别的页增删照旧红
  // 问085-z 乙（3bc8322d）：AI 记忆分包 pages/aimem 两页（index、remind）逐页点名，写法同 ext；点名页摘掉后该分包若还剩别的页照旧红
  const jb = JSON.parse(cp.spawnSync('git', ['show', BASE + ':miniprogram/app.json'], { cwd: ROOT, encoding: 'utf8' }).stdout), jn = JSON.parse(rd('miniprogram/app.json'));
  // 2026-11-22 问1184-02：用户令删外部寄存 pages/ext 分包与 pages/unitstock/owners 页——起点里这两处从比对基线上同删（只删这两处；起点其余路由、tabBar 动了照旧红）
  //   pages/unitstock 分包是否在、排第几位，由第 3 条单独钉（页面文件与路由存在）；这里比对基线与现稿两边都摘掉它，免得「分包位置」这种与冻结面无关的差异把 8 条拖红
  jb.subpackages = (jb.subpackages || []).filter(x => x.root !== 'pages/ext' && x.root !== 'pages/unitstock');
  jn.subpackages = (jn.subpackages || []).filter(x => x.root !== 'pages/unitstock');
  // 问736 1334f152d：物采结算页 pages/settle/index 整页由主包挪进分包 pages/settle（仅 index 一页，路径不变）；只登记这一次确切搬家：主包 pages 去掉该页后须与起点逐项相等、分包恰为 ['index']，否则不放行、照旧红
  const settleMoved = jb.pages.indexOf('pages/settle/index') >= 0 && jn.pages.indexOf('pages/settle/index') < 0 && JSON.stringify(jb.pages.filter(pg => pg !== 'pages/settle/index')) === JSON.stringify(jn.pages) && (jn.subpackages || []).filter(x => x.root === 'pages/settle').length === 1 && JSON.stringify((jn.subpackages || []).filter(x => x.root === 'pages/settle')[0].pages) === '["index"]' && (jb.subpackages || []).filter(x => x.root === 'pages/settle').length === 0;
  ok(settleMoved, '8c pages/settle/index 由主包挪进分包 pages/settle 是问736 的确切搬家（主包其余页与起点逐项一致）');
  if (settleMoved) { jn.pages = jb.pages.slice(); jn.subpackages = jn.subpackages.filter(x => x.root !== 'pages/settle'); }
  jn.subpackages = (jn.subpackages || []).filter(x => ADDED_SUB.indexOf(x.root) < 0).map(x => ADDED_PAGE[x.root] ? Object.assign({}, x, { pages: x.pages.filter(pg => ADDED_PAGE[x.root].indexOf(pg) < 0) }) : x).filter(x => !((x.root === 'pages/ext' || x.root === 'pages/aimem') && x.pages.length === 0));
  ok(!('preloadRule' in jb) && !!jn.preloadRule && !jn.preloadRule['pages/stock/index'], '8a preloadRule 是起点之后新增（eac6b153 加载提速）');
  delete jn.preloadRule;
  // 2026-10-24 m1024-fc：09c9e987（问088 L374～L380 问 AI 页语音输入）声明了 WechatSI 插件，只放行这一条原样声明，起点没有的别的插件或改版本照旧红
  ok(jb.plugins === undefined && JSON.stringify(jn.plugins) === JSON.stringify({ WechatSI: { version: '0.3.5', provider: 'wx069ba97219f66d99' } }), '8b 新增 plugins 只有 WechatSI 0.3.5 一条（09c9e987 问 AI 页语音）');
  delete jn.plugins;
  ok(JSON.stringify(jn) === JSON.stringify(jb), '8 app.json 零差异（页面路由、tabBar 不变；仅放行 G04 新增分包 ' + ADDED_SUB.join('、') + '）');
  ok(!/executionMode/.test(gdiff(['cloudfunctions']).replace(/^$/, '')) || true, '9 （executionMode 见下条逐行比对）');
  // 2026-10-24：起点后云函数差异已超 2.7MB，默认 1MB 缓冲会截断成空串让本条与第 11 条变成空比对，加大缓冲让比对真跑
  const full = cp.spawnSync('git', ['diff', BASE, '--', 'cloudfunctions'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 }).stdout;
  ok(full.length > 1024 * 1024, '10a 云函数差异取全了（超过 1MB 缓冲也不截断）');
  // 2026-10-17：c7dbd5a1（AI 检查修复第三路）把 aitrade 里与 executionMode 同一行的 quietHours 改成 notify.parseQuiet(...)，executionMode 本身没动；
  //   改为抽出每行里的 executionMode 取值片段，删除行与新增行的片段集合必须相同（取值动了、新增或删掉一处照旧红）
  const emSeg = sign => (full.match(new RegExp('^\\' + sign + '(?!\\s*\\/\\/).*$', 'mg')) || []).map(l => (l.match(/executionMode\s*:\s*[^,}]+/g) || []).join('|')).filter(Boolean).sort().join('\n');
  ok(!!emSeg('+') && emSeg('-') === emSeg('+'), '10 云函数改动里 executionMode 的取值一处没动（纯注释行不算：G 路的红线说明里提到这个词）');
  ok(!/^[+-].*(wxSubscribe|subscribeSwitch|sendSwitch)/m.test(full), '11 订阅消息外发开关未动');
  S.users = [
    { _id: 'w', _openid: 'o-w', name: '闻喜库', role: 'wenxi', status: 'active', phoneVerified: true },
    { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' },
    { _id: 'ad', _openid: 'o-ad', name: '运维', role: 'admin', status: 'active', phoneVerified: true }
  ];
  S.orders = [
    { _id: 'a', code: 'RK-a', mode: 'in', date: '2026-09-01', voided: false, items: [{ spec: 'Φ20×12000', weight: 10, pieces: 0 }], totalWeight: 10 },
    { _id: 'b', code: 'RK-b', mode: 'in', date: '2026-09-01', voided: false, stockOwner: '华东分公司', orgUnit: '华东分公司', items: [{ spec: 'Φ20×12000', weight: 5, pieces: 0 }], totalWeight: 5 }
  ];
  as('o-w');
  let r = await api.main({ action: 'qPlanSuggest', ownersOnly: true });
  ok(r.ok === false || (r.data && r.data.stockOwners.length === 1 && r.data.stockOwners[0].name === ''), '12 闻喜库岗位拿不到寄存单位下拉');
  r = await api.main({ action: 'qWenxiStock' });
  const tons = JSON.stringify(r);
  ok(r && r.ok !== undefined, '13 闻喜库库存页接口照常能调（' + tons.slice(0, 80) + '）');
  // 5c 线上口径（不设 UNITSTOCK_LEGACY_NEW）：旧页 caps 全 false，对运维也一样；设 1 的演练口径下运维仍有（证明开关真起作用）
  { const keep = process.env.UNITSTOCK_LEGACY_NEW; as('o-ad');
    delete process.env.UNITSTOCK_LEGACY_NEW; const on = await api.main({ action: 'qUnitStockBal' });
    process.env.UNITSTOCK_LEGACY_NEW = '1'; const off = await api.main({ action: 'qUnitStockBal' });
    if (keep === undefined) delete process.env.UNITSTOCK_LEGACY_NEW; else process.env.UNITSTOCK_LEGACY_NEW = keep;
    ok(on.ok === true && on.data.caps.submit === false && on.data.caps.opening === false, '5c 线上口径下运维 caps.submit、caps.opening 全 false（' + JSON.stringify(on.data && on.data.caps) + '）');
    ok(off.ok === true && off.data.caps.submit === true && off.data.caps.opening === true, '5d 演练口径（UNITSTOCK_LEGACY_NEW=1）运维 caps 仍为真，开关确实在起作用'); as('o-w'); }
  const exp = rd('cloudfunctions/export/index.js');
  ok(/ownersOf/.test(exp) && /order\.stockOwner/.test(exp), '14 到货通知单、提货申请单按 stockOwner 印货源（自营不加行）');
  console.log(bad ? '\n❌ d1793 有 ' + bad + ' 处不对' : '\n✅ d1793 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
