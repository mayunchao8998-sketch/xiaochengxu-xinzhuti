// d2145 N14b：追问胶囊（规则生成、最多 3、按岗位、不泄露）＋出处各来源行数＋四类自带卡保持定稿样子
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
let bad = 0, n = 0;
const ok = (name, c) => { n++; if (!c) { console.log('✗ ' + name); bad++; } };
const asstSrc = rd('cloudfunctions/ai/assistant.js');
const i0 = asstSrc.indexOf('const INTENTS = {'), j0 = asstSrc.indexOf('\n};', i0);
const INTENTS = eval('(' + asstSrc.slice(i0 + 'const INTENTS = '.length, j0 + 2) + ')');
const F = require('../cloudfunctions/ai/followups.js');
const stk = (spec, tbl) => [{ tool: 'getStock', args: spec ? { spec } : {}, result: { table: tbl || [] } }];
const B = (role, outs, o) => F.build({ role }, outs, Object.assign({ INTENTS, qText: '' }, o || {}));
const S = 'Φ25×9000';
// 行为
const sales = B('sales', stk(S, [{ 规格: S }]));
ok('业务经理：批次明细＋同直径另一定尺＋去提计划', sales.length === 3 && sales[0].q === S + '的批次明细' && sales[1].q === 'Φ25×12000还剩多少' && sales[2].go === 'plan');
ok('最多 3 个', B('sales', stk(S, [{ 规格: S }])).length <= 3);
ok('表里有别的规格优先取表里的', B('sales', stk(S, [{ 规格: S }, { 规格: 'Φ20×12000' }]))[1].q === 'Φ20×12000还剩多少');
const guest = B('guest', stk(S, [{ 规格: S }]));
ok('客户岗：无批次明细（该工具客户没有）', !guest.some(x => /批次/.test(x.t + (x.q || ''))) && guest.some(x => x.go === 'plan'));
ok('库管：有批次、没有去提计划（库管不能提计划）', B('keeper', stk(S, [{ 规格: S }])).some(x => /批次/.test(x.t)) && !B('keeper', stk(S, [{ 规格: S }])).some(x => x.go));
ok('领导：不给去提计划', !B('boss', stk(S, [{ 规格: S }])).some(x => x.go));
ok('分公司领导：不给批次层', !B('boss', stk(S, [{ 规格: S }]), { unitBoss: true }).some(x => /批次/.test(x.t)));
ok('闻喜库一律不出', B('wenxi', stk(S, [{ 规格: S }])).length === 0);
ok('价格类：看走势', B('sales', [{ tool: 'getPrices', args: { spec: S }, result: { table: [] } }]).some(x => x.t === '看走势'));
ok('客户岗价格走势：不出挂牌价胶囊', !B('guest', [{ tool: 'getPriceHistory', args: { spec: S }, result: { table: [] } }]).some(x => /挂牌/.test(x.t + x.q)));
ok('没有合适的不出：经营汇总', B('boss', [{ tool: 'getBizSummary', args: {}, result: { table: [] } }]).length === 0);
ok('客户档案不出（不带客户名）', B('sales', [{ tool: 'getCustomer', args: { party: '某某公司' }, result: { table: [] } }]).length === 0);
ok('拒答／没权限／没找到客户／导出 都不出', B('sales', [{ tool: 'getStock', args: { spec: S }, result: { refused: true } }]).length === 0 && B('sales', [{ tool: 'getStock', denied: true }]).length === 0 && B('sales', [{ tool: 'getStock', args: { spec: S }, result: { notFound: true } }]).length === 0 && B('sales', [{ tool: 'exportFile', args: {}, result: { table: [] } }]).length === 0);
ok('规格不是规格表里的就不出（防模型编的名）', B('sales', stk('乱编规格', [])).every(x => !/乱编/.test(x.t + (x.q || ''))));
ok('和用户刚问的同一句不重复出', !B('sales', stk(S, [{ 规格: S }]), { qText: 'Φ25×12000 还剩多少' }).some(x => x.q === 'Φ25×12000还剩多少'));
const words = /进价|成本|客户|公司|毛利|利润|欠款/;
let leak = false; ['boss', 'admin', 'sales', 'purchase', 'keeper', 'guest'].forEach(r => ['getStock', 'getInboundBatches', 'getPrices', 'getPriceHistory', 'getRunout', 'getHolding', 'getMyPlans'].forEach(t => B(r, [{ tool: t, args: { spec: S }, result: { table: [{ 规格: S }] } }]).forEach(x => { if (words.test(x.t + (x.q || ''))) leak = true; })));
ok('任何岗位任何工具的胶囊文字都不含进价／成本／客户／毛利', !leak);
// 行数
ok('rowCount：表行数；截断取总数；无表为 0', F.rowCount({ table: [1, 2, 3] }) === 3 && F.rowCount({ table: [1], more: { total: 40 } }) === 40 && F.rowCount({ table: [] }) === 0 && F.rowCount({ text: 'x' }) === 0 && F.rowCount({ refused: true, table: [1] }) === 0);
// 接线
const IX = rd('cloudfunctions/ai/index.js'), CJ = rd('miniprogram/pages/aiask/index.js'), CW = rd('miniprogram/pages/aiask/index.wxml'), CC = rd('miniprogram/pages/aiask/index.wxss');
const PKJ = rd('miniprogram/pages/aiask/pk.js'), PLW = rd('miniprogram/pages/aiask/components/pick-list/index.wxml'), PLC = rd('miniprogram/pages/aiask/components/pick-list/index.wxss');
// 2026-11-21 问1191：pick-list 多接一个 selt（提问卡点选后收成「已选：xx」的文字），tpl 判据与反证锚点跟到新原文，只严不松
// 2026-10-29 问168（用户看过三张预览说「开工」）＋问164：追问胶囊 .fw/.fwp 与 tapFup 由统一选项组件 pick-list（无底无线的行）＋ tapPick 取代；追问仍经 PK.local 并进选项，点一行＝一次普通提问。下面 client_wire／client_ask／tpl／lite 逐条改钉到新结构，判据只严不松，反证锚点跟到新原文
// 2026-10-24 审核：client_wire 换成问088 L340 下一问落地后的写法（fups: nq88 ? [nq88] : fupsOf(d.fups)）；client_ask 收到 tapFup 函数体内判（L304 sfAlt 有同一句，整份文件判会让反证失灵）。都是改严，不放宽
const C = {
  server_fups: s => /fups: \(!exOut && !candOut && !draft && !ctx\.refused\)/.test(s.IX) && /require\('\.\/followups\.js'\)\.build\(me, outs, \{ INTENTS: asst\.INTENTS, unitBoss: unitBoss\(me\), qText: q0, ledger: !!data\.ledgerUnit\(me\) \}\)/.test(s.IX),   // 问237：build 选项多传 ledger（寄存账不出按客户分组），断言跟上并要求带上
  server_rows: s => /rowCount\(o\.result\)/.test(s.IX) && /\{ tool: o\.tool, denied: false, n \}/.test(s.IX),
  no_llm: s => !/llm|chat/i.test(s.FS),
  client_wire: s => /fups: nq88 \? \[nq88\] : fupsOf\(d\.fups\)/.test(s.CJ) && /usedR: usedRows\(d\.steps/.test(s.CJ) && /const FUP_GO = \{ plan: '\/pages\/plan\/index' \}/.test(s.CJ) && /tapPick\(e\) \{/.test(s.CJ) && /\(parts\.fups \|\| \[\]\)\.forEach\(f => \{ if \(f\.q\) add\(f\.t, \{ send: f\.q \}\); else if \(f\.go\) add\(f\.t, \{ act: 'go', go: f\.go \}\); \}\)/.test(s.PKJ) && /PK\.local\(\{ cands:[^\n]*fups: nq88 \? \[nq88\] : fupsOf\(d\.fups\)/.test(s.CJ) && /\.slice\(0, 3\)\s*\.map\(x => \(\{ t: x\.t\.slice\(0, 24\)/.test(s.CJ),
  client_ask: s => { const b = (s.CJ.match(/\n  tapPick\(e\) \{[\s\S]*?\n  \},/) || [''])[0]; return /if \(this\.data\.usedUp\) return;/.test(b) && /this\.run\(m\.pk\.pid \? \{ question: q, pick: \{ pid: m\.pk\.pid, oid \} \} : \{ question: q \}, m\.pk\.pid && m\.pk\.kind === 'ask' \? null : q\);/.test(b) && /if \(this\.data\.thinking \|\| this\.data\.typing\) return;/.test(b); },
  tpl: s => /<pick-list wx:if="\{\{item\.done && item\.pk && item\.kind !== 'stepcard'\}\}" pk="\{\{item\.pk\}\}" sel="\{\{item\.pkSel\}\}" selt="\{\{item\.pkSelT\}\}" data-id="\{\{item\.id\}\}" bindpick="tapPick" \/>/.test(s.CW) && !/bindtap="tapFup"|class="fw fin"/.test(s.CW) && /bindtap="tap"/.test(s.PLW) && /wx:for="\{\{item\.usedR\}\}"/.test(s.CW) && /\{\{u\.c \|\| '—'\}\}/.test(s.CW),
  // 选项行无底无线无阴影无模糊（问168 定稿），lite 与常态同形，所以不再有 .lite 实底规则；钉「行上没有卡面」，且页里不许留旧 .fwp 胶囊
  lite: s => /^\.pk-r \{[^}]*min-height: 88rpx;/m.test(s.PLC) && !/^\.pk-r[^{]*\{[^}]*(^|[;\s{])(background|border(-[a-z]+)?|box-shadow|backdrop-filter)\s*:/m.test(s.PLC) && !/\.nlw \.fwp/.test(s.CC),
  nl_gate_kept: s => /const nl = !s\.cash && !s\.wk && !s\.pc && !s\.sh/.test(s.CJ),
};
const src = { IX, CJ, CW, CC, PKJ, PLW, PLC, FS: rd('cloudfunctions/ai/followups.js') };
for (const k in C) ok('现状 ' + k, C[k](src));
const R = {
  server_fups: s => ({ ...s, IX: s.IX.replace('fups: (!exOut', 'fupx: (!exOut') }),
  server_rows: s => ({ ...s, IX: s.IX.split('rowCount(o.result)').join('rowCountx(o.result)') }),
  no_llm: s => ({ ...s, FS: s.FS + "\nconst llm = require('./llm.js');" }),
  client_wire: s => ({ ...s, CJ: s.CJ.replace('fups: nq88 ? [nq88] : fupsOf(d.fups)', 'fups: []') }),
  client_ask: s => ({ ...s, CJ: s.CJ.replace(/(\n  tapPick\(e\) \{[\s\S]*?)this\.run\(m\.pk\.pid \? \{ question: q, pick: \{ pid: m\.pk\.pid, oid \} \} : \{ question: q \}, m\.pk\.pid && m\.pk\.kind === 'ask' \? null : q\);/, '$1return;') }),
  client_ask_usedup: s => ({ ...s, CJ: s.CJ.replace(/(\n  tapPick\(e\) \{[\s\S]*?)if \(this\.data\.usedUp\) return;/, '$1') }),
  lite_card: s => ({ ...s, PLC: s.PLC + '\n.pk-r { background: #fff; }' }),
  tpl: s => ({ ...s, CW: s.CW.replace('selt="{{item.pkSelT}}" data-id="{{item.id}}" bindpick="tapPick" />', 'selt="{{item.pkSelT}}" data-id="{{item.id}}" />') }),
  client_wire_pk: s => ({ ...s, PKJ: s.PKJ.replace("(parts.fups || []).forEach(f =>", "(parts.fupx || []).forEach(f =>") }),
  nl_gate_kept: s => ({ ...s, CJ: s.CJ.replace('const nl = !s.cash && !s.wk && !s.pc && !s.sh', 'const nl = true') }),
};
for (const k in R) ok('反证 ' + k + ' 还原后应变红', !C[k.replace(/_(usedup|card|pk)$/, '')](R[k](src)));
// 行为反证：去掉岗位过滤／截 3 的实现必须被上面行为检查抓到
const FSrc = src.FS;
const run2 = code => { const m = { exports: {} }; new Function('module', 'exports', 'require', code)(m, m.exports, p => require(p.startsWith('.') ? path.join(root, 'cloudfunctions/ai', p) : p)); return m.exports; };
const noRole = run2(FSrc.replace('function allow(INTENTS, role, intent) {', 'function allow(INTENTS, role, intent) { return true;'));
ok('反证：岗位过滤拿掉后，领导会拿到去提计划（检查会变红）', noRole.build({ role: 'boss' }, stk(S, [{ 规格: S }]), { INTENTS }).some(x => x.go));
const no3 = run2(FSrc.replace('.slice(0, 3)', ''));
ok('反证：截 3 拿掉后能超过 3 个条件成立或不变', no3.build({ role: 'sales' }, stk(S, [{ 规格: S }]), { INTENTS }).length >= 3);
// 四类自带卡：各有定稿预览，保持定稿样子（不改成 N14 新版）
const dsg = (() => { try { const u = require('child_process').execSync('git remote get-url origin', { cwd: root, encoding: 'utf8' }).trim(); return /^\//.test(u) ? path.join(u, 'docs', '设计') + '/' : path.join(root, 'docs', '设计') + '/'; } catch (e) { return path.join(root, 'docs', '设计') + '/'; } })();   // 预览图可能只在正式仓工作区：从克隆的 origin（本机路径）推出，不写死目录
const prev = [['cash', '编号预览-20261016-下一版/N08-智能体可用现金.html'], ['wk', '编号预览-20261015/J/J10-周报来源单号.html'], ['sh', '编号预览-20261015/G/G03-卖还是压.html'], ['pc', '编号预览-20261015/G/G11-卖低了.html']];
prev.forEach(([k, f]) => ok('定稿预览在：' + k + ' ← ' + f, fs.existsSync(dsg + f) || fs.existsSync(path.join(root, 'docs/设计', f))));
console.log(bad ? '失败 ' + bad : '全部通过 ' + n);
process.exit(bad ? 1 : 0);
