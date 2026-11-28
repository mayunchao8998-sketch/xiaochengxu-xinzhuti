// 问426 乙（用户已定）：看板「预付额度」两块合成一块。环形总览（可用／已用／已预付）为主，各批余额收成一行（分段条＋可用 / 共），点这一行下钻额度页。
// 判据读真 wxml／wxss；每条都配变异反证（缺下钻、缺某个数、条件放宽、结构退回两块、降级丢失都必须红）。
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..', 'miniprogram', 'pages', 'stock');
const WX = fs.readFileSync(path.join(R, 'index.wxml'), 'utf8'), SS = fs.readFileSync(path.join(R, 'index.wxss'), 'utf8');
const bad = [];
let nOk = 0;
function check(wx, ss) {
  const f = [], t = (c, m) => { if (!c) f.push(m); };
  // 一、只剩一块
  t(!/class="fbcard"/.test(wx), '旧独立块 fbcard 已并入（不再有第二块预付额度）');
  t(!/fbrow|fbfoot|fbhd|fbsum|class="fbt"/.test(wx), '旧各批多行结构不再有');
  t(!/\.fbcard|\.fbrow|\.fbfoot|\.fbhd|\.fbsum|\.fbbar|\.fbline|\.fbno|\.fbdt/.test(ss), 'wxss 里旧类名已同步删净');
  t((wx.match(/<text class="sec-title">预付额度<\/text>/g) || []).length === 1, '看板上「预付额度」标题只出现一次');
  // 二、环形总览：条件不放宽、数不丢
  const i0 = wx.indexOf('class="card fund"'), i1 = wx.indexOf('class="glabel"', i0);
  t(i0 > 0 && i1 > i0, '取到预付额度卡范围');
  const blk = i0 > 0 && i1 > i0 ? wx.slice(i0, i1) : '';
  t(/class="card fund" wx:if="\{\{fund && !isSalesV && !noMoney\}\}"/.test(wx), '环形总览条件原样：fund && !isSalesV && !noMoney');
  for (const k of ['avail', 'used', 'limit', 'stock', 'sale', 'direct']) t(new RegExp('data-k="' + k + '" catchtap="openFs"').test(blk), '环形总览 openFs 点击保留：' + k);
  for (const e of ['{{fund.avail}}', '{{fund.used}}', '{{fund.limit}}', "{{fund.unavailable ? '暂不可用' : ringPct + '%'}}", '{{fund.stock}}', '{{fund.sale}}', '{{fund.directAll}}', 'wx:if="{{!fund.unavailable}}">万元'])
    t(blk.indexOf(e) >= 0, '环形总览数保留：' + e);
  // 三、各批一行：在卡内、条件不放宽、下钻、数不丢
  const j0 = blk.indexOf('class="fbtog"');
  t(j0 > 0, '各批余额一行在预付额度卡内');
  const j1 = blk.indexOf('class="fnote gray"', j0);
  const row = j0 > 0 ? blk.slice(j0, j1 > j0 ? j1 : undefined) : '';
  const head = row.slice(0, row.indexOf('>') + 1);
  t(/wx:if="\{\{fbReady && fundSee && !noMoney\}\}"/.test(head), '各批一行条件不放宽：fbReady && fundSee && !noMoney（额度只给两类领导和运维）');
  t(/bindtap="goClimit"/.test(head), '点这一行下钻额度页 goClimit');
  t(row.indexOf('第 {{fbCur.no}} 批剩 {{fbCur.remain}}') > 0, '各批一行照定稿乙帧原文写「第 N 批剩 X」');
  t(/wx:elif="\{\{fbCur\}\}"/.test(row) && /wx:else>各批已用完/.test(row), '没有在用批时写「各批已用完」，不留空');
  t(!/可用 \{\{fbRemain\}\}|共 \{\{fbTotal\}\}/.test(row), '一行里不再是 可用 / 共 旧写法');
  t(/wx:if="\{\{fbDown\}\}"[^>]*>暂不可用/.test(row), '暂不可用态保留（fbDown）');
  t(/wx:if="\{\{fbOver\}\}"[^>]*>各批次余额不足，缺口 \{\{fbOver\}\}/.test(row), '缺口 fbOver 保留');
  t(/wx:for="\{\{fbList\}\}" wx:key="id"/.test(row) && row.indexOf('item.done') > 0 && row.indexOf('item.pct') > 0 && row.indexOf('item.amount') > 0, '分段条按各批 fbList 画（打款额占比、已用完、已用占比）');
  t(row.indexOf('wx:if="{{!fbDown}}"') > 0, '暂不可用时不画分段条');
  // 四、wxss：一行的样式、降级、热区
  t(/\.fbtog\{[^}]*min-height:(\d+)rpx/.test(ss) && +/\.fbtog\{[^}]*min-height:(\d+)rpx/.exec(ss)[1] >= 88, '一行热区 ≥ 88rpx');
  t(/\.sjhero\.lite~\.fund \.fbfill[^{]*\{animation:none/.test(ss) && /\.sjhero\.lite~\.fund \.fbfill\{transition:none/.test(ss), '.lite 降级：充填动画、过渡都停');
  t(/\.fund \.fbfill\{animation:k5f/.test(ss), '分段条保留充填动画 K5');
  // 问426 乙补（审核 11-02 改判据）：原「不画横线分组」出自问183 对话页，不适用看板；改为只许定稿那两处有线
  // （环下 .frow 上线＝定稿第 64 行、「各批余额」.fbtog 上线＝定稿第 76 行；环旁三行 .rd 底线是定稿第 62 行 .z_rows 原有），资金块主体其余一律不许有线。
  t(/\n\.frow\{[^}]*border-top:1rpx solid/.test(ss), '环下分隔线在（.frow 上线，定稿第 64 行）');
  t(/\n\.fbtog\{[^}]*border-top:1rpx solid/.test(ss), '「各批余额」上面那条线在（.fbtog 上线，定稿第 76 行）');
  // 问426 乙补：下排三格数字照定稿 .z_g3 .z_n（:64 覆盖 :58）36rpx、字重 600；凡带 .fbare 的规则若写字号只许 36rpx，不许别处再盖回去。
  t(/\n\.fbare\{ font-size:36rpx;[^}]*font-weight:600;/.test(ss), '下排数字 .fbare 36rpx、字重 600（定稿第 64 行）');
  t((ss.match(/[^{}]*\.fbare[^{}]*\{[^}]*\}/g) || []).every(r => !/font-size:/.test(r) || /font-size:36rpx/.test(r)) && (ss.match(/[^{}]*\.fbare[^{}]*\{[^}]*font-size/g) || []).length === 1, '.fbare 字号只此一处、不被别的规则改大改小');
  t(!/\n\.fbtog\{[^}]*border-bottom:\s*\d*\.?\d*[1-9]/.test(ss) && !/\n\.frow\{[^}]*border-bottom:\s*\d*\.?\d*[1-9]/.test(ss), '两处只画上线、不加底线');
  {
    const m0 = blk.indexOf('class="fnote');
    const body = m0 > 0 ? blk.slice(0, m0) : blk;
    const cls = new Set();
    (body.match(/class="[^"]*"/g) || []).forEach(c => c.slice(7, -1).replace(/\{\{[^}]*\}\}/g, ' ').split(/\s+/).filter(Boolean).forEach(x => cls.add(x)));
    const ALLOW = { rd: /^bottom$/, frow: /^top$/, fbtog: /^top$/ };
    const re = /([^{}]+)\{([^}]*)\}/g; let m; const extra = [];
    const css = ss.replace(/\/\*[\s\S]*?\*\//g, '');
    while ((m = re.exec(css))) {
      const sel = m[1].trim(), decl = m[2];
      const lines = (decl.match(/border(-top|-bottom|-left|-right)?\s*:\s*[^;]+/g) || []).filter(d => !/:\s*(none|0)\s*(!important)?\s*$/.test(d));
      if (!lines.length) continue;
      for (const one of sel.split(',')) {
        const last = one.trim().split(/[\s>+~]+/).pop();
        for (const c of cls) {
          if (c === 'card' || c === 'fund' || c === 'gray') continue;
          if (!new RegExp('\\.' + c.replace(/-/g, '\\-') + '(?![\\w-])').test(last)) continue;
          for (const d of lines) {
            const side = (/border-(top|bottom|left|right)/.exec(d) || [, 'all'])[1];
            if (!(ALLOW[c] && ALLOW[c].test(side))) extra.push(one.trim() + ' ' + d);
          }
        }
      }
    }
    t(!extra.length, '资金块主体只许定稿那两处（＋环旁三行底线）有线，其余不许：' + extra.slice(0, 3).join('；'));
  }
  // 五、问426 乙帧细节（二轮修1102 项4）：去色点、下排三格左对齐且标签不带 ›、「各批余额」青瓷字
  t(!/class="rdot/.test(blk) && !/\.rdot\b/.test(ss), '环旁三行不再有色点 rdot');
  const fr0 = blk.indexOf('class="frow"'), fr1 = blk.indexOf('class="fbtog"', fr0);
  const frow = fr0 > 0 && fr1 > fr0 ? blk.slice(fr0, fr1) : '';
  t((frow.match(/class="fck">(存货占用|累计销售|直发金额)<\/view>/g) || []).length === 3 && frow.indexOf('›') < 0, '下排三格标签不带「›」');
  t(/\n\.fc\{[^}]*text-align:left/.test(ss) && !/\n\.fc\{[^}]*text-align:(center|right)/.test(ss), '下排三格左对齐');
  t(/\.fbtk\{[^}]*color:var\(--kink\)/.test(ss), '「各批余额」用青瓷字 --kink');
  return f;
}
const JS = fs.readFileSync(path.join(R, 'index.js'), 'utf8');
function checkJs(js) {
  const f = [], t = (c, m) => { if (!c) f.push(m); };
  // 2026-11-05 问583：问549（adaeb4d29，台账 1059 行用户「入库、直发显示 0.0，违反吨 3 位」；CLAUDE.md「吨、万元 3 位」）初值 0.0 改 0.000，原锚 '0.0' 是前缀匹配会被新值误放、也和口径不符；改钉恰好 '0.000'＋fbTotal 同 3 位，fbCur 判据不变
  t(/fbList: \[\], fbCur: null, fbRemain: '0\.000', fbTotal: '0\.000',/.test(js), 'fbCur 初值 null');
  t(/fbDown: true, fbList: \[\], fbCur: null/.test(js), '暂不可用时 fbCur 清空');
  t(/fbReady: false, fbCur: null/.test(js), '没有批次时 fbCur 清空');
  t(/list\.filter\(function \(x\) \{ return !x\.done; \}\)\[0\]/.test(js), 'fbCur 取最早一个没用完的批');
  t(/fbCur: cur \? \{ no: cur\.no, remain: cur\.remain \} : null/.test(js), 'fbCur 只带批号与剩余');
  return f;
}
const realJs = checkJs(JS);
realJs.forEach(m => bad.push('真 js：' + m));
console.log(realJs.length ? '❌ 真 js 不过：' + realJs.join('；') : '✓ 真 js：fbCur 逻辑在位');
for (const [n, js] of [['js 丢 fbCur 初值', JS.replace("fbList: [], fbCur: null, fbRemain: '0.000'", "fbList: [], fbRemain: '0.000'")], ['js 初值退回 1 位小数（问549）', JS.replace("fbRemain: '0.000', fbTotal: '0.000'", "fbRemain: '0.0', fbTotal: '0.0'")], ['js 不过滤未用完批', JS.replace('return !x.done;', 'return true;')], ['js 暂不可用不清 fbCur', JS.replace("fbDown: true, fbList: [], fbCur: null", "fbDown: true, fbList: []")]]) {
  const r2 = checkJs(js), red = r2.length > 0; if (!red) bad.push('变异未红：' + n);
  console.log((red ? '✓ 反证红：' : '❌ 反证未红：') + n);
}
const real = check(WX, SS);
if (real.length) { real.forEach(m => bad.push('真文件：' + m)); } else nOk++;
console.log(real.length ? '❌ 真文件 ' + real.length + ' 项不过：\n  ' + real.join('\n  ') : '✓ 真文件全部满足（结构合一、条件不放宽、数不丢、下钻在、降级在）');
const muts = [
  ['缺下钻（去 goClimit）', () => [WX.replace('<view class="fbtog" wx:if="{{fbReady && fundSee && !noMoney}}" bindtap="goClimit">', '<view class="fbtog" wx:if="{{fbReady && fundSee && !noMoney}}">'), SS]],
  ['缺「剩」数', () => [WX.replace('第 {{fbCur.no}} 批剩 {{fbCur.remain}}', '第 {{fbCur.no}} 批剩'), SS]],
  ['缺批号', () => [WX.replace('第 {{fbCur.no}} 批剩', '第 批剩'), SS]],
  ['改回「可用 / 共」旧写法', () => [WX.replace('第 {{fbCur.no}} 批剩 {{fbCur.remain}}', '可用 {{fbRemain}} / 共 {{fbTotal}}'), SS]],
  ['无在用批时留空', () => [WX.replace('<text class="fbtv" wx:else>各批已用完', '<text class="fbtv" wx:else>'), SS]],
  ['缺缺口 fbOver', () => [WX.replace('各批次余额不足，缺口 {{fbOver}}', '各批次余额不足'), SS]],
  ['缺暂不可用态', () => [WX.replace('<text class="fbtv" wx:if="{{fbDown}}">暂不可用', '<text class="fbtv" wx:if="{{fbDown}}">'), SS]],
  ['一行条件放宽：去 fundSee', () => [WX.replace('wx:if="{{fbReady && fundSee && !noMoney}}" bindtap="goClimit"', 'wx:if="{{fbReady && !noMoney}}" bindtap="goClimit"'), SS]],
  ['一行条件放宽：去 !noMoney', () => [WX.replace('wx:if="{{fbReady && fundSee && !noMoney}}" bindtap="goClimit"', 'wx:if="{{fbReady && fundSee}}" bindtap="goClimit"'), SS]],
  ['环形条件放宽：去 !isSalesV', () => [WX.replace('wx:if="{{fund && !isSalesV && !noMoney}}">\n    <view class="fhead">', 'wx:if="{{fund && !noMoney}}">\n    <view class="fhead">'), SS]],
  ['环形条件放宽：去 !noMoney', () => [WX.replace('class="card fund" wx:if="{{fund && !isSalesV && !noMoney}}"', 'class="card fund" wx:if="{{fund && !isSalesV}}"'), SS]],
  ['环形丢「已预付」', () => [WX.replace('{{fund.limit}}', ''), SS]],
  ['环形丢「可用」点击', () => [WX.replace('data-k="avail" catchtap="openFs"', 'data-k="avail"'), SS]],
  ['退回两块：又冒出 fbcard', () => [WX.replace('<view class="card fund"', '<view class="fbcard"></view>\n  <view class="card fund"'), SS]],
  ['标题重复两处', () => [WX.replace('<view class="fbtog"', '<text class="sec-title">预付额度</text><view class="fbtog"'), SS]],
  ['各批一行跑到卡外', () => { const m = WX.indexOf('<view class="fbtog"'), e = WX.indexOf('<view class="fnote gray"', m); const seg = WX.slice(m, e); return [WX.replace(seg, '').replace('<view class="card fund"', seg + '<view class="card fund"'), SS]; }],
  ['分段条不画', () => [WX.replace('wx:for="{{fbList}}" wx:key="id" style="flex:{{item.amount}}"', ''), SS]],
  ['wxss 旧类名回潮', () => [WX, SS + '\n.fbrow{padding:16rpx 0}']],
  ['丢 .lite 降级', () => [WX, SS.split('.sjhero.lite~.fund .fbfill{transition:none}').join('')]],
  ['热区不够', () => [WX, SS.replace('padding:16rpx 0;min-height:88rpx', 'padding:16rpx 0;min-height:80rpx')]],
  ['多画一条线：各批余额行加底线', () => [WX, SS.replace('.fbtog{', '.fbtog{border-bottom:1rpx solid #eee;')]],
  ['多画一条线：下排格加竖线', () => [WX, SS + '\n.fc + .fc{border-left:1rpx solid var(--line);}']],
  ['多画一条线：环旁标签加底线', () => [WX, SS + '\n.rdetail .rdk{border-bottom:1rpx solid #eee;}']],
  ['多画一条线：分段条加框', () => [WX, SS + '\n.fbstk{border:1rpx solid #eee;}']],
  ['环下分隔线丢了', () => [WX, SS.replace('padding-top:24rpx;border-top:1rpx solid var(--line);}   /* 问426 乙补：环下', 'padding-top:24rpx;}   /* 问426 乙补：环下')]],
  ['各批余额上线丢了', () => [WX, SS.replace('box-sizing:border-box;border-top:1rpx solid var(--line);}   /* 问426 乙补：「各批余额」', 'box-sizing:border-box;}   /* 问426 乙补：「各批余额」')]],
  ['下排数字改回 40rpx', () => [WX, SS.replace('.fbare{ font-size:36rpx;', '.fbare{ font-size:40rpx;')]],
  ['下排数字字重改 500', () => [WX, SS.replace(/(\n\.fbare\{ font-size:36rpx;[^}]*)font-weight:600;/, '$1font-weight:500;')]],
  ['别处再盖下排字号', () => [WX, SS + '\n.fc .fbare{font-size:40rpx;}']],
  ['色点回潮', () => [WX.replace('<text class="rdk">可用', '<view class="rdot avail"></view><text class="rdk">可用'), SS]],
  ['下排标签又带 ›', () => [WX.replace('<view class="fck">累计销售</view>', '<view class="fck">累计销售<text class="fsa">›</text></view>'), SS]],
  ['下排改回居中', () => [WX, SS.replace('.fc{flex:1;min-width:0;text-align:left;}', '.fc{flex:1;min-width:0;text-align:center;}')]],
  ['各批余额改回墨色', () => [WX, SS.replace('.fbtk{font-size:28rpx;font-weight:600;color:var(--kink);}', '.fbtk{font-size:28rpx;font-weight:600;color:var(--numink);}')]],
];
for (const [n, mk] of muts) {
  const [w, s] = mk();
  const changed = w !== WX || s !== SS;
  const r = changed ? check(w, s) : [];
  const red = changed && r.length > 0;
  if (!red) bad.push('变异未红：' + n + (changed ? '' : '（替换没生效）'));
  console.log((red ? '✓ 反证红：' : '❌ 反证未红：') + n + (red ? '（' + r[0] + '）' : ''));
}
console.log(bad.length ? '❌ d5500 失败 ' + bad.length + '：\n  ' + bad.join('\n  ') : '✓ d5500 通过（真文件满足 + ' + muts.length + ' 条变异全红）');
process.exit(bad.length ? 1 : 0);
