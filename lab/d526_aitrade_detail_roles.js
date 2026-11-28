// d526 · 山晋智能体建议·详情页（T07，规格 22 §2）其余五岗：业务经理／物采／库管／客户／运维 的坞按钮、结果、字段表单。对照预览 22-AI贸易详情-岗位。
const fs = require('fs'), path = require('path');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const MP = path.join(__dirname, '..', 'miniprogram');
console.log('【d526】详情页·其余五岗（22-AI贸易详情-岗位 照图：块／行／行内按钮／坞按钮都在页内）');
let asks = [], gos = [], script = [], writes = [], wres = [], sheets = [], page = null, opened = 0;
const reg = (rel, exp) => { const p = require.resolve(path.join(MP, rel)); require.cache[p] = { id: p, filename: p, loaded: true, exports: exp }; };
reg('utils/aiTrade.js', { read: () => Promise.resolve(script.shift()), epochOf: () => 0, write: (a, d, h) => { writes.push([a, d, h]); return Promise.resolve(wres.length ? wres.shift() : { ok: true }); }, status: () => Promise.resolve({ ok: true }), reqOf: () => 'rid1' });
reg('utils/aiTradeNav.js', { toList() {}, toSettings: () => { opened++; }, toAsk: (id, sc) => { asks.push([id, sc]); } });
reg('utils/api.js', { unkAlertText: f => '还没确认是否提交上' + (f ? '，填的内容都还在' : ''), modal() {} });
reg('utils/go.js', { go: (m, r) => { gos.push(r); } });
global.wx = { getDeviceInfo: () => ({ benchmarkLevel: 50 }), showActionSheet: o => sheets.push(o), showModal() {} };
global.Page = def => { page = Object.assign({}, def, { data: JSON.parse(JSON.stringify(def.data)), setData(o) { Object.keys(o).forEach(k => { if (k.indexOf('.') > 0) { const [a, b] = k.split('.'); this.data[a] = Object.assign({}, this.data[a], { [b]: o[k] }); } else this.data[k] = o[k]; }); } }); };
require(path.join(MP, 'pages/aitrade/detail.js'));
const tick = () => new Promise(r => setImmediate(r));
const R = (k, label, display, x) => Object.assign({ k, label, display }, x || {});
const RV = {
  sales: { cust: [R('own', '客户归属', '你'), R('last', '最近成交日', '09-12'), R('deal', '成交吨数', '20 吨')], rows: [R('customer', '客户', '甲公司'), R('spec', '规格', 'HRB400E Φ25 12'), R('qty', '吨数', '40 吨', { edit: true }), R('day', '需要日期', '10-20', { edit: true }), R('price', '意向价（非报价）', '—')], pre: { qty: '40', day: '2026-10-20' }, plan: { kind: 'plan', route: '/pages/plan/index?id=PL1' } },
  purchase: { limits: [R('q', '数量上限', '40 吨'), R('p', '单价上限', '3050.00 元/吨')], origin: { kind: 'order', route: '/pages/detail/index?id=O1' } },
  keeper: { rows: [R('spec', '规格', 'X'), R('wh', '库房', '—'), R('sys', '系统数量', '79 吨'), R('ref', '原单', 'JH-1', { route: '/pages/detail/index?id=O1' })] },
  guest: { order: [R('st', '订单状态', '已退回'), R('pos', '当前岗位', '你'), R('next', '你的下一步', '补充后重新提交')], progress: [{ t: '已提交', sub: '10-03' }, { t: '等你补充', sub: '已等 1 天' }] },
  admin: { diag: [R('run', 'runid', 'RUN_scan'), R('cat', '类别', 'SOURCE_FAILED'), R('src', '源完整性', 'orders'), R('retry', '重试', '已重试'), R('send', '发送', '未发送')] }
};
const det = (role, kind, o) => ({ ok: true, data: Object.assign({ taskId: 't1', caseId: 'c1', taskKind: kind, version: 2, rev: 3, caseRev: 4, stale: false, finished: false, signError: null, role: role, title: 'x', headline: 'x', scopeLabel: '', evidence: [], sources: role === 'guest' ? [{ kind: 'order', label: '订单', route: '/pages/detail/index?id=O9' }] : [], missing: [], scenarios: [], decision: null, roleView: RV[role] || null,
  form: (role === 'sales' || role === 'guest') ? { specKey: 'HRB400E|25|12' } : null, allowedActions: [{ action: 'tradeFeedback', actionToken: 'tk', bizKey: 'bk' }].concat(role === 'admin' ? [{ action: 'tradeRunScan', actionToken: 'sk', bizKey: 'sb' }] : []) }, o || {}) });
const load = async (role, kind, o) => { page.onLoad({ taskId: 't1' }); page._alive = true; script = [det(role, kind, o)]; writes.length = 0; sheets.length = 0; asks.length = 0; gos.length = 0; wres = []; await page.reload(); };
const tap = async t => { page.dockTap({ currentTarget: { dataset: { t } } }); await tick(); };
const rb = async a => { page.rowBtn({ currentTarget: { dataset: { a } } }); await tick(); };
const fb = () => writes.filter(w => w[0] === 'tradeFeedback')[0];
const edit = (i, v) => { page.rowTap({ currentTarget: { dataset: { i, e: true } } }); page.rowSet({ detail: { value: v } }); };
const rowsOf = () => (page.data.rb.rows ? page.data.rb.rows.items : []);
const btns = () => page.data.rb.btns.map(b => b.t).join('/');

(async () => {
  console.log('\n① 块与按钮按岗位（对照预览）');
  const dock = async (role, kind) => { await load(role, kind); return page.data.dockL + '|' + page.data.dockR; };
  ok(await dock('sales', 'verify') === '进入原计划|反馈需求', '业务经理坞：左进入原计划、右反馈需求（10-09 照 22 号定稿改锚：原只有右键）');
  ok(page.data.rb.grid.items.map(x => x.label).join('/') === '客户归属/最近成交日/成交吨数' && rowsOf().map(x => x.label).join('/') === '客户/规格/吨数/需要日期/意向价（非报价）' && btns() === '查看自己的单/问AI', '业务经理：客户块三行、确认需求分段、五行、行内按钮查看自己的单／问AI（10-09 照 22 号定稿改锚：进入原计划挪到坞左）');
  ok(await dock('purchase', 'quote') === '暂无货源|核报价', '物采坞：暂无货源／核报价');
  ok(page.data.rb.grid.items.map(x => x.label + x.display).join('/') === '数量上限40 吨/单价上限3050.00 元/吨' && rowsOf().map(x => x.label).join('/') === '供应来源/同规格采购价/含税运费/付款条件/交期/报价有效期' && btns() === '条件变化/进入原采购或结算/问AI', '物采：方案内约束数格、报价六行、三个行内按钮');
  ok(await dock('keeper', 'verify') === '报告差异|核实并反馈', '库管坞：报告差异／核实并反馈');
  ok(rowsOf().map(x => x.label).join('/') === '规格/库房/系统数量/原单' && btns() === '查看原单/问AI', '库管：要核实四行；照图画问AI（审核 10-04 裁定：库管≠闻喜库）');
  ok(await dock('guest', 'verify') === '更正需要时间|补需求', '客户坞：更正需要时间／补需求');
  ok(page.data.rb.rows.items.map(x => x.label).join('/') === '订单状态/当前岗位/你的下一步' && page.data.rb.prog.length === 2 && btns() === '查本公司允许订单/追问状态', '客户：订单块（10-10 E13c 照定稿改行列，d1638）、进度块、两个行内按钮');
  ok(await dock('admin', 'diagnose') === '有界重试|诊断', '运维坞：有界重试／诊断');
  ok(rowsOf().map(x => x.label).join('/') === 'runid/类别/源完整性/重试/发送' && btns() === '查看设置/反馈恢复', '运维：诊断块五行、行内按钮');
  await load('boss', 'decide', { viewRole: 'boss' }); ok(page.data.rb === null && page.data.verOn === true, '公司领导 decide 型不出这组，「版本」小签只在这一帧');
  await load('boss', 'decide', { viewRole: 'unit', roleView: { sum: [R('stock', '本单位在库', '79 吨'), R('age', '库龄', '30–59 天'), R('out14', '近 14 天出库', '—')], bands: [R('b60', '60 天以上', '—'), R('b30', '30–59 天', '—'), R('b0', '30 天内', '—')], prog: [{ t: '等你决定', sub: '已等 1 天' }] } });
  ok(page.data.rb && page.data.rb.unit && page.data.rb.grid.t === '本单位汇总' && page.data.rb.grid.items.length === 3 && page.data.rb.rows.items.map(x => x.label).join('/') === '60 天以上/30–59 天/30 天内' && page.data.rb.prog[0].t === '等你决定' && page.data.verOn === false, '分公司／科室领导 decide：本单位汇总数格、按库龄三行、进度，不出「版本」');
  for (const r of ['sales', 'keeper', 'purchase', 'guest', 'admin']) { await load(r, r === 'admin' ? 'diagnose' : 'verify'); if (page.data.verOn) { ok(false, r + ' 不出「版本」'); } }
  ok(true, '其余岗不出「版本」');
  const W = fs.readFileSync(path.join(MP, 'pages/aitrade/detail.wxml'), 'utf8');
  ok(/class="hc" wx:if="\{\{verOn\}\}">版本/.test(W) && /wx:if="\{\{!rb\.unit[^}]*\}\}" class="scn/.test(W), 'wxml：版本小签挂 verOn、单位领导帧不出方案列表');
  await load('sales', 'verify'); await tap('进入原计划'); ok(gos[0] === '/pages/plan/index?id=PL1', '坞左进入原计划：走白名单路由');
  await load('sales', 'verify'); await rb('ask'); ok(asks[0] && asks[0][0] === 't1' && asks[0][1] === '', '业务经理问AI：带 taskId');
  const RVc = JSON.parse(JSON.stringify(RV.sales)); RVc.rows[0].edit = true; RVc.rows[0].pick = 'cust'; RVc.custOpts = [{ key: 'CK1', name: '甲公司' }, { key: 'CK2', name: '乙公司' }]; RVc.pre.cust = 'CK1';
  await load('sales', 'verify', { roleView: RVc }); ok(page.data.rb.rows.items[0].kind === 'cust' && page.data.rb.custNames.join('/') === '甲公司/乙公司', '业务经理客户行：服务端给了候选才可选');
  edit(0, 1); ok(page.data.rb.rows.items[0].display === '乙公司', '选了乙公司：行上显示名字');
  await tap('反馈需求'); ok(fb() && fb()[1].details.customerRef === 'CK2', '改过客户：提交带 customerRef（服务端重验）');
  await load('sales', 'verify'); await tap('反馈需求'); ok(fb() && fb()[1].details.customerRef === undefined, '没改客户：不带 customerRef');
  const wxml = fs.readFileSync(path.join(MP, 'pages/aitrade/detail.wxml'), 'utf8');
  ok(!/更多|moreOpen|fmOk|class="sheet fm"/.test(wxml), '没有「更多」、没有字段表单半屏');
  console.log('\n② 业务经理：分段＋一次改一项');
  await load('sales', 'verify');
  await tap('反馈需求'); let w = fb();
  ok(w && w[1].outcome === 'demand_confirmed' && w[1].details.quantityMilli === 40000 && w[1].details.neededBy === '2026-10-20' && w[1].details.specKey === 'HRB400E|25|12' && w[1].version === 2 && w[1].actionToken === 'tk', '有需求：带计划里的吨数和日期、规格键来自服务端');
  await load('sales', 'verify'); edit(2, '35'); edit(3, '2026-10-25'); ok(rowsOf()[2].display === '35 吨' && rowsOf()[3].display === '10-25' && page.data.ei === -1, '点一行只改这一项，改后显示新值');
  await tap('反馈需求'); w = fb(); ok(w && w[1].details.quantityMilli === 35000 && w[1].details.neededBy === '2026-10-25', '改过的值提交');
  await load('sales', 'verify'); page.rowTap({ currentTarget: { dataset: { i: 0, e: false } } }); ok(page.data.ei === -1, '客户行不可改');
  await load('sales', 'verify'); page.segTap({ currentTarget: { dataset: { k: 'none' } } }); await tap('反馈需求'); ok(fb() && fb()[1].outcome === 'no_demand' && Object.keys(fb()[1].details).length === 0, '暂无需求 → no_demand');
  await load('sales', 'verify'); page.segTap({ currentTarget: { dataset: { k: 'other' } } }); await tap('反馈需求'); ok(writes.length === 0 && page.data.msg, '其他没选原因：不提交');
  page.subTap({ currentTarget: { dataset: { k: 'unreachable' } } }); await tap('反馈需求'); ok(fb() && fb()[1].outcome === 'unreachable', '其他＋联系不上 → unreachable');
  await load('sales', 'verify', { form: null }); await tap('反馈需求'); ok(writes.length === 0 && page.data.msg === '缺少规格，请刷新', '服务端没给规格键：不提交');
  await load('sales', 'verify'); await rb('src'); ok(gos[0] === '/pages/plan/index?id=PL1', '进入原计划：走白名单路由');
  console.log('\n③ 物采：六行逐项填，核报价六项齐才提交');
  await load('purchase', 'quote'); await tap('核报价'); ok(writes.length === 0 && page.data.msg === '六项都要有', '六项没填齐：不提交');
  edit(0, '电话'); edit(1, '3050'); edit(2, 'x'); edit(3, '30'); edit(4, '7'); await tap('核报价'); ok(writes.length === 0 && page.data.msg === '六项都要有', '缺一项（报价有效期）：仍不提交');
  edit(0, '电话'); edit(1, '3050'); edit(2, '含税含运'); edit(3, '30'); edit(4, '7'); edit(5, '2026-10-20');
  ok(rowsOf()[1].display === '3050 元/吨' && rowsOf()[3].display === '30 天', '逐项填后显示单位');
  await tap('核报价'); w = fb();
  ok(w && w[1].outcome === 'quote_confirmed' && w[1].details.amountFenPerTon === 305000 && w[1].details.termsDays === 30 && w[1].details.deliveryDays === 7 && w[1].details.validUntil === '2026-10-20' && w[1].details.source === '电话' && w[1].details.taxFreight === '含税含运', '报价六项按后端字段名提交（元→分）');
  await load('purchase', 'quote'); edit(0, 'a'); edit(1, '3050'); edit(2, 'b'); edit(3, '-1'); edit(4, '7'); edit(5, '2026-10-20'); await tap('核报价'); ok(writes.length === 0 && page.data.msg === '数字不对', '账期为负：不提交');
  await load('purchase', 'quote'); await tap('暂无货源'); ok(fb() && fb()[1].outcome === 'supply_unavailable', '暂无货源');
  await load('purchase', 'quote'); wres = [{ ok: false, completion: 'unknown' }]; await rb('terms'); ok(fb() && fb()[1].outcome === 'terms_changed' && sheets[0].alertText === '还没确认是否提交上', '行内：条件变化（按钮类，结果未明不加后半句）');
  await load('purchase', 'quote'); await rb('terms'); ok(fb() && fb()[1].outcome === 'terms_changed', '行内：条件变化');
  await rb('src'); ok(gos[0] === '/pages/detail/index?id=O1', '行内：进入原采购或结算'); await rb('ask'); ok(asks.length === 1 && asks[0][0] === 't1' && asks[0][1] === '', '行内：问AI 带当前 taskId');
  console.log('\n④ 库管：报告差异先出一行，再点提交');
  await load('keeper', 'verify'); await tap('核实并反馈'); ok(fb() && fb()[1].outcome === 'stock_verified', '核实并反馈 → stock_verified');
  await load('keeper', 'verify'); await tap('报告差异'); ok(page.data.pend && writes.length === 0, '报告差异：先出差异吨数一行，不直接提交');
  await tap('报告差异'); ok(writes.length === 0 && page.data.msg, '没填：不提交');
  page.pendSet({ detail: { value: '0' } }); await tap('报告差异'); ok(writes.length === 0, '差异为 0：不提交');
  page.pendSet({ detail: { value: '-1.5' } }); await tap('报告差异'); ok(fb() && fb()[1].outcome === 'discrepancy' && fb()[1].details.diffMilli === -1500, '少为负，毫吨');
  await load('keeper', 'verify'); await rb('src'); ok(gos[0] === '/pages/detail/index?id=O1', '查看原单：走白名单路由');
  { const n0 = asks.length; await load('keeper', 'verify'); await rb('ask'); ok(asks.length === n0 + 1 && asks[n0][0] === 't1' && asks[n0][1] === '', '库管：问AI 只带当前 taskId'); }
  await load('sales', 'confirm'); ok(['customer', 'spec', 'price'].every(k => { const r = page.data.rb.rows.items.filter(x => x.k === k)[0]; return r && r.edit === false; }) && ['qty', 'day'].every(k => page.data.rb.rows.items.filter(x => x.k === k)[0].edit === true), '业务经理：客户／规格／意向价三行不可改（无›），吨数与需要日期可改');
  console.log('\n⑤ 客户');
  await load('guest', 'verify'); await tap('补需求'); ok(fb() && fb()[1].outcome === 'information_provided', '补需求 → information_provided');
  await load('guest', 'verify'); await tap('更正需要时间'); page.pendSet({ detail: { value: '2026-10-15' } }); await tap('更正需要时间'); ok(fb() && fb()[1].outcome === 'demand_changed' && fb()[1].details.neededBy === '2026-10-15' && fb()[1].details.quantityMilli === undefined, '更正需要时间：只带日期');
  await load('guest', 'verify'); await rb('ask'); ok(asks[0][0] === 't1' && asks[0][1] === 'order', '追问状态：带 taskId、限这一单'); await rb('src'); ok(gos[0] === '/pages/detail/index?id=O9', '查本公司允许订单：白名单来源');
  await load('guest', 'verify', { sources: [{ kind: 'order', label: '订单', route: 'javascript:1' }] }); ok(btns() === '追问状态', '来源路由不在白名单：按钮不画');
  console.log('\n⑥ 运维：有界重试复用手动扫描通道');
  await load('admin', 'diagnose'); await tap('诊断'); ok(fb() && fb()[1].outcome === 'diagnosed', '诊断');
  await load('admin', 'diagnose'); await rb('recover'); ok(fb() && fb()[1].outcome === 'recovered' && fb()[1].details.evidenceRunId === 'RUN_scan', '反馈恢复：证据是诊断块里的 runid');
  await load('admin', 'diagnose'); await tap('有界重试'); w = writes.filter(x => x[0] === 'tradeRunScan')[0];
  ok(w && w[1].mode === 'scan' && w[1].actionToken === 'sk', '有界重试：走 tradeRunScan，带服务端令牌');
  await load('admin', 'diagnose'); wres = [{ ok: false, code: 'SCAN_TOO_SOON', msg: '间隔不到 60 秒' }]; await tap('有界重试'); ok(page.data.msg === '间隔不到 60 秒', '服务端拒绝：原话显示');
  await load('admin', 'diagnose', { allowedActions: [{ action: 'tradeFeedback', actionToken: 'tk', bizKey: 'bk' }] }); await tap('有界重试'); ok(writes.length === 0, '没有扫描令牌：不发');
  await load('admin', 'diagnose'); await rb('settings'); ok(opened === 1, '查看设置');
  console.log('\n⑦ 禁用与失败');
  await load('keeper', 'verify', { stale: true }); ok(page.data.canFb === false, '版本过期：禁用'); await tap('核实并反馈'); ok(writes.length === 0, '禁用时点了也不提交');
  await load('keeper', 'verify', { allowedActions: [] }); ok(page.data.canFb === false, '没有令牌：禁用');
  await load('keeper', 'verify', { finished: true }); ok(page.data.canFb === false, '已结束：禁用');
  await load('keeper', 'verify'); wres = [{ ok: false, code: 'REV_CONFLICT', msg: '内容已变化，请刷新' }]; script = [det('keeper', 'verify')]; await tap('核实并反馈'); await tick(); ok(page.data.msg === '内容已变化，请刷新', '明确失败：显示服务端原话');
  console.log('\n⑧ 结果未明：表单类加「填的内容都还在」，按钮类不加（共用 api.unkAlertText）');
  await load('purchase', 'quote'); edit(0, '电话'); edit(1, '3050'); edit(2, 'x'); edit(3, '30'); edit(4, '7'); edit(5, '2026-10-20'); wres = [{ ok: false, completion: 'unknown' }]; await tap('核报价');
  ok(sheets.length === 1 && sheets[0].alertText === '还没确认是否提交上，填的内容都还在', '物采核报价（表单类）：加后半句');
  await load('sales', 'verify'); wres = [{ ok: false, completion: 'unknown' }]; await tap('反馈需求'); ok(sheets[0].alertText === '还没确认是否提交上，填的内容都还在', '业务经理有需求：加后半句');
  await load('keeper', 'verify'); wres = [{ ok: false, completion: 'unknown' }]; await tap('核实并反馈'); ok(sheets[0].alertText === '还没确认是否提交上', '库管（按钮类）：不加');
  sheets[0].success({ tapIndex: 1 }); await tick(); ok(writes.filter(x => x[0] === 'tradeFeedback').length === 2 && writes[1][1].outcome === 'stock_verified', '再交一次：同一个结果');
  const js = fs.readFileSync(path.join(MP, 'pages/aitrade/detail.js'), 'utf8');
  ok(!/还没确认是否提交上|填的内容都还在/.test(js) && /unkAlertText/.test(js), '页面里没有自己写的结果未明文案（统一走共用层 unkAlertText）');
  ok(/catchtouchmove/.test(wxml) && /cursor-spacing/.test(wxml), '遮罩防穿透、输入框防键盘盖');
  console.log(bad ? '\n❌ 有失败 ' + bad : '\n✅ 全部通过'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('  ❌ 崩溃 ' + (e && e.stack)); process.exit(1); });
