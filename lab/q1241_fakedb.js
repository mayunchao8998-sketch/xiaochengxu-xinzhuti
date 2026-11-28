// -*- coding: utf-8 -*-
// 问1241 演练辅助：云开发 database 的内存桩（够 expertIngest／briefDesk 用：collection().doc().get/set、where().limit().get、add、createCollection）。
'use strict';
function fakeDb() {
  const S = {};
  const B = c => (S[c] = S[c] || {});
  const clone = x => JSON.parse(JSON.stringify(x));
  // 真库写入时 data 里带 _id 会被拒（不许改 _id）：桩照做，问1241 真跑 500 就是这条
  const strict = d => { if (d && Object.prototype.hasOwnProperty.call(d, '_id')) { const e = new Error('cannot modify _id'); e.errCode = -501007; throw e; } };
  const db = {
    S,
    command: { gt: v => ({ $gt: v }) },
    createCollection: async c => { B(c); },
    collection: c => ({
      doc: id => ({
        get: async () => { if (!B(c)[id]) { const e = new Error('document not exist'); e.errCode = -502004; throw e; } return { data: Object.assign({ _id: id }, clone(B(c)[id])) }; },   // 真库回的文档带 _id
        set: async o => { strict(o.data); B(c)[id] = clone(o.data); return {}; }
      }),
      limit: () => ({ get: async () => ({ data: Object.keys(B(c)).map(k => Object.assign({ _id: k }, clone(B(c)[k]))) }) }),
      add: async o => { strict(o.data); const id = 'a' + Object.keys(B(c)).length; B(c)[id] = clone(o.data); return { _id: id }; },
      where: q => ({ limit: () => ({ get: async () => ({ data: Object.keys(B(c)).map(k => Object.assign({ _id: k }, clone(B(c)[k]))).filter(x => Object.keys(q || {}).every(k => x[k] === q[k])) }) }) })
    })
  };
  return db;
}
module.exports = { fakeDb };
