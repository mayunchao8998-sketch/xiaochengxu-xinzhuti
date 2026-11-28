'use strict';
const D = require('./d7535_q1082_book8');
const { F, live, world, replay } = D;
(async () => {
  const rec = F.makeRec('d7531');
  world();
  await live('sj', null); await live('bb', null);
  const R = await live('jc', rec);
  await replay('jc', rec);
  rec.finish();
})();
