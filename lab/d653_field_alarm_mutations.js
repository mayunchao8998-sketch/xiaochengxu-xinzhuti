'use strict';
const Module = require('module'), fs = require('fs'), path = require('path');
const file = path.resolve(__dirname, '../cloudfunctions/api/fieldreg.js');
const cases = [
  ['丢持久写', 'await db.collection(ALARM_COL).doc(id).set({ data: data });', '/* mutation removed write */'],
  ['冷启动读回内存', 'data: visible.map', 'data: ALARMS.map'],
  ['非运维可查', "actor.role !== 'admin'", 'false'],
  ['失败谎称已落', 'failed++; console.error', 'console.error']
];
(async () => {
  let passed = 0;
  for (const [name, from, to] of cases) {
    const original = Module._extensions['.js']; let hit = false, red = false;
    Module._extensions['.js'] = function (m, f) {
      if (f !== file) return original(m, f);
      const raw = fs.readFileSync(f, 'utf8'); if (!raw.includes(from)) throw Error('ANCHOR_MISSING');
      hit = true; m._compile(raw.replace(from, to), f);
    };
    try { await require('./d651_field_alarm_persistence')(); }
    catch (e) { red = true; console.log('RED', name, e.message); }
    finally { Module._extensions['.js'] = original; delete require.cache[file]; }
    if (hit && red) passed++;
    console.log(name + ' 命中=' + hit + ' 红=' + red);
  }
  console.log('d653：反证通过 ' + passed + '、失败 ' + (cases.length - passed));
  process.exitCode = passed === cases.length ? 0 : 1;
})();
