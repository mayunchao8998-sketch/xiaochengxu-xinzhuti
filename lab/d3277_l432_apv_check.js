// d3277 · 问088 L432 审批清单核对：逐条给 符合 / 不符 / 无法判断，写明依据第几条；点一条出半屏看规则原文和本单数据
// 反证：撤掉先款后货判断、保本价判断、直发跳过第 2 条、页面挂接、半屏，对应断言变红。
const L = require('./lib_d313x');
L.mutate({
  credit: ['miniprogram/pages/detail/apvcheck.js', "add(1, rv.credit === true ? 'bad' : 'ok'", "add(1, 'ok'"],
  low: ['miniprogram/pages/detail/apvcheck.js', "add(3, g.low ? 'bad' :", "add(3, false ? 'bad' :"],
  direct: ['miniprogram/pages/detail/apvcheck.js', "if (p.mode !== 'direct') add(2", "add(2"],
  hook: ['miniprogram/pages/detail/index.js', '        apv: APV.build(p),', '        apv: null,'],
  sheet: ['miniprogram/pages/detail/index.js', 'if (it) this.setData({ apvOpen: true, apvCur: it });', ''],
  over: ['miniprogram/pages/detail/apvcheck.js', 'Math.round(sum * 1000) > Math.round(plan * 1000)', 'false'],
  be: ['miniprogram/pages/detail/apvcheck.js', "{ k: '售价（元/吨）', v: yuan(sale), c: g.low ? 've' : '' }]", "{ k: '售价（元/吨）', v: yuan(sale), c: g.low ? 've' : '' }, { k: '保本价（元/吨）', v: yuan(sale) }]"],
  rule: ['miniprogram/pages/detail/apvcheck.js', "src: '成交价低于保本价的单，须领导确认'", "src: '成交价低于成本的单，须领导确认'"]
});
const A = require('../miniprogram/pages/detail/apvcheck.js');
// 预览那张单：直发、先款后货、售价 4,000.00 低于保本价 4,010.00、40 吨没超计划、合同未上传
const base = { mode: 'direct', totalWeight: 40, trucks: [{ rows: [{ spec: '三级螺纹 25', weight: 40 }] }],
  review: { credit: false, payText: '先款后货', g01: { ok: true, beOk: true, beText: '4,010.00', low: true, specs: [{ spec: '三级螺纹 25', saleText: '4,000.00', low: true }] } } };
const r = A.build(base);
L.ok(r && r.n === 4 && r.items.map(x => x.n).join() === '1,3,4,5', '1 直发：第 2 条（库存够出）不适用不列，列 1、3、4、5 共 4 条');
L.ok(r.ok === 2 && r.bad === 1 && r.na === 1, '2 数格 符合 2、不符 1、无法判断 1（' + [r.ok, r.bad, r.na].join('/') + '）');
const it = n => r.items.filter(x => x.n === n)[0];
L.ok(it(1).st === '符合' && it(1).t === '先款后货', '3 第 1 条 先款后货：符合');
L.ok(it(3).st === '不符' && it(3).c === 'er' && it(3).t === '不低于保本价' && it(3).src === '成交价低于保本价的单，须领导确认', '4 第 3 条 不低于保本价：不符（红），规则原文照图');
L.ok(it(3).data.map(x => x.k + '=' + x.v).join('|') === '售价（元/吨）=4,000.00' && it(3).data.length === 1 && !JSON.stringify(it(3).data).match(/保本价|差|均价|4,010/), '5 半屏数格只剩售价（元 2 位千分位），问770 无保本价、无差：' + it(3).data.map(x => x.v).join(' '));
L.ok(it(4).st === '符合' && it(4).data[0].v === '40.000', '6 第 4 条 数量不超计划：符合，吨 3 位');
L.ok(it(5).st === '无法判断' && it(5).c === 'wn' && it(5).sub === '合同未上传', '7 第 5 条 合同条款一致：无法判断（琥珀），附「合同未上传」');
// 反向样本
const bad = A.build(Object.assign({}, base, { mode: 'stock', short: '三级螺纹 25 差 12.000 吨', totalWeight: 30,
  review: { credit: true, payText: '先货后款', g01: { ok: true, beOk: true, beText: '4,010.00', low: false, specs: [{ saleText: '4,100.00' }] } } }));
const bt = n => bad.items.filter(x => x.n === n)[0];
L.ok(bad.n === 5 && bt(1).st === '不符' && bt(2).st === '不符' && bt(3).st === '符合' && bt(4).st === '不符', '8 先货后款→第 1 条不符；走库存且 short→第 2 条不符；售价高于保本→符合；40 吨超计划 30 吨→第 4 条不符');
const na = A.build({ totalWeight: 0, review: { g01: { ok: false } } });
L.ok(na.items.filter(x => x.n === 3)[0].st === '无法判断' && na.items.filter(x => x.n === 4)[0].st === '无法判断', '9 保本价算不出、计划没吨数：无法判断，不硬判');
L.ok(A.build({ totalWeight: 40 }) === null && A.build(null) === null, '10 没有 review（不是能批的人）整块不出');
L.ok(A.RULES.length === 5 && A.RULES.every((x, i) => x.n === i + 1), '11 清单五条在数据里、按条号');
// 页面挂接（静态）
const wx = L.src('miniprogram/pages/detail/index.wxml'), js = L.src('miniprogram/pages/detail/index.js'), css = L.src('miniprogram/pages/detail/index.wxss');
L.ok(/class="card apv" wx:if="\{\{apv\}\}"/.test(wx) && /审批清单核对<\/text><text>\{\{apv\.n\}\} 条/.test(wx), '12 玻璃块标题「审批清单核对　N 条」');
L.ok(/符合（条）[\s\S]*?nmv vc[\s\S]*?不符（条）[\s\S]*?nmv ve[\s\S]*?无法判断（条）[\s\S]*?nmv vw/.test(wx), '13 数格三格取色照图');
L.ok(/依据：审批清单第 \{\{item\.n\}\} 条/.test(wx) && /bindtap="apvTap"/.test(wx), '14 每行写依据第几条、可点');
L.ok(/show="\{\{apvOpen\}\}" title="第 \{\{apvCur\.n\}\} 条　\{\{apvCur\.t\}\}"/.test(wx) && /规则原文/.test(wx) && />知道了</.test(wx), '15 半屏：标题、规则原文、本单数格、知道了');
L.ok(wx.indexOf('class="card apv"') > wx.indexOf('class="card c1rv"') && wx.indexOf('class="card apv"') < wx.indexOf('class="card g01"'), '16 位置：紧跟「审批要看的」');
L.ok(/apvTap\(e\)[^\n]*apvOpen: true, apvCur: it/.test(js) && /apvClose\(\) \{ this\.setData\(\{ apvOpen: false/.test(js), '17b 点一条开半屏、知道了关');
L.ok(/apv: APV\.build\(p\)/.test(js) && /require\('\.\/apvcheck\.js'\)/.test(js), '17 数据装配挂上');
L.ok(!/require\('\.\.\/\.\.\/utils\/apvcheck/.test(js), '18 判法放在详情分包里，不进主包 utils');
L.ok(/\.lite \.apv-tg\{/.test(css) && /\.lite \.apv-tg\.er\{/.test(css) && /\.lite \.apv-tg\.wn\{/.test(css), '19 降级帧 .lite');
const seg = (css.split('问088 L432')[1] || '').split(/\/\*\s*问(?!088 L432)/)[0];
const sp = ((seg.match(/(?:^|[;{\s])(?:margin|padding|height|min-height|width|margin-top|margin-left|padding-bottom)\s*:[^;}]*/g) || []).join(' ').match(/(\d+)rpx/g)) || [];
L.ok(sp.length >= 8 && sp.every(x => parseInt(x, 10) % 8 === 0), '20 间距 rpx 取 8 的倍数：' + sp.length + ' 处');
L.ok(/\.apv-r\{[^}]*min-height:96rpx/.test(seg), '21 可点行热区 ≥88rpx');
const ag = L.src('miniprogram/pages/detail/apvcheck.js');
L.ok(!/wx\.request|call\(|cloud\./.test(ag), '22 只用已下发数据，不另取');
L.done(__filename, { credit: 1, low: 1, direct: 1, hook: 1, sheet: 1, over: 1, be: 1, rule: 1 });
