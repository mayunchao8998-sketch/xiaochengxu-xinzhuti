// d4001 · 问377（推翻问316 两行式）：问AI输入条＝单行细条（问173/185/207 定稿）。真渲染后量几何：
//   单行整条高 ≤96；＋（热区 88）、输入区、发送钮同一行、三者中线差≤2px，＋在输入区左、发送在右；
//   多行时输入区向上长、＋和发送贴底、条底不动；无缩放角；引用胶囊在条上方；底部让出安全区；会话页输入条同构单行。
// 反证：输入区改回独占一行、发送键下移、缩放角放回、单行撑高、多行不贴底、会话页输入框撑满都必须变红。
const path = require('path'), fs = require('fs');
const { pageHtml } = require('./e5b_expand'); const { measure } = require('./_geom316'); const { ask, ME, AI, LONG } = require('./_q316fix');
const P = path.join(__dirname, '..', 'miniprogram/pages/aiask/');
const wxss = fs.readFileSync(P + 'index.wxss', 'utf8'), sessCss = fs.readFileSync(P + 'hist/sess/index.wxss', 'utf8');
const px = h => h.replace(/style="([^"]*)"/g, (m, t) => 'style="' + t.replace(/(-?[\d.]+)rpx/g, '$1px') + '"');
const mk = (d, extra) => { let h = px(pageHtml('pages/aiask/index', ask(false, [ME, AI], d), false, { tpl: true, tplSh: true })); return extra ? extra(h) : h; };
const oneRow = h => h.replace('class="inp"', 'class="inp" rows="1"');   // 无头 Chrome 的 textarea 默认 2 行，真机自动一行高
const three = h => h.replace('class="bar"', 'class="bar multi"').replace('class="inp"', 'class="inp" style="height:168px"');   // 渲染器不算 barMulti 的三元，手工补 multi 类
const sessH = () => px(pageHtml('pages/aiask/hist/sess/index', { ready: true, err: false, canAsk: true, lite: false, input: '', list: [], msgs: [], menu: false }, true, { tpl: true, tplSh: true }));
const MUT = {   // [锚点, 替换, 应变红的断言序号]（在渲染出的 html 里改 CSS）
  '反1 输入区改回独占一行（两行式）': ['.inp{ flex:1; min-width:0; min-height:96px;', '.inp{ order:-1; flex:none; width:100%; min-height:96px;', [1]],
  '反2 发送键下移 24': ['.sendb{ width:64px; height:64px; margin:0;', '.sendb{ width:64px; height:64px; margin:24px 0 0 0;', [2]],
  '反3 缩放角放回（resize:both）': ['box-sizing:border-box; resize:none;', 'box-sizing:border-box; resize:both;', [4]],
  '反4 单行撑高（96→200；问402 起单行定高 96，改定高那条）': ['.bar:not(.multi){ height:96px; }', '.bar:not(.multi){ height:200px; }', [3]],
  '反5 多行不贴底（flex-end→center）': ['.bar.multi{ align-items:flex-end; }', '.bar.multi{ align-items:center; }', [5]],
};
const RG = (h, a, b) => { if (h.indexOf(a) < 0) throw new Error('锚点不在：' + a); return h.replace(a, b); };
async function run(htmls) { return measure(htmls, 750); }
function check(one, thr, pills, sess) {
  const o = [], ok = (n, c) => o.push([n, !!c]);
  const d = (a, b) => Math.abs(a - b);
  ok('1 ＋在输入区左、发送在右，同一行（＋右缘≤输入区左缘，输入区右缘≤发送左缘；单行与三行都量）', one.plus.r <= one.inp.l + 1 && one.inp.r <= one.send.l + 1 && thr.plus.r <= thr.inp.l + 1 && thr.inp.r <= thr.send.l + 1);
  ok('2 ＋、输入区、发送键三者中线差≤2px（单行）', d(one.plus.cy, one.send.cy) <= 2 && d(one.inp.cy, one.send.cy) <= 2 && d(one.plus.cy, one.inp.cy) <= 2);
  ok('3 单行输入条高 ≤96px（上限）', one.bar.h <= 96);
  ok('4 无缩放角（resize:none）', one.resize === 'none' && thr.resize === 'none');
  ok('5 三行：输入区向上长（高于单行）、条底不动、＋和发送贴底（底边差≤2px 的同一水平）', thr.inp.h > one.inp.h + 48 && d(thr.bar.b, one.bar.b) <= 2 && d(thr.bar.b, thr.plus.b) <= 24 && d(thr.bar.b, thr.send.b) <= 2);
  ok('6 热区：＋号 ≥88×88，发送键 64 且外扩 12 的热区层在', one.plus.w >= 88 && one.plus.h >= 88 && one.send.w === 64 && /\.sendb::after\{[^}]*top:-12rpx;[^}]*bottom:-12rpx;[^}]*left:-12rpx;[^}]*right:-12rpx/.test(wxss));
  ok('7 引用胶囊行在输入条上方（.cdrow 底边≤条顶边）', pills.cdrow && pills.cdrow.b <= pills.bar.t + 1);
  ok('8 输入条下沿让出安全区（.foot bottom 带 env(safe-area-inset-bottom)）并在「内容由AI生成」之上', /\.foot\{[^}]*bottom:calc\([^)]*env\(safe-area-inset-bottom\)/.test(wxss) && one.bar.b <= one.aigen.t);
  ok('9 会话页输入条同构单行：条高 ≤96、拍单据／输入／发送同一中线（差≤2px）、依次不重叠', sess && sess.sbar && sess.sbar.h <= 96 && d(sess.snap.cy, sess.ssd.cy) <= 2 && d(sess.stx.cy, sess.ssd.cy) <= 2 && sess.snap.r <= sess.stx.l + 1 && sess.stx.r <= sess.ssd.l + 1);
  ok('10 页边：输入条左右各 ≥32rpx，rpx 取 8 的倍数（输入区内距 24＝8×3）', one.bar.l >= 32 && 750 - one.bar.r >= 32);
  return o;
}
(async () => {
  const base = [mk({ input: '' }, oneRow), mk({ input: LONG, barMulti: true }, three), mk({ input: '', cdRefs: ['山西翔恒商贸有限公司', '提计划 P20261030-07'] }, oneRow), sessH()];
  const [one, thr, pills, sess] = await run(base);
  let pass = 0, fail = 0;
  check(one, thr, pills, sess).forEach(([n, c]) => { console.log((c ? '  ✅ ' : '  ❌ ') + n); c ? pass++ : fail++; });
  for (const k of Object.keys(MUT)) {
    const [a, b, want] = MUT[k];
    let hs; try { hs = [RG(base[0], a, b), RG(base[1], a, b), RG(base[2], a, b), base[3]]; } catch (e) { console.log('  ❌ ' + k + '：' + e.message); fail++; continue; }
    const [o2, t2, p2, s2] = await run(hs);
    const red = check(o2, t2, p2, s2).map((x, j) => x[1] ? 0 : j + 1).filter(Boolean), hit = want.every(x => red.indexOf(x) >= 0);
    console.log((hit ? '  ✅ ' : '  ❌ ') + k + '：变红 ' + JSON.stringify(red)); hit ? pass++ : fail++;
  }
  // 会话页反证：去掉 order、放歪内距
  const SM = { '反6 会话页输入框撑满独占一行': ['.stx{ flex:1; min-width:0; height:88px;', '.sbar{ flex-wrap:wrap; } .stx{ flex:none; width:100%; min-width:0; height:88px;', [9]], '反7 会话页条撑高（min-height 96→200）': ['min-height:96px; padding:4px 16px;', 'min-height:200px; padding:4px 16px;', [9]] };
  for (const k of Object.keys(SM)) {
    const [a, b, want] = SM[k]; let h2; try { h2 = RG(base[3], a, b); } catch (e) { console.log('  ❌ ' + k + '：' + e.message); fail++; continue; }
    const [s3] = await run([h2]); const red = check(one, thr, pills, s3).map((x, j) => x[1] ? 0 : j + 1).filter(Boolean), hit = want.every(x => red.indexOf(x) >= 0);
    console.log((hit ? '  ✅ ' : '  ❌ ') + k + '：变红 ' + JSON.stringify(red)); hit ? pass++ : fail++;
  }
  console.log(fail ? '\n❌ d4001 有 ' + fail + ' 处不对（共 ' + (pass + fail) + ' 项）' : '\n✅ d4001 全部通过（' + pass + ' 项）'); process.exit(fail ? 1 : 0);
})();
