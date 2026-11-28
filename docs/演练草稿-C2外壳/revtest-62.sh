# 62 反向验证脚本（2026-09-26 设计，从 scratchpad 落进项目，防 /private/tmp 被清）
# 用法：T 指向一个「lab 拷贝 + miniprogram 拷贝（可改）+ cloudfunctions 软链」的临时目录；lab 里放 OLD269.js / OLD259.js（旧版）和新 d269_c2_shell.js、d259_c13_nav.js、rtguard.js
# 每一行 run 往 miniprogram 拷贝里注入一处故障，跑新旧两版，看红不红，跑完还原
T=${T:?请先 export T=临时目录/mut}; ORIG=/Users/machao/Desktop/小程序-新主体/miniprogram; cd $T/lab
X=$T/x.out; Y=$T/y.out
run(){ name=$1; f=$2; perl -0pi -e "$3" ../miniprogram/$f; cmp -s $ORIG/$f ../miniprogram/$f && [ "$name" != M0基线 ] && echo "!! $name 未改到"; node OLD269.js >$X 2>&1; a=$?; node d269_c2_shell.js >$T/n.out 2>&1; n=$?; node OLD259.js >$Y 2>&1; b=$?; D259_N10_FLOOR=75 node d259_c13_nav.js >$T/z.out 2>&1; c=$?; echo "$name  旧d269 exit=$a ($(grep -c '❌' $X) 红)  旧d259 exit=$b ($(grep -c "❌" $Y) 红)  │新 d269/d259 → 新d269 exit=$n ($(grep -c "❌" $T/n.out) 红) 新d259 exit=$c ($(grep -c "❌" $T/z.out) 红)"; grep -h '❌' $T/n.out $T/z.out | head -3 | cut -c1-170; cp $ORIG/$f ../miniprogram/$f; }
run M0基线 app.json 's/^//'
run M1_审批页onShow一上来就崩 pages/planapprove/index.js 's/onShow\(\) \{/onShow() { this.__boom.x;/'
run M2_流水进详情路径拼错 pages/list/index.js "s#/pages/detail/index\?id=#/pages/detial/index?id=#g"
run M3_流水页签路径拼错 utils/role.js "s#flow:      \{ path: '/pages/list/index'#flow:      { path: '/pages/lsit/index'#"
run M4_switchTab到不存在的页 pages/list/index.js "s#go\('switchTab', '/pages/planexport/index'#go('switchTab', '/pages/planexprot/index'#"
run M5_goTab到非页签页 pages/myplan/index.js "s#(mode: 'mine' \} : null; \} catch \(e\) \{\}[^\n]*\n    require\('../../utils/go.js'\).goTab\()'/pages/plan/index'#\\1'/pages/detail/index'#"
run C1对照_去掉from pages/list/index.js "s#&from=list', \{ what: '单据详情', hard: true \}\); return;#', { what: '单据详情', hard: true }); return;#"
run C2对照_qFlow不调 pages/list/index.js "s#call\('qFlow', \{ start: start, end: end, page: this.data.page \}\)#Promise.resolve([])#"
run M1b_审批页onShow末尾崩 pages/planapprove/index.js 's/this\._live = live\.start\(\(\) => this\.load\(null, true\)\);\n  \},/this._live = live.start(() => this.load(null, true)); this.__boom.x;\n  },/'
run M7_流水页取数形状写错 pages/list/index.js 's/const rows = \(data \|\| \[\]\)\.map\(fmt\);/const rows = data.rows.map(fmt);/'
run M8_审批页失败不给话 pages/planapprove/index.js "s/this\.setData\(\{ loading: false, error: true \}\); if \(!silent\) alert\('读取失败', err\);/this.setData({ loading: false });/"
