// -*- coding: utf-8 -*-
// d3241 · 问088 L017／L034／L041／L042／L043／L143／L164／L166 页面侧：fm 整形、数格三档标记、样式与降级帧静态断言。
const L = require('./lib_d313x');
L.mutate({
  noshape3: ['miniprogram/pages/aiask/ansfm.js', 'if (sc.length === 3) o.scope = sc;', 'if (sc.length) o.scope = sc;'],
  noap: ['miniprogram/pages/aiask/ansfm.js', "ap: t.c === 'am' && !/^约/.test(String(v))", 'ap: false'],
  nodash: ['miniprogram/pages/aiask/ansfm.js', "const v = t.c === 'gy' ? '—' : g.v;", 'const v = g.v;'],
  nogourl: ['miniprogram/pages/aiask/ansfm.js', "/^\\/pages\\/[a-z0-9\\/]+$/.test(String(fm.go.url || ''))", 'true'],
  nolite: ['miniprogram/pages/aiask/index.wxss', '.page.v8.lite .fgr{', '.page.v8.x .fgr{'],
  bigcelad: ['miniprogram/pages/aiask/index.wxss', '.ftk.ok{ color:var(--kink); }', '.ftk.ok{ color:var(--kink); background:rgba(62,148,132,.80); }'],
  oddgap: ['miniprogram/pages/aiask/index.wxss', '.fgc{ flex:1; min-width:0; box-sizing:border-box; padding:16rpx 24rpx; }', '.fgc{ flex:1; min-width:0; box-sizing:border-box; padding:18rpx 24rpx; }'],
  nosheet: ['miniprogram/pages/aiask/index.wxml', 'title="{{xg.title}}"', 'title="确认"'],
  hint: ['miniprogram/pages/aiask/index.wxml', 'item.fm.sec.lim}}">{{item.fm.sec.lim}}</view>', 'item.fm.sec.lim}}">{{item.fm.sec.lim}}（请按此格式填写）</view>']   // 问408/409 后「结论」小标题已并进结论句，改借「局限」行造反证；仍须被 12 项逮住
});
const FM = require('../miniprogram/pages/aiask/ansfm.js');
const wxss = L.src('miniprogram/pages/aiask/index.wxss'), wxml = L.src('miniprogram/pages/aiask/index.wxml');
const blk0 = wxss.slice(wxss.indexOf('问088 L017／L034')), blkEnd = blk0.indexOf('\n/* 20'), blk = blkEnd > 0 ? blk0.slice(0, blkEnd) : blk0;   // 只看本块，不把后面别的块的不透明度算进来

L.ok(FM.shape({ scope: [{ k: '期间', v: '本月' }, { k: '成本口径', v: 'FIFO' }, { k: '在途', v: '不含' }] }).scope.length === 3 && FM.shape({ scope: [{ k: '期间', v: '本月' }] }) === null, '1 L034 口径三格：不足三格整块丢弃');
const g = FM.tagGrid([{ k: 'a', v: '1.000' }, { k: 'b', v: '2.000' }, { k: 'c', v: '9.999' }], { tags: { a: 'ok', b: 'est', c: 'none' } });
L.ok(g[0].tc === 'ok' && g[0].tg === '已查到' && g[1].tc === 'am' && g[1].ap === true && g[2].tc === 'gy' && g[2].v === '—', '2 L041 三档：已查到青瓷、估算加「约」、没查到写「—」 ' + JSON.stringify(g));
L.ok(FM.tagGrid([{ k: 'a', v: '1' }], null)[0].v === '1', '3 L041 没有标记不动数');
L.ok(FM.shape({ go: { t: '去库存页', url: '/pages/stock/index' } }).go.url === '/pages/stock/index' && FM.shape({ go: { t: 'x', url: 'https://evil.cn/a' } }) === null, '4 L164 去库存页只认站内页面路径');
L.ok(FM.shape({ wk2: { parts: [{ n: '价格研判', state: 'ok' }, { n: '回款研判', state: 'miss' }], cells: [{ k: '已完成（段）', v: '3' }], chip: { t: '补做回款研判', q: '补做回款研判' } } }).wk2.parts[1].miss === true, '5 L166 未完成段标记');
L.ok(/lite/.test(blk) && /\.page\.v8\.lite \.fgr/.test(blk) && /\.page\.v8\.lite \.ftk\.am/.test(blk), '6 降级帧 .lite 已落（口径格、三档标记）');
const alphas = (blk.match(/rgba\(62,148,132,\.?\d+\)/g) || []).map(s => parseFloat(s.match(/,(\.?\d+)\)/)[1]));
L.ok(alphas.every(a => a <= 0.45) && !/rgba\(62,148,132,\.[5-9]/.test(blk), '7 青瓷不透明度 ≤.45 ' + alphas.join());
const sp = [];
blk.replace(/(margin|padding|min-height|height|min-width)\s*:\s*([^;}]+)/g, (m0, k, v) => { if (k === 'height' && /line-height/.test(m0)) return; (v.match(/-?\d+rpx/g) || []).forEach(x => sp.push(x)); });
const bad = sp.filter(x => parseInt(x, 10) % 8 !== 0 && Math.abs(parseInt(x, 10)) > 0);
L.ok(sp.length > 0 && bad.length === 0, '8 间距 rpx 取 8 的倍数 ' + (bad.join() || '全合'));
L.ok(/\.cand2\s*\{[^}]*min-height:\s*(88|9\d|1\d\d)rpx/.test(wxss) && /\.xgr\{[^}]*min-height:\s*88rpx/.test(blk), '9 热区 ≥88rpx（胶囊、确认半屏行）');
L.ok(!/class="fchips/.test(wxml) && /class="rtm-r rtc"[^>]*catchtap="tapCand"/.test(wxml) && /bindtap="openLink"/.test(wxml), '10 问401/408：候选不常驻，收进「重新回答」菜单，复用 tapCand／openLink（去哪页走操作行）');
L.ok(/title="\{\{xg\.title\}\}"/.test(wxml) && /bindtap="xgNo"/.test(wxml) && /bindtap="xgOk"/.test(wxml), '11 L164 确认半屏：取消＋确认');
L.ok(!/请按|请填写|填写说明|提示：/.test(wxml), '12 不写说明性灰字');
L.done(__filename, { noshape3: 1, noap: 1, nodash: 1, nogourl: 1, nolite: 1, bigcelad: 1, oddgap: 1, nosheet: 1, hint: 1 });
