// 演练 d2600 · 问085 甲路做偏项落地（e1～e5、08、09、19、甲d、甲h、甲i、d3）。
// 每条：断言照定稿写；反证＝把被测文本改回旧样子，同一断言必须变红（本仓不动，只在内存里改）。
const { rd, rule, ok, done, tealMax } = require('./d2590_lib');
// t(名, 断言函数, 被测文本, [旧文→还原函数])：真文本过、撤修后的文本不过
const t = (name, f, txt, undo) => { ok(!!f(txt), name); ok(!f(undo(txt)), name + ' · 反证：撤修后变红'); };

// e1 lookup 出错行：深灰字 + 立体红珠
{ const c = rd('pages/lookup/index.wxss');
  t('e1 出错行字色 var(--red-11)（问1143 颜色规范，原 var(--ink2)／#3A3D40）', s => /\.err\s*\{[^}]*color:\s*var\(--red-11\)/.test(s), c, s => s.replace(/(\.err\s*\{[^}]*color:\s*)var\(--red-11\)/, '$1#8F4F43'));
  t('e1 红珠 20rpx 立体', s => { const r = rule(s, '.edot'); return /width:\s*20rpx/.test(r) && /radial-gradient/.test(r) && /#C4685A/.test(r) && /box-shadow/.test(r); }, c, s => s.replace(/(\.edot\s*\{[^}]*)radial-gradient/, '$1linear-gradient')); }

// e2 outimport：提示行置顶、数格单位紧贴数字
{ const w = rd('pages/outimport/index.wxml'), c = rd('pages/outimport/index.wxss');
  const top = s => { const i = s.indexOf("step === 'preview'"); const j = s.indexOf('class="warnline"'); const k = s.indexOf('segrow'); return i >= 0 && j > i && k > j; };
  t('e2 提示行在 segrow 之前（置顶）', top, w, s => { const m = s.match(/<view class="warnline"[\s\S]*?<\/view>\s*/); return m ? s.replace(m[0], '').replace(/(<\/view>\s*)(<\/block>)/, '$1' + m[0] + '$2') : s; });
  t('e2 数格输入宽随字数（单位紧贴）', s => /style="width:\{\{item\.ww\}\}rpx"/.test(s) && /style="width:\{\{item\.wp\}\}rpx"/.test(s), w, s => s.replace(/ style="width:\{\{item\.ww\}\}rpx"/, ''));
  t('e2 .nin 不再撑满', s => /\.nin\s*\{[^}]*flex:\s*0 1 auto/.test(s), c, s => s.replace(/(\.nin\s*\{[^}]*)flex:\s*0 1 auto/, '$1flex:1 1 120rpx')); }

// e3 e4 结果未明弹层不带 form:true
t('e3 saleinvoice 结果未明弹层去掉 form:true', s => /alert\(''\s*,\s*err\s*\)/.test(s) && !/alert\(''\s*,\s*err\s*,\s*\{\s*form:\s*true/.test(s), rd('pages/saleinvoice/index.js'), s => s.replace(/alert\(''\s*,\s*err\s*\)/, "alert('', err, { form: true })"));
t('e4 prices 保存失败弹层去掉 form:true', s => /alert\('保存失败', err\)/.test(s), rd('pages/prices/index.js'), s => s.replace("alert('保存失败', err)", "alert('保存失败', err, { form: true })"));

// e5 aistats
{ const j = rd('pages/aistats/index.js'), w = rd('pages/aistats/index.wxml'), c = rd('pages/aistats/index.wxss'), g = rd('pages/aistats/index.json');
  t('e5 审计行不用「·」串', s => !/who:[^\n]*['"] · ['"]/.test(s) && /role:\s*ROLE_ZH/.test(s), j, s => s.replace(/who:\s*x\.user \|\| '—', role:[^\n]*/, "who: (x.user || '—') + ' · ' + (x.role || '')"));
  t('e5 审计行改数格 nq', s => /<view class="nq aut"/.test(s), w, s => s.replace('<view class="nq aut"', '<view class="aut"'));
  t('e5 .cap.main 青瓷染色玻璃，非实心', s => { const r = rule(s, '.cap.main'); return /rgba\(92,170,172/.test(r) && tealMax(r) <= 0.45 && !/background:\s*var\(--pb\)|background:\s*#[0-9a-f]{6}\s*;/i.test(r); }, c, s => s.replace(/(\.cap\.main\s*\{[^}]*)background:[^;]*;/, '$1background:var(--pb);'));
  // 问095：aistats 没有贴底悬浮条，不挂 fade-blur（原 e5 两条「挂载」改为「不挂」，反证＝把挂载加回来必红）
  t('e5 问095 aistats 不声明 fade-blur', s => !/fade-blur/.test(s), g, s => s.replace('"usingComponents": {', '"usingComponents": {\n    "fade-blur": "/components/fade-blur/index",'));
  t('e5 问095 aistats wxml 不挂 <fade-blur>', s => !/<fade-blur/.test(s), w, s => s + '\n<fade-blur anchor="120" />\n');
  ok(['.qmask', '.qsheet', '.rsmask', '.rsheet'].every(k => rule(c, k) && /position:\s*fixed/.test(rule(c, k))), 'e5 四处 fixed 仍是弹层（.qmask/.qsheet/.rsmask/.rsheet），由整页 fade-blur 兜底'); }

// 甲c-08 salesplan 主按钮青瓷
{ const c = rd('pages/salesplan/index.wxss');
  t('08 .btn-claim 青瓷主胶囊', s => { const r = rule(s, '.btn-claim'); return /color:\s*var\(--cel-ink\)/.test(r) && !/--cel-11/.test(r) && /rgba\(92,170,172,\.34\)/.test(r) && tealMax(r) <= 0.45 && !/--pb/.test(r); }, c, s => s.replace(/(\.btn-claim\s*\{[^}]*)rgba\(92,170,172,\.34\)/, '$1rgba(90,112,100,1)'));
  t('08 降级帧也青瓷', s => /\.lite \.btn-claim\s*\{[^}]*(92,170,172|1f5a5c)/i.test(s), c, s => s.replace(/(\.lite \.btn-claim\s*\{)[^}]*/, '$1background:#46594E;')); }

// 甲c-09 员工管理行在深色身份卡内底部
{ const u = rd('components/usercard/index.wxml'), w = rd('pages/myplan/index.wxml'), c = rd('pages/myplan/index.wxss');
  t('09 工牌卡里有 card 插槽（在 wk-bot 之后）', s => /<slot name="card">/.test(s) && s.indexOf('wk-bot') < s.indexOf('name="card"') && s.indexOf('name="card"') < s.indexOf('wk-panel'), u, s => s.replace('<slot name="card"></slot>', ''));
  t('09 员工管理行放进 slot=card，catchtap 不冒泡到卡身', s => /slot="card"[\s\S]*catchtap="openStaff"/.test(s) && /员工管理　/.test(s) && /人申请加入/.test(s), w, s => s.replace('slot="card"', 'slot="foot"'));
  t('09 行为深色卡上的浅字', s => /\.u2-rt\s*\{[^}]*var\(--white-a11\)/.test(s), c, s => s.replace(/(\.u2-rt\s*\{[^}]*)var\(--white-a11\)/, '$1var(--ink2)')); }

// 甲c-19 不用「·」串数
{ const a = rd('pages/add/index.wxml'), b = rd('pages/add-tool/index.wxml'), p = rd('pages/plan/index.wxml'), ap = rd('pages/approve/index.wxml');
  for (const [n, s] of [['add', a], ['add-tool', b]]) {
  t('19 ' + n + ' dock 三个数走数格（标签在上、数字在下）', x => /class="sm smg"/.test(x) && /<text class="smgl">登记人<\/text><text class="smgv">/.test(x) && /<text class="smgl">总重 吨<\/text>/.test(x) && !/<text class="smu">吨<\/text>/.test(x), s, x => x.replace('class="sm smg"', 'class="sm"').replace('<text class="smgl">登记人</text>', '登记人 '));
  t('19 ' + n + ' dock 高度仍 136rpx（8 的倍数、不挤）', y => /\.page\.v7 \.dock\{[^}]*height:136rpx/.test(y), rd('app.wxss'), y => y.replace(/(\.page\.v7 \.dock\{[^}]*)height:136rpx/, '$1height:100rpx')); }
  t('19 plan 交货地区＋运费走分组行（问1117：标签左、值右，单位进标签）', s => /class="k17">运费（元\/吨）<\/text>/.test(s) && /\{\{fq\(freight\)\}\}/.test(s) && /class="r17"[^>]*wx:if="\{\{deliver\}\}"/.test(s) && !/noMoney/.test(s) && !/运费[^<]*›/.test(s) && !/pfixv nq rgq/.test(s), p, s => s.replace('class="k17">运费（元/吨）', 'class="k17">运费 ±N 元/吨 ›'));
  t('19 approve 区块标题数字分格', s => /class="sec secn"/.test(s) && !/class="sec"[^>]*>[^<]*· \{\{/.test(s), ap, s => s.replace('class="sec secn"', 'class="sec"').replace('<text>需用计划</text>', '需用计划 · {{x}}')); }


// 甲h 通知-1 胶囊照定稿：待办 / 已办 / 未知
{ const j = rd('pages/notices/index.js'), w = rd('pages/notices/index.wxml');
  // 清红二1102 项4（审核授权 11-02）：已办态字面随问330 补3 定稿改「已处理」（pages/notices/index.js:26），新增「待响应」必在；仍钉不出「未知」
  t('甲h 胶囊 已处理（问330：待办进优先块，整词不出「未知」）', s => /x\.changed === true \? '已处理'/.test(s) && !/'未知'/.test(s.replace(/\/\/.*$/gm, '')), j, s => s.replace("x.changed === true ? '已处理'", "x.changed === true ? ''"));
  t('甲h 胶囊 待响应（已读且环节没变）', s => /\(x\.changed === false && x\.read \? '待响应' : ''\)/.test(s), j, s => s.replace("x.read ? '待响应' : ''", "x.read ? '' : ''"));
  t('甲h 优先块标题「N 条待办」', s => /<text class="prin">\{\{pri\.length\}\} 条待办<\/text>/.test(s), w, s => s.replace('条待办', '条待响应')); }

// 甲i
{ const p = rd('pages/plan/index.wxml'), m = rd('pages/mine/index.wxss');
  const order = s => s.indexOf('客户名称') < s.indexOf('<sales-pick') && s.indexOf('<sales-pick') < s.indexOf('详细地址');
  t('P128-d sales-pick 在「公司」只读行之后、详细地址之前', order, p, s => { const m1 = s.match(/ *<sales-pick[^>]*\/>\n/); return s.replace(m1[0], '').replace(/(<text class="pfixk lbl">详细地址[\s\S]*?<\/view>\n)/, '$1' + m1[0]); });
  // 问596：旧判据“.setcard 设置｜我的最近操作 并排两列、中间细竖线”→ 新判据“设置是业务工具面板末格（.tgi 两列细竖线），整页无 .setcard 底卡”。
  // 不算放宽：两列中间细竖线判据保留（改验 .tgi:nth-child(odd)）、“不得 flex-direction:column”保留（改挂 .tgi），另加“无 setcard 残留”“设置格是 .tgi 末格”两条；每条都带反证。
  t('P126-d 设置并进业务工具面板：两列中间细竖线、无 setcard 残留（问596）', s => /\.tgi:nth-child\(odd\)\{border-right:1rpxsolid/.test(s.replace(/\s+/g,'')) && !/setcard/.test(s) && !/\.tgi\{flex-direction:column/.test(s.replace(/\s+/g,'')), m, s => s.replace('.tgi:nth-child(odd){border-right', '.tgix{border-right').replace('.tgi{flex:none}', '.tgi{flex:none}\n.tgi{flex-direction:column}'));
  t('P126-d 设置是业务工具面板末格 .tgi，页面无 setcard 底卡（问596）', s => /<view class="tgi" bindtap="openSettings">[\s\S]*?<view class="tgi tge"><\/view>/.test(s) && !/setcard/.test(s), rd('pages/mine/index.wxml').replace(/<!--[\s\S]*?-->/g, ''), s => s.replace('<view class="tgi" bindtap="openSettings">', '<view class="card setcard" bindtap="openSettings">')); }

done('d2600');
