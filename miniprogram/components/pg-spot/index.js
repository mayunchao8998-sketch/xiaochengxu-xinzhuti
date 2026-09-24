// C2 槽内模块 · 客户现货（2026-09-24，路由表-C2-v2 §一-③④）：原 pages/customer 的逻辑（pages/customer/logic.js）原样挂进 stock 槽。
// 模板 / 样式是 pages/customer 的逐字副本（去掉页内假底栏那一行）——preflight【四十二】比首屏快照、【四十四】比两份模板一致。
// 光斑跟手机倾斜（gx / gy）由宿主页（stock，app.js 给 Page 喂）传进来
// 样式隔离（isolated，口径审查 4）：wxss 第一行 `@import "/app.wxss";` 引全局样式，这一行以下与 pages/customer/index.wxss 逐字一致（【四十四】）
const pagecomp = require('../../utils/pagecomp.js');
const cfg = pagecomp(require('../../pages/customer/logic.js')(), '/pages/customer/index');
delete cfg.data.gx; delete cfg.data.gy;
cfg.properties = { gx: { type: Number, value: 0 }, gy: { type: Number, value: 0 } };
Component(cfg);
