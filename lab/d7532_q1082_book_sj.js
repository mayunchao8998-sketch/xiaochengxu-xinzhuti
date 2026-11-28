'use strict';
const D = require('./d7535_q1082_book8');
const { F, live, world, replay } = D;
(async () => {
  const rec = F.makeRec('d7532');
  world();
  await live('jc', null); await live('bb', null);
  const R = await live('sj', rec);
  await replay('sj', rec);
  rec.finish();
})();
