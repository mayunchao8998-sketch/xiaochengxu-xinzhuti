// 问1184-03 B组：role.js 零差异探针对「问1184-02 删 T.custstock 一行」的精确白名单（只放这一行，其余照旧零差异）。
// 做法：现状 miniprogram/utils/role.js 对「比对起点」的逐行差异（-U0 的 +/- 行）必须恰好等于这一行删除；
//       任何别的一行增删（含 ROLE_TABS 的任何改动）都判红。不是整文件忽略。
const cp = require('child_process'), path = require('path');
const ROOT = path.join(__dirname, '..');
const FILE = 'miniprogram/utils/role.js';
const WANT = ["-  custstock: { path: '/pages/unitstock/index',   text: '单位寄存货', icon: 'spot' },"];
const body = t => t.split('\n').filter(l => /^[+-]/.test(l) && !/^(\+\+\+|---) /.test(l));
function lines(base) { return body(cp.execFileSync('git', ['-C', ROOT, 'diff', '-U0', base, '--', FILE], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })); }
// true＝零差异，或差异恰好就是删掉 T.custstock 那一行
function zeroOrCuststock(base) { try { const got = lines(base); return got.length === 0 || JSON.stringify(got) === JSON.stringify(WANT); } catch (e) { return false; } }
// true＝差异恰好就是那一行（反证用：证明白名单不是空放）
function onlyCuststock(base) { try { return JSON.stringify(lines(base)) === JSON.stringify(WANT); } catch (e) { return false; } }
const LINE = WANT[0].slice(1) + '\n';
// 字符串版：base 的 role.js 全文去掉这一行后必须与现状逐字相同（只放这一行）
const sameAsDropped = (baseSrc, nowSrc) => baseSrc === nowSrc || (baseSrc.indexOf(LINE) >= 0 && baseSrc.replace(LINE, '') === nowSrc);
module.exports = { zeroOrCuststock, onlyCuststock, sameAsDropped, WANT, LINE };
