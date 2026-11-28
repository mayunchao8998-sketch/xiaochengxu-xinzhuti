// d4012 · 问330／331（取代问285-03 旧版）：通知页「优先块＋按日期分组＋分段与全部已读」，行状态无「未知」，全部已读一次清完
// 每条正向断言配撤修反证：把对应改动在内存里撤掉，断言必须变红。
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram'), ROOT = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(MP, f), 'utf8');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const anti = (name, pred, txt, mutate) => { ok(pred(txt), name + '：修后绿'); const t = mutate(txt); ok(t !== txt && !pred(t), name + '：注入回退后红（反证）'); };
const done = id => { console.log(bad ? '\n❌ ' + id + ' ' + bad + ' 项不对' : '\n✅ ' + id + ' 全部通过（' + n + ' 项）'); process.exit(bad ? 1 : 0); };

const W = rd('pages/notices/index.wxml'), J = rd('pages/notices/index.js'), C = rd('pages/notices/index.wxss');
const fmt = { pad: v => (v < 10 ? '0' : '') + v, cnParts(v) { const b = (v === undefined) ? new Date() : new Date(v); const t = new Date(b.getTime() + 8 * 3600e3); return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate(), H: t.getUTCHours(), M: t.getUTCMinutes() }; } };
const g = nm => { const a = J.indexOf('function ' + nm + '('); let d = 0, k = J.indexOf('{', a); const st = k; for (; k < J.length; k++) { if (J[k] === '{') d++; else if (J[k] === '}' && --d === 0) break; } return J.slice(a, k + 1); };
const mk = js => new Function('fmt', js + 'return { row, build };')(fmt);
const body = ['isToday', 'tmOf', 'dayOf', 'dayShort', 'dedupe', 'build', 'row'].map(g).join('\n').replace(/\n\/\/[^\n]*/g, '');
const { row, build } = mk(body);
const now = Date.now(), iso = ms => new Date(ms).toISOString();
const raw = (id, o) => Object.assign({ id: id, title: '标题' + id, read: false, changed: null, createdAt: iso(now), kind: '' }, o || {});

// 2026-10-31 补3：状态字照定稿改「待响应／已处理」（判据同，字面换新）
// 330-3 行状态：无「未知」；未读且环节没变＝待办（只进优先块）；环节变了＝已办；缺货信号没看过＝新
ok(row(raw('a', { changed: null })).st === '' && row(raw('b', { changed: false, read: true })).st === '待响应' && row(raw('c', { changed: true })).st === '已处理' && row(raw('d', { kind: 'oos' })).st === '新', '行状态：未知变空、已读未办＝待办、环节变了＝已办、缺货信号没看＝新');
ok(!/未知/.test(W.replace(/<!--[\s\S]*?-->/g, '')) && !/未知/.test(J.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/[^\n]*(?:cnt|unk)[^\n]*/g, '')), '通知页文案里没有「未知」');
// 330-7 已办的旧行不挂未读点；未办的未读行挂点
ok(row(raw('e', { changed: true })).dot === false && row(raw('f', { changed: null })).dot === true && row(raw('g', { changed: false })).dot === true, '已办不带未读点，未办未读带点');
anti('已办不带点', t => /dot: !x\.read && x\.changed !== true/.test(t), J, t => t.replace('dot: !x.read && x.changed !== true', 'dot: !x.read'));
// 330-4 优先块＝未读待办；分组按日期不带条数；非今天的行时间留空
const rows = [raw('t1', { changed: false }), raw('t2'), raw('y1', { createdAt: iso(now - 86400e3) }), raw('o1', { createdAt: iso(now - 5 * 86400e3), changed: false })].map(row);
const B = build(rows);
ok(B.pri.length === 2 && B.pri.every(r => r.todo), '优先块只收未读待办（今天一条、更早一条）');
ok(B.pri[0].tm !== '' && B.pri[1].tm === fmt.cnParts(now - 5 * 86400e3).m + '月' + fmt.cnParts(now - 5 * 86400e3).d + '日', '优先块时间：今天写钟点，更早写月日');
ok(B.groups.length === 2 && B.groups[0].sec === '今天' && /^\d+月\d+日$/.test(B.groups[1].sec) && B.groups.every(x => !/\d条|（/.test(x.sec)), '分组：今天、月日，不带条数');
ok(B.groups.every(x => x.sec === '今天' || x.rows.every(r => r.tm === '')), '非今天的行时间留空');
ok(B.groups.reduce((a, x) => a + x.rows.length, 0) + B.pri.length === rows.length, '优先块里的行不在分组里重复，合计不丢行');
anti('分组按日期', t => /return isToday\(v\) \? '今天' : c\.m \+ '月' \+ c\.d \+ '日'/.test(t), J, t => t.replace("c.m + '月' + c.d + '日'", "'更早'"));
// 330-2 压库提醒按标题合并，只留最新一条
const ag = [raw('a1', { kind: 'aged', title: '压库提醒', createdAt: iso(now) }), raw('a2', { kind: 'aged', title: '压库提醒', createdAt: iso(now - 3600e3) }), raw('a3', { kind: 'aged', title: '另一条压库', createdAt: iso(now - 7200e3) })].map(row);
const ab = build(ag), ids = ab.groups.reduce((a, x) => a.concat(x.rows.map(r => r.id)), []).concat(ab.pri.map(r => r.id));
ok(ids.length === 2 && ids.indexOf('a1') >= 0 && ids.indexOf('a2') < 0 && ids.indexOf('a3') >= 0, '压库提醒同标题只留最新一条');
anti('合并只认压库', t => /if \(r\.kind !== 'aged'\) return true/.test(t), J, t => t.replace("if (r.kind !== 'aged') return true;", ''));
// 331 全部已读：一次请求清完（all:true）、清红点、清数字；全读完后按钮置灰
anti('全部已读走 all:true', t => /submitFlow\('markNoticeRead', \{ all: true \}\)/.test(t) && /N\.dirty\(\)/.test(t) && /unread: 0/.test(t), J, t => t.replace("{ all: true }", "{ ids: [] }"));
anti('全部已读按钮', t => /bindtap="readAll"/.test(t) && /cnt === 'ok' && !unread \? 'dis'/.test(t), W, t => t.replace('bindtap="readAll"', 'bindtap="x"'));
anti('分段全部／未读', t => /class="segt tbs"/.test(t) && />全部</.test(t) && />未读</.test(t), W, t => t.replace('class="segt tbs"', 'class="seg"'));
anti('标题优先块', t => /class="pri"/.test(t) && /待办/.test(t), W, t => t.replace('class="pri"', 'class="pri0"'));
anti('无图标方块', t => !/class="ico /.test(t), W, t => t.replace('class="nr2', 'class="ico nr2'));
anti('已读行不套卡', t => !/\.nr2\{[^}]*box-shadow/.test(t), C, t => t.replace('.nr2{', '.nr2{ box-shadow:var(--sh-glass);'));
anti('前端待办不超未读（M≤N）', t => /todo: Math\.min\(un, /.test(t), J, t => t.replace('Math.min(un, Math.max(0, Number(d && d.todo) || 0))', 'Math.max(0, Number(d && d.todo) || 0)'));
// 服务端：待办只在未读里数，markNoticeRead 认 all:true
const A = fs.readFileSync(path.join(ROOT, 'cloudfunctions/api/index.js'), 'utf8');
anti('服务端 all:true', t => /if \(e && e\.all === true\) \{   \/\/ 问331/.test(t), A, t => t.replace('if (e && e.all === true) {   // 问331', 'if (false) {   // 问331'));
done('d4012');
