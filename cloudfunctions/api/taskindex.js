'use strict';
// 只读聚合与分页，不访问 SDK、不写业务。授权投影由 api 身份层注入。
const crypto = require('crypto');
const fieldreg = require('./fieldreg');
const GROUPS = ['mine', 'waiting', 'started', 'completed', 'exception'];
const FIELDS = ['taskType', 'objectId', 'status', 'statusLabel', 'ownerRole', 'nextAction', 'parent', 'rev', 'tag', 'title', 'party', 'spec', 'tons', 'trucks', 'day', 'nextLabel', 'reason', 'gap'];
const hash = x => crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
function key(row) { return row.taskType + '\u0000' + row.objectId; }
function stable(a, b) { return key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0; }
function pick(row, me) { const out = {}; for (const k of FIELDS) out[k] = row[k] === undefined ? (k === 'rev' ? 0 : '') : row[k]; if (Number.isInteger(row.waitH) && row.waitH > 0) out.waitH = row.waitH; if (Number.isSafeInteger(row.amtFen)) out.amtFen = row.amtFen; if (Number.isSafeInteger(row.grossFen)) out.grossFen = row.grossFen; return fieldreg.guard('task', me.role, out, { actor: me, action: 'qTaskIndex' }); }
async function build(me, event, sources) {
  const limit = event.limit === undefined ? 50 : event.limit;
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw Error('TASK_LIMIT');
  const requested = event.group || '';
  if (requested && !GROUPS.includes(requested)) throw Error('TASK_GROUP');
  let cursor;
  if (event.cursor) {
    if (!requested || typeof event.cursor !== 'string' || event.cursor.length > 2048) throw Error('TASK_CURSOR');
    try { cursor = JSON.parse(Buffer.from(event.cursor, 'base64').toString('utf8')); } catch (e) { throw Error('TASK_CURSOR'); }
    if (!cursor || cursor.group !== requested || typeof cursor.version !== 'string' || typeof cursor.after !== 'string') throw Error('TASK_CURSOR');
  }
  const bins = Object.fromEntries(GROUPS.map(g => [g, []]));
  const errors = Object.fromEntries(GROUPS.map(g => [g, []]));
  const noSource = [], measurements = []; let position = 0, inFlight = 0, peak = 0;
  // 三路并发硬上限；本地测量不当云端性能，不加缓存或额外持久化。
  async function worker() {
    while (position < sources.length) {
      const source = sources[position++], began = Date.now();
      inFlight++; peak = Math.max(peak, inFlight);
      const local = Object.fromEntries(GROUPS.map(g => [g, []]));
      try {
        const rows = await source.read();
        if (!Array.isArray(rows)) throw Error('TASK_SOURCE_INCOMPLETE');
        for (const record of rows) {
          const row = await source.project(record);
          if (!row) continue; // 无权不出、不计数，不能先计全库再裁剪。
          if (row.noSource) { noSource.push(source.name); continue; }
          if (typeof row.taskType !== 'string' || !row.taskType || typeof row.objectId !== 'string' || !row.objectId) throw Error('TASK_ROW');
          const dto = pick(row, me);
          if (row.own === true) local.started.push(dto);
          if (row.done === true) local.completed.push(dto);
          else {
            if (row.exception === true) local.exception.push(dto);
            if (row.ownerRole === me.role && row.actionable === true) local.mine.push(dto);
            else if (row.ownerRole && row.ownerRole !== me.role) local.waiting.push(dto);
          }
        }
        // 一份来源全部成功后才入组，不泄漏失败前读到的半截。
        for (const group of GROUPS) bins[group].push(...local[group]);
      } catch (e) {
        for (const group of source.groups || GROUPS) errors[group].push(source.name);
      } finally { inFlight--; measurements.push({ source: source.name, elapsedMs: Date.now() - began }); }
    }
  }
  await Promise.all([worker(), worker(), worker()]);
  const groups = {};
  for (const group of GROUPS) {
    if (errors[group].length) { groups[group] = { state: 'unknown', count: null, rows: null, nextCursor: '', failures: [...new Set(errors[group])].sort() }; continue; }
    const list = bins[group].sort(stable);
    if (new Set(list.map(key)).size !== list.length) throw Error('TASK_DUPLICATE_ID');
    const version = hash([me._openid, me.role, group, list]);
    if (cursor && group === requested && cursor.version !== version) throw Error('TASK_SNAPSHOT_CHANGED');
    const remaining = cursor && group === requested ? list.filter(r => key(r) > cursor.after) : list;
    const rows = remaining.slice(0, limit);
    const nextCursor = remaining.length > limit ? Buffer.from(JSON.stringify({ group, version, after: key(rows[rows.length - 1]) })).toString('base64') : '';
    groups[group] = { state: list.length ? 'ready' : 'empty', count: list.length, rows, nextCursor, version };
  }
  return { groups, noSource: [...new Set(noSource)].sort(), measured: { peakConcurrency: peak, sources: measurements.sort((a, b) => a.source < b.source ? -1 : 1) } };
}
module.exports = { build, GROUPS, FIELDS };
