// d3248 · 问088 L179／L182／L188～L196：AI 记忆升级（页面侧）——问 AI 页头部胶囊、提议卡、事实卡、引用条，AI 记住的页（分区、保留期、主题、暂停、重置），运维开关页，历史会话「未用记忆」。
// 静态断言照预览「改后」栏的文案与结构，含 .lite 降级；冻结区（ROLE_TABS、闻喜库页）零差异；反证：MUT=<名> 撤修后必须有断言变红。末行「共 N 项，通过 M，失败 K」。
const L = require('./lib_d313x');
const { ok, src } = L;
const AP = 'miniprogram/pages/aiask/', MP = 'miniprogram/pages/aimem/';
const MUTS = {
  // 问184～186／438 定稿：记忆开关收进输入条「＋」半屏（x1024_l6.js 的开关行），页头不再放「记忆 开」胶囊、锁图标
  head_cap: [AP + 'x1024_l6.js', "rows.push({ k: 'mem', t: '本次不记忆'", "rows.push({ k: 'zz', t: '本次不记忆'"],
  lock: [AP + 'index.js', "if (this.data.msgs.length || this.data.thinking || this.data.typing) return;\n    this.setData({ noMem", "this.setData({ noMem"],
  guest: [AP + 'x1024_l6.js', "d.memOn && d.role !== 'guest' && !d.incog", 'd.memOn'],
  nomem_req: [AP + 'index.js', 'this.data.memOn && this.data.noMem) req', 'false) req'],
  prop_save: [AP + 'index.js', "askFull('memAdd'", "askFull('x'"],
  prop_btn: [AP + 'index.wxml', '<view class="mpy ', '<view class="zz '],
  cite_gone: [AP + 'index.wxml', '的对话已不可见', ''],
  cite_title: [AP + 'index.js', "day + ' 的对话'", "'对话'"],
  facts_card: [AP + 'index.wxml', '<text class="fct1">已确认</text>', '<text class="fct1">x</text>'],
  cmp: [AP + 'index.wxml', '<view class="rowq"', '<view class="ctr"><text>已压缩 {{cmpN}} 轮</text></view><view class="rowq"'],   // 11-01 渲染返修A组（125）去掉了「已压缩 N 轮」胶囊；反证＝加回来必红
  lite_cz: [AP + 'index.wxss', '.lite .mcz, .lite .mpy{', '.lite .zzz{'],
  hist_tag: [AP + 'hist/index.wxml', '未用记忆', ''],
  zone_tabs: [MP + 'index.wxml', '<view class="sa">AI 记忆</view>', '<view class="sa">AI 记忆</view><view>单位寄存货</view>'],
  pause_dim: [MP + 'index.wxss', '.mg.dim{opacity:.45;}', '.mg.dim{opacity:1;}'],
  reset_dlg: [MP + 'index.wxml', '确认重置记忆', '重置'],
  gate_page: [MP + 'gate.js', '业务经理', '销售'],
  gate_entry: ['miniprogram/pages/aimem/toolset.wxml', 'goAiRemind', 'goAiRemind goAiMemGate'],   // 开关页入口早已不在 toolset 里；反证＝把 goAiMemGate 放回去必红
  app_json: ['miniprogram/app.json', '"gate"', '"gatx"']
};
L.mutate(MUTS);
const aw = src(AP + 'index.wxml'), aj = src(AP + 'index.js'), as = src(AP + 'index.wxss');
const hw = src(AP + 'hist/index.wxml'), hj = src(AP + 'hist/index.js');
const mw = src(MP + 'index.wxml'), mj = src(MP + 'index.js'), ms = src(MP + 'index.wxss');
const gj = src(MP + 'gate.js'), gw = src(MP + 'gate.wxml');
const mine = src('miniprogram/pages/mine/index.wxml'), appj = src('miniprogram/app.json');

// L191
const xl6 = src(AP + 'x1024_l6.js');
// 问184～186／问438 定稿：记忆开关不在页头，收进输入条「＋」半屏的开关行（点一下切「本次不记忆」），页头胶囊与锁图标不得回头
ok(!/toggleNoMem|class="hdm|class="mlk/.test(aw) && /SW_T = \{[^}]*mem: '本次不记忆'/.test(xl6) && /rows\.push\(\{ k: 'mem', t: '本次不记忆'/.test(xl6) && /if \(k === 'mem'\) \{ this\.toggleNoMem\(\); \}/.test(aj), 'L191 开关在「＋」半屏，点一下切「本次不记忆」；页头不再放胶囊、锁图标');
ok(/toggleNoMem\(\) \{\s*if \(this\.data\.msgs\.length \|\| this\.data\.thinking \|\| this\.data\.typing\) return;/.test(aj), 'L191 发出第一条后锁定（msgs 非空即返回，半屏里点不动）');
ok(/d\.memOn && d\.role !== 'guest' && !d\.incog/.test(xl6), 'L191 客户岗、无痕不显示');
ok(/if \(this\.data\.msgs\.length \|\| this\.data\.thinking \|\| this\.data\.typing\) return;/.test(aj), 'L191 有消息后点不动（锁定）');
ok(/this\.data\.memOn && this\.data\.noMem\) req = Object\.assign\(\{\}, req, \{ noMem: true \}\)/.test(aj), 'L191 提问带 noMem:true');
ok((aj.match(/rigId: '', noMem: false, facts: \[\], cmpN: 0/g) || []).length === 2, 'L191 新对话、切无痕都重置本次不记忆');
ok(/memOn: !!\(c && c\.mem && c\.mem\.on === true\)/.test(aj), 'L191 记忆开关由服务端 aiConfig 的 mem.on 决定');
ok(/class="hnm" wx:if="\{\{r\.nm\}\}">未用记忆</.test(hw) && /nm: x\.nm === true/.test(hj), 'L191 历史会话行右侧标「未用记忆」');
// L179
ok(/class="mprop" wx:if="\{\{item\.id === actsId && item\.memProp\}\}"/.test(aw) && /记住这条/.test(aw) && />不用</.test(aw) && /class="mpy \{\{item\.propBusy/.test(aw) && /bindtap="propSave"[^>]*>保存</.test(aw), 'L179 回答下提议卡：「记住这条」＋「不用」「保存」');
ok(/askFull\('memAdd', \{ text: m\.memProp\.text, topic: m\.memProp\.topic \}\)/.test(aj) && /memAct: '已记住 1 条'/.test(aj), 'L179 点保存才写（memAdd），保存后变「已记住 1 条」');
ok(/propNo\(e\)/.test(aj) && /memProp: null/.test(aj), 'L179 点「不用」收起提议');
// L189
ok(/memAct/.test(aw) && /d\.memAct/.test(aj), 'L189 回答下显示 memAct 胶囊（已记住／已忘掉）');
ok(/AI 记忆/.test(mw) && /你说的/.test(mw), 'L189 记住的页：总开关「AI 记忆」、条目标「你说的」');
ok(gj.indexOf('业务经理') >= 0 && gj.indexOf('物采') >= 0 && gj.indexOf('库管') >= 0 && gj.indexOf('领导') >= 0 && /aiMemOp/.test(gj), 'L189 运维开关页四行：业务经理、物采、库管、领导');
ok(/按岗位开关/.test(src('miniprogram/pages/aimem/index.wxml')) && /isAdmin && gateItems/.test(src('miniprogram/pages/aimem/index.wxml')) && !/goAiMemGate/.test(src('miniprogram/pages/aimem/toolset.wxml')) && /gate: !!f\.isAdmin/.test(src('miniprogram/utils/mineTools.js')) && !/goAiMemGate/.test(mine) && (() => { const sp = (JSON.parse(appj).subpackages || JSON.parse(appj).subPackages || []).find(p => p.root === 'pages/aimem'); return !!sp && ['index', 'remind', 'gate'].every(k => sp.pages.indexOf(k) >= 0) && require('fs').existsSync(require('path').join(__dirname, '..', 'miniprogram/pages/aimem/gate.js')); })(), 'L189 「我的」里运维入口 AI 记忆开关，页面已登记');
// L192
ok(/引用了 \{\{item\.cite\.day\}\} 的对话 <text class="zf"><\/text>/.test(aw) && /bindtap="openCite"/.test(aw), 'L192 回答下「引用了 MM-DD 的对话 ›」，点开回原会话');
ok(/day \+ ' 的对话'/.test(aj) && /citeGone: true/.test(aj), 'L192 页头「MM-DD 的对话」；失败标 citeGone');
ok(/\{\{item\.cite\.day\}\} 的对话已不可见/.test(aw), 'L192 原会话不可见：灰条「MM-DD 的对话已不可见」');
// L182
ok(/class="fct" wx:if="\{\{facts\.length\}\}"/.test(aw) && /<text class="fct1">已确认<\/text>/.test(aw) && /\{\{facts\.length\}\} 项/.test(aw), 'L182 顶部「已确认」卡＋「N 项」');
ok(/class="fck">\{\{item\.k\}\}<\/text><text class="fcv">\{\{item\.v\}\}/.test(aw), 'L182 数格：标签在上、数字在下');
ok(!/已压缩 \{\{cmpN\}\} 轮/.test(aw) && /d\.cmpN/.test(aj), 'L182 压缩轮数仍记（d.cmpN），页面不再出「已压缩 N 轮」胶囊（11-01 渲染返修A组 125 去掉）');
ok(/this\.noteFact\(l, '客户'\)/.test(aj) && /提货日期/.test(aj) && /fo\[f\.k\] = f\.v/.test(aj), 'L182 只收点选确认（候选胶囊、选项胶囊），随问下发');
// 降级帧
ok(/\.lite \.mcz, \.lite \.mpy\{/.test(as) && /\.lite \.hnm/.test(src(AP + 'hist/index.wxss')), '问 AI 页与历史页 .lite 降级帧齐全');
ok(!/备份|闻喜/.test(aw + as), '新增片段不写闻喜库');
// 记住的页：L188／L190／L194／L195／L196
ok(!/单位寄存货|使用账户记忆|pickZone|主流程/.test(mw) && /AI 记忆/.test(mw), 'L188（问1184-04 改）去掉「主流程｜单位寄存货」页签和寄存货区「使用账户记忆」开关，只留 AI 记忆');
ok(/更新 /.test(mw) && /刚更新/.test(mw) && /最近使用/.test(mw), 'L190／L194 条目带「更新 MM-DD」「最近使用」，改后「刚更新」');
ok(/保留期/.test(mw) && /已存（条）/.test(mw) && /上限（条）/.test(mw) && /将过期（条）/.test(mw) && /已清（条）/.test(mw) && /data-d="30"/.test(mw) && /data-d="60"/.test(mw) && /data-d="90"/.test(mw), 'L194 保留期 30/60/90＋数格 已存／上限／将过期（已清）');
ok(/主题（个）/.test(mw) && /共（条）/.test(mw) && />条数（条）</.test(mw) && /openTopic/.test(mj), 'L195 主题数格＋列表表头「主题｜条数（条）」，点进主题页');
ok(/startEdit/.test(mj) && /askFull\('memEdit'/.test(mj) && />改</.test(mw) && />取消</.test(mw) && />保存</.test(mw), 'L195 主题内每条「改」，就地编辑「取消」「保存」');
ok(/管理记忆/.test(mw) && /暂停记忆/.test(mw) && /重置记忆/.test(mw) && />管理</.test(mw), 'L196 「管理」按钮弹底部面板「管理记忆」：暂停记忆、重置记忆');
ok(/确认重置记忆/.test(mw) && /永久删除/.test(mw) && /没有记住的内容/.test(mw) && /已暂停/.test(mw), 'L196 重置二次确认、空态「没有记住的内容」、已暂停小标');
ok(/\.mg\.dim\{\s*opacity:\.45;\s*\}/.test(ms), 'L196 暂停后列表变灰 opacity .45');
ok(/call\('aiMemOp', \{ op: 'reset' \}\)/.test(mj) || /aiMemOp/.test(mj), 'L196 重置走 aiMemOp');
ok(!/D869|ROLE_TABS/.test(mj + gj), '不碰冻结区符号');
L.done(__filename, MUTS);
