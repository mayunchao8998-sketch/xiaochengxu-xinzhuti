// 问353 前端：运维「代办」（替谁办）。服务端已认 asUid（运维传、被代办人必须是启用的非运维账号），本文件管本机一侧：
//   ① 记住正在替谁办（本机存储 proxy_as，退出登录随会话钥匙一起清）；② api.js 每次请求带上 asUid；
//   ③ 选人半屏的分组／搜索（纯函数，演练直接测）；④ 进入／退出代办时切本机视角，退出后身份回到运维本人。
const KEY = 'proxy_as';
const GROUP_ROLES = ['boss', 'keeper', 'purchase', 'sales'];   // 运维自己不在名单里（服务端也不认运维当被代办人）；问382：冻结区岗位不在名单里；问418：客户不在名单里（服务端同拒）
const HOME = ['本部', require('./bookunits.js').HQ];   // 按单位分组时排最前

function get() {
  try { const v = wx.getStorageSync(KEY); return v && v.uid && GROUP_ROLES.indexOf(v.role) >= 0 ? v : null; } catch (e) { return null; }   // 问418：本机残留的旧代办（如客户）不再带 asUid
}
function asUid() { const p = get(); return p ? String(p.uid) : ''; }
// 问695：「现在是不是运维本人在办」＝服务端 me.role==='admin' 且没带 asUid。运维切了页签视图（预览）本机 getRole() 已不是 admin，身份仍是运维，提交要走运维专属校验（代录必选业务经理）；代办（asUid 有值）才按被代办人走。放在本文件而不放 role.js：role.js 在冻结区
function actAdmin() { const R = require('./role.js'); return R.getRole() === 'admin' || (R.isPreview() && !asUid()); }

function unitOf(u) {
  if (!u) return '';
  return String(u.orgUnit || (u.role === 'guest' ? (u.company || '') : '') || '');
}

// 服务端 activeUsers 的整份名单 → 选人行（只留可被代办的岗位）
function toRows(users, roleName) {
  const out = [];
  (users || []).forEach(u => {
    if (!u || !u._id || GROUP_ROLES.indexOf(u.role) < 0) return;
    if (u.status && u.status !== 'active') return;
    out.push({ uid: String(u._id), name: String(u.name || ''), role: u.role, roleName: roleName[u.role] || '', unit: unitOf(u), bookAll: u.bookAll === true });
  });
  return out;
}

// 把一段文字按关键词切成 [{t, h}]，h＝命中（高亮）
function parts(text, q) {
  text = String(text || ''); q = String(q || '').trim();
  if (!q) return [{ t: text, h: false }];
  const lo = text.toLowerCase(), ql = q.toLowerCase(), res = [];
  let i = 0;
  while (i < text.length) {
    const k = lo.indexOf(ql, i);
    if (k < 0) { res.push({ t: text.slice(i), h: false }); break; }
    if (k > i) res.push({ t: text.slice(i, k), h: false });
    res.push({ t: text.slice(k, k + q.length), h: true });
    i = k + q.length;
  }
  return res;
}

function hit(r, q) {
  q = String(q || '').trim().toLowerCase();
  if (!q) return true;
  return (r.name + '\n' + r.roleName + '\n' + r.unit).toLowerCase().indexOf(q) >= 0;
}

// mode: 'role' 按岗位（默认）｜'unit' 按单位。搜索时分组随结果收缩，空组不出。
function group(rows, mode, q) {
  const list = (rows || []).filter(r => hit(r, q));
  const map = {}, order = [];
  list.forEach(r => {
    const key = mode === 'unit' ? (r.unit || '未填单位') : r.role;
    if (!map[key]) { map[key] = { key: key, title: mode === 'unit' ? key : r.roleName, items: [] }; order.push(key); }
    map[key].items.push({ uid: r.uid, name: r.name, role: r.role, roleName: r.roleName, unit: r.unit,
      nameP: parts(r.name, q), roleP: parts(r.roleName, q), unitP: parts(r.unit, q) });
  });
  let keys = order;
  if (mode === 'unit') {
    keys = order.slice().sort((a, b) => {
      const ha = HOME.indexOf(a) >= 0 ? 0 : 1, hb = HOME.indexOf(b) >= 0 ? 0 : 1;
      return ha - hb || (a < b ? -1 : a > b ? 1 : 0);
    });
  } else {
    keys = GROUP_ROLES.filter(k => map[k]);
  }
  return keys.map(k => {
    const g = map[k];
    // 问395 G4（问366 定稿 353-02／02b）：组内人员不按姓名字码排，按名单原序；按单位分组时同单位内先岗位次序（领导、库管、物采、业务经理、客户）再原序。
    if (mode === 'unit') {
      g.items = g.items.map((it, i) => ({ it: it, i: i, r: GROUP_ROLES.indexOf(it.role) }))
        .sort((a, b) => a.r - b.r || a.i - b.i).map(x => x.it);
    }
    return g;
  });
}

// 进入代办：记人、切本机视角成对方岗位、清旧意图和缓存、去对方的第一个页签
function enter(u) {
  if (!u || !u.uid) return false;
  const R = require('./role.js');
  if (GROUP_ROLES.indexOf(u.role) < 0) return false;
  try { wx.setStorageSync(KEY, { uid: u.uid, name: u.name, role: u.role, roleName: u.roleName, unit: u.unit, bookAll: u.bookAll === true }); } catch (e) { return false; }
  switchView_(u.role, true);
  return true;
}

// 退出代办：清记录，身份回到运维本人
function leave() {
  try { wx.removeStorageSync(KEY); } catch (e) {}
  switchView_('admin', false);
}

function switchView_(role, preview) {
  const R = require('./role.js');
  R.setRole(role);
  R.setPreview(preview);
  try { require('./intent.js').clearAll(); require('./submitFlow.js').clearFlow(); } catch (e) {}
  try { require('./api.js').dropCache(); } catch (e) {}   // 缓存键不带 asUid，换人必须清，否则看到上一位的数据
  require('./go.js').goFreshHome(role);
}

module.exports = { KEY, GROUP_ROLES, get, asUid, actAdmin, unitOf, toRows, parts, hit, group, enter, leave };
