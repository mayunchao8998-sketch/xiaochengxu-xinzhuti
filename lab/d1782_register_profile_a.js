// d1782 · 2026-10-12 账号资料页方向 A（定稿 24-账号资料页-重新设计AB）：材质换新，字段、顺序、校验、提交流转、事件一律不动
// ① editMode 头像字＝姓名首字、岗位染色类随岗位变（覆盖每个岗位）
// ② 无改动提交置灰；改名后可提交且出现「为什么要改」
// ③ 各态事件绑定对基线 f569e16f 逐个比（bind* / catch* / open-type / data-* / wx:if 求值后可见文字 / 提交钮 off）
// ④ wxss 里每条用了 backdrop-filter 的方向 A 规则都有 lite 覆盖
// ⑤ 闻喜库所见不变：渲染结果与基线逐字相同，且不出现任何 ap- 类
// 基线 wxml 存在 lab/d1782_base_register_f569e16f.wxml.txt（git show f569e16f:miniprogram/pages/register/index.wxml 原样）。
const fs = require('fs'), path = require('path'), cp = require('child_process');
const { mkPage } = require('./mpload');
const MP = path.join(__dirname, '..', 'miniprogram');
const NEW_WXML = fs.readFileSync(path.join(MP, 'pages/register/index.wxml'), 'utf8');
const NEW_JS = fs.readFileSync(path.join(MP, 'pages/register/index.js'), 'utf8');
const WXSS = fs.readFileSync(path.join(MP, 'pages/register/index.wxss'), 'utf8');
// 2026-10-16 用户令：客户注册、补资料不再有所属单位选择行。基线 f569e16f 是改动前的页面，这里把基线里「客户的所属单位行」这几处按新口径等价变换后再逐态比，其余结构仍逐字比
let BASE_WXML = fs.readFileSync(path.join(__dirname, 'd1782_base_register_f569e16f.wxml.txt'), 'utf8');
(function () {
  const sub = (a, b) => { if (BASE_WXML.split(a).length !== 2) throw new Error('基线锚点没找到：' + a.slice(0, 40)); BASE_WXML = BASE_WXML.replace(a, b); };
  const subAll = (a, b) => { if (BASE_WXML.indexOf(a) < 0) throw new Error('基线锚点没找到：' + a.slice(0, 40)); BASE_WXML = BASE_WXML.split(a).join(b); };
  sub("wx:if=\"{{orgMode && (role === 'guest' || role === 'sales' || role === 'purchase' || role === 'keeper' || role === 'boss')}}\"><!-- 2026-10-03 审核 1640 乙：客户也选 -->", "wx:if=\"{{orgMode && (role === 'sales' || role === 'purchase' || role === 'keeper' || role === 'boss')}}\">");
  subAll("!(orgMode && !orgUnit)", "!(orgMode && !orgUnit && role !== 'guest')");
  subAll("wx:if=\"{{orgMode && !orgUnit && !profReq}}\"", "wx:if=\"{{orgMode && !orgUnit && !profReq && role !== 'guest'}}\"");
  const i = BASE_WXML.indexOf('<view class="field last"><!-- 2026-10-03 审核 1640 乙：客户也选所属单位，样式同内部四岗 -->');
  const k = BASE_WXML.indexOf('<view class="ferr" wx:if="{{ferr.orgUnit}}">{{ferr.orgUnit}}</view>', i);
  if (i < 0 || k < 0) throw new Error('基线注册页客户单位块没找到');
  BASE_WXML = BASE_WXML.slice(0, i) + BASE_WXML.slice(k + '<view class="ferr" wx:if="{{ferr.orgUnit}}">{{ferr.orgUnit}}</view>'.length);
  // 问036（7a3d9d5e）：注册页删两条「会发消息提醒你」说明性灰字（已订阅分支的 wx:else 视图），基线同样去掉后再逐态比
  sub('        <view class="std sub-on" wx:else>有结果会发消息提醒你</view>\n', '');
  sub('        <view class="std sub-on" wx:else>审批有结果会发消息提醒你</view>\n', '');
  sub("wx:if=\"{{(internalPick || role === 'guest') && !orgUnit}}\"", "wx:if=\"{{internalPick && !orgUnit}}\"");
  sub("{{agreed && !((internalPick || role === 'guest') && !orgUnit) ? '' : 'off'}}", "{{agreed && !(internalPick && !orgUnit) ? '' : 'off'}}");
})();
const MUT = process.env.D1782_MUT || '';
let bad = 0; const R = {};
const ok = (id, c, m) => { R[id] = !!c; console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const tick = () => new Promise(r => setImmediate(r));

// ---------- wxml 求值器（只含本页用到的：block/view/text/button/input/textarea/picker，wx:if/elif/else/for） ----------
function parse(src) {
  src = src.replace(/<!--[\s\S]*?-->/g, '');
  const root = { kids: [] }, st = [root], re = /<(\/?)([a-zA-Z][\w-]*)((?:\s+[^\s=>\/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'))?)*)\s*(\/?)>|([^<]+)/g; let m;
  while ((m = re.exec(src))) {
    if (m[5] !== undefined) { st[st.length - 1].kids.push({ text: m[5] }); continue; }
    if (m[1]) { st.pop(); continue; }
    const attrs = {}; (m[3] || '').replace(/([^\s=]+)\s*=\s*("([^"]*)"|'([^']*)')/g, (_, k, __, a, b) => { attrs[k] = a !== undefined ? a : b; });
    if (/\swx:else(\s|$)/.test(m[3] || '')) attrs['wx:else'] = ''; const n = { tag: m[2], attrs, kids: [] }; st[st.length - 1].kids.push(n);
    if (!m[4] && m[2] !== 'input' && m[2] !== 'image') st.push(n);
  }
  return root;
}
const ev = (e, sc) => { try { return new Function('sc', 'with(sc){return (' + e + ')}')(sc); } catch (x) { return undefined; } };
const interp = (s, sc) => String(s).replace(/\{\{([\s\S]*?)\}\}/g, (_, e) => { const v = ev(e, sc); return v == null ? '' : v; });
const strip = x => x.replace(/^\{\{|\}\}$/g, '');
// 渲出元素清单：每个元素 {tag, cls, ev:[事件/data-*/open-type 键值], text}
function walk(nodes, sc, acc) {
  let prev = null;
  for (const n of nodes) {
    if (n.text !== undefined) { const t = interp(n.text, sc).replace(/\s+/g, ' ').trim(); if (t) acc.texts.push(t); continue; }
    const a = n.attrs; let show = true;
    if (a['wx:if'] !== undefined) { show = !!ev(strip(a['wx:if']), sc); prev = show; }
    else if (a['wx:elif'] !== undefined) { show = !prev && !!ev(strip(a['wx:elif']), sc); prev = prev || show; }
    else if (a['wx:else'] !== undefined) { show = !prev; prev = true; }
    else prev = null;
    if (!show) continue;
    const each = a['wx:for'] !== undefined ? (ev(strip(a['wx:for']), sc) || []) : [null];
    each.forEach((x, i) => {
      const s2 = a['wx:for'] !== undefined ? Object.assign(Object.create(sc), { item: x, index: i }) : sc;
      const cls = a.class !== undefined ? interp(a.class, s2).replace(/\s+/g, ' ').trim() : '';
      const keys = Object.keys(a).filter(k => /^(bind|catch|data-|open-type$|loading$|mode$|range$|maxlength$|cursor-spacing$)/.test(k)).sort()
        .map(k => k + '=' + (/^(range|loading)$/.test(k) ? interp(a[k], s2) : a[k]));
      if (n.tag !== 'block') acc.els.push({ tag: n.tag, cls, ev: keys, off: n.tag === 'button' && /\boff\b/.test(cls) });
      acc.html.push('<' + n.tag + ' ' + cls + ' ' + keys.join(' ') + '>');
      walk(n.kids, s2, acc);
      acc.html.push('</' + n.tag + '>');
    });
  }
}
function render(wxml, d) {
  const root = parse(wxml); const tpl = root.kids.filter(k => k.tag === 'view')[0];
  const acc = { els: [], texts: [], html: [] }; walk([tpl], d, acc); return acc;
}
const BASE = { lite: false, gx: 0, gy: 0, loading: false, me: null, editMode: false, orgMode: false, roleName: '', nameChanged: false, reason: '', tone: 'g', avatarChar: '', draftBar: '', undoBar: false, name: '', phone: '', phoneVerified: false, needPhone: false, company: '', internalCompany: '山晋国贸有限公司', orgMsg: '请选择所属单位', orgUnit: '', orgIndex: 0, orgUnits: ['贸易分公司', '物流公司', '总部'], role: '', internalPick: false, roles: [{ key: 'keeper', name: '库管' }, { key: 'purchase', name: '物采' }, { key: 'sales', name: '业务经理' }, { key: 'boss', name: '领导' }, { key: 'guest', name: '客户' }], saving: false, first: false, agreed: false, ferr: {}, profReq: null, netErr: false, internalRole: false, bindOpen: false, subOn: false, lastReject: '', maskPhone: '', joinOpen: false };
const ROLES = ['admin', 'boss', 'sales', 'keeper', 'purchase', 'guest', 'wenxi'];
const RN = { admin: '运维', boss: '领导', sales: '业务经理', keeper: '库管', purchase: '物采', guest: '客户', wenxi: '闻喜库' };
const INTERNAL = ['sales', 'purchase', 'keeper', 'boss'];
const mk = (role, o) => Object.assign({}, BASE, { editMode: true, role, roleName: RN[role], internalRole: INTERNAL.indexOf(role) >= 0, name: '张三', phone: '138****5201', phoneVerified: true, company: role === 'guest' ? '某某公司' : '山晋国贸有限公司', orgUnit: '贸易分公司', me: { role, name: '张三', company: role === 'guest' ? '某某公司' : '山晋国贸有限公司', status: 'active' } }, o || {});

(async () => {
  // ===== ① 头像字与岗位染色 =====
  const tones = {}, chars = {};
  for (const role of ROLES) {
    for (const nm of ['张三', '李', 'Alice', '𠮷野']) {
      const me = { name: nm, role, status: 'active', phone: '13800005201', phoneVerified: true, company: 'X', orgUnit: '贸易分公司', position: RN[role] };
      const p = mkPage('pages/register/index.js', { fetchMe: async () => me, call: async () => ({ req: null }) });
      p.onLoad({ mode: 'edit' }); p.onShow(); await tick(); await tick();
      chars[role + nm] = p.data.avatarChar; if (nm === '张三') tones[role] = p.data.tone;
      if (p.data.avatarChar !== Array.from(nm)[0]) ok('u1_' + role + nm, false, role + ' 姓名 ' + nm + ' 头像字应为首字，实得 ' + p.data.avatarChar);
      p.onHide && p.onHide();
    }
  }
  ok('u1', ROLES.every(r => chars[r + '张三'] === '张' && chars[r + 'Alice'] === 'A' && chars[r + '𠮷野'] === '𠮷'), '七个岗位头像字＝姓名首字（含英文、生僻字）');
  const toneVals = Object.keys(tones).map(r => tones[r]);
  ok('u2', ROLES.every(r => /^[a-z]$/.test(tones[r])) && new Set(['boss', 'sales', 'keeper', 'purchase', 'guest'].map(r => tones[r])).size === 5, '头像染色类覆盖每个岗位，五个业务岗各不相同：' + ROLES.map(r => r + '=' + tones[r]).join(' '));
  const tonesUsed = Array.from(new Set(toneVals));
  ok('u3', tonesUsed.every(t => t === 'g' || new RegExp('\\.ap-t-' + t + '\\{').test(WXSS)) && /\.ap-orb\{[^}]*linear-gradient\(160deg,rgba\(92,116,104/.test(WXSS) && /ap-orb ap-t-\{\{tone\}\}/.test(NEW_WXML), 'wxml 用 ap-t-{{tone}}，每个出现的色类 ' + tonesUsed.join(',') + ' 在 wxss 都有定义（g 是 .ap-orb 本身的底色）');
  { // 空姓名回退岗位名首字；编辑态头像球渲出来就是该字
    const me = { name: '', role: 'keeper', status: 'active', phone: '13800005201', phoneVerified: true, company: 'X', orgUnit: '贸易分公司' };
    const p = mkPage('pages/register/index.js', { fetchMe: async () => me, call: async () => ({ req: null }) });
    p.onLoad({ mode: 'edit' }); p.onShow(); await tick(); await tick();
    ok('u4', p.data.avatarChar === '库', '空姓名回退岗位名首字（库管→库）');
    const d = Object.assign({}, BASE, p.data, { me: me });
    const r = render(NEW_WXML, d); ok('u5', r.els.some(e => /\bap-orb\b/.test(e.cls) && /\bap-t-k\b/.test(e.cls)) && r.texts.indexOf('库') >= 0, '渲染后头像球带 ap-t-k 且文字为「库」');
  }

  // ===== ② 无改动置灰；改名后可提交且出现「为什么要改」 =====
  {
    const sub = d => render(NEW_WXML, d).els.filter(e => e.tag === 'button' && /\bsubmit\b/.test(e.cls))[0];
    const d0 = mk('boss'); const d1 = mk('boss', { nameChanged: true, name: '张三丰' });
    ok('c1', sub(d0) && sub(d0).off && render(NEW_WXML, d0).texts.indexOf('为什么要改') < 0, '编辑态无改动：提交钮置灰，无「为什么要改」格');
    ok('c2', sub(d1) && !sub(d1).off && render(NEW_WXML, d1).texts.indexOf('为什么要改') >= 0, '改名后：提交钮可点，出现「为什么要改」格');
    const d2 = mk('boss', { nameChanged: true, name: '张三丰', profReq: { type: 'name' } });
    ok('c3', sub(d2).off, '已有在批申请时即使改名也置灰（与旧条件一致）');
    const d3 = mk('guest', { orgMode: true, orgUnit: '' }), d4 = mk('guest', { orgMode: true, orgUnit: '贸易分公司' });
    const d3s = mk('sales', { orgMode: true, orgUnit: '' }), d4s = mk('sales', { orgMode: true, orgUnit: '贸易分公司' });
    ok('c4', sub(d3s).off && !sub(d4s).off && !sub(d3).off && !sub(d4).off, '补资料：内部岗没选单位置灰、选了可交；客户不看单位，始终可交（2026-10-16 用户令，原：客户也置灰）');
    ok('c5', render(NEW_WXML, d1).els.some(e => /\bap-nm\b/.test(e.cls) && /\bed\b/.test(e.cls)) && !render(NEW_WXML, d0).els.some(e => /\bap-nm\b/.test(e.cls) && /\bed\b/.test(e.cls)), '改名后姓名格带亮描边类 ed，没改不带');
    // 真页面：onInput 改名 → nameChanged
    const me = { name: '张三', role: 'boss', status: 'active', phone: '13800005201', phoneVerified: true, company: 'X', orgUnit: '贸易分公司' };
    const p = mkPage('pages/register/index.js', { fetchMe: async () => me, call: async () => ({ req: null }) });
    p.onLoad({ mode: 'edit' }); p.onShow(); await tick(); await tick();
    ok('c6', p.data.nameChanged === false, '真页面载入后 nameChanged=false');
    p.onInput({ currentTarget: { dataset: { field: 'name' } }, detail: { value: '张三丰' } }); await tick();
    ok('c7', p.data.nameChanged === true, '真页面 onInput 改名后 nameChanged=true');
    p.onInput({ currentTarget: { dataset: { field: 'name' } }, detail: { value: '张三' } }); await tick();
    ok('c8', p.data.nameChanged === false, '改回原名 nameChanged 回到 false（又置灰）');
  }

  // ===== ③ 各态事件绑定对基线逐个比 =====
  const scenes = [];
  for (const role of ROLES) {
    scenes.push(['编辑 ' + role + ' 无改动', mk(role)]);
    scenes.push(['编辑 ' + role + ' 改名', mk(role, { nameChanged: true, name: '张三丰' })]);
    scenes.push(['编辑 ' + role + ' 未验证手机号', mk(role, { phoneVerified: false, phone: '' })]);
    scenes.push(['编辑 ' + role + ' 在批申请(name)', mk(role, { profReq: { type: 'name' } })]);
    scenes.push(['补资料 ' + role + ' 未选单位', mk(role, { orgMode: true, orgUnit: '', me: { role, name: '张三', company: '', status: 'active' }, company: '' })]);
    scenes.push(['补资料 ' + role + ' 已选单位', mk(role, { orgMode: true })]);
    scenes.push(['补资料 ' + role + ' 在批申请(org)', mk(role, { orgMode: true, profReq: { type: 'org' } })]);
    scenes.push(['补资料 ' + role + ' 单位错误提示', mk(role, { orgMode: true, orgUnit: '', ferr: { orgUnit: '请选择', company: '请填公司' } })]);
    scenes.push(['编辑 ' + role + ' 草稿条', mk(role, { draftBar: '已接回上次没交的改动', undoBar: true })]);
    scenes.push(['编辑 ' + role + ' 姓名红字', mk(role, { ferr: { name: '请填姓名' } })]);
  }
  scenes.push(['注册 没选职务', Object.assign({}, BASE)]);
  scenes.push(['注册 没选职务+驳回原因', Object.assign({}, BASE, { lastReject: '资料不符' })]);
  ['keeper', 'purchase', 'sales', 'boss', 'guest'].forEach(role => {
    [false, true].forEach(agreed => [false, true].forEach(pv => [false, true].forEach(unit => {
      scenes.push(['注册 ' + role + (agreed ? ' 已同意' : ' 未同意') + (pv ? ' 手机已验' : ' 手机未验') + (unit ? ' 已选单位' : ' 未选单位'),
        Object.assign({}, BASE, { role, internalPick: INTERNAL.indexOf(role) >= 0, agreed, phoneVerified: pv, phone: pv ? '138****5201' : '', orgUnit: unit ? '贸易分公司' : '', name: '陈晨', company: role === 'guest' ? '某某公司' : '', ferr: unit ? {} : { orgUnit: '请选择', company: 'x', phone: 'y', agree: 'z' } })]);
    })));
  });
  // 状态卡与其它块（未改）：待审、驳回、停用、已启用+需补验手机、已启用+要补资料、已退出、被移除、员工待确认、网络错误
  [['pending', {}], ['rejected', { rejectNote: '原因' }], ['rejected', { joinRejected: true, company: 'X' }], ['retired', {}], ['removed', { company: 'X' }], ['active', {}], ['active', { loggedOut: true }], ['active', { orgProfileBlocked: true }], ['active', { role: 'admin', phoneVerified: false }], ['pending', { companyRole: 'staff', company: 'X' }]].forEach(([st, ex], i) => {
    [false, true].forEach(np => [false, true].forEach(so => {
      scenes.push(['状态卡 ' + st + ' #' + i + (np ? ' needPhone' : '') + (so ? ' subOn' : ''), Object.assign({}, BASE, { me: Object.assign({ name: '张三', role: 'boss', position: '领导', status: st, phoneVerified: true }, ex), needPhone: np, subOn: so, maskPhone: '138****5201' })]);
    }));
  });
  scenes.push(['网络错误', Object.assign({}, BASE, { netErr: true })]);
  scenes.push(['加载中', Object.assign({}, BASE, { loading: true })]);
  scenes.push(['绑定面板', Object.assign({}, BASE, { bindOpen: true, role: 'guest' })]);

  const sig = acc => acc.els.map(e => e.tag + '|' + e.ev.join(',') + (e.off ? '|off' : '')).filter(s => !/\|$/.test(s) || true).sort();
  // 只比"带事件/数据键的元素"的事件签名；纯样式元素不比。方向 A 明确新增：无（本版不新增任何事件）
  const evSig = acc => acc.els.filter(e => e.ev.length || e.off).map(e => e.tag + '|' + e.ev.join(',') + (e.off ? '|off' : '')).sort();
  const txtSig = acc => acc.texts.slice().sort();
  let diffEv = [], diffTx = [], n = 0;
  const NEWW = MUT === 'M3' ? NEW_WXML.replace('bindtap="saveProfile"', 'bindtap="saveProfil"') : NEW_WXML;
  for (const [nm, d] of scenes) {
    const a = render(BASE_WXML, d), b = render(NEWW, d); n++;
    const ea = evSig(a), eb = evSig(b);
    if (ea.join('\n') !== eb.join('\n')) diffEv.push(nm + '\n   基线 ' + ea.join(' ; ') + '\n   现在 ' + eb.join(' ; '));
    // 2026-10-25 d3776：方向 A 的换号胶囊文案由「换个号：重新验证 ›」改为「更换手机号」（用户令，去冒号）；基线侧只对这一条文案做等价映射，其余文字仍须逐字相同
    // 2026-10-25 问127：状态卡「姓名 · 岗位」去点号拆成两段文字（用户令：不用「·」串）；基线侧只把恰等于本态 me.name + ' · ' + me.position 的那一条拆成两条，其余逐字相同
    const stnOld = d.me ? d.me.name + ' · ' + d.me.position : null;
    // 问807 裁定②：全站「›」文字箭头换集中遮罩图标（<text class="zf">，无文字）；基线侧只去掉恰等于「›」的文字和文末的「 ›」，其余逐字相同
    const noArrow = t => t === '›' ? [] : t.replace(/\s*›$/, '');
    const txA = [].concat.apply([], a.texts.map(t => t === '换个号：重新验证 ›' && !/wenxi/.test(nm) ? '更换手机号' : (stnOld && t === stnOld ? [d.me.name, d.me.position] : noArrow(t)))).sort();
    if (txA.join('\n') !== txtSig(b).join('\n')) diffTx.push(nm + '\n   基线文字 ' + txA.join('/') + '\n   现在文字 ' + txtSig(b).join('/'));
  }
  ok('e1', diffEv.length === 0, '事件签名（bind*/catch*/open-type/data-*/loading/range/置灰）' + n + ' 个态对基线逐个比，不同 ' + diffEv.length + ' 个' + (diffEv.length ? '：\n' + diffEv.slice(0, 3).join('\n') : ''));
  ok('e2', diffTx.length === 0, '各 wx:if 分支求值后的可见文字 ' + n + ' 个态对基线逐个比，不同 ' + diffTx.length + ' 个' + (diffTx.length ? '：\n' + diffTx.slice(0, 3).join('\n') : ''));
  // 全文再比一遍：基线与现在 bind*/catch* 出现的"事件名→处理函数"集合
  const evSet = w => Array.from(new Set((w.match(/\b(bind|catch)[a-z]+="[^"]+"/g) || []))).sort();
  ok('e3', evSet(BASE_WXML).join() === evSet(NEW_WXML).join(), '源码里 bind*/catch* 的「事件=处理函数」集合与基线相同：' + evSet(NEW_WXML).length + ' 种');
  const dataSet = w => Array.from(new Set((w.match(/\b(data-[a-z]+|open-type)="[^"]+"/g) || []))).sort();
  ok('e4', dataSet(BASE_WXML).join() === dataSet(NEW_WXML).join(), '源码里 data-* / open-type 集合与基线相同：' + dataSet(NEW_WXML).join(' '));
  const cnt = (w, re) => (w.match(re) || []).length;
  ok('e5', cnt(NEW_WXML, /open-type="getPhoneNumber"/g) >= cnt(BASE_WXML, /open-type="getPhoneNumber"/g), '验证手机号入口个数不少于基线：基线 ' + cnt(BASE_WXML, /open-type="getPhoneNumber"/g) + '，现在 ' + cnt(NEW_WXML, /open-type="getPhoneNumber"/g) + '（多出的一份是闻喜库旧样式分支的整块复制）');
  { // 提交按钮可用条件表达式逐字不变
    const cls = w => (w.match(/class="submit[^"]*"/g) || []).map(x => x.replace(/\bap-sv\s*/, '')).sort().join('|');
    ok('e6', cls(NEW_WXML).split('|').filter((x, i, a) => a.indexOf(x) === i).sort().join('|') === cls(BASE_WXML).split('|').filter((x, i, a) => a.indexOf(x) === i).sort().join('|'), '两个提交钮（保存资料／注册）的 class 表达式（去掉 ap-sv）与基线逐字相同');
  }

  // ===== ④ 每条用了 backdrop-filter 的方向 A 新规则都有 lite 覆盖 =====
  {
    const wss = MUT === 'M4' ? WXSS.replace(/\.lite \.ap-gx\{[^}]*\}/, '') : WXSS;
    const A = wss.slice(wss.indexOf('方向 A'));
    const rules = []; A.replace(/\/\*[\s\S]*?\*\//g, '').replace(/([^{}]+)\{([^{}]*)\}/g, (_, s, b) => { rules.push([s.trim(), b]); });
    const withBf = rules.filter(([s, b]) => /backdrop-filter\s*:\s*(?!none)/.test(b) && !/^\.lite\b/.test(s));
    const miss = [];
    withBf.forEach(([s]) => s.split(',').map(x => x.trim()).forEach(sel => {
      const lite = rules.filter(([s2, b2]) => s2.split(',').map(x => x.trim()).indexOf('.lite ' + sel) >= 0 && /backdrop-filter\s*:\s*none/.test(b2) && /background\s*:\s*#[0-9A-Fa-f]{3,8}\b/.test(b2));
      if (!lite.length) miss.push(sel);
    }));
    ok('l1', withBf.length >= 1 && miss.length === 0, '方向 A 里用了 backdrop-filter 的规则 ' + withBf.length + ' 条，缺 lite 覆盖（去 backdrop-filter＋不透明底）的：' + (miss.join(' ') || '无'));
    // 另：-webkit- 前缀也得关
    ok('l2', rules.filter(([s, b]) => /^\.lite\b/.test(s) && /backdrop-filter\s*:\s*none/.test(b)).every(([s, b]) => /-webkit-backdrop-filter\s*:\s*none/.test(b)), 'lite 覆盖里同时关 -webkit-backdrop-filter');
    // 方向 A 的 lite 规则里不留半透明玻璃底（取 rgba alpha<1 的 background）
    const liteOpaque = rules.filter(([s, b]) => /^\.lite \.ap-(gx|orb|ok|pill)\b/.test(s)).every(([s, b]) => !/background\s*:[^;]*rgba/.test(b));
    ok('l3', liteOpaque, 'lite 下玻璃格、头像球、验证标、胶囊都是不透明底（不含 rgba 背景）');
    // 降级帧头像球：六个岗位色类（g w n s k p）各有 lite 不透明覆盖，且互不相同
    const tones = ['g', 'w', 'n', 's', 'k', 'p'];
    const tcol = {};
    tones.forEach(t => { const r = rules.filter(([s2, b2]) => s2.split(',').map(x => x.trim()).indexOf('.lite .ap-t-' + t) >= 0).map(([s2, b2]) => (b2.match(/background\s*:\s*(#[0-9A-Fa-f]{6})\s*(;|$)/) || [])[1]).filter(Boolean); tcol[t] = r[0]; });
    const vals = tones.map(t => tcol[t]);
    ok('l4', vals.every(Boolean) && new Set(vals.map(v => (v || '').toLowerCase())).size === 6, 'lite 下六个岗位色类各有不透明覆盖且互不相同：' + tones.map(t => t + '=' + tcol[t]).join(' '));
  }

  // ===== ⑤ 闻喜库所见不变 =====
  {
    const wxScenes = scenes.filter(([nm, d]) => d.role === 'wenxi' && d.editMode);
    let same = 0, diff = [], aps = 0;
    for (const [nm, d] of wxScenes) {
      const a = render(BASE_WXML, d), b = render(NEWW, d);
      // 问807 裁定②：基线的「›」文字箭头在现版是遮罩图标，基线侧只做这一处等价换算，其余逐字相同
      const ta = a.texts.map(t => t === '›' ? null : t.replace(/\s*›$/, '')).filter(t => t !== null).join('|');
      const noZf = h => h.join('').split('<text zf ></text>').join('');
      if (noZf(a.html) === noZf(b.html) && ta === b.texts.join('|')) same++; else diff.push(nm);
      if (b.html.join('').indexOf('ap-') >= 0) aps++;
    }
    ok('w1', wxScenes.length >= 10 && same === wxScenes.length, '闻喜库编辑态 ' + wxScenes.length + ' 个态：渲染出的元素、类名、事件、文字与基线逐字相同（' + same + ' 个相同' + (diff.length ? '，不同：' + diff.slice(0, 3).join(',') : '') + '）');
    ok('w2', aps === 0, '闻喜库编辑态渲出的结构里一处 ap- 类也没有');
    ok('w3', /me\.role === 'wenxi'/.test(NEW_WXML) && /me\.role !== 'wenxi'/.test(NEW_WXML), '分支条件：旧样式只给 wenxi，方向 A 给其余岗位（互斥）');
    // 反向：其它岗位编辑态必须走方向 A（出 ap-orb），而不是旧样式
    const nonWx = scenes.filter(([nm, d]) => d.editMode && d.role !== 'wenxi' && d.me && d.me.status === 'active' && !nm.startsWith('状态卡'));
    ok('w4', nonWx.every(([nm, d]) => render(NEWW, d).html.join('').indexOf('ap-orb') >= 0), '其余岗位编辑态 ' + nonWx.length + ' 个态都走方向 A（有头像球）');
    // 入口证据：mine 页对闻喜库直接送去提货任务页；服务端 needsOrgProfile 对 wenxi 恒 false → 不会被强跳补资料
    const mine = fs.readFileSync(path.join(MP, 'pages/mine/index.js'), 'utf8');
    ok('w5', /me\.role === 'wenxi'\) \{ go\('reLaunch', '\/pages\/wxtask\/index'/.test(mine), '入口证据：「我的」页对闻喜库 reLaunch 到提货任务页（UI 上进不了账号资料）');
    const api = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/api/index.js'), 'utf8');
    ok('w6', /function needsOrgProfile\(u\) \{\s*if \(!u \|\| u\.status !== 'active' \|\| u\.role === 'admin' \|\| u\.role === 'wenxi'\) return false;/.test(api), '入口证据：服务端 needsOrgProfile 对 wenxi 恒 false → orgProfileBlocked 不会把闻喜库强跳补资料页');
  }

  // ===== 反证（子进程）=====
  if (!MUT) {
    console.log('\n反证（子进程）');
    [['M3', 'e1'], ['M4', 'l1']].forEach(([m, id]) => {
      const r = cp.spawnSync('node', [__filename], { env: Object.assign({}, process.env, { D1782_MUT: m }), encoding: 'utf8' });
      const red = (r.stdout.match(/❌ ([a-z]\d)/g) || []).map(x => x.slice(2));
      ok(m, red.indexOf(id) >= 0, m + ' 改坏后红了 ' + red.join(',') + '，应含 ' + id);
    });
    console.log(bad ? '\n❌ d1782 有 ' + bad + ' 项不过' : '\n✅ d1782 全部通过');
    process.exit(bad ? 1 : 0);
  }
})().catch(e => { console.error(e); process.exit(1); });
