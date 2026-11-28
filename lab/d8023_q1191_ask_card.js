// -*- coding: utf-8 -*-
// 问1191 提问卡落地：服务端 questions[]（形状、说明由程序拼、签名不含说明、旧字段照发）＋前端承接（pk.ofServer、pick-list 卡内选／跳过／其他／翻页／下一步）＋页面只解冻 pick 一处。
// 判分口径：说明超长被截、header 超 12 字被截、说明改了 pid 不变而选项被改 pid 必变、确认类不出卡、旧服务端（无 questions）前端照旧、
//   卡内选项不直接发事件（只有「下一步」才发）、单题不出翻页、没默认项不预选、其他空文字不能下一步、跳过取默认项。
const fs = require('fs'), path = require('path');
process.env.AI_PICK_SECRET = process.env.AI_PICK_SECRET || 'lab-test-secret';
const root = path.join(__dirname, '..');
const AI = p => path.join(root, 'cloudfunctions/ai', p);
const AF = require(AI('askfirst.js')), PS = require(AI('pickstore.js')), FU = require(AI('followups.js')), SQ = require(AI('staffq.js'));
const PK = require(path.join(root, 'miniprogram/pages/aiask/pk.js'));
let N = 0, K = 0; const ok = (c, m) => { N++; if (!c) K++; console.log((c ? '通过 ' : '失败 ') + m); };
const asstSrc = fs.readFileSync(AI('assistant.js'), 'utf8');
const i0 = asstSrc.indexOf('const INTENTS = {'), j0 = asstSrc.indexOf('\n};', i0);
const INTENTS = eval('(' + asstSrc.slice(i0 + 'const INTENTS = '.length, j0 + 2) + ')');
const T2I = {}; asstSrc.split('\n').forEach(l => { const m = /^\s*(\w+):\s*\{\s*intent:\s*'(\w+)'/.exec(l); if (m) T2I[m[1]] = m[2]; });
const allowedFor = role => Object.keys(T2I).filter(t => INTENTS[T2I[t]] && INTENTS[T2I[t]].roles.indexOf(role) >= 0);
const staff = SQ.build([{ _openid: 'oY', role: 'sales', name: '姚旭升', status: 'active', orgUnit: '集采' }, { _openid: 'oB', role: 'boss', name: '孙领导', status: 'active' }]);
const bossMe = { _openid: 'oB', role: 'boss' };
const det = (q, o) => AF.detect(q, bossMe, Object.assign({ staff, custNames: [], today: '2026-11-21', allowed: allowedFor('boss'), history: [] }, o || {}));

// ① 服务端：人名反问
let r = det('姚旭升出了多少货', { custNames: ['姚旭升贸易有限公司', '晋中姚旭升建材'] });
const iss = PS.issue(bossMe, r.pick, { now: 1000 });
const Q = iss.questions && iss.questions[0];
ok(Array.isArray(iss.questions) && iss.questions.length === 1 && iss.step === 1 && iss.total === 1, '①1 人名反问下发 questions 一题、step=1、total=1');
ok(Q && /^q\d+$/.test(Q.qid) && Q.header === '人名' && Q.header.length <= 12 && Q.lead === r.pick.lead, '①2 qid／header／lead 对');
ok(Q && Q.opts.length === 3 && Q.opts.every(o => o.oid && o.t.length <= 40 && typeof o.desc === 'string' && o.desc.length > 0 && o.desc.length <= 60), '①3 三个真选项各带非空说明（≤60）');
ok(Q && Q.opts.every(o => o.act !== 'fill') && Q.other && Q.other.on === true && Q.other.ph === '自己填', '①4 「其他，自己写」假项收进 other（占位「自己填」），选项里没有 fill');
ok(Q && Q.skip && Q.skip.on === true && Q.skip.t === '跳过' && Q.skip.oid === Q.opts.find(o => o.tone === 'rec').oid, '①5 skip＝跳过，oid 指向默认（rec）项');
ok(iss.opts.some(o => o.act === 'fill') && typeof iss.lead === 'string' && iss.opts.length === 4 && !!iss.pid, '①6 旧字段 lead／opts（含「其他，自己写」）／pid 照发，老前端不崩');
ok(Q.opts.every(o => PS.verify(bossMe, { pid: iss.pid, oid: o.oid }, { now: 2000 }).ok), '①7 每个卡选项都能验签还原');
// 反证：说明不进签名；改选项文字必坏
const p2 = JSON.parse(JSON.stringify(r.pick)); p2.opts.forEach(o => { o.desc = '换一句说明'; });
ok(PS.issue(bossMe, p2, { now: 1000 }).pid === iss.pid, '①8 反证：说明改成别的，pid 不变（说明只管显示、不进签名）');
const p3 = JSON.parse(JSON.stringify(r.pick)); p3.opts[0].send = '别的问句';
ok(PS.issue(bossMe, p3, { now: 1000 }).pid !== iss.pid, '①9 反证：选项的 send 被改，pid 必变');
const bad = iss.pid.slice(0, -2) + (iss.pid.slice(-2) === 'aa' ? 'bb' : 'aa');
ok(!PS.verify(bossMe, { pid: bad, oid: 'o1' }, { now: 2000 }).ok, '①10 反证：pid 被改一位，验签失败');
ok(!PS.verify({ _openid: 'oX', role: 'boss' }, { pid: iss.pid, oid: 'o1' }, { now: 2000 }).ok, '①11 反证：换人用不了');
// 截断
const long = { kind: 'ask', header: '头'.repeat(30), src: 'x', lead: '问', opts: [{ t: '甲', desc: '说'.repeat(200), send: 'a', act: 'send', tone: 'rec' }, { t: '乙', desc: '', send: 'b', act: 'send' }] };
const lq = PS.issue(bossMe, long, { now: 1000 }).questions[0];
ok(lq.header.length === 12 && lq.opts[0].desc.length === 60 && lq.opts[1].desc === '', '①12 header 超 12 字截 12、说明超 60 截 60、没有说明就空（不编）');

// ② 时间段、规格说明都由程序数据拼
r = det('这几天出了多少货');
const tq = PS.issue(bossMe, r.pick, { now: 1000 }).questions[0];
ok(tq.header === '时间段' && tq.opts.filter(o => o.desc).every(o => /^\d{4}-\d{2}-\d{2} 至 \d{4}-\d{2}-\d{2}$/.test(o.desc)) && tq.opts.length >= 4, '②1 时间段每项说明＝起止日期');
const sp = AF.specPick('查一下在库', { tool: 'getStock', cands: ['螺纹钢Φ25', '螺纹钢Φ28'], args: {} });
const sq = sp && PS.issue(bossMe, sp, { now: 1000 }).questions[0];
ok(sp && sq.header === '规格' && sq.opts.length >= 2, '②2 规格反问有 header=规格');
ok(sq && sq.opts.every(o => o.desc === '' || /定尺 \d+(\.\d+)? 米/.test(o.desc)), '②3 规格说明只来自规格表（品类、定尺），查不到就空');

// ③ 接着问
const nx = FU.toPick([{ t: '按规格看', q: '本月出库按规格看', calls: [{ tool: 'getOutbound', args: { groupBy: 'spec' } }] }, { t: '去提计划', go: '/pages/plan/index' }]);
const nq = PS.issue(bossMe, nx, { now: 1000 }).questions[0];
ok(nq.lead === '接着问什么？' && nq.header === '接着问' && nq.opts[0].desc === '本月出库按规格看' && nq.opts[1].desc === '打开提计划页' && nq.opts[1].act === 'go', '③1 接着问：卡头「接着问什么？」、说明＝将要发的那句／去处');
ok(PS.issue(bossMe, nx, { now: 1000 }).total === 1, '③2 接着问单题（不翻页）');
const cf = PS.issue(bossMe, { kind: 'confirm', lead: '确认？', src: '', opts: [{ t: '同意', send: 'x', act: 'confirm' }, { t: '不办了', send: '', act: 'cancel' }] }, { now: 1000 });
ok(cf.questions === undefined && cf.opts.length === 2, '③3 反证：确认类不出卡，照旧选项行');

// ④ 前端 pk.js
const fe = PK.ofServer(iss);
ok(fe && fe.questions && fe.questions.length === 1 && fe.total === 1 && fe.questions[0].opts.every(o => o.desc.length <= 60) && fe.questions[0].other.ph === '自己填' && fe.questions[0].skip.oid, '④1 ofServer 带出 questions（说明、其他、跳过）');
const old = Object.assign({}, iss); delete old.questions; delete old.step; delete old.total;
const fo = PK.ofServer(old);
ok(fo && fo.opts.length === 4 && fo.questions === undefined, '④2 旧服务端（无 questions）照旧：前端只出选项行');
const evil = JSON.parse(JSON.stringify(iss)); evil.questions[0].opts[0].go = 'pages/evil/index'; evil.questions[0].opts[0].act = 'go'; evil.questions[0].opts[1].desc = '说'.repeat(300); evil.questions[0].opts = evil.questions[0].opts.concat(Array.from({ length: 9 }, (_, i) => ({ oid: 'x' + i, t: '多' + i, act: 'send' })));
const fv = PK.ofServer(evil);
ok(fv.questions[0].opts.length <= 6 && fv.questions[0].opts[0].go === '' && fv.questions[0].opts[1].desc.length === 60, '④3 反证：go 不在白名单被清、说明被截 60、选项超 6 被截');
ok(PK.cardHead(fe, r.pick.lead) === false && PK.cardHead(PK.ofServer(PS.issue(bossMe, det('姚旭升出了多少货', { custNames: ['晋中姚旭升建材', '姚旭升贸易有限公司'] }).pick, { now: 1 })), '「姚旭升」有两种可能，查哪一个？') === true, '④4 cardHead：正文＝卡头句才为真，别的句子为假');
ok(PK.dedupLead(fe, fe.questions[0].lead).lead === fe.lead, '④5 有卡时 dedupLead 不去掉问句（卡头要用）');
ok(PK.dedupLead(fo, fo.lead).lead === '', '④6 反证：无卡的老路 dedupLead 照旧去重');

// ⑤ 组件行为
let DEF = null; global.Component = d => { DEF = d; };
delete require.cache[require.resolve(path.join(root, 'miniprogram/pages/aiask/components/pick-list/index.js'))];
require(path.join(root, 'miniprogram/pages/aiask/components/pick-list/index.js'));
const mkC = pk => {
  const c = { data: JSON.parse(JSON.stringify(DEF.data)), ev: [], setData(o, cb) { Object.assign(this.data, o); if (cb) cb.call(this); }, triggerEvent(n, d) { this.ev.push([n, d]); } };
  Object.keys(DEF.methods).forEach(k => { c[k] = DEF.methods[k]; });
  c.data.pk = pk; c.data.sel = ''; c.data.selt = ''; c.data.steps = [];
  DEF.observers['pk'].call(c, pk); DEF.observers['pk, sel, selt'].call(c, pk, '', '');
  return c;
};
const E = d => ({ currentTarget: { dataset: d }, detail: {} });
let c = mkC(fe);
ok(c.data.cur && c.data.cur.rows.length === 4 && c.data.cur.rows[3].t === '其他' && c.data.cur.rows[3].input === true, '⑤1 单题卡：三项＋末项「其他」');
ok(c.data.cur.rows[0].on === true && c.data.canNext === true, '⑤2 默认项预选，可下一步');
ok(c.data.step === '' && !c.data.multiN, '⑤3 单题不出翻页');
c.choose(E({ oid: fe.questions[0].opts[1].oid }));
ok(c.ev.length === 0 && c.data.cur.rows[1].on === true && c.data.cur.rows[0].on === false, '⑤4 点选项只改选中，不发事件');
c.next();
ok(c.ev.length === 1 && c.ev[0][1].oid === fe.questions[0].opts[1].oid, '⑤5 下一步才发 {oid}');
c = mkC(fe); c.choose(E({ oid: '__o' }));
ok(c.data.other === true && c.data.canNext === false, '⑤6 选「其他」展开输入，没写字不能下一步');
c.next(); ok(c.ev.length === 0, '⑤7 反证：其他为空点下一步不发');
c.typing({ detail: { value: '  晋中某某  ' } }); c.next();
ok(c.ev.length === 1 && c.ev[0][1].other === '晋中某某', '⑤8 写了字下一步发 {other}（去空白）');
c = mkC(fe); c.skip();
ok(c.ev.length === 1 && c.ev[0][1].skip === true && c.ev[0][1].oid === fe.questions[0].skip.oid, '⑤9 跳过＝发 {skip, oid=默认项}');
const nr = JSON.parse(JSON.stringify(fe)); nr.questions[0].opts.forEach(o => { o.tone = ''; }); nr.questions[0].skip.oid = '';
c = mkC(nr);
ok(c.data.canNext === false && c.data.cur.rows.every(x => !x.on), '⑤10 反证：没有默认项不替他预选，不能下一步');
c.skip(); ok(c.ev[0][1].skip === true && c.ev[0][1].oid === '', '⑤11 无默认项跳过＝发 {skip} 不带 oid');
// 多题
const mq = JSON.parse(JSON.stringify(fe)); mq.questions.push({ qid: 'q2', header: '时间段', lead: '看哪一段？', opts: [{ oid: 'a', t: '本月', desc: '', send: '本月', act: 'send', tone: 'rec' }, { oid: 'b', t: '上月', desc: '', send: '上月', act: 'send' }], other: { ph: '自己填' }, skip: { t: '跳过', oid: 'a' } }); mq.total = 2;
c = mkC(mq);
ok(c.data.step === '1 / 2' && c.data.prevOff === true && c.data.nextOff === false, '⑤12 多题卡头「1 / 2」，首题上一题灰');
c.next(); ok(c.ev.length === 0 && c.data.step === '2 / 2' && c.data.cur.lead === '看哪一段？', '⑤13 非末题下一步＝翻到下一题，不发');
c.choose(E({ oid: 'b' })); c.next();
ok(c.ev.length === 1 && c.ev[0][1].multi === mq.questions[0].opts[0].send + '；上月', '⑤14 末题下一步＝各题答案 send 拼成一句发出');
c = mkC(mq); c.skip(); c.skip();
ok(c.ev.length === 1 && c.ev[0][1].skip === true, '⑤15 反证：两题都跳过＝发 {skip}，不拼空句');
c = mkC(mq); c.data.sel = 'o1'; c.next(); c.skip(); c.choose(E({ oid: '__o' }));
ok(c.ev.length === 0, '⑤16 反证：已选过（sel 非空）再点不发');
// 收起一行
c = mkC(fe); DEF.observers['pk, sel, selt'].call(c, fe, '__o', '已选：晋中某某'); ok(c.data.selT === '已选：晋中某某', '⑤17 其他选完收成「已选：xx」一行');
DEF.observers['pk, sel, selt'].call(c, fe, fe.questions[0].opts[0].oid, ''); ok(c.data.selT === '已选：' + fe.opts[0].t, '⑤18 点选项收成「已选：选项」');
DEF.observers['pk, sel, selt'].call(c, fe, '__s', '已跳过'); ok(c.data.selT === '已跳过', '⑤19 跳过收成「已跳过」');

// ⑥ 静态：外观与接线
const dir = path.join(root, 'miniprogram/pages/aiask');
const wx = fs.readFileSync(path.join(dir, 'components/pick-list/index.wxml'), 'utf8'), ss = fs.readFileSync(path.join(dir, 'components/pick-list/index.wxss'), 'utf8');
const pageWx = fs.readFileSync(path.join(dir, 'index.wxml'), 'utf8'), pageJs = fs.readFileSync(path.join(dir, 'index.js'), 'utf8');
const card = ss.slice(ss.indexOf('问1191 提问卡'));
ok(/下一步/.test(wx) && /skipT/.test(wx) && /placeholder="\{\{r\.ph\}\}"/.test(wx), '⑥1 卡里有「下一步」「跳过」、其他占位来自服务端（自己填）');
ok(!/·/.test(wx) && !/·/.test(card), '⑥2 卡的模板和样式里没有「·」');
ok(/\.qc-bt \{[^}]*height: 88rpx/.test(card) && /\.qc-ar \{[^}]*width: 88rpx; height: 88rpx/.test(card) && /\.qc-i \{[^}]*height: 88rpx/.test(card) && /min-height: 112rpx/.test(card), '⑥3 热区：按钮、翻页箭头、输入框 88rpx，选项行 ≥112rpx');
ok(/\.qc-bt\.nx \{[^}]*background: rgba\(120,190,186,\.34\)/.test(card) && /\.qc-bt \{[^}]*color: var\(--cel-ink\)/.test(card) && !/background: #[0-9a-fA-F]{3,6}[;} ]/.test(card.replace(/\.qc-r\.on \.qc-o::after \{[^}]*\}/, '')), '⑥4 「下一步」青瓷染色玻璃（半透明）、字 #4A4F4E，卡里除选中圈的圆点外没有实心色块背景');
ok(/\.qc \{[^}]*backdrop-filter/.test(card) && !/\.qc \.qc /.test(card), '⑥5 卡是中性液态玻璃，不套卡');
const rpx = (card.replace(/box-shadow:[^;]*;/, '').replace(/(line-height|border-radius):[^;]*;/g, '').replace(/\.qc-o \{[^}]*\}|\.qc-r\.on \.qc-o::after \{[^}]*\}/g, '').match(/(\d+)rpx/g) || []).map(x => parseInt(x)).filter(n => n > 6);
ok(rpx.every(n => n % 8 === 0), '⑥6 间距走 4pt 网格（rpx 取 8 的倍数；圈径、行高、圆角与阴影模糊不算间距）');
ok(/selt="\{\{item\.pkSelT\}\}"/.test(pageWx), '⑥7 页面把「已选」文字交给组件');
ok(/det\.skip/.test(pageJs) && /typeof det\.other === 'string'/.test(pageJs) && /PK\.cardHead\(/.test(pageJs), '⑥8 页面接了跳过、其他、多题、卡头去重');
ok(/this\.run\(\{ question: free \}, free\)/.test(pageJs) && !/pick: \{ pid: m\.pk\.pid, oid: free/.test(pageJs), '⑥9 反证：自己填的话走普通提问，不冒用 pid');
// ⑦ 审核 11-21 裁定③：「跳过」没有默认项＝按「未指定」继续发请求，不能只收起；有默认项照旧走那一项；接着问（next）无可指定，只收起
{
  const src = pageJs.slice(pageJs.indexOf('  tapPickCard(id, m, det) {'), pageJs.indexOf('\n  copyMsg(')).replace(/^  /, '');
  const build = code => new Function('return {' + code + '}')().tapPickCard;
  const mk = (kind, opts, usedUp, code) => {
    const self = { runs: [], taps: [], data: { usedUp: !!usedUp, msgs: [{ id: 'u1', who: 'me', text: '看看螺纹钢库存' }, { id: 'a1', who: 'ai', pk: { kind, pid: 'p1', opts } }] },
      setData(d) { Object.assign(this.data, d); }, run(req, shown) { this.runs.push([req, shown]); }, tapPick(e) { this.taps.push(e.detail.oid); } };
    self.f = build(code || src);
    return self;
  };
  const NO = [{ oid: 'x', t: '甲', act: 'send', tone: '' }];
  let t = mk('ask', NO);
  t.f.call(t, 'a1', t.data.msgs[1], { skip: true, oid: '' });
  ok(t.runs.length === 1 && t.runs[0][0].question === '看看螺纹钢库存（未指定）' && t.runs[0][1] === null && t.taps.length === 0, '⑦1 反问卡跳过且无默认项＝按「未指定」继续发请求（原问句＋（未指定））');
  ok(t.data.msgs[1].pkSelT === '已跳过，按未指定', '⑦2 收成一行「已跳过，按未指定」');
  t = mk('ask', [{ oid: 'x', t: '甲', act: 'send', tone: 'rec' }]);
  t.f.call(t, 'a1', t.data.msgs[1], { skip: true, oid: 'x' });
  ok(t.taps[0] === 'x' && t.runs.length === 0, '⑦3 有默认项＝照旧走默认项，不发「未指定」');
  t = mk('ask', NO, true);
  t.f.call(t, 'a1', t.data.msgs[1], { skip: true, oid: '' });
  ok(t.runs.length === 0, '⑦4 反证：额度用完不发请求');
  t = mk('next', NO);
  t.f.call(t, 'a1', t.data.msgs[1], { skip: true, oid: '' });
  ok(t.runs.length === 0 && t.data.msgs[1].pkSelT === '已跳过', '⑦5 接着问没有待指定内容，只收起');
  const tb = mk('ask', NO, false, src.replace("（未指定）')", "')"));
  tb.f.call(tb, 'a1', tb.data.msgs[1], { skip: true, oid: '' });
  ok(!(tb.runs.length === 1 && tb.runs[0][0].question === '看看螺纹钢库存（未指定）'), '⑦6 反证：把「未指定」拿掉，⑦1 的判据必红');
  const tc = mk('ask', NO, false, src.replace(/if \(q0\) this\.run\([^\n]*\n/, ''));
  tc.f.call(tc, 'a1', tc.data.msgs[1], { skip: true, oid: '' });
  ok(!(tc.runs.length === 1), '⑦7 反证：退回只收起（不发请求）时，⑦1 的「发出」必红');
}

// ⑧ 问1191-01／02：提问卡主文字色钉 #1F1E1D（只在 pick-list 内）；接着问首项不预选（照预览）
{
  const wx = fs.readFileSync(path.join(root, 'miniprogram/pages/aiask/components/pick-list/index.wxss'), 'utf8');
  const app = fs.readFileSync(path.join(root, 'miniprogram/app.wxss'), 'utf8');
  const hasInk = w => /\.qc \{ --ink: #1F1E1D; \}/.test(w);
  ok(hasInk(wx), '⑧1 问1191-01 提问卡卡内 --ink 钉 #1F1E1D（题干／选项／输入框字色都走它）');
  ok(!hasInk(wx.replace('--ink: #1F1E1D;', '--ink: #25272A;')), '⑧2 反证：改回 #25272A，⑧1 判据必红');
  ok(/--ink:\s*#25272A/.test(app) || !/#1F1E1D/.test(app), '⑧3 app.wxss 没被改成 #1F1E1D（本件只动 pick-list）');
  const nq0 = PS.issue(bossMe, FU.toPick([{ t: '按规格看', q: '本月出库按规格看' }, { t: '去提计划', go: '/pages/plan/index' }]), { now: 1000 }).questions[0];
  ok(nq0.opts.length === 2 && nq0.opts.every(o => o.tone !== 'rec'), '⑧4 问1191-02 接着问两项都不带默认（rec），前端不预选');
  const fsrc = fs.readFileSync(AI('followups.js'), 'utf8');
  const fbad = fsrc.replace("act: 'send' }", "act: 'send', tone: 'rec' }");
  const bad = new Function('module', 'exports', 'require', fbad.replace(/require\('\.\//g, "require('" + AI('') + "/"));
  const m2 = { exports: {} }; bad(m2, m2.exports, require);
  const nq1 = PS.issue(bossMe, m2.exports.toPick([{ t: '甲', q: 'a' }]), { now: 1000 }).questions[0];
  ok(nq1.opts.some(o => o.tone === 'rec'), '⑧5 反证：首项加回 rec，⑧4 的判据必红（会预选）');
}
console.log('末行：问1191 提问卡 ' + N + ' 项，失败 ' + K);
process.exit(K ? 1 : 0);
