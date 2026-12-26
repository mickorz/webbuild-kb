#!/bin/bash
export NODE_PATH="E:/WorkProjects/webbuild-kb/workspace/common"
REPO=/e/WorkProjects/webbuild-kb
cd /e/WorkProjects/webbuild-kb/workspace/gachago
n=0
while read -r u; do
  n=$((n+1))
  out="archive-gachago-lang/$n"
  node "$REPO/thirdparties/UIForge/tools/uiforge-archive.mjs" "$u" --out-dir "$out" --explore --ego >/tmp/gg-lang-$n.log 2>&1
  echo "$n $( [ -f "$out/index.json" ] && node -e "const j=require('./$out/index.json');console.log((j.entries||j).length)" || echo 0) $u"
done < /tmp/gg-lang.txt
