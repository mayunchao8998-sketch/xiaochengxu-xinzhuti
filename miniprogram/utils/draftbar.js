// 草稿恢复条 / 清掉撤销 / 离开提醒（2026-09-24 第 1-2 批 F4，规格-F3F4 §81，审核认可）。提计划、入库、客户存货、改单申请、账号资料几页共用。
// 规格：回到表单照样恢复 → 表单顶灰底条「接着填 · HH:MM 存的，N 车」+「清掉」；一动手输入就收起；
//   「清掉」→ 表单回空白、草稿删掉、不二次确认，条变「已清掉 · 撤销」3 秒；不弹 toast。
//   离开：切页签问 canLeave()（有没存的改动弹「保存草稿 / 放弃」，取消 = 继续编辑）；原生返回有没存的改动时开 enableAlertBeforeUnload，存好后关。
// 页面接法：data 里放 draftBar: ''、undoBar: false；onLoad 调 attach；恢复处调 show(pg, d)；saveDraft 存完调 saved(pg)；
//   页面方法 draftClear / undoClear / canLeave 各一行转过来（wxml 的 bindtap 只认页面自己的方法）；
//   输入停 1 秒自动存由页面的 _draftEdit 做（setTimeout(this.saveDraft…, 1000)），这里只管条和提醒。
const draft = require('./draft.js');
const UNDO_MS = 3000;

function hhmm(t) {
  const d = new Date(Number(t) || Date.now());
  const p = n => (n < 10 ? '0' : '') + n;
  return p(d.getHours()) + ':' + p(d.getMinutes());
}
function clone(v) { return v === undefined ? '' : JSON.parse(JSON.stringify(v)); }
function muted(pg, obj, cb) { pg.__draftMute = (pg.__draftMute || 0) + 1; try { pg.setData(obj, cb); } finally { pg.__draftMute--; } }

// opt：{ count(d) → 条上「，N 车」那段（可不给），after() → 恢复 / 清掉 / 撤销后重算合计之类（可不给），
//        entry() → 清掉时在空白表单上再按一遍的入口值（进页后才定的锁货入口、默认日期；可不给），stamp() → 撤销重存时附带的字段（可不给） }
function attach(pg, key, keys, opt) {
  // 空白表单：进页时这几项的样子（入口参数已经按进来，清掉回到的就是它）
  const blank = {};
  keys.forEach(function (k) { blank[k] = clone(pg.data[k]); });
  pg.__db = { key: key, keys: keys, opt: opt || {}, blank: blank, dirty: false, snap: null, t: null };
  draft.watch(pg, keys, function () { if (typeof this._draftEdit === 'function') this._draftEdit(); });
}
function after(pg) { const f = pg.__db && pg.__db.opt.after; if (typeof f === 'function') f.call(pg); }
// 恢复：照样填回去，出条（不弹 toast）
function show(pg, d) {
  const db = pg.__db; if (!db || !d) return;
  muted(pg, d, function () { after(pg); });
  const n = typeof db.opt.count === 'function' ? db.opt.count(d) : '';
  pg.setData({ draftBar: '接着填 · ' + hhmm(draft.savedAt(db.key)) + ' 存的' + (n ? '，' + n : ''), undoBar: false });
}
// 动手改了：收起恢复条；有没存的改动 → 原生返回先提醒
function edit(pg) {
  const db = pg.__db; if (!db) return;
  db.dirty = true;
  if (pg.data.draftBar) pg.setData({ draftBar: '' });
  // 2026-09-24 返修 7（审核 5a-7）：字照规格原文
  try { if (wx.enableAlertBeforeUnload) wx.enableAlertBeforeUnload({ message: '这张申请还没提交，草稿会保存' }); } catch (e) {}
}
// 存好了：没有没存的改动了，关提醒
function saved(pg) {
  const db = pg.__db; if (!db) return;
  db.dirty = false;
  try { if (wx.disableAlertBeforeUnload) wx.disableAlertBeforeUnload(); } catch (e) {}
}
// 清掉：表单回空白、草稿删掉，不二次确认；3 秒内可撤销
function clear(pg) {
  const db = pg.__db; if (!db) return;
  if (pg._dt) { clearTimeout(pg._dt); pg._dt = null; }   // 还没落地的那次自动存也不要了
  db.snap = draft.pick(pg.data, db.keys);
  draft.clear(db.key);
  // 2026-09-24 返修 4（审核 5a-4）：入口意图（锁货入口、默认日期）是进页以后才按上的，清掉回空白后按页面给的 entry() 再按一遍
  muted(pg, Object.assign(clone(db.blank), typeof db.opt.entry === 'function' ? (db.opt.entry.call(pg) || {}) : {}), function () { after(pg); });
  saved(pg);
  pg.setData({ draftBar: '', undoBar: true });
  if (db.t) clearTimeout(db.t);
  db.t = setTimeout(function () { db.snap = null; db.t = null; pg.setData({ undoBar: false }); }, UNDO_MS);
}
function undo(pg) {
  const db = pg.__db; if (!db || !db.snap) return;
  if (db.t) { clearTimeout(db.t); db.t = null; }
  const s = db.snap; db.snap = null;
  muted(pg, s, function () { after(pg); });
  draft.save(db.key, Object.assign({}, s, typeof db.opt.stamp === 'function' ? (db.opt.stamp.call(pg) || {}) : {}));   // 2026-09-24 返修 5：撤销后重存也带页面要的戳（改单申请的 rev）
  pg.setData({ undoBar: false });
}
// 切页签前问：没有没存的改动直接放行（true）；有 → 弹「保存草稿 / 放弃」，取消 = 继续编辑；选了再 done() 走
function canLeave(pg, done) {
  const db = pg.__db;
  if (!db || !db.dirty) return true;
  // 2026-09-24 返修 7（审核 5a-7）：三个选项照规格原文「保存草稿 / 继续编辑 / 放弃」；继续编辑 = 留在本页
  wx.showActionSheet({ itemList: ['保存草稿', '继续编辑', '放弃'], success: function (r) {
    if (r.tapIndex === 1) return;
    if (r.tapIndex === 0) { if (typeof pg.saveDraft === 'function') pg.saveDraft(); }
    else { if (pg._dt) { clearTimeout(pg._dt); pg._dt = null; } draft.clear(db.key); saved(pg); }
    if (typeof done === 'function') done();
  } });
  return false;
}
// 程序自己写（进页默认值、提交成功后的重置）：不算「动手改了」——不收恢复条、不触发自动存
function quiet(pg, obj, cb) { muted(pg, obj, cb); }
module.exports = { quiet: quiet, attach: attach, show: show, edit: edit, saved: saved, clear: clear, undo: undo, canLeave: canLeave, hhmm: hhmm };
