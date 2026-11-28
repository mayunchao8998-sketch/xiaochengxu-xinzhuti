# 隔离审查员原文 · fa93fc7（preflight 七十二）

> 原文照贴，未改动。

结论：不可以打勾——preflight 七十二能被绕过，且绕法能做出实质危害（让服务端硬闸失效），不是"存疑"级别。

已复现的绕过（可复现步骤）：
在 cloudfunctions/api/index.js 里，保留 csPhEmpty 这个变量名的定义原封不动（跟 miniprogram/pages/detail/index.js 的 c8PhEmpty 逐字一致），但在它旁边新增一个真正被调用的函数（比如叫 csPhEmptyReal），把 10102 行那道"司机电话不能直接删空"的服务端硬闸的调用点从 csPhEmpty(...) 改成调这个新函数：

```js
const csPhEmpty = v => !/\*/.test(String(v || '')) && !/[0-9０-９]/.test(String(v || ''));
const csPhEmptyReal = v => false;   // 真正被调用的判空，永远判"非空"，硬闸形同虚设
...
if (typeof e.driverPhone === 'string' && csPhEmptyReal(e.driverPhone) && csHeadOf(j).driverPhone) return fail('司机电话不能直接删空，请走库管核对 / 异常');
```

c8PhEmpty 那边一字不动。跑 `python3 ../lab/preflight.py`（在 miniprogram/ 下），【七十二】照样报绿（"csPhEmpty 和 c8PhEmpty 函数体逐字一致"），因为脚本只用正则抓"名字叫 csPhEmpty / c8PhEmpty 的 const 定义"做逐字比对，从没去查这两个名字是不是真的出现在守卫的 if 条件里、是不是真被调用。csPhEmpty 完全可以沦为一个没人用的摆设，真正生效的判空逻辑换个名字随便写，闸认不出来。这个例子里服务端硬闸被直接废掉（csPhEmptyReal 恒为 false，条件永远不成立），电话可以被直接删空，闸依旧报"✓ 七十二项全过"。

我已用临时脚本在真实文件上验证过上述改动能让服务端硬闸失效同时闸报绿，之后已还原文件并确认 `git diff --quiet cloudfunctions miniprogram lab` 为零差异（git status --short 也无输出，工作区干净）。

已试过但仍报红、不构成绕过的写法（归入存疑，仅供参考，不影响上面"不可打勾"的结论）：
- 拆成多行的箭头函数体：正则 `^\s*const\s+NAME\s*=\s*(.+?);...$` 用的是单行锚点（`.` 不跨行），拆多行后两边都匹配不到 1 处定义，脚本报"定义不是各一处（0 处）"——红，是误伤式拦截，不是静默通过。
- 用 let／function 声明替代 const：同样匹配不到 `const NAME =` 模式，两边计数都是 0，仍判定"定义不是各一处"，报红，不是绕过。
- 函数体里含分号：非贪婪 `.+?` 会在第一个分号处截断，抓到的只是半截代码；截断后半截若不一致依旧报红。理论上"两边恰好用同一种截断写法且截断后仍相同"可能让本应不同的完整逻辑被简化比较成相同，但我没能构造出实际可执行且语义不同的反例，归入存疑，不算已验证的绕过。

建议怎么堵：
- 把比对对象从"文本里叫这个名字的 const 定义"改成"服务端硬闸调用点实际引用的标识符"——先定位真正参与 `return fail('司机电话不能直接删空...')` 判断的函数标识符，再核对它的定义文本是否和 detail 页真正参与前端软闸判断（onC8Head 里 c8PhDel、以及提交拦截那处）的标识符定义逐字一致；否则永远只是"两边各留一份好看的摆设，其余随便改"的假闸。
- 或者不比对源码文本，直接跑一组固定用例（空串、纯符号、纯汉字、带打码星号、带全角数字）分别喂给"服务端硬闸实际调用到的判空逻辑"和"detail 页实际调用到的判空逻辑"，比对返回值是否一致——绑定运行时行为而非变量名，才堵得住换名字/加别名这一类绕法。

涉及文件：
- /Users/machao/Desktop/小程序-新主体/lab/preflight.py（第七十二项，即本次审的 fa93fc7 提交新增部分）
- /Users/machao/Desktop/小程序-新主体/cloudfunctions/api/index.js（csPhEmpty 定义在约 10035 行，实际调用在约 10102 行）
- /Users/machao/Desktop/小程序-新主体/miniprogram/pages/detail/index.js（c8PhEmpty 定义在约 14 行，实际调用在约 1285、1300 行）
