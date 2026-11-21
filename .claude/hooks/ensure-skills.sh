#!/bin/sh
# 会话启动时补装 huashu-art-motion（体积 74MB，不放进仓库）
D="$HOME/.claude/skills/huashu-art-motion"
[ -f "$D/SKILL.md" ] && exit 0
mkdir -p "$HOME/.claude/skills"
git clone --quiet --depth 1 https://github.com/alchaincyf/huashu-art-motion.git "$D" 2>/dev/null && rm -rf "$D/.git"
exit 0
