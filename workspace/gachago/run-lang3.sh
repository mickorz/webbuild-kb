#!/bin/bash
export NODE_PATH="E:/WorkProjects/webbuild-kb/workspace/common"
REPO=/e/WorkProjects/webbuild-kb
cd /e/WorkProjects/webbuild-kb/workspace/gachago
n=2
for u in https://www.gachago.net/ko https://www.gachago.net/th https://www.gachago.net/zh-tw; do
  n=$((n+1))
  out="archive-gachago-lang/$n"
  node "$REPO/thirdparties/UIForge/tools/uiforge-archive.mjs" "$u" --out-dir "$out" --ego >/tmp/gg-lang-$n.log 2>&1
  echo "$n $( [ -f "$out/index.json" ] && node -e "const j=require('./$out/index.json');console.log((j.entries||j).length)" || echo 0) $u"
done
