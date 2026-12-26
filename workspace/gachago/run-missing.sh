#!/bin/bash
export NODE_PATH="E:/WorkProjects/webbuild-kb/workspace/common"
REPO=/e/WorkProjects/webbuild-kb
cd /e/WorkProjects/webbuild-kb/workspace/gachago
i=0
while read -r u; do
  i=$((i+1))
  out="archive-gachago-miss/u$i"
  mkdir -p archive-gachago-miss
  echo "[$i] $u"
  node "$REPO/thirdparties/UIForge/tools/uiforge-archive.mjs" "$u" --out-dir "$out" --explore --ego >/tmp/gg-miss-$i.log 2>&1
  echo "[$i] done $(grep -c 'recorded' /tmp/gg-miss-$i.log)"
done < urls-missing.txt
