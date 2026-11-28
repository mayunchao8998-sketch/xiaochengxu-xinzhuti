// -*- coding: utf-8 -*-
// d4015 · 问343 库存页／额度页：间距 组56／块32／跟16、数格、数后无单位、¥ 不再前缀
//   钉：inventory／climit 的 wxml、wxss、js；10 处「数后单位／¥ 前缀」改为标签带单位的数格；
//       间距数值（跟＜块＜组，rpx 取 8 的倍数）；.lite 降级不丢；搜索框无麦克风；状态句、红点
//   反证：回写任一旧写法（¥、「数 吨」、「元/吨」后缀、旧间距）必须变红
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '../miniprogram');
const real = f => fs.readFileSync(path.join(MP, f), 'utf8');
let fails = 0, total = 0;
const ok = (bad, c, m) => { total++; if (!c) bad.push(m); };
const strip = s => s.replace(/<!--[\s\S]*?-->/g, '');   // 注释里的旧写法不算
function check(R) {
  const bad = [];
  const iw = strip(R('pages/inventory/index.wxml')), ij = R('pages/inventory/index.js'), is = R('pages/inventory/index.wxss');
  const cw = strip(R('pages/climit/index.wxml')), cj = R('pages/climit/index.js'), cs = R('pages/climit/index.wxss');
  // 一、¥ 前缀（5 处 inventory + climit 缺口、折合）
  ok(bad, !/¥/.test(iw), '库存页 wxml 仍有 ¥ 前缀');
  ok(bad, !/¥/.test(cw), '额度页 wxml 仍有 ¥ 前缀');
  ok(bad, /库存占用（元）/.test(iw), '缺「库存占用（元）」标签');
  ok(bad, /成本层测算金额（元）/.test(iw), '缺「成本层测算金额（元）」标签');
  ok(bad, /批次缺口（元）/.test(cw), '缺「批次缺口（元）」标签');
  ok(bad, /折合（万元）/.test(cw), '缺「折合（万元）」标签');
  ok(bad, /货值（元）/.test(iw), '缺库房头「货值（元）」');
  ok(bad, /amount: money2\(H\.amt\)/.test(ij) && /amount: money2\(tAmt\)/.test(ij), '库存页库房／合计金额未走两位千分位');
  ok(bad, /costRemain: b\.costPrice > 0 \? money2\(/.test(ij), '成本层测算金额未走两位千分位');
  ok(bad, /fbOver: r\.over > 0 \? money2\(/.test(cj), '批次缺口未走两位千分位');
  ok(bad, /previewText: wan3\(/.test(cj) && !/previewText: money\(/.test(cj), '折合未按万元三位');
  // 二、数后单位
  ok(bad, !/\{\{item\.weight\}\} 吨/.test(iw), '库房头仍是「数 吨」');
  ok(bad, !/class="ru">吨/.test(iw) && !/class="rr"/.test(iw), '规格行右侧「124.838 吨」未并入数格');
  ok(bad, /<text class="rgk">在库（吨）<\/text>/.test(iw), '规格行缺「在库（吨）」数格');
  ok(bad, !/\}\} 元\/吨/.test(iw) && !/class="salu"/.test(iw), '半屏仍有「数 元/吨」后缀');
  ok(bad, /售价（元\/吨）/.test(iw) && /出库毛利（元\/吨）/.test(iw) && /进货价（元\/吨/.test(iw), '半屏缺售价／出库毛利／进货价标签');
  ok(bad, /额度批次（万元）/.test(cw) && !/额度批次<text/.test(cw), '额度批次标题未带（万元）');
  ok(bad, !/class="brem bremr"/.test(cw) && /剩余（万元）/.test(cw), '批次卡右上大数未换成「剩余（万元）」格');
  ok(bad, /共（万元）/.test(cw) && /已用（万元）/.test(cw) && /hstats b3/.test(cw), '批次卡三格未等宽');
  ok(bad, /预付额度（元）/.test(cw) && !/class="fu"/.test(cw) && /金额（元）/.test(cw), '额度页输入行单位未进标签（预付额度、调整金额）');
  ok(bad, /使用率（%）/.test(cw), '缺「使用率（%）」');
  // 三、状态句：红线、超限
  ok(bad, /已超出预付额度/.test(cw) && /接近红线，暂停新增采购/.test(cw) && /hwdot/.test(cw), '额度页状态句缺');
  ok(bad, /已超出预付额度/.test(ij) && !/立即停采并处置库存/.test(ij), '库存页超限句未改短');
  ok(bad, /class="capdot"/.test(iw) && /\.capdot\{[^}]*border-radius:50%/.test(is), '库存页状态句缺红点');
  // 四、搜索框无麦克风
  const sb = (iw.match(/<view class="searchbar">[\s\S]*?<\/view>\s*<\/view>/) || [''])[0];
  ok(bad, sb && !/mic|麦克|语音|voice/i.test(sb), '搜索框里有麦克风入口');
  // 五、间距数值：取带该属性的最后一条（2026-10-31 并回原规则后重锚，判据不变）
  const last = (css, sel, prop) => { const re = new RegExp('(?:^|\\n)' + sel.replace(/[.]/g, '\\.') + '\\{([^}]*)\\}', 'g'); let m, v = null; while ((m = re.exec(css))) { if (!prop || new RegExp(prop + ':').test(m[1])) v = m[1]; } return v || ''; };
  const px = (decl, prop) => { const m = new RegExp(prop + ':\\s*([^;]+)').exec(decl); return m ? m[1].trim() : ''; };
  const heroMb = parseInt(px(last(is, '.hero', 'margin-bottom'), 'margin-bottom'), 10);
  const btnMb = parseInt(px(last(is, '.btnrow', 'margin-bottom'), 'margin-bottom'), 10);
  const findMb = parseInt(px(last(is, '.findrow', 'margin-bottom'), 'margin-bottom'), 10);
  const cgout = px(last(is, '.cgout', 'margin'), 'margin').split(/\s+/).map(v => parseInt(v, 10));
  ok(bad, heroMb === 32, '顶部块到下一块应为块 32，实得 ' + heroMb);
  ok(bad, findMb === 16, '搜索到按钮应为跟 16，实得 ' + findMb);
  ok(bad, btnMb === 32, '按钮到额度应为块 32，实得 ' + btnMb);
  ok(bad, cgout[0] === 16 && cgout[2] === 56, '额度数格上跟 16、下接库房组 56，实得 ' + cgout.join('/'));
  ok(bad, 16 < 32 && 32 < 56, '跟＜块＜组');
  const hg = last(is, '.hgrid');
  ok(bad, /grid-template-columns:\s*1fr 1fr/.test(hg) && /column-gap:\s*32rpx/.test(hg) && /row-gap:\s*24rpx/.test(hg), '顶部数格不是两列、列距 32、行距 24');
  ok(bad, parseInt(px(last(is, '.hcv'), 'margin-top'), 10) === 8, '库房头数格标签到数应为 8');
  const g3 = last(is, '.rgrid3');
  ok(bad, /repeat\(3,\s*1fr\)/.test(g3) && /row-gap:\s*24rpx/.test(g3) && /margin-top:\s*16rpx/.test(g3), '规格行数格不是三列、行距 24、名到格 16');
  ok(bad, /\.hstats\.b3\{[^}]*repeat\(3,1fr\)/.test(cs), '批次卡数格非三等分');
  // 附加块里 rpx 值全是 8 的倍数（border 与 1rpx 线除外）
  // 2026-11-15 问1081-44 重钉（审核法）：范围仍截到文件尾；注释不是样式，剔除后再验；
  //   后段新增的非 8 倍数只许按「选择器＋属性＋值」逐条豁免，且豁免条数断言钉死（多一条少一条都红）
  //   豁免依据：问968 裁定批次头状态小标圆角 20rpx（定稿）；问1044 按钮统一整条胶囊圆角 999rpx
  const tailI = is.slice(is.indexOf('问343 / 问344（2026-10-31）')), tailC = cs.slice(cs.indexOf('问343（2026-10-31）'));
  const noCmt = x => x.replace(/\/\*[\s\S]*?\*\//g, '');
  const EXEMPT = [
    ['inventory', '.btop .btag.btag', 'border-radius', '20rpx'],
    ['inventory', '.btnrow .expbtn,.stbtn', 'border-radius', '999rpx'],
    ['inventory', '.btnrow.gcap .lookuplite,.btnrow.gcap .expbtn', 'border-radius', '999rpx'],
    ['climit', '.save.save', 'border-radius', '999rpx'],
    ['climit', '.v11.v11 .save,.v11.v11 .save.sub,.v11.v11 .save:not(.sub):not(.cfo),.v11.v11 .save.cfo:not(.sub),.lite.v11.v11 .save', 'border-radius', '999rpx']
  ];
  let exUsed = 0;
  [['inventory', tailI], ['climit', tailC]].forEach(([n, t]) => {
    ok(bad, t.length > 40, n + ' 缺 问343 附加块');
    noCmt(t).replace(/([^{}]+)\{([^}]*)\}/g, (m0, sel, body) => {
      sel = sel.trim();
      body.split(';').forEach(d => {
        const kv = d.split(':'); const prop = (kv[0] || '').trim(), val = kv.slice(1).join(':').trim();
        (d.match(/-?\d+rpx/g) || []).forEach(v => {
          if (Math.abs(parseInt(v, 10)) % 8 === 0) return;
          const hit = EXEMPT.some(e => e[0] === n && sel.indexOf(e[1].slice(0, 40)) === 0 && e[2] === prop && e[3] === val);
          if (hit) exUsed++; else bad.push(n + ' 附加块出现非 8 倍数 ' + v + '（' + sel.slice(0, 40) + ' ' + prop + '）');
        });
      });
      return m0;
    });
  });
  ok(bad, exUsed === 5, '非 8 倍数豁免条数应恰为 5（问968／问1044 授权），实得 ' + exUsed);
  // 六、降级帧：新类只用实色变量，不依赖 backdrop。任何 backdrop-filter 声明都红，唯下列四条「选择器＋属性＋值」逐条点名豁免（值都是 none＝关掉模糊，不是依赖）
  //   依据：.v11.v11 .card 两条＝落地B3b 行276（不套卡：去卡面，含关掉 backdrop）；.xbtn.xg 两条＝问1044 按钮统一中性玻璃胶囊（钮自身去面，面由外层 .gcap 承担）
  const BD_EXEMPT = [
    ['climit', '.v11.v11 .card, .lite.v11.v11 .card', 'backdrop-filter', 'none'],
    ['climit', '.v11.v11 .card, .lite.v11.v11 .card', '-webkit-backdrop-filter', 'none'],
    ['climit', '.xbtn.xg', 'backdrop-filter', 'none'],
    ['climit', '.xbtn.xg', '-webkit-backdrop-filter', 'none']
  ];
  let bdUsed = 0;
  const bdLeft = BD_EXEMPT.map(e => e.join('|'));
  [['inventory', tailI], ['climit', tailC]].forEach(([n, t]) => {
    noCmt(t).replace(/([^{}]+)\{([^}]*)\}/g, (m0, sel, body) => {
      sel = sel.trim();
      body.split(';').forEach(d => {
        if (d.indexOf('backdrop-filter') < 0) return;
        const k = d.indexOf(':'), key = n + '|' + sel + '|' + d.slice(0, k).trim() + '|' + d.slice(k + 1).trim();
        const at = bdLeft.indexOf(key);
        if (at >= 0) { bdLeft.splice(at, 1); bdUsed++; } else bad.push(n + ' 附加块依赖 backdrop-filter：' + key.slice(0, 80));
      });
      return m0;
    });
  });
  ok(bad, bdUsed === BD_EXEMPT.length && bdLeft.length === 0, 'backdrop-filter 豁免条数应恰为 4（none 值，B3b 行276／问1044），实得 ' + bdUsed);
  // 七、冻结区：本任务不碰
  return bad;
}
const bad0 = check(real);
bad0.forEach(m => { fails++; console.log('❌ ' + m); });
console.log('库存页／额度页 问343 检查：' + (bad0.length ? '红 ' + bad0.length : '全绿'));
const mut = (file, fn) => { const g = f => { const s = real(f); if (f !== file) return s; const t = fn(s); if (t !== s) g.hit = true; return t; }; return g; };   // 命中闸：替换没真改动文件（锚点过期）则 g.hit 不置位，反证记红
const CP = [
  ['回写库存占用 ¥', mut('pages/inventory/index.wxml', s => s.replace('库存占用（元）', '库存占用').replace("'' : total.amount}}", "'' : '¥' + total.amount}}"))],
  ['回写库房头「数 吨」', mut('pages/inventory/index.wxml', s => s.replace('<text class="hc">', '<text class="hw">{{item.weight}} 吨</text><text class="hc">'))],
  ['回写规格行右侧吨', mut('pages/inventory/index.wxml', s => s.replace('<view class="rgrid rgrid3" wx:else>', '<view class="rr"><view class="rw">{{sp.bal}}<text class="ru">吨</text></view></view><view class="rgrid rgrid3" wx:else>'))],
  ['回写半屏元/吨后缀', mut('pages/inventory/index.wxml', s => s.replace('<text class="salk">售价（元/吨）</text>', '<text class="salk">售价</text>').replace('placeholder="售价"', 'placeholder="售价"></input><text class="salu">元/吨</text><input style="display:none"'))],
  ['回写批次缺口 ¥', mut('pages/climit/index.wxml', s => s.replace('批次缺口（元）', '缺口 ¥'))],
  ['回写额度批次万元后缀', mut('pages/climit/index.wxml', s => s.replace('额度批次（万元）', '额度批次<text class="hu m">万元</text>'))],
  ['回写批次卡右上大数', mut('pages/climit/index.wxml', s => s.replace('<view class="bhd">', '<view class="bhd"><text class="brem bremr">{{item.remainWan}}</text>'))],
  ['回写旧超限句', mut('pages/inventory/index.js', s => s.replace('已超出预付额度', '已超额度，立即停采并处置库存'))],
  ['回写旧间距', mut('pages/inventory/index.wxss', s => s.replace('.btnrow{ display:flex; margin-bottom:32rpx; }', '.btnrow{ display:flex; margin-bottom:20rpx; }'))],
  ['数格改回单行', mut('pages/inventory/index.wxss', s => s.replace('grid-template-columns:1fr 1fr; column-gap:32rpx', 'grid-template-columns:1fr; column-gap:32rpx'))],
  ['搜索框塞麦克风', mut('pages/inventory/index.wxml', s => s.replace('<view class="sicon"></view>', '<view class="sicon"></view><view class="mic"></view>'))],
];
CP.forEach(([n, R]) => { const b = check(R); total++; if (!R.hit) { fails++; console.log('❌ 反证「' + n + '」替换未命中（锚点过期或文件未读），反证无效，记红'); return; } if (!b.length) { fails++; console.log('❌ 反证「' + n + '」未变红'); } else console.log('  反证「' + n + '」红 ' + b.length + ' 条'); });
console.log(fails ? '❌ d4015 失败 ' + fails : '✅ d4015 全部通过');
process.exit(fails ? 1 : 0);
