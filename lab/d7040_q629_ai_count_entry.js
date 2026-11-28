// -*- coding: utf-8 -*-
// d7040 · 问629⑤ AI 次数入口（追问胶囊点击留痕，只记次数不记内容）——照用户已通过的预览「②运维看次数（去说明句）」落地
//   预览要点：A 位置＝「AI 使用统计」页，顶部四张 KPI 之后、其余块之前，新增一块「追问胶囊点击」
//             B 文案＝块标题「追问胶囊点击」；三格标签「深一层（次）」「换对象（次）」「去办（次）」，顺序固定
//             C 去说明句＝块里没有任何说明灰字（无提示语类、无 hint/tip/desc 类名）
//             D 数格＝标签在上、数字在下（nl 在 nv 之前），不套卡（预览里这块没有卡底，直接 .nq 数格落在标题下，不用 .g3 .costcard）
//             E 岗位差异＝只运维看到（页面 admin &&；服务端 aiStats 只对 admin 给 chip，领导为 null）
//             F 用户侧无变化（预览①）＝问 AI 页 wxml／wxss 与改前一字不差；点胶囊只多一条静默请求，不 setData、不弹提示
//             G 只记次数＝落库只有 day／k／at 三个字段，不存问句、胶囊文字、人、岗位；种类由服务端判
//   每项附反证：撤掉改动（或改坏）即红，崩溃不算红。静态解析＋真跑服务端小模块，不起渲染。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const F = { wxml: 'miniprogram/pages/aistats/index.wxml', js: 'miniprogram/pages/aistats/index.js', ask: 'miniprogram/pages/aiask/index.js',
  ct: 'cloudfunctions/ai/chiptick.js', idx: 'cloudfunctions/ai/index.js', wg: 'cloudfunctions/ai/writegate.js' };
const NOCHG = ['miniprogram/pages/aiask/index.wxml', 'miniprogram/pages/aiask/index.wxss'];
const mut = (file, fn) => f => { const s = rd(f); return f === file ? fn(s) : s; };
const rep = (a, b) => s => { if (s.indexOf(a) < 0) throw new Error('反证锚点不在：' + a.slice(0, 30)); return s.replace(a, b); };
function load(src) { const m = { exports: {} }; new Function('module', 'exports', 'require', src)(m, m.exports, require); return m.exports; }
const git0 = f => cp.execFileSync('git', ['show', 'HEAD:' + f], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 });

function check(read) {
  const r = []; const wx = read(F.wxml), js = read(F.js), ask = read(F.ask), ct = read(F.ct), idx = read(F.idx), wg = read(F.wg);
  const bm = /<block wx:if="\{\{admin && chip\}\}">([\s\S]*?)<\/block>/.exec(wx); const blk = bm ? bm[1] : '';
  // A 位置
  const iK = wx.indexOf('wx:for="{{kpi}}"'), iB = wx.indexOf('{{admin && chip}}'), iG = wx.indexOf('<block wx:if="{{gv}}">'), iC = wx.indexOf('<block wx:if="{{costV}}">');
  r.push(['A 块在 KPI 之后、用量成本日表之后、守则版本之前', iK > 0 && iB > iK && iB > iC && iB < iG]);
  // B 文案
  r.push(['B 块标题「追问胶囊点击」', /<view class="glabel">追问胶囊点击<\/view>/.test(blk)]);
  r.push(['B 三格标签「深一层（次）」「换对象（次）」「去办（次）」顺序固定', /l: '深一层（次）'[\s\S]*l: '换对象（次）'[\s\S]*l: '去办（次）'/.test(js) && /v: sep\(s\.chip\.deep\)[\s\S]*v: sep\(s\.chip\.swap\)[\s\S]*v: sep\(s\.chip\.go\)/.test(js)]);
  // C 去说明句
  r.push(['C 块里只有标题＋数格，没有说明灰字（无提示语、无 hint／tip／desc／sub 类）', !!blk && !/hint|tip|desc|sub|说明|只记|不记/.test(blk) && (blk.match(/<view class="[^"]*"[^>]*>[^<{]+<\/view>/g) || []).length === 1]);
  // D 数格
  r.push(['D 数格：.nq 里每格 nl（标签）在 nv（数字）之前，不新增卡类、不用「·」', /<view class="nq"><view class="nc" wx:for="\{\{chip\}\}" wx:key="l"><view class="nl">\{\{item\.l\}\}<\/view><view class="nv">\{\{item\.v\}\}<\/view><\/view><\/view>/.test(blk) && !/g3|costcard|kcard|class="card/.test(blk) && blk.indexOf('·') < 0 && !/class="card/.test(blk)]);
  // E 岗位差异
  r.push(['E 页面只运维显示：admin && chip', !!bm]);
  r.push(['E 服务端 aiStats 只对 admin 给 chip，其余 null', /let chip = null;[\s\S]*?if \(me\.role === 'admin'\)[\s\S]*?chiptick\.js'\)\.tally\(/.test(idx) && /chip, usage: await usageDetail/.test(idx)]);
  r.push(['E 页面无 chip 时整块不出（s.chip 空→null）', /chip: s\.chip \? \[/.test(js) && /\] : null \}\)/.test(js)]);
  // F 用户侧无变化
  r.push(['F 问 AI 页 wxml／wxss 与改前一字不差', NOCHG.every(f => read(f) === git0(f))]);
  const hook = (/\n[^\n]*askFull\('chipTick'[^\n]*\n/.exec(ask) || [''])[0];
  r.push(['F 点胶囊只多一条静默请求：限 next 行的 send／go，不 setData、不弹提示、catch 吞掉', /m\.pk\.kind === 'next' && \(o\.act === 'go' \|\| o\.act === 'send'\)/.test(hook) && /\.catch\(\(\) => \{\}\)/.test(hook) && !/setData|showToast|showModal|await/.test(hook)]);
  r.push(['F 请求只带胶囊文字 t 与是否去办 go，不带岗位、人、问句', /askFull\('chipTick', \{ t: o\.t, go: o\.act === 'go' \}\)/.test(hook)]);
  // G 只记次数
  const addM = /add\(\{ data: (\{[^}]*\}) \}\)/.exec(ct);
  r.push(['G 落库只有 day／k／at', !!addM && addM[1].replace(/\s/g, '') === '{day:today(),k,at:newDate()}']);
  r.push(['G 集合 ai_chip 进 AI 写白名单、免额度、writegate 记 safe、岗位含各岗位（客户也有胶囊）', /COLLS = \[COLL\]/.test(ct) && /NO_QUOTA = \['chipTick'\]/.test(ct) && /guest/.test(/ALLOW = \{[^}]*\}/.exec(ct)[0]) && !/wenxi/.test(ct) && /CT\.COLLS\.forEach/.test(idx) && /Object\.assign\(HANDLERS, CT\.handlers\(\{ aiColl, done, today \}\)\)/.test(idx) && /chipTick: 'safe'/.test(wg)]);
  // 真跑服务端模块
  const M = load(ct);
  const kinds = [['去提计划', true], ['Φ25×12000呢', false], ['ZS-001 到哪一步', false], ['看Φ25×12000批次明细', false], ['各规格撑几天', false]].map(([t, g]) => M.kindOf(t, g));
  r.push(['G 种类判定：去办／换对象（规格、单号）／深一层', kinds.join() === 'go,swap,swap,deep,deep']);
  const rows = []; const H = M.handlers({ aiColl: () => ({ add: async x => rows.push(x.data) }), done: d => ({ ok: true, data: d }), today: () => '2026-11-12' });
  let res; H.chipTick({ role: 'sales' }, { t: '去提计划', go: true, q: '不该存的问句', openid: 'x' }).then(x => { res = x; });
  return Promise.resolve(H.chipTick({ role: 'guest' }, { t: 'Φ25×12000呢' })).then(() => {
    r.push(['G 真调后落库键恰为 day／k／at 且种类对', rows.length === 2 && rows.every(x => Object.keys(x).sort().join() === 'at,day,k') && rows[0].k === 'go' && rows[1].k === 'swap' && JSON.stringify(rows).indexOf('不该存') < 0]);
    const t = M.tally([{ day: '2026-11-10', k: 'deep' }, { day: '2026-11-11', k: 'swap' }, { day: '2026-11-12', k: 'go' }, { day: '2026-11-01', k: 'go' }, { day: '2026-11-12', k: 'x' }], '2026-11-10');
    r.push(['G 汇总按窗口 from 起、只认三种', t.deep === 1 && t.swap === 1 && t.go === 1]);
    return r;
  });
}
let fail = 0; const ok = (c, m) => { if (c) console.log('  ✓ ' + m); else { fail++; console.log('  ✗ ' + m); } };
(async () => {
  for (const [m, c] of await check(rd)) ok(c, m);
  console.log('\n══ 反证（撤掉改动即红；崩溃不算红）══');
  async function red(label, read) {
    let res; try { res = await check(read); } catch (e) { return ok(false, label + ' → 崩溃（不算红）：' + e.message); }
    ok(res.some(x => !x[1]), label + ' → 转红');
  }
  await red('A 块挪到 KPI 之前', mut(F.wxml, s => { const m = /    <block wx:if="\{\{admin && chip\}\}">[\s\S]*?<\/block>\n\n/.exec(s)[0]; return s.replace(m, '').replace('    <view class="kgrid tint">', m + '    <view class="kgrid tint">'); }));
  await red('B 标题改字', mut(F.wxml, rep('追问胶囊点击</view>', '追问点击</view>')));
  await red('B 标签顺序对调', mut(F.js, rep("{ l: '深一层（次）', v: sep(s.chip.deep) }, { l: '换对象（次）', v: sep(s.chip.swap) }", "{ l: '换对象（次）', v: sep(s.chip.swap) }, { l: '深一层（次）', v: sep(s.chip.deep) }")));
  await red('B 标签单位去掉', mut(F.js, rep("'去办（次）'", "'去办'")));
  await red('C 加回一句说明灰字', mut(F.wxml, rep('<view class="glabel">追问胶囊点击</view>', '<view class="glabel">追问胶囊点击</view><view class="hint">只记次数，不记内容</view>')));
  await red('D 数字挪到标签上面', mut(F.wxml, rep('<view class="nl">{{item.l}}</view><view class="nv">{{item.v}}</view></view></view>\n    </block>\n\n    <block wx:if="{{gv}}">', '<view class="nv">{{item.v}}</view><view class="nl">{{item.l}}</view></view></view>\n    </block>\n\n    <block wx:if="{{gv}}">')));
  await red('D 用「·」串数', mut(F.wxml, rep('<view class="glabel">追问胶囊点击</view>', '<view class="glabel">追问胶囊点击</view><text>{{chip[0].v}}·{{chip[1].v}}</text>')));
  await red('D 套回卡（加 g3 costcard）', mut(F.wxml, rep('<view class="glabel">追问胶囊点击</view>\n      <view class="nq">', '<view class="glabel">追问胶囊点击</view>\n      <view class="g3 costcard"><view class="nq">').constructor === Function ? rep('<view class="glabel">追问胶囊点击</view>\n      <view class="nq">', '<view class="glabel">追问胶囊点击</view>\n      <view class="g3 costcard"><view class="nq">') : null));
  await red('E 页面不分岗位（去掉 admin &&）', mut(F.wxml, rep('{{admin && chip}}', '{{chip}}')));
  await red('E 服务端对领导也给 chip', mut(F.idx, rep("if (me.role === 'admin') { try { chip =", "if (me.role === 'admin' || me.role === 'boss') { try { chip =")));
  await red('F 问 AI 页 wxml 被动了', f => (NOCHG[0] === f ? rd(f) + '\n<!-- x -->' : rd(f)));
  await red('F 点胶囊弹提示', mut(F.ask, rep("askFull('chipTick', { t: o.t, go: o.act === 'go' }).catch(() => {});", "askFull('chipTick', { t: o.t, go: o.act === 'go' }).catch(() => {}); wx.showToast({ title: '已记' });")));
  await red('F 钩子扩到所有选项（不限 next 行）', mut(F.ask, rep("m.pk.kind === 'next' && (o.act === 'go' || o.act === 'send')", "(o.act === 'go' || o.act === 'send')")));
  await red('G 落库多存问句', mut(F.ct, rep('{ day: today(), k, at: new Date() }', '{ day: today(), k, at: new Date(), q: e.t }')));
  await red('G 种类判定：换对象并进深一层', mut(F.ct, rep("return 'swap';", "return 'deep';")));
  await red('G writegate 漏登记', mut(F.wg, rep("chipTick: 'safe',", '')));
  await red('G 没并进 index.js', mut(F.idx, rep("Object.assign(HANDLERS, CT.handlers({ aiColl, done, today }));", '')));
  console.log(fail ? '\n❌ d7040 有 ' + fail + ' 处失败' : '\n✅ d7040 全过');
  process.exit(fail ? 1 : 0);
})();
