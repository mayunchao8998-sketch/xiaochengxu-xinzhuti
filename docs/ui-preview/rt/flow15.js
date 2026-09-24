module.exports = {
  title: 'welcome 开屏',
  intro: '<div class="x-intro"><h1>welcome 开屏</h1></div>',
  rows: [
    ['welcome 正常', '2.8 秒后跳走', 'a', [['welcome', '正常']]],
    ['welcome 断网', '判不出身份', 'b', [['welcome', '断网']]],
  ],
  a: { todo:0, welcome: { nav:'', data: { gx:0, gy:0, go:false, netErr:false } } },
  b: { todo:0, welcome: { nav:'', data: { gx:0, gy:0, go:false, netErr:true } } },
};
