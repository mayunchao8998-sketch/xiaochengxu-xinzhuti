'use strict';
const D = require('./d7535_q1082_book8');
const { F, live, world, replay } = D;
(async () => {
  const rec = F.makeRec('d7533');
  world();
  await live('jc', null); await live('sj', null);
  const R = await live('bb', rec);
  await replay('bb', rec);
  rec.finish();
})();
