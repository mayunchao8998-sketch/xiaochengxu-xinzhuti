// 问561：需求表列名运维可改（九列固定，只改别名）。程序判分：校验、回退、权限、日志、云函数读取、页面几何。
// 反证：D5933_MUT=dup（跨列重复不拦）/ need（必需列可清空）/ extra（可新增列）/ max（不限 12 个）/ gate（api 不限运维）/ airead（ai 不读配置）/ lock（必留标记去掉）必须红。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const rd = p => fs.readFileSync(path.join(root, p), 'utf8');
const MUT = process.env.D5933_MUT || '';
let PS = rd('cloudfunctions/api/plancols.js');
if (MUT === 'dup') PS = PS.replace(/if \(seen\[s\]\) return[^\n]*\n/, '');
if (MUT === 'need') PS = PS.replace(/if \(c\.need && !list\.length\) return \{ ok: false[^\n]*\n/, '');
if (MUT === 'extra') PS = PS.replace("if (out.__extra) return", "if (false) return");
if (MUT === 'max') PS = PS.replace("if (list.length > MAX_ALIAS) return", "if (false) return");
const m = { exports: {} }; new Function('module', 'exports', 'require', PS)(m, m.exports, require);
const P = m.exports;
let API = rd('cloudfunctions/api/index.js');
let AI = rd('cloudfunctions/ai/index.js');
let WXML = rd('miniprogram/pages/opsfix/plancols.wxml');
if (MUT === 'gate') API = API.replace(/(async function actSetPlanCols\(me, e\) \{\n)[^\n]*\n/, '$1');
if (MUT === 'airead') AI = AI.replace('data.planCols', 'data.planColsX');
if (MUT === 'lock') WXML = WXML.replace('必留', '');
const PB = require(path.join(root, 'cloudfunctions/ai/planbatch.js'));
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('FAIL ' + m); } else console.log('ok   ' + m); };
const full = () => { const o = {}; Object.keys(P.DEFAULT).forEach(k => o[k] = P.DEFAULT[k].slice()); return o; };
// 1 默认与解析程序里的代码默认完全一致
ok(JSON.stringify(P.DEFAULT) === JSON.stringify(PB.COLS), '1 plancols.DEFAULT 与 planbatch.COLS 逐字一致');
ok(P.COLS.length === 9 && P.COLS.filter(c => c.need).map(c => c.key).join() === 'customer,spec,tons', '2 九列固定、必需三列是客户／规格／吨数');
ok(P.COLS.every(c => PB.COLS[c.key]), '3 九列键都在解析程序里');
// 4 正常保存
let r = P.check(full()); ok(r.ok && r.cols.customer.length === 7, '4 原样保存通过');   // 问1093-15：客户列加「所属公司」「分公司名称」，5→7
// 5 加别名
let a = full(); a.customer.push('甲方'); r = P.check(a); ok(r.ok && r.cols.customer.indexOf('甲方') > 0, '5 加别名通过');
// 6 跨列重复拦
a = full(); a.price.push('客户'); r = P.check(a);
ok(!r.ok && /与「客户」列的别名「客户」重复/.test(r.msg || ''), '6 跨列重复被拦并点明列名（' + (r.msg || '无') + '）');
// 7 同列重复去重
a = full(); a.customer.push('客户'); r = P.check(a); ok(r.ok && r.cols.customer.filter(s => s === '客户').length === 1, '7 同列重复自动合并');
// 8 必需列不能清空；可选列可清空
a = full(); a.spec = []; r = P.check(a); ok(!r.ok && /必需列/.test(r.msg || ''), '8 必需列清空被拦');
a = full(); a.price = []; r = P.check(a); ok(r.ok && r.cols.price.length === 0, '9 可选列可清空');
// 10 不可新增列、必须九列齐全
a = full(); a.extra = ['x']; r = P.check(a); ok(!r.ok, '10 新增列被拦');
a = full(); delete a.pay; r = P.check(a); ok(!r.ok, '11 缺列被拦');
// 12 最多 12 个
a = full(); for (let i = 0; i < 13; i++) a.pay.push('付' + i); r = P.check(a); ok(!r.ok && /最多 12/.test(r.msg || ''), '12 超过 12 个别名被拦');
// 13 输入脏数据
ok(!P.check(null).ok && !P.check([]).ok && !P.check('x').ok, '13 非对象输入被拦');
a = full(); a.customer = ['  客户\u0000<b>  ', '']; r = P.check(a); ok(r.ok && r.cols.customer.join() === '客户b', '14 空白、控制符、尖括号被清掉（' + (r.cols && r.cols.customer.join()) + '）');
// 15 回退
ok(JSON.stringify(P.effective(null)) === JSON.stringify(P.DEFAULT), '15 读不到配置回默认');
a = full(); a.tons = []; ok(JSON.stringify(P.effective(a)) === JSON.stringify(P.DEFAULT), '16 配置里必需列空回默认，不拦业务');
a = full(); a.price = ['特价']; ok(P.effective(a).price[0] === '特价', '17 合法配置生效');
// 18 diff
a = full(); a.date.push('到货日'); const d = P.diff(full(), a); ok(d.length === 1 && d[0].col === '提货日期' && /到货日$/.test(d[0].after), '18 改动记录按列出一条');
ok(P.diff(full(), full()).length === 0, '19 没改不产生记录');
// 20 解析程序真的按新别名取数
const rows = [['购货方', '钢号', '重量吨', '特价'], ['甲公司', 'HRB400E 18', '30', '3500']];
const base = PB.parse(rows);
a = full(); a.customer.push('购货方'); a.spec.push('钢号'); a.tons.push('重量吨'); a.price.push('特价');
const withCfg = PB.parse(rows, a);
ok(JSON.stringify(withCfg).indexOf('甲公司') >= 0 && JSON.stringify(withCfg) !== JSON.stringify(base), '20 解析按运维加的别名认出新列头');
ok(JSON.stringify(PB.parse(rows, { bad: 1 })) === JSON.stringify(base), '21 配置不合法回默认解析');
// 22 api 两个动作只给运维
ok(/async function actQPlanCols\(me\) \{[\s\S]{0,260}me\.role !== 'admin'\) return fail\(NOPE_MSG\)/.test(API), '22 qPlanCols 限运维');
ok(/async function actSetPlanCols\(me, e\) \{\n  if \(!isActive\(me\) \|\| me\.role !== 'admin'\) return fail\(NOPE_MSG\)/.test(API), '23 setPlanCols 限运维，且第一句就拦');
ok(/oplog\(me, 'setPlanCols'/.test(API) && /planColsLog/.test(API) && /slice\(0, 30\)/.test(API), '24 写一条操作记录，改动日志留 30 条');
ok(/case 'qPlanCols'/.test(API) && /case 'setPlanCols'/.test(API), '25 两个动作进了分发');
ok(/setPlanCols: 'safe'/.test(rd('cloudfunctions/api/writegate.js')), '26 写闸登记 setPlanCols');
// 27 ai 读配置
ok(/doc\('CONFIG'\)\.get\(\)[^\n]*data\.planCols(?![A-Za-z])/.test(AI) && /parse\(rows, pcols\)/.test(AI), '27 ai 批量起草读 planCols 传给 parse');
// 28 页面
ok(/必留/.test(WXML), '28 必需列只剩一个别名时显示「必留」');
const WXSS = rd('miniprogram/pages/opsfix/plancols.wxss');
ok(/\.fix\{[^}]*env\(safe-area-inset-bottom\)/.test(WXSS), '29 底部固定条让出安全区');
ok(/\.al \.x::after\{[^}]*top:-20rpx/.test(WXSS), '30 删除叉热区扩到 ≥88rpx 高');
ok(!/--fs-5|font-size:\s*\d+(px|rpx)/.test(WXSS), '31 字号只用 fs-1..4 令牌');
// 2026-11-15 问1081-46-05 重钉（只加严）：问981（6deab62f8）把「我的」运维组改为 opsRows 数据驱动（wxml 一行 wx:for 渲染、js 白名单数组并入 expert），旧断言找字面 data-p="plancols"／`'plancols']` 已不成立；
//   现改为：app.json 注册；opsRows 含 {p:'plancols',t:'需求表列名'}；wxml 由 opsRows 渲染且 data-p 取 item.p；goBoard 放行名单含 plancols 且仍卡 isAdmin（只运维）
const MINE_JS = rd('miniprogram/pages/mine/index.js'), MINE_WX = rd('miniprogram/pages/mine/index.wxml');
const REG32 = (app, js, wx) => /"plancols"/.test(app) && /opsRows:\s*\[[^\]]*\{\s*p:\s*'plancols',\s*t:\s*'需求表列名'\s*\}/.test(js) && /wx:for="\{\{opsRows\}\}"[^>]*bindtap="goBoard"[^>]*data-p="\{\{item\.p\}\}"/.test(wx) && /!this\.data\.isAdmin \|\| \[[^\]]*'plancols'[^\]]*\]\.indexOf\(p\) < 0/.test(js);
const APPJ = rd('miniprogram/app.json');
ok(REG32(APPJ, MINE_JS, MINE_WX), '32 页面注册、「我的」运维组有入口（opsRows 数据驱动）、goBoard 放行且只运维');
ok(!REG32(APPJ.replace('"plancols"', '"plancolsX"'), MINE_JS, MINE_WX) && !REG32(APPJ, MINE_JS.replace("{ p: 'plancols', t: '需求表列名' }, ", ''), MINE_WX) && !REG32(APPJ, MINE_JS, MINE_WX.replace('data-p="{{item.p}}"', 'data-p="x"')) && !REG32(APPJ, MINE_JS.replace("['health', 'usage', 'plancols', 'expert']", "['health', 'usage', 'expert']"), MINE_WX) && !REG32(APPJ, MINE_JS.replace("(!this.data.isAdmin || ['health'", "(false || ['health'"), MINE_WX), '32 反证：撤注册／撤入口行／撤 data-p／撤放行名单／撤运维闸 任一即红');
ok(/guardPage\(\['admin'\]\)/.test(rd('miniprogram/pages/opsfix/plancols.js')), '33 页面守卫只放运维');
console.log(fail ? '\n❌ 失败 ' + fail + ' 项' : '\n✅ d5933 全部通过');
process.exit(fail ? 1 : 0);
