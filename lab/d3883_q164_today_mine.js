// -*- coding: utf-8 -*-
// 问164 一、二＋问165：今天先办、我的数去卡片化＋智能体失败半屏（静态断言，只读源码）。
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..');
const AI = path.join(R, 'miniprogram', 'pages', 'aiask');
const wxss = fs.readFileSync(path.join(AI, 'index.wxss'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const wxml = fs.readFileSync(path.join(AI, 'index.wxml'), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
const idx = fs.readFileSync(path.join(AI, 'index.js'), 'utf8');
const cloud = fs.readFileSync(path.join(R, 'cloudfunctions', 'ai', 'index.js'), 'utf8');
const fail = fs.readFileSync(path.join(R, 'cloudfunctions', 'ai', 'failist.js'), 'utf8');
let bad = 0;
function ok(c, m) { if (!c) { bad++; console.log('✗ ' + m); } else console.log('✓ ' + m); }

// 取选择器末段正好是 cls（可带状态类）的所有规则声明，排除伪元素
function rules(cls) {
  const out = [], re = /([^{}@]+)\{([^{}]*)\}/g; let m;
  while ((m = re.exec(wxss))) {
    m[1].split(',').map(x => x.trim()).forEach(sel => {
      if (/::/.test(sel)) return;
      if (new RegExp('(^|[\\s>])' + cls.replace(/\./g, '\\.') + '((\\.[\\w-]+)*)$').test(sel)) out.push({ sel, body: m[2] });
    });
  }
  return out;
}
const body = cls => rules(cls).map(r => r.body).join(';');
const hasFill = b => /background(-image)?\s*:\s*(?!\s*(none|transparent)\s*(;|$))[^;]+/.test(b) || /box-shadow\s*:\s*(?!\s*none)[^;]+/.test(b) || /backdrop-filter\s*:\s*(?!\s*none)[^;]+/.test(b);
// 反证：探针本身要能判红
ok(hasFill('background:#fff') && hasFill('box-shadow:0 0 1px #000') && !hasFill('background:transparent;box-shadow:none'), '反证：无底探针能判红也能放行');

console.log('① 今天先办 · 招呼、入口');
ok(!hasFill(body('.gcard')), '.gcard 无背景、无阴影、无模糊');
ok(!/border-radius\s*:\s*(?!0)/.test(body('.gcard')), '.gcard 无圆角');
ok(!/999rpx/.test(body('.ent')), '.ent 没有 999rpx 圆角');
const wr = function (sel) { const m = wxss.match(new RegExp('\\.page\\.v8 \\.tdy ' + sel.replace(/[.+]/g, '\\$&') + '\\{([^}]*)\\}')); return m ? m[1] : ''; };
ok(/background:#FFFFFF/.test(wr('.ent')) && /border:0/.test(wr('.ent')) && /box-shadow:none/.test(wr('.ent')) && /animation:none/.test(wr('.ent')) && !/(teal|青瓷|--k)/.test(wr('.ent')), '问440 .ent 纯白、无描边、无阴影、无动画、不染青瓷');
ok((/solid var\(--line\)/.test(body('.ent + .ent').replace(/\s+/g, ' ')) || rules('.ent').some(r => /^\.ent \+ \.ent$/.test(r.sel) && /border-left\s*:\s*0\.5px/.test(r.body))) && !/1rpx/.test(body('.ent + .ent')), '两格之间 0.5px 竖线（问469 线 1rpx 改 0.5px）');
// 问551（用户：不要这个圆形图案）：推翻问440 第二轮的大光球——招呼标题左侧不再有 .gorb，标题与问候回到页边左对齐
const noOrb = (x, w) => !/gorb/.test(x) && !/gorb/.test(w) && /\.page\.v8 \.tdy \.gcard\{ display:block; padding:0; \}/.test(x);
ok(noOrb(wxss, wxml), '问551：招呼标题左侧没有大光球（wxml／wxss 无 gorb，.gcard 回块级）');
ok(!noOrb(wxss, wxml.replace('<view class="gcard">', '<view class="gcard"><view class="gorb"></view>')), '问551 反证：塞回 .gorb 照红');
ok(!noOrb(wxss.replace('.page.v8 .tdy .gcard{ display:block; padding:0; }', '.page.v8 .tdy .gcard{ display:flex; align-items:center; padding:0; }'), wxml), '问551 反证：.gcard 改回 flex 照红');
const tdyEnd = wxml.indexOf('<block wx:if="{{seg !== \'today\'}}"');   // 问439：「我的数」段与失败半屏已拆，今天先办视图止于问 AI 块之前
const tdy = wxml.slice(wxml.indexOf('class="tdy"'), tdyEnd);
const outsideMine = wxml;
// 11-01 问411 甲：思考中光球挪到底部思考行（.thkd，wx:if thinking），导航光球同时 visibility:hidden（norb gone）——同屏仍只见一颗；改钉为「两处、互斥」（更严：多钉思考行条件与导航让位）
const picoAt = (outsideMine.match(/class="pico\b/g) || []).length, thkPico = /<view class="thkd" wx:if="\{\{thinking\}\}">\s*<view class="tko"[^>]*><view class="pico th"><\/view>/.test(outsideMine);
ok((tdy.match(/\bpico\b/g) || []).length === 0 && picoAt === 1 && thkPico && !/norb/.test(wxml.replace(/<!--[\s\S]*?-->/g, '')) && !/norb/.test(wxss.replace(/\/\*[\s\S]*?\*\//g, '')), '今天先办视图无 .pico；全页只剩思考行一颗光球（问843 导航球已删，原「导航球＋思考行共 2 处互斥」收紧为 1 处）');

console.log('② 今天先办 · 待办行');
ok(!/rmhn|rmh\b/.test(wxml) && !/\.rmhn?\b/.test(wxss), '没有 .rmh／.rmhn（3 / 3 已删）');
ok(!/class="[^"]*\btbtn\b/.test(tdy), '今天先办里没有 .tbtn 深色钮／去办胶囊');
const rmg = tdy.slice(tdy.indexOf('class="rmg"'), tdy.indexOf('class="remnone"'));
ok(rmg.length > 100 && !/class="[^"]*\bxb\b/.test(rmg) && !/\.xb\b/.test(wxss), '提醒行里没有 .xb（逐行 × 已删）');
ok(/class="rmdel"[^>]*catchtap="deckDel"/.test(rmg) && /不看了/.test(rmg), '左滑露出「不看了」，点它走 deckDel');
ok(/class="q [^"]*"[^>]*bindtap="deckRow"/.test(rmg) && /bindtap="tcGo"/.test(tdy), '整行可点：提醒行 deckRow，待办行 tcGo');
ok(/deckGo\(e\)/.test(idx) && /deckUndo\(\)/.test(idx) && /class="dtst/.test(tdy), 'deckGo／deckUndo／撤销条逻辑仍在');
ok(!hasFill(body('.q')), '.q 无背景、无阴影、无模糊');
ok(!/border-radius\s*:\s*(?!0)/.test(body('.q')), '.q 无圆角');
ok(/border-bottom\s*:\s*0\.5px solid var\(--line\)/.test(body('.rmrow')) && !/1rpx/.test(body('.rmrow')), '提醒行只留 0.5px 下线（问469 线 1rpx 改 0.5px）');
ok(/background\s*:\s*var\(--out\)/.test(body('.rmdel')) && /width\s*:\s*88rpx/.test(body('.rmdel')), '.rmdel 宽 88rpx、底色 var(--out)');
ok(/min-height\s*:\s*112rpx/.test(body('.q')), '提醒行行高 ≥112rpx');
ok(!/class="[^"]*\bxb\b/.test(tdy) && !/可左滑|左滑可删|左滑删除/.test(tdy), '没有「左滑可删」之类说明灰字');
ok(/32rpx 0 0/.test(body('.sech')), '.sech 间距 32rpx（上方空白已并掉）');
ok(!/\.page\.v8\.seg-today \.sech\{[^}]*128rpx/.test(wxss.replace(/\s+/g, '')), '今天先办 .sech 不再留 128rpx 空白');
ok(/background:#FFFFFF/.test(wr('.tcard')) && /border:0/.test(wr('.tcard')) && /box-shadow:none/.test(wr('.tcard')) && /animation:none/.test(wr('.tcard')), '问440 .tcard 纯白、无描边、无阴影、无动画');
ok(!hasFill(body('.x88r')), '多选行 .x88r 无背景');
ok(/\.page\.v8 \.tdy \.tst/.test(wxss) && /background\s*:\s*transparent/.test(rules('.tdy .tst').map(r => r.body).join(';') || wxss.match(/\.page\.v8 \.tdy \.tst[^{]*\{[^}]*\}/)[0]), '步骤条（今天先办内）无背景');

console.log('③ 问439 我的数已取消（前端整段拆掉；云端 qMine／qFailList 作后台留用）');
ok(!/seg === 'mine'|class="mnv"|class="scg"|flShow|flOpen|mcTap|eyeTap|sayTap/.test(wxml) && !/flOpen|flClose|flRetry|mcTap|eyeTap|sayTap|_mvSync|aimine/.test(idx), '页面不再有我的数视图、失败半屏及其事件（更严：断言不存在）');
ok(!/mine/.test((require(path.join(AI, 'aitoday.js')).SEGS_ALL || []).join()) && (SEG_TXT => !/我的数/.test(SEG_TXT))((idx.match(/const SEG_T = [^\n]*/) || [''])[0]), '顶栏只剩「今天先办｜问 AI」两段');

console.log('④ 问165 失败明细（后台留用，前端无入口）');
ok(/canRetry\s*:\s*false/.test(fail) && /ai_trade_outbox/.test(fail) && !/\.(update|set|remove|add)\(/.test(fail), '云端只读：failist.js 无写调用；无重试接口，canRetry 恒 false');
const roles = (cloud.match(/qFailList\s*:\s*\[([^\]]*)\]/) || [])[1] || '';
ok(/'admin'/.test(roles) && /'boss'/.test(roles), '云端 qFailList 角色闸含 admin 与 boss（领导可见）');
const mineRoles = (cloud.match(/qMine\s*:\s*\[([^\]]*)\]/) || [])[1] || '';
ok(['boss', 'admin'].every(r => mineRoles.indexOf("'" + r + "'") >= 0), '闸不窄于能看这些数的领导／运维');
ok(/'qFailList'/.test((cloud.match(/NO_QUOTA\s*=\s*new Set\(\[[^\]]*\]/) || cloud.match(/NO_QUOTA[^;]*;/) || [''])[0]), 'qFailList 不占 AI 额度');

console.log(bad ? '红 ' + bad : '全绿');
process.exit(bad ? 1 : 0);
