// 演练 d2593 · 问079 同类：出库详情车辆照片与物流轨迹（cmslot / trkimg / phbad）
// 只改详情页；闻喜库（pages/wxtask）与 millstock 不碰。
const { rd, rule, ok, done, tealMax, hasFileIcon, greyBlock, fs, path } = require('./d2590_lib');
const css = rd('pages/detail/index.wxss'), wx = rd('pages/detail/index.wxml');
const has = rule(css, '.cmslot.has'), hbf = rule(css, '.cmslot.has::before'), cmi = rule(css, '.cmslot.has .cmimg');
const trkb = rule(css, '.trkb'), tbf = rule(css, '.trkb::before'), tbad = rule(css, '.trkb.bad'), ti = rule(css, '.trkimg'), pb = rule(css, '.trkimg.phbad');
ok(/rgba\(92,170,172,\.34\)/.test(has) && tealMax(has) <= 0.45 && hasFileIcon(hbf), '车辆照片已传槽位：青瓷玻璃加图标');
ok(/background:\s*transparent/.test(cmi), '车辆照片图透明');
ok(/rgba\(92,170,172,\.34\)/.test(trkb) && hasFileIcon(tbf), '轨迹截图外层青瓷玻璃加图标');
ok(/background:\s*transparent/.test(ti) && !greyBlock(ti), '轨迹图无灰底');
ok(/rgba\(214,168,76,\.40\)/.test(pb) && /var\(--warnfg\)/.test(pb), '轨迹加载失败琥珀');
ok(/background:\s*none/.test(tbad) && /display:\s*none/.test(rule(css, '.trkb.bad::before')), '失败时外层不染色、图标收起');
ok(/trkb \{\{badImg\[t\] \? 'bad' : ''\}\}/.test(wx), 'wxml 失败时给 trkb 加 bad');
ok(/class="trkimg phbad"[^>]*>加载失败</.test(wx), '轨迹失败字「加载失败」');
ok(/\.cmplus\{/.test(css) && /\.trkadd\{/.test(css), '空槽「＋」与「上传截图」样式仍在（本次不动）');
// 三格槽位放得下（375pt、320pt 的 rpx 同比缩放，排版相同）：页边 32 加卡内距 40 两侧，内宽 606rpx
const ctl = rule(css, '.cmtiles'), ctile = rule(css, '.cmtile'), csl = rule(css, '.cmslot'), cgap = rule(css, '.cmtiles .cmtile + .cmtile');
const num = (r, k) => { const m = new RegExp('(?:^|[;{\\s])' + k + ':\\s*(\\d+)rpx').exec(r); return m ? +m[1] : NaN; };
const tw = num(ctile, 'width'), sw = num(csl, 'width'), mg = num(cgap, 'margin-left'), CW = 750 - 2 * 32 - 2 * 40;
ok(tw === sw && num(csl, 'height') === sw, '车辆照片槽位与列同宽、方形：' + tw + '/' + sw);
ok(!/\bgap\s*:/.test(ctl), '三格之间只用 margin 隔开，不叠 gap');
ok(3 * tw + 2 * mg <= CW, '三格槽位总宽 ' + (3 * tw + 2 * mg) + 'rpx 不超过内宽 ' + CW + 'rpx（375pt 与 320pt 同比）');
ok(/flex:\s*none/.test(ctile) && sw % 8 === 0 && sw >= 88, '三格不折、不压缩；尺寸为 8 的倍数且热区 ≥ 88rpx');
ok(!(3 * 200 + 2 * (24 + 24) <= CW), '反证：旧写法（200rpx 宽、gap 加 margin 叠 48）总宽 696 超出内宽，断言应变红');
// 闻喜库零差异：这几个文件相对起点（b72719c7）不得有改动
const { execSync } = require('child_process');
let d = ''; try { d = execSync('git diff --stat b72719c7 -- miniprogram/pages/wxtask miniprogram/pages/millstock miniprogram/utils/role.js', { cwd: path.join(__dirname, '..'), encoding: 'utf8' }); } catch (e) { d = 'ERR'; }
// 2026-11-15 问1081-43：pages/wxtask 只容许问1017 两笔（b1a54d8ea、9361c6ecf）的那几行「出货单位」，见 lab/_wx1017.js；millstock、ROLE_TABS 照旧零差异
let d2 = ''; try { d2 = execSync('git diff --stat b72719c7 -- miniprogram/pages/millstock', { cwd: path.join(__dirname, '..'), encoding: 'utf8' }); } catch (e) { d2 = 'ERR'; }
// 问1184-02 删 T.custstock 一行：role.js 只放这一行（lab/_role1184b.js 精确白名单），其余仍零差异
ok(d2.trim() === '' && require('./_role1184b.js').zeroOrCuststock('b72719c7') && (d.trim() === '' || (d !== 'ERR' && require('./_wx1017.js').only1017('b72719c7'))), '闻喜库 wxtask、millstock、ROLE_TABS 相对起点零差异（wxtask 仅问1017 出货单位两笔那几行除外）');
ok(!(!greyBlock('background:#EDE8E0')), '反证：轨迹图改回 #EDE8E0 后断言变红');
ok(!/class="trkimg phbad"[^>]*>加载失败</.test(wx.replace(/>加载失败<\/view>\n(\s*)<image wx:else class="trkimg"/, '>图片加载失败</view>\n$1<image wx:else class="trkimg"')), '反证：失败字改回长句后断言变红');
done('d2593');
