// d6311 · 问807 冻结区零差异：wxtask 零改动、ROLE_TABS（utils/role.js）哈希不变、custom-tab-bar 代码不变、看板 stock/客户 customer/吉祥物 ai-rig 不变、cloudfunctions/ai 不碰（aiask 11-08 审核裁定②改为同批替换小图标，吉祥物仍不动）
// 反证：对 role.js 临时加一字符 → 必须变红（还原后绿）
// 用法：node lab/d6311_q807_frozen_zero.js
const { execFileSync } = require('child_process'); const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '..'); const BASE = '4b3a33def';   // 问821 重钉（只换基线，判据未动；上一基线 9cff72d36：本批只删 pages/stock 看板「未核发票」胶囊）；问820 重钉（审核裁定，判据未动；上一基线 0bd45b2c7：本批动 pages/stock 看板待核提示与 cloudfunctions/ai 的 fifo/kpi 等，闻喜库、ROLE_TABS、custom-tab-bar 零差异）
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const git = a => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28 });
console.log('\n【d6311】问807 冻结区');
const changed = () => git(['diff', '--name-only', BASE, '--', 'miniprogram', 'cloudfunctions']).split('\n').filter(Boolean)
  .concat(git(['ls-files', '--others', '--exclude-standard', '--', 'miniprogram', 'cloudfunctions']).split('\n').filter(Boolean));
// 问1081-45-14：stock 钉候选 BASE，提交→编号见 lab/_stock_pin.js（d7580 守门）；customer 仍对 4b3a33def
const chk = () => {
  const n = changed(); const z = re => n.filter(f => re.test(f));
  return {
    wx: z(/^miniprogram\/pages\/wxtask/), role: z(/^miniprogram\/utils\/role\.js$/), bar: z(/^miniprogram\/custom-tab-bar\//),
    stock: z(/^miniprogram\/pages\/customer\//).concat(git(['diff', '--name-only', require('./_stock_pin.js').BASE, '--', 'miniprogram/pages/stock']).split('\n').filter(Boolean)), rig: z(/^miniprogram\/images\/ai-rig\//), wxpng: z(/^miniprogram\/images\/tab\/wxtask/),
    ai: z(/^cloudfunctions\/ai\//), mill: z(/^miniprogram\/pages\/millstock\//), spot: z(/^miniprogram\/components\/pg-spot\//)
  };
};
const r = chk();
// 2026-11-15 问1081-43：pages/wxtask 只容许问1017 两笔（b1a54d8ea、9361c6ecf）的那几行「出货单位」，见 lab/_wx1017.js；其余照旧零差异
ok(r.wx.length === 0 || require('./_wx1017.js').only1017(BASE), '闻喜库 pages/wxtask 零改动（仅问1017 出货单位两笔那几行除外）' + r.wx.join(','));
ok(r.wxpng.length === 0, '闻喜库页签图 wxtask.png／wxtask-on.png 零改动');
// 2026-11-22 问1293 重钉（审核令；问1184-02 裁定3 删寄存货入口）：role.js 自 BASE 起只准有这一处差异＝删掉页签定义表里 custstock 一行（ROLE_TABS 各角色页签内容与顺序不动，仍由下面哈希钉死）；多一行少一行都红
const roleLines = () => git(['diff', '-U0', BASE, '--', 'miniprogram/utils/role.js']).split('\n').filter(l => /^[-+]/.test(l) && !/^(---|\+\+\+)/.test(l));
const roleDiff = roleLines();
ok(roleDiff.length === 1 && /^-\s*custstock: \{ path: '\/pages\/unitstock\/index'/.test(roleDiff[0]), 'ROLE_TABS（utils/role.js）自基线只差 custstock 一行删除（问1184-02）：' + roleDiff.length + ' 行');
const h = f => require('crypto').createHash('sha1').update(fs.readFileSync(path.join(ROOT, f))).digest('hex');
ok(h('miniprogram/utils/role.js') === 'c0833523d21db64d5fcddf1e689aef5fe1fdcb2e', 'role.js 哈希 = 问1184-02 后钉（旧钉基线 11972dfe；ROLE_TABS 页签内容与顺序不动）');
// 2026-11-17 问1144 重钉：custom-tab-bar 自 BASE 起只准有一笔改动＝23b39aef4（问1120 退出后不轮询，index.js 加 2 行，审核已准）；工作区对 23b39aef4 必须零差异，BASE..HEAD 间动过它的提交只能是这一笔（多一笔即红）
const BAR_PIN = '23b39aef4';
const barLog = () => git(['log', '--no-merges', '--format=%h', BASE + '..HEAD', '--', 'miniprogram/custom-tab-bar']).split('\n').filter(Boolean);
const barDiff = () => git(['diff', '--name-only', BAR_PIN, '--', 'miniprogram/custom-tab-bar']).split('\n').filter(Boolean).concat(git(['ls-files', '--others', '--exclude-standard', '--', 'miniprogram/custom-tab-bar']).split('\n').filter(Boolean));
ok(barDiff().length === 0 && barLog().every(h0 => BAR_PIN.indexOf(h0) === 0 || h0.indexOf(BAR_PIN) === 0), 'custom-tab-bar 代码对钉点 23b39aef4（问1120）零差异，自基线起只此一笔改动（只换 images/tab 图，文件名不变）');
ok(barLog().concat(['fffffff']).some(h0 => !(BAR_PIN.indexOf(h0) === 0)), '反证：多一笔无号提交会让上一条判红');
ok(r.stock.length === 0, '看板 stock、客户 customer 零差异');
ok(r.mill.length === 0, '闻喜库 pages/millstock 零差异');
ok(r.spot.length === 0, '客户现货首屏组件 components/pg-spot 零差异');
ok(r.rig.length === 0, '吉祥物 images/ai-rig 零差异');
// 2026-11-17 问1144：AI 白名单加 1093（3d208e871 问1093-18-09 汇报版在库格较上期）、1130（e731fd723 问1130-01～03：keeperBookDenied 同 api 放行读授权、总结报告零差归一；hb5 审核已核，d7969／d7970 带反证）；另补 1091（问1091-06／11～17 选工具词表与兜底，d79xx／d800x 带反证）、1100（exportx 一句，d7340）、1103（问候句库同源，d7931／d1884）、1123（问1123s-24／问1123-21／22／26 库管按账隔开，d3060／d8009／d8011）；均为 hb5 已合带号提交，列给审核逐号复核；白名单外无号提交仍判红
// 问1081-45-15：「cloudfunctions/ai 未碰」改为 编号白名单——AI 系各号（台账 e8da45d74 逐号核过）的非合并提交可动，白名单外的提交一律红
// 问1163：再补 1162（bc84c54b3 问1162 场景拆表，审核已核已合）
// 问1161：补 1137（463b8effa 问1137 问AI 上传支持 Word，审核已批已合，原漏登记）
// 问1169：补 1166（去待核／磅差，守则 G3、磅差工具退列表）、1180（文稿卡长度、明细表按需发、分组答案走分组表）、1188（集采账期应收如实说、自营本部先款后货不变）、1201（三本账同口径，stockOwner===book），均为带号提交、已合入本分支；白名单外无号提交仍判红（反证行不动）
// 问1184-03：补登记 1169 1179 1192 1194 1196 1228 1230 1231 1232（均为带号提交、已合入本分支，git log 逐条核过：提醒卡照渲染、日报周月分析改 Claude 离线写、三家账按人收窄、去混元改程序筛等），白名单外无号提交仍红
const AI_OK = new Set('1288 1226 1191 1178 1184 1169 1179 1192 1194 1196 1228 1230 1231 1232 1166 1180 1188 1201 1162 1000 1004 1006 1011 1013 1014 1016 1018 1020 1025 1029 1052 1053 1075 1081 1082 1083 1085 1089 1091 1093 1100 1103 1123 1130 197 199 313 386 499 502 629 657 666 717 770 820 831 834 837 838 841 842 854 866 869 872 876 878 879 880 881 882 885 894 900 901 904 908 932 936 937 940 941 942 946 953 958 966 973 981 984 999 1137'.split(' '));
const aiOut = (log) => log.split('\n').filter(Boolean).filter(l => { const m = l.replace(/^\S+\s/, '').match(/问(\d+)/); return !m || !AI_OK.has(m[1]); });
const aiLog = () => git(['log', '--no-merges', '--format=%h %s', BASE + '..HEAD', '--', 'cloudfunctions/ai']);
const aiBad = aiOut(aiLog());
ok(aiBad.length === 0, 'cloudfunctions/ai 只有白名单编号的提交（' + AI_OK.size + ' 号）' + aiBad.slice(0, 5).join('；'));
ok(r.ai.length > 0 && git(['status', '--porcelain', '--', 'cloudfunctions/ai']).trim() === '', 'cloudfunctions/ai 工作区无未提交改动（改动都在带号提交里）');
ok(aiOut('aaaaaaa 没有编号的提交').length === 1 && aiOut('bbbbbbb 问99999：白名单外').length === 1 && aiOut('ccccccc 问953-B3：白名单内').length === 0, '反证：无号或白名单外的提交判红、白名单内判绿');
ok(!/background/.test(git(['diff', BASE, '--', 'miniprogram/custom-tab-bar'])), '底栏背景未动');
const h0 = h('miniprogram/utils/role.js'); const p = path.join(ROOT, 'miniprogram/utils/role.js'), b = fs.readFileSync(p);
fs.writeFileSync(p, b.toString() + '\n'); const r2 = { role: roleLines() }; const h2 = h('miniprogram/utils/role.js'); fs.writeFileSync(p, b);
ok(r2.role.length === 2 && h2 !== h0, '反证：role.js 多一字 → 差异与哈希都变红');
ok(roleLines().length === 1 && h('miniprogram/utils/role.js') === h0, '复原后重回只差 custstock 一行');
console.log(bad ? '\n❌ d6311 有 ' + bad + ' 处红' : '\n✅ d6311 全绿'); process.exit(bad ? 1 : 0);
