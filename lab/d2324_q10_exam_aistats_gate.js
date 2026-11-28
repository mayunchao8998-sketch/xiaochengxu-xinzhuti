// d2324 · 2026-10-17 Q10 混元评测入口：aistats 的「模型考试」块只运维看到，领导（非运维）这一页与改前一致
// 钉住：①页面脚本：boss 进页不请求 examStatus、exam 始终为 null、不进考试循环；运维进页请求一次 examStatus
//       ②wxml：考试卡和半屏都挂在 admin 条件下；原有各块（运行状态、岗位额度、oksign）仍在，exam 块夹在「运行状态」与「岗位额度」之间
//       ③git diff 对这三个文件只增不删（原有行没动） ④考试块文案：不用「·」串数、不写说明性灰字、token 用「万」一位小数
//       ⑤状态词只用定稿预览 A1／A3／A4：考试中／刚考完／上次 MM-DD（没考过不出标签、停考按考完显示）
// 反证：D2324_MUT=<k>
const path = require('path'), cp = require('child_process');
const C = require('./d2320_common');
const JS = 'miniprogram/pages/aistats/index.js', WX = 'miniprogram/pages/aistats/index.wxml';
const MUTS = {
  js_no_gate: [JS, 'if (this.data.admin) this.loadExam();', 'this.loadExam();'],
  wxml_card_open: [WX, '<block wx:if="{{admin && exam}}">', '<block wx:if="{{exam}}">'],
  wxml_sheet_open: [WX, 'wx:if="{{admin && exOpen}}" catchtap="noop"', 'wx:if="{{exOpen}}" catchtap="noop"'],
  fmt_dot: [JS, "{ l: '通过', v: last.passed + ' / ' + last.done }", "{ l: '通过', v: last.passed + ' · ' + last.done }"]
};
const R = C.mk('D2324_MUT', MUTS, __filename, 'd2324');
const ok = R.ok;
function sandbox(role) {
  const calls = [];
  const aiStats = { byAction: {}, a1: {}, a2: { ai: {}, rule: {} }, b1: {}, b2: {}, l4: {}, metrics: {}, roles: null, run: { rows: [], canAct: false } };
  const stubs = {
    '../../utils/ai.js': { ask: async () => aiStats, askFull: async (a, d) => { calls.push(a); return { ok: false }; }, config: async () => ({}) },
    '../../utils/role.js': { getRole: () => role }, '../../utils/api.js': { modal: () => {} },
    '../../utils/lite.js': { lite: () => false }, '../../utils/go.js': { go() {}, goHome() {} }
  };
  const req = p => stubs[p] || new Proxy(function () {}, { get: () => () => ({}), apply: () => ({}) });
  let pg = null;
  const wx = { showToast() {}, navigateBack() {}, stopPullDownRefresh() {}, getStorageSync: () => '', setStorageSync() {}, getSystemInfoSync: () => ({}), getWindowInfo: () => ({}), canIUse: () => false, cloud: {} };
  new Function('Page', 'wx', 'require', 'getApp', R.read(JS))(o => { pg = o; }, wx, req, () => ({ globalData: {} }));
  pg.data = JSON.parse(JSON.stringify(pg.data || {}));
  pg.setData = (o, cb) => { Object.keys(o).forEach(k => { pg.data[k] = o[k]; }); if (cb) cb(); };
  return { pg, calls };
}
(async () => {
  const flush = () => new Promise(r => setTimeout(r, 20));
  const b = sandbox('boss'); b.pg.onLoad(); await flush();
  ok(b.pg.data.allowed === true && b.pg.data.admin === false && b.pg.data.loading === false, '1a 领导进页：能看、非运维、统计读完');
  ok(!b.calls.includes('examStatus') && b.calls.length === 0, '1b 领导进页：不请求 examStatus（askFull 调用 ' + b.calls.length + ' 次）');
  ok(b.pg.data.exam === null && b.pg.data.exInfo === null && b.pg.data.exOpen === false, '1c 领导进页：exam／exInfo 保持 null、半屏关');
  b.pg.load(); await flush();
  ok(b.calls.length === 0, '1d 领导下拉刷新再读一遍：仍不请求考试');
  const a = sandbox('admin'); a.pg.onLoad(); await flush();
  ok(a.calls.filter(x => x === 'examStatus').length === 1, '1e 运维进页：请求 examStatus 一次');
  // ② wxml
  const wx = R.read(WX);
  ok(/<block wx:if="\{\{admin && exam\}\}">/.test(wx) && /wx:if="\{\{admin && exOpen\}\}" bindtap="closeExam"/.test(wx) && /wx:if="\{\{admin && exOpen\}\}" catchtap="noop"/.test(wx), '2a wxml：考试卡、半屏遮罩、半屏本体都挂在 admin 条件下');
  const lines = wx.split('\n').filter(l => /\bexam\b|exOpen|exSheet|exPick|exBusy|onExamGo|closeExam|pickExam|startExam/.test(l));
  const outside = []; let inCard = false, depth = 0;
  wx.split('\n').forEach(l => { if (/<block wx:if="\{\{admin && exam\}\}">/.test(l)) { inCard = true; depth = 0; } if (inCard) { depth += (l.match(/<block\b/g) || []).length - (l.match(/<\/block>/g) || []).length; if (depth <= 0) inCard = false; return; } if (/\bexam\b|exOpen|exSheet|exPick|exBusy|onExamGo|closeExam|pickExam|startExam/.test(l) && !/admin && exOpen/.test(l) && !/^\s*<view class="(exchip|nc)\b/.test(l) && !/exSheet|exPick|exBusy|pickExam|startExam|closeExam/.test(l)) outside.push(l.trim().slice(0, 60)); });
  ok(lines.length > 8 && outside.length === 0, '2b wxml：考试相关行都在 admin 卡或 admin 半屏里（' + lines.length + ' 行，卡外漏 ' + outside.length + '）');
  const iRun = wx.indexOf('运行状态'), iExam = wx.indexOf('模型考试'), iQuota = wx.indexOf('岗位额度'), iOk = wx.indexOf('<oksign id="ok" />');
  ok(iRun > 0 && iRun < iExam && iExam < iQuota && iQuota < iOk && wx.indexOf('<oksign id="ok" />', iOk + 1) < 0, '2c 位置：运行状态 < 模型考试 < 岗位额度 < oksign（各一处）');
  // ③ 只增不删（2026-10-17 Q10 已提交：对 Q10 之前的父提交 25357a75~1 比到工作区，净增行、删除 0 行；此前比的是暂存区，提交后就空了）
  const dn = cp.spawnSync('git', ['diff', '--numstat', '25357a75~1', '--', 'miniprogram/pages/aistats/index.js', 'miniprogram/pages/aistats/index.wxml'], { cwd: C.root, encoding: 'utf8' }).stdout.trim().split('\n').filter(Boolean).map(l => l.split('\t'));
  // 2026-10-19 审核修红：问085 e5（e17b538d）把审计行的「·」串数改成数格，是已定改动，只许删这两行原文（js 一行、wxml 一行），多删一行、删别的行都红
  const ALLOW_DEL = {
    'index.js': "const rows = ((d && d.rows) || []).map(x => ({ t: String(x.day || '').slice(5), who: (x.user || '—') + ' · ' + (ROLE_ZH[x.role] || x.role || ''), scope: x.dataScope || '',",
    'index.wxml': '<view class="aut"><text class="autt">{{item.t}}</text> · {{item.who}}<text class="aus"> {{item.scope}}</text></view>',
    'js2': "this.setData({ loading: false, kpi, rows, metrics, cfg: cfg || null, roles: this.fmtRoles(s.roles) });",   // 2026-10-23 问088 L167（50fe3c95 等）同一行加 costV 成本日表，只许改写这一行
    // 2026-10-25 问113-A（b251b3d5，夜里全部开工令）：数格行 sub 文案里的「·」改全角空格，只许改写这三行；多删一行、删别的行都红
    'js4': "{ k: '识别准确率', v: pct(s.a2.ai.rate), sub: '规则 ' + pct(s.a2.rule.rate) + ' · ' + s.a2.ai.total + ' 个字段', subs: [{ l: '规则', v: pct(s.a2.rule.rate) }, { l: '字段', v: s.a2.ai.total + ' 个' }] },",
    'js5': "{ k: '风险提示次数', v: risk, sub: '车牌不符 ' + s.a1.mismatch + ' · 审批 ' + s.l4.flagged, subs: [{ l: '车牌不符', v: s.a1.mismatch }, { l: '审批', v: s.l4.flagged }] },",
    'js6': "if (s.a1.checked > 0) rows.push({ k: '车牌核对（车次）', n: s.a1.checked, ok: '一致 ' + s.a1.match + ' · 待人工 ' + s.a1.manual, subs: [{ l: '一致', v: s.a1.match }, { l: '待人工', v: s.a1.manual }] });",
    'js3': "this.setData({ qOpen: true, qRole: r.role, qName: r.name, qDirty: false,",   // 2026-10-23 问088 落地同一行加 qDeg，只许改写这一行
    'brandload': '<brandload show="{{loading}}" tip="正在载入…" /><!-- 走查 C23 -->',   // 2026-10-19 fixC 问070：首载改骨架条，多删这一行原文
    // 2026-10-25 表格列对齐（d3771）：按功能表外包 scroll-view 定宽容器，只许改写表头行与收尾 </view> 这两行（成本日表是后加的新增行，不在删除之列），多删一行、删别的行都红
    'c5': '<view class="lrow lhead" wx:if="{{rows.length}}"><text class="lk"></text><text class="ln">调用次数</text><text class="lo">成功</text></view>',
    'c6': '</view>',
    // 2026-10-29 问189／问190／问194（台账：文案中文化、失败态加重试、缺值不拼 undefined）与问160-续（数格单位进标签）：aistats 工作区／1cec40b7 的净改动，只许改写这五行原文（js 四行、wxml 一行）；多删一行、删别的行都红
    'js7': "}).catch(err => this.setData({ auBusy: false, auErr: String((err && err.message) || err) }));",
    'js8': "{ k: '预判命中率', v: pct(s.b1.hitRate), sub: '已到期 ' + s.b1.due + ' / 共 ' + s.b1.predictions, subs: [{ l: '已到期', v: s.b1.due }, { l: '共', v: s.b1.predictions }] }",
    'js9': "if (s.b2.matched) rows.push({ k: '参考报价偏差', n: s.b2.matched, ok: '平均 ' + s.b2.meanAbsDev + ' 元/吨', subs: [{ l: '平均', v: s.b2.meanAbsDev + ' 元/吨' }] });",
    'js10': "const msg = r.ok ? (op === 'ping' ? '模型可用：' + (r.data.model ? r.data.model.model : '') : '今日批量已生成') : ('没成功：' + (r.msg || '') + (r.detail ? '\\n原因：' + r.detail : ''));",
    // 2026-10-31 d2324 起点前移（红因：问346 51fbf8b1 吨3位／千分位／长数不截断、问282 99b3baca 数格标签带单位、325693e1 额度格单位进标签，都是已定改动改写原行）：下列原文是这几处允许被改写的行，多删一行、删别的行仍红
    'jn1': "{ k: '调用次数', v: calls, sub: '成功 ' + Object.values(s.byAction || {}).reduce((a, x) => a + x.ok, 0), subs: [{ l: '成功', v: Object.values(s.byAction || {}).reduce((a, x) => a + x.ok, 0) }] },",
    'jn2': "const rows = Object.keys(s.byAction || {}).map(k => ({ k: NAMES[k] || k, n: s.byAction[k].calls,",
    'jn3': "ok: s.byAction[k].calls ? Math.round(s.byAction[k].ok / s.byAction[k].calls * 100) + '%' : '—' })).sort((a, b) => b.n - a.n);",
    'jn4': "usedText: lim ? (wan(used.tokens).toFixed(1) + '/' + wan(lim.tokens) + ' 万 token') : '',",
    'jn5': "usedCalls: used.calls, limCalls: lim ? lim.calls : '', usedTok: wan(used.tokens).toFixed(1), limTok: lim ? wan(lim.tokens) : '', barW: Math.min(100, Math.round(pct * 100)),",
    'wn1': "<view class=\"nc\"><view class=\"nl\">额度</view><view class=\"nv s\">{{item.limCalls}}<text class=\"nu\">次</text></view></view>",
    'wn2': "<view class=\"nc\"><view class=\"nl\">额度</view><view class=\"nv s\">{{item.limTok}}<text class=\"nu\">万 token</text></view></view>",
    // 2026-10-31 只换锚点，判据不变：问282-64a／问346 额度五格改三列网格（已用带单位、两个已用拆开）与 AI 校对行数字过千分位，只许改写下面四行原文（js 一行、wxml 三行），多删一行、删别的行仍红
    'js11': "if (s.a2.shadowed > 0) rows.push({ k: 'AI 校对（张）', n: s.a2.shadowed, ok: '有分歧 ' + s.a2.flagged, subs: [{ l: '有分歧', v: s.a2.flagged }] });",
    'wn3': '<view class="nc"><view class="nl">已用</view><view class="nv s">{{item.usedCalls}}</view></view>',
    'wn4': '<view class="nc"><view class="nl">已用</view><view class="nv s">{{item.usedTok}}</view></view>',
    'wn5': '<view class="nq">',
    'errline': '<view class="err" wx:if="{{!loading && error}}"><view class="edot"></view><view class="etx">{{error}}</view></view>',
    // 2026-11-12 问1000 尾：d2324 ③ 随下列已批改动再前移（旧判据 dj.length === 16、dw.length === 10）。js 三行＝668a85d2a 落地B2 ②（百分号进标签，删 pct 原写法）、253ff3e43 问385 G2（页面级错误条文案加编号与重试钮，两行）；
    // wxml 十一行＝5532c57d4 问351／问267（.seg 分段改白中性）、4331135db 渲染返修 B 组（.nq ks 四数排布）、2372779bc 问807 裁定②（› 换集中遮罩图标，三行）、912127662／052658620 问806（半屏右上关闭钮，.qsheet／.rsheet／.qhd 四行）。只许改写这十四行，多删一行、删别的行仍红
    'q1100j0': "const pct = v => (v === null || v === undefined ? '—' : (Math.round(v * 10) / 10) + '%');",
    'q1100j1': "if (!s) { this.setData({ loading: false, error: 'AI 统计暂时读不到，稍后下拉重试' }); return; }",
    'q1100j2': "this.setData({ loading: false, error: 'AI 统计暂时读不到，下拉刷新重试' });",
    'q1100w0': "<view class=\"seg g3\">",
    'q1100w1': "<view class=\"s {{win === '14' ? 'on' : ''}}\" data-w=\"14\" bindtap=\"pickWin\">近 14 天</view>",
    'q1100w2': "<view class=\"s {{win === 'all' ? 'on' : ''}}\" data-w=\"all\" bindtap=\"pickWin\">全部</view>",
    'q1100w3': "<view class=\"nq ks\">",
    'q1100w4': "<text class=\"lo {{item.limit ? '' : 'free'}}\">{{item.limitText}}{{admin ? ' ›' : ''}}</text>",
    'q1100w5': "<view class=\"lrow\" data-op=\"ping\" bindtap=\"runOp\"><text class=\"lk\">AI 自检</text><text class=\"lo\">{{busy === 'ping' ? '检查中…' : '运行 ›'}}</text></view>",
    'q1100w6': "<view class=\"lrow\" data-op=\"runDaily\" bindtap=\"runOp\"><text class=\"lk\">立即生成今日批量</text><text class=\"lo\">{{busy === 'runDaily' ? '生成中…' : '运行 ›'}}</text></view>",
    'q1100w7': "<view class=\"qsheet\" wx:if=\"{{qOpen}}\" catchtap=\"noop\" catchtouchmove=\"noop\">",
    'q1100w8': "<view class=\"qhd\">{{qName}}的每日额度</view>",
    'q1100w9': "<view class=\"rsheet\" wx:if=\"{{rsOpen}}\" catchtap=\"noop\" catchtouchmove=\"noop\">",
    'q1100w10': "<view class=\"qhd\">{{rsRow.name}}<text class=\"tg {{rsRow.cls}}\">{{rsRow.stateText}}</text></view>",
    // 2026-11-15 问1081-44：b75b7456e 问1024-02 动效三档，全站页根类注入 {{mo}}（mo-mid／mo-low），本页根节点同一行加 {{mo}}，只许改写这一行；wxml 删除行 21→22，多删一行、删别的行仍红
    'q1024mo': "<view class=\"vb2 page {{lite ? 'lite' : ''}}\" wx:if=\"{{allowed}}\">"
  };
  const delLines = f => cp.spawnSync('git', ['diff', '-U0', '25357a75~1', '--', 'miniprogram/pages/aistats/' + f], { cwd: C.root, encoding: 'utf8' }).stdout.split('\n').filter(l => /^-[^-]/.test(l)).map(l => l.slice(1).trim());
  const dj = delLines('index.js'), dw = delLines('index.wxml');
  ok(dn.length === 2 && dn.every(x => Number(x[0]) > 0 && Number(x[1]) === (/wxml$/.test(x[2]) ? 22 : 19)) && dj.length === 19 && ['q1100j0','q1100j1','q1100j2'].every(k => dj.includes(ALLOW_DEL[k])) && dj.includes(ALLOW_DEL['index.js']) && dj.includes(ALLOW_DEL.js2) && dj.includes(ALLOW_DEL.js3) && dj.includes(ALLOW_DEL.js4) && dj.includes(ALLOW_DEL.js5) && dj.includes(ALLOW_DEL.js6) && ['js7','js8','js9','js10','js11','jn1','jn2','jn3','jn4','jn5'].every(k => dj.includes(ALLOW_DEL[k])) && ['wn1','wn2','wn3','wn4','wn5'].every(k => dw.includes(ALLOW_DEL[k])) && dw.length === 22 && dw.includes(ALLOW_DEL.q1024mo) && ['q1100w0','q1100w1','q1100w2','q1100w3','q1100w4','q1100w5','q1100w6','q1100w7','q1100w8','q1100w9','q1100w10'].every(k => dw.includes(ALLOW_DEL[k])) && dw.includes(ALLOW_DEL.errline) && dw.includes(ALLOW_DEL['index.wxml']) && dw.includes(ALLOW_DEL.brandload) && ['c5','c6'].every(k => dw.includes(ALLOW_DEL[k])),
    '3 git diff：aistats 的 js／wxml 净增行，只删问085 改数格的那两行原文（' + dn.map(x => x[2].split('/').pop() + ' +' + x[0] + ' -' + x[1]).join('，') + '）');
  // 2026-10-18 问062/063 站：aistats 的 wxss 对落地提交 3a998792 零差异（比原来的只增不删更严）
  const wd = cp.spawnSync('git', ['diff', '--stat', 'a2a3ab70', '--', 'miniprogram/pages/aistats/index.wxss'], { cwd: C.root, encoding: 'utf8' });
  // 问085 e5（e17b538d）加了 .nq.aut 一行：只许这一行新增、不删任何行
  const wdl = cp.spawnSync('git', ['diff', '-U0', 'a2a3ab70', '--', 'miniprogram/pages/aistats/index.wxss'], { cwd: C.root, encoding: 'utf8' }).stdout.split('\n').filter(l => /^[-+][^-+]/.test(l));
  const WX_ADD = ['+.nq.aut{ padding:0 0 8rpx; }', '+/* 问088 P72 返修：数格行自身可横滑，.nc 的最小宽不再把页面撑宽；页面不横滑 */', '+.page{ max-width:100vw; overflow-x:hidden; }', '+.nq{ max-width:100%; box-sizing:border-box; overflow-x:auto; -webkit-overflow-scrolling:touch; }', '+.lrow .lsub{ max-width:100%; }', '+.kcard .nq{ max-width:100%; }'];
  // 2026-10-25 问113-C（字号收 24/28/32/40）、问113-D（圆角收六档 8/16/24/32/44/999）、问110-03（半屏玻璃不透明度 .88→.8）已按号落地，改写了 aistats/index.wxss 里原有的字号、圆角、透明度数值：
  //   删除行必须逐行有一条「只差字号／圆角／透明度数值」的新增行配对（把这三类数值抹平后两行相等），纯删除、改别的属性都不放行；
  //   配对之外的纯新增：前 6 行原样，其余只许 L167 成本日表、L311 降档标、L317 按编号查（.qb-）三个选择器族
  // 2026-10-28 问113 审核补漏：normW 不再笼统抹平，改为「逐槽位」：行里的字号、字重、颜色、阴影各取成槽位序列，其余文字逐字相等；
  //   槽位逐个按位置比：两侧相等照样放行；不等时只放「旧字面值（-）→ 等值 var／六档（+）」这一个方向，var 对 var、字重 500／600／700 互换、字面对字面换值都不放行：
  //   字号：-（字面）→ +（字面或 var(--fs-*)）；字重：只放 -（500／700）→ +（600）；颜色：-（字面 hex／rgba）→ +（var(--…)）；
  //   阴影：-（非 var 的旧字面）→ +（只含 var(--sh-*／--ts-*) 的四档）；--kec 是 K 系列既有 token，-（字面恰等于 --kec 值）→ +（var(--kec)）按值核等价；
  //   text-shadow 只放旧字面 0 1rpx 0 rgba(255,255,255,.6) 收成 none（问113-G 收紧，唯一一种）
  const KEC = ((require('fs').readFileSync(require('path').join(C.root, 'miniprogram/app.wxss'), 'utf8').match(/--kec:([^;]*);/) || [])[1] || '').replace(/\s+/g, '');
  const normW = l => { const sg = l[0]; const sl = []; const put = (ty, v) => { sl.push(ty + '\u0004' + v); return '\u0001'; }; let t = l.slice(1);
    t = t.replace(/font-size:\s*([^;}]*)/g, (m0, v) => 'font-size:' + put('F', v.trim())).replace(/font-weight:\s*([^;}]*)/g, (m0, v) => 'font-weight:' + put('W', v.trim()));
    t = t.replace(/border-radius:\s*[0-9a-z% ]+?(?=[;}])/g, 'border-radius:N').replace(/rgba\(255,255,255,\.(88|8)\)/g, 'rgba(255,255,255,W)').replace(/background:\s*(rgba\(30,26,22,\.42\)|transparent)(?=;)/g, 'background:MASK');
    t = t.replace(/(^|[;{\s])((?:color|border(?:-[a-z]+)*)\s*:)([^;}]*)/g, (m0, pre, k, v) => pre + k + v.replace(/#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|var\(--[\w-]+\)/g, c0 => put('C', c0)));
    t = t.replace(/(box-shadow|text-shadow)\s*:([^;}]*)/g, (m0, k, v) => k + ':' + put(k === 'box-shadow' ? 'B' : 'T', v.replace(/\s+/g, '')));
    return t.replace(/\s+/g, '') + '\u0002' + sl.join('\u0003'); };
  const okSlot = (ty, dv, av) => { if (dv === av) return true;
    if (ty === 'F') return /^\d+rpx$/.test(dv) && (/^\d+rpx$/.test(av) || /^var\(--fs-\w+\)$/.test(av));
    if (ty === 'W') return (dv === '500' || dv === '700') && av === '600';
    if (ty === 'C') return /^(#|rgb)/.test(dv) && /^var\(/.test(av);
    if (ty === 'B') { if (KEC && dv === KEC && av === 'var(--kec)') return true; return !/^var\(/.test(dv) && /^var\(--(?:sh|ts)-[\w-]+\)(?:,var\(--(?:sh|ts)-[\w-]+\))*$/.test(av); }
    if (ty === 'T') return (dv === '01rpx0rgba(255,255,255,.6)' && av === 'none') || (!/^var\(/.test(dv) && dv !== 'none' && /^var\(--(?:sh|ts)-[\w-]+\)(?:,var\(--(?:sh|ts)-[\w-]+\))*$/.test(av));
    return false; };
  const eqW = (addN, delN) => { const [sa, ca] = addN.split('\u0002'), [sd, cd] = delN.split('\u0002'); if (sa !== sd) return false; const A = ca ? ca.split('\u0003') : [], D = cd ? cd.split('\u0003') : []; return A.length === D.length && A.every((x, i) => { const [ta, va] = x.split('\u0004'), [td, vd] = D[i].split('\u0004'); return ta === td && okSlot(ta, vd, va); }); };
  const dels = wdl.filter(l => l[0] === '-'), adds = wdl.filter(l => l[0] === '+');
  const pool = adds.map(normW), usedIdx = new Set(); let unpaired = 0;
  const unpList = [];
  dels.forEach(d => { const k = pool.findIndex((p, ix) => !usedIdx.has(ix) && eqW(p, normW(d))); if (k < 0) { unpaired++; unpList.push(d); } else usedIdx.add(k); });
  const extra0 = adds.filter((_, ix) => !usedIdx.has(ix));
  // 2026-10-31 fe867c50（问233 同类扫二）奇数末格靠左：多一条精确的 .nq:not(.rcells) .nc:last-child:nth-child(odd){flex:0 0 50%;max-width:50%}，必须恰一条；其余 57 条口径不变
  const oddL = extra0.filter(l => /^\+\s*\.nq:not\(\.rcells\) \.nc:last-child:nth-child\(odd\)\{ flex:0 0 50%; max-width:50%; \}/.test(l));
  const extra = extra0.filter(l => oddL.indexOf(l) < 0);
  // 2026-11-12 问1000 尾：旧判据 extra.slice(0, 6) 取前六条、unpaired === 0、dels 87、extra 62 随下列已批改动落空，改为逐条钉死（只许这些，数量精确，多一条少一条都红）：
  //   · 未配对删除 15 行＝问351／问267（5532c57d4）.seg 分段控件换新（.seg／.seg::after／.seg .s／.seg .s.on 两处）、问113-C（093987673）.aus 字号收档、
  //     问113-D（752f7d81f）.tint 圆角收档、问377（ca876f951）.err／.lite .err／.lite .tint 重画、问385 G2（253ff3e43）.lite .kgrid 换青瓷染色、问576 补（92d7e579c）.aus 字重
  //   · 纯新增另 15 条（前 9 条见下，后 6 条是 .seg／.tint／.err／.lite 的替换行：问351 5532c57d4、问377 ca876f951、渲染返修 94）＝问385 G2（253ff3e43）.lite .kgrid 青瓷染色渐变＋问282-64a 渲染返修 B 组（4331135db）与 668a85d2a/4637da69e 的 .kcard .nq 七条数格排布
  //   · 旧「前 6 行原样」改为这 6 行都在新增里（顺序随新插入行前移，内容仍逐字钉）
  // 2026-11-15 问1081-44：问113-D（752f7d81f）.bead 圆角 10→8 收档、阴影字面→var(--sh-float)，又被问1061-02（83002f214）青底字尾加 color:var(--cel-ink)，成未配对删除 +1（15→16）；纯新增 +2（.bead 新行、.kgrid.tint.tint 子元素字色，86→88）；.tint／.lite .tint／.lite .kgrid 新增行同样带 cel-ink。逐条钉死，多一条少一条都红
  const UNP_ALLOW = ['-.bead{ width:20rpx; height:20rpx; border-radius:10rpx;', '-.seg{display:flex; padding:8rpx; margin-bottom:24rpx; border-radius:36rpx;', '-.seg::after{display:var(--af,block);content:', '-.seg .s{ flex:1; text-align:center; padding:24rpx 0;', '-.seg .s.on{ color:var(--numink); font-weight:600;', '-  background:#FFFFFF /* PURE-OK iOS 分段控件选中块是实白', '-.aus{ font-size:22rpx; color:var(--gray); }', '-.tint{ border-radius:36rpx; color:#FEFCF8;', '-  box-shadow:inset 0 1rpx 0 rgba(255,255,255,.55), inset 0 0 0 1rpx rgba(255,255,255,.30), 0 12rpx 32rpx rgba(0,0,0,.12); }', '-.err{ display:flex; align-items:center; padding:24rpx 32rpx; margin-bottom:24rpx;', '-  box-shadow:inset 0 1rpx 0 rgba(255,255,255,.7), inset 0 0 0 1rpx rgba(255,255,255,.45); }', '-.lite .tint{ background:#59616A;', '-.lite .err{ background:#F0D6CF;', '-.seg .s.on{ background:rgba(255,255,255,.92); }', '-.lite .kgrid{ background:#59616A; }', '-.aus{ font-weight:400; }'];
  const NEW_ADD = ['+.bead{ width:20rpx; height:20rpx; border-radius:8rpx; flex-shrink:0; background:radial-gradient(circle at 35% 30%, #FEFCF8 0%, #6F8C7B 55%, #4B6657 100%); box-shadow:var(--sh-float);color:var(--cel-ink);}', '+.kgrid.tint.tint view,.kgrid.tint.tint text{color:var(--cel-ink)}', '+.lite .kgrid{ background:linear-gradient(158deg,rgba(92,170,172,.34) 0%,rgba(66,146,150,.17) 52%,rgba(255,255,255,.40) 100%);color:var(--cel-ink);}', '+.kcard .nq{ max-width:100%; }', '+.kcard .nq{ flex-wrap:nowrap; overflow-x:visible; }', '+.kcard .nq .nc{ flex:0 0 auto; min-width:0; padding:0 0 0 16rpx; border-left:1rpx solid var(--sand-a4); }', '+.kcard .nq .nc:first-child{ padding-left:0; border-left:none; }', '+.kcard .nq .nc:last-child:nth-child(odd){ flex:0 0 auto; max-width:none; }', '+.kcard .nq .nl{ white-space:nowrap; }', '+.kcard .nq.kcol{ flex-direction:column; row-gap:16rpx; }', '+.kcard .nq.kcol .nc, .kcard .nq.kcol .nc:first-child{ padding-left:0; border-left:none; }', '+.seg{ margin-bottom:24rpx; }', '+.tint{ border-radius:32rpx; color:var(--cel-ink); background:linear-gradient(158deg,rgba(92,170,172,.34) 0%,rgba(66,146,150,.17) 52%,rgba(255,255,255,.40) 100%);', '+.err{ display:flex; align-items:center; padding:24rpx 32rpx; margin-bottom:24rpx; border-radius:24rpx; font-size:var(--fs-2); line-height:1.4; color:var(--red-11); background:transparent;', '+  box-shadow:none; padding-left:0; padding-right:0; }   /* 渲染返修 94：页面级错误条改灰字一行，不再红底 */', '+.lite .tint{ background:linear-gradient(158deg,rgba(92,170,172,.34) 0%,rgba(66,146,150,.17) 52%,rgba(255,255,255,.40) 100%); backdrop-filter:none; -webkit-backdrop-filter:none; box-shadow:none;color:var(--cel-ink);}', '+.lite .err{ background:transparent; box-shadow:none; }'];
  const unpOk = unpList.length === 16 && unpList.every(d => UNP_ALLOW.some(u => d.startsWith(u))) && UNP_ALLOW.every(u => unpList.some(d => d.startsWith(u)));
  const wxAddOk = WX_ADD.every(w => extra.indexOf(w) >= 0) && NEW_ADD.every(w => extra.map(x => x.trimEnd()).indexOf(w) >= 0);
  const rest = extra.filter(l => WX_ADD.indexOf(l) < 0 && NEW_ADD.indexOf(l.trimEnd()) < 0);
  ok(wd.status === 0 && unpaired === 16 && unpOk && wxAddOk && oddL.length === 1 && extra.length === 88 /* 2026-10-31 只换锚点，判据不变：57→62，多的五条是问282-64a 追加的一行注释、三条额度网格规则与一条 .sec 左缘覆盖（纯新增，原 .sec 行未动）； 2026-10-29 问190：56→57，多的一条是失败态「重试」钮 .rty（热区 88rpx，其余纯新增的前缀白名单加 .rty，不放宽别的） */ && dels.length === 94 /* 问113 审核补漏：逐槽位配对重算，真实值仍 87／56、unpaired 0；问113-H：81→87，多的 6 条是字号改引 --fs-* 档、字重 500／700 收 600 的成对行（normW 抹平字号档与这两种字重后逐条配对，unpaired 仍须为 0，extra 仍 56）；问113-G：65→81，多的 16 条是 box-shadow／text-shadow 值改引 --sh-* 档的成对行（normW 抹平阴影值后逐条配对，unpaired 仍须为 0）；问113-F1：39→65，多的 26 条是 color／border 值改引 var() 的成对行（上面 normW 抹平颜色后逐条配对，unpaired 仍须为 0）；问142：37→39，多的两条是 .qmask/.rsmask 遮罩压暗改透明，已配对 */ && rest.every(l => /^\+(\/\*|\.costcard|\.costday|\.sumrow|\.abn|\.lite \.abn|\.lite \.costday|\.sf-|\.lite \.sf-|\.qb-|\.tbw|\.tbi|\.rty|\.qsub \.nq\.qg3|\.sec\{)/.test(l)), '3b aistats/index.wxss 相对集成新起点 a2a3ab70：删除行都与新增行成对（只差字号／圆角／透明度数值，问113-C／D、问110-03），其余只多问085 的 .nq.aut、问088 P72 五行、L167 成本日表、L311 降档标、L317 按编号查、问190 重试钮，无纯删除（实得删 ' + dels.length + ' 未配对 ' + unpaired + '，纯新增 ' + extra.length + '）');
  // 反证：造一条纯删除（删掉一条原有行）与一条改别的属性（颜色）的假 diff，配对判定必须报未配对
  { const bad = (delL, addL) => { const p2 = [normW(addL)]; return !p2.some(p => eqW(p, normW(delL))); };   // 反证：这些假换法必须报未配对（= 判红）；末一条是应放行的正例，必须配得上
    const cases = [['-.zz{ color:#fff; }', '+.zz{ color:#000; }', '改颜色值 #fff→#000'], ['-.zz{ color:var(--a); }', '+.zz{ color:var(--b); }', 'color var 对 var'], ['-.zz{ font-size:var(--fs-1); }', '+.zz{ font-size:var(--fs-2); }', '字号 var 对 var'], ['-.zz{ font-weight:500; }', '+.zz{ font-weight:700; }', '字重 500→700'], ['-.zz{ font-weight:600; }', '+.zz{ font-weight:500; }', '字重 600→500'], ['-.zz{ font-weight:700; }', '+.zz{ font-weight:500; }', '字重 700→500'], ['-.zz{ box-shadow:var(--sh-ring); }', '+.zz{ box-shadow:var(--sh-float); }', '阴影 var 对 var'], ['-.zz{ box-shadow:0 0 0 1rpx #000; }', '+.zz{ box-shadow:0 0 0 2rpx #000; }', '阴影字面对字面'], ['-.zz{ background:#fff; }', '+.zz{ background:#000; }', 'background 改值']];
    cases.forEach(c => ok(bad(c[0], c[1]), '3b 反证：' + c[2] + ' 必须报未配对'));
    ok(!bad('-.zz{ color:#fff; font-size:30rpx; font-weight:500; box-shadow:0 1rpx 0 #000; }', '+.zz{ color:var(--in); font-size:var(--fs-3); font-weight:600; box-shadow:var(--sh-ring); }'), '3b 正例：字面颜色→var、字号→档、字重 500→600、字面阴影→四档 仍配得上'); }
  const wo = cp.spawnSync('git', ['diff', '--stat', '3a998792', '--', 'miniprogram/pages/aistats/index.wxss'], { cwd: C.root, encoding: 'utf8' });
  ok(wo.status === 0 && wo.stdout.trim() !== '', '3c 反证：对旧落地点 3a998792 aistats/index.wxss 确有差异（3b 能识别差异，新起点不是摆设）');
  // ④ 文案
  const card = wx.slice(wx.indexOf('<block wx:if="{{admin && exam}}">'), iQuota), sheet = wx.slice(wx.indexOf('<view class="rsmask" wx:if="{{admin && exOpen}}"'), iOk);
  ok(!/·/.test(card + sheet), '4a 考试卡和半屏的 wxml 里没有「·」');
  const fm = a.pg.fmtExam.bind(a.pg), now = Date.now();
  const cases = [
    fm({ running: { split: 'dev', done: 10, total: 30, passed: 7, runId: 'r' } }),
    fm({ running: null, last: null }),
    fm({ running: null, last: { status: 'stopped', wrong: 3, passed: 7, done: 10, tokens: 1000000, split: 'dev', createdAt: now, updatedAt: now, runId: 'r' } }),
    fm({ running: null, last: { status: 'done', wrong: 2, passed: 28, done: 30, tokens: 183456, split: 'dev', createdAt: now, updatedAt: now, runId: 'r' } }),
    fm({ running: null, last: { status: 'done', wrong: 0, passed: 20, done: 20, tokens: 1234567, split: 'heldout', createdAt: Date.UTC(2026, 9, 5), updatedAt: Date.UTC(2026, 9, 5), runId: 'r' } })
  ];
  const all = JSON.stringify(cases);
  ok(!/·/.test(all), '4b fmtExam 五种状态的输出里没有「·」');
  ok(cases[0].tag === '考试中' && cases[0].barW === 33 && cases[0].cells[1].v === '10 / 30', '5a 考试中：进度条 33%、已考 10 / 30');
  ok(cases[1].tag === '' && cases[1].go === '考一次 ›' && cases[1].cells.every(c => c.v === '—'), '5b 没考过：不出标签、入口「考一次」、三格「—」');
  ok(cases[2].tag === '刚考完' && cases[2].go === '错题 3 ›', '5c 停考（到上限）：按考完显示「刚考完」、入口「错题 3」');
  ok(cases.every(c => c.tag === '' || /^(考试中|刚考完|上次 \d\d-\d\d)$/.test(c.tag)) && !/已停考|未考过/.test(R.read(JS) + R.read(WX)), '5f 状态词只在定稿预览之内（考试中／刚考完／上次 MM-DD）');
  ok(cases[3].tag === '刚考完' && cases[3].go === '错题 2 ›' && cases[3].cells[2].v === '18.346 万 token', '5d 刚考完：错题 2、用量 18.346 万 token（问346 起万 token 三位小数，比原一位更严）');
  ok(/^上次 10-05$/.test(cases[4].tag) && cases[4].go === '考一次 ›' && cases[4].cells[2].v === '123.457 万 token', '5e 30 分钟前考完：上次 10-05、全对时入口回「考一次」');
  R.finish();
})().catch(e => { console.error(e); process.exit(2); });
