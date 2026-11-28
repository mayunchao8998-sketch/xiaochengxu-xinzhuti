// 2026-09-28 分包后：app.json 的页面 = pages（主包）+ subpackages 各 root/pages（分包）。演练里凡是要「全部已注册页」的都走这里。
module.exports = function allPages(app) {
  const subs = app.subpackages || app.subPackages || [];
  return (app.pages || []).concat(...subs.map(s => (s.pages || []).map(p => String(s.root).replace(/\/$/, '') + '/' + p)));
};
