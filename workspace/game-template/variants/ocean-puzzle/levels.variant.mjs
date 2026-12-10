// ocean-puzzle 变体关卡定义（GTA-3 Batch 2 演示：5 关海洋像素画）
// build() 只引用原游戏全局画图原语（mkGrid/paint/outline/inE/inTri/hash），无模块私有闭包。
// 条目形态与原作 FOODS 一致：tier 在 diff.tier，tray 与盒子由 tryBuild 的 peel 计划器自动生成并自验可解。

export const LEVELS = [
  // 1. 小丑鱼（入门）：橙身白纹，深海蓝底
  { id: 'clownfish', name: '小丑鱼', diff: { tier: 'intro', seed: 101 }, pal: { b: '#123f66', o: '#ff7f2a', w: '#fff6e8', B: '#1c2b38', k: '#08131e' }, chunk: [12, 22], hidden: 0,
    build() { const g = mkGrid(18, 14, 'b');
      paint(g, (x, y) => inE(x, y, 8.5, 7, 6, 4.2) ? 'o' : 0);
      paint(g, (x, y) => inE(x, y, 8.5, 7, 6, 4.2) && (x % 6 === 3 || x % 6 === 4) ? 'w' : 0);
      paint(g, (x, y) => inTri(x, y, [13.5, 7], [17.5, 3.5], [17.5, 10.5]) ? 'o' : 0);
      paint(g, (x, y) => inTri(x, y, [13.5, 7], [17.5, 3.5], [17.5, 10.5]) && ((x + y) % 4 === 0) ? 'w' : 0);
      paint(g, (x, y) => inE(x, y, 5.5, 5.8, 1.1, 1.1) ? 'B' : 0);
      outline(g, ['b'], 'k'); return g; } },

  // 2. 海星（普通）：五臂星形，沙底
  { id: 'starfish', name: '海星', diff: { tier: 'normal', seed: 202 }, pal: { b: '#d9c489', r: '#e8553f', y: '#ffd24a', k: '#4a2a1a' }, chunk: [10, 22], hidden: 0.1,
    build() { const g = mkGrid(16, 16, 'b');
      paint(g, (x, y) => inE(x, y, 8, 8, 2.6, 2.6) ? 'r' : 0);
      paint(g, (x, y) => inE(x, y, 8, 4.4, 1.7, 3) ? 'r' : 0);
      paint(g, (x, y) => inE(x, y, 8, 11.6, 1.7, 3) ? 'r' : 0);
      paint(g, (x, y) => inE(x, y, 4.2, 6.4, 2.6, 1.7) ? 'r' : 0);
      paint(g, (x, y) => inE(x, y, 11.8, 6.4, 2.6, 1.7) ? 'r' : 0);
      paint(g, (x, y) => inE(x, y, 4.4, 10.2, 2.2, 1.6) ? 'r' : 0);
      paint(g, (x, y) => inE(x, y, 11.6, 10.2, 2.2, 1.6) ? 'r' : 0);
      paint(g, (x, y, v) => v === 'r' && hash(x, y) % 5 === 0 ? 'y' : 0);
      outline(g, ['b'], 'k'); return g; } },

  // 3. 水母（普通）：粉伞青须
  { id: 'jellyfish', name: '水母', diff: { tier: 'normal', seed: 303 }, pal: { b: '#0e2f4a', p: '#e88ab8', w: '#f4fbff', c: '#4fd4d4', k: '#071726' }, chunk: [10, 24], hidden: 0.1,
    build() { const g = mkGrid(16, 18, 'b');
      paint(g, (x, y) => inE(x, y, 8, 6, 6, 4.4) && y <= 6 ? 'p' : 0);
      paint(g, (x, y) => inE(x, y, 8, 6, 6, 4.4) && y <= 6 && (x + y) % 6 === 0 ? 'w' : 0);
      paint(g, (x, y) => ((x === 5 || x === 8 || x === 11) && y > 8 && y < 16) ? 'c' : 0);
      paint(g, (x, y) => ((x === 6 || x === 9) && y > 9 && y < 14) ? 'c' : 0);
      outline(g, ['b'], 'k'); return g; } },

  // 4. 螃蟹（普通）：红身双钳
  { id: 'crab', name: '螃蟹', diff: { tier: 'normal', seed: 404 }, pal: { b: '#e8d9a8', r: '#d43a2a', w: '#fff', B: '#26140c', k: '#3a1c10' }, chunk: [10, 22], hidden: 0.1,
    build() { const g = mkGrid(18, 14, 'b');
      paint(g, (x, y) => inE(x, y, 9, 8, 5, 3.4) ? 'r' : 0);
      paint(g, (x, y) => inE(x, y, 3, 4.8, 2, 1.6) || inE(x, y, 15, 4.8, 2, 1.6) ? 'r' : 0);
      paint(g, (x, y) => inTri(x, y, [4.5, 6.5], [6.5, 7.5], [5.5, 5.5]) ? 'r' : 0);
      paint(g, (x, y) => inTri(x, y, [13.5, 6.5], [11.5, 7.5], [12.5, 5.5]) ? 'r' : 0);
      paint(g, (x, y) => inE(x, y, 7.2, 6.6, 0.9, 0.9) || inE(x, y, 10.8, 6.6, 0.9, 0.9) ? 'w' : 0);
      paint(g, (x, y) => inE(x, y, 7.2, 6.6, 0.45, 0.45) || inE(x, y, 10.8, 6.6, 0.45, 0.45) ? 'B' : 0);
      outline(g, ['b'], 'k'); return g; } },

  // 5. 蓝吊鱼（普通）：蓝身黄纹黄尾
  { id: 'tangfish', name: '蓝吊鱼', diff: { tier: 'normal', seed: 505 }, pal: { b: '#0e3a5c', B: '#2a7fd4', y: '#ffd24a', w: '#eaf6ff', k: '#061626' }, chunk: [12, 26], hidden: 0.1,
    build() { const g = mkGrid(20, 14, 'b');
      paint(g, (x, y) => inE(x, y, 8.5, 7, 6.5, 4.2) ? 'B' : 0);
      paint(g, (x, y) => inTri(x, y, [14.5, 7], [19.5, 3.5], [19.5, 10.5]) ? 'y' : 0);
      paint(g, (x, y) => inE(x, y, 8.5, 7, 6.5, 4.2) && x % 5 === 2 ? 'y' : 0);
      paint(g, (x, y) => inE(x, y, 4.8, 5.6, 1.2, 1.2) ? 'w' : 0);
      paint(g, (x, y) => inE(x, y, 4.8, 5.6, 0.6, 0.6) ? 'k' : 0);
      outline(g, ['b'], 'k'); return g; } },

  // 6. 河豚（普通）：圆身短尾
  { id: 'pufferfish', name: '河豚', diff: { tier: 'normal', seed: 606 }, pal: { b: '#d8e8f0', y: '#f2c94c', o: '#e8833a', w: '#fff', k: '#3a2a18' }, chunk: [10, 20], hidden: 0.1,
    build() { const g = mkGrid(16, 16, 'b');
      paint(g, (x, y) => inE(x, y, 8, 8, 5.2, 5.2) ? 'y' : 0);
      paint(g, (x, y) => inTri(x, y, [14, 8], [16, 5], [16, 11]) ? 'o' : 0);
      paint(g, (x, y) => inE(x, y, 8, 8, 5.2, 5.2) && (x + y) % 5 === 0 ? 'o' : 0);
      paint(g, (x, y) => inE(x, y, 6, 6.5, 1, 1) ? 'w' : 0);
      paint(g, (x, y) => inE(x, y, 6, 6.5, 0.5, 0.5) ? 'k' : 0);
      outline(g, ['b'], 'k'); return g; } },

  // 7. 海马（普通）：S 形立身
  { id: 'seahorse', name: '海马', diff: { tier: 'normal', seed: 707 }, pal: { b: '#cfe4d8', g: '#3a9d6e', G: '#1f6e4a', y: '#ffd24a', k: '#14301f' }, chunk: [10, 18], hidden: 0.1,
    build() { const g = mkGrid(14, 18, 'b');
      paint(g, (x, y) => inE(x, y, 7, 5, 3, 3.4) ? 'g' : 0);
      paint(g, (x, y) => inE(x, y, 7, 11, 2, 5) ? 'g' : 0);
      paint(g, (x, y) => inE(x, y, 6.5, 4, 1.6, 1.6) ? 'y' : 0);
      paint(g, (x, y) => inE(x, y, 7.5, 15, 1.4, 2.4) ? 'G' : 0);
      outline(g, ['b'], 'k'); return g; } },

  // 8. 章鱼（普通）：圆头垂须
  { id: 'octopus', name: '章鱼', diff: { tier: 'normal', seed: 808 }, pal: { b: '#e4d4ec', p: '#a2489a', P: '#6e2a68', w: '#fff', k: '#2a0e26' }, chunk: [10, 22], hidden: 0.1,
    build() { const g = mkGrid(16, 16, 'b');
      paint(g, (x, y) => inE(x, y, 8, 6, 5, 4) ? 'p' : 0);
      for (const [cx, cy] of [[4, 11], [6.5, 12], [9.5, 12], [12, 11]]) paint(g, (x, y) => inE(x, y, cx, cy, 1.3, 3) ? 'p' : 0);
      paint(g, (x, y) => inE(x, y, 6.3, 5.5, 1, 1) || inE(x, y, 9.7, 5.5, 1, 1) ? 'w' : 0);
      paint(g, (x, y) => inE(x, y, 6.3, 5.5, 0.5, 0.5) || inE(x, y, 9.7, 5.5, 0.5, 0.5) ? 'k' : 0);
      outline(g, ['b'], 'k'); return g; } },

  // 9. 海龟（普通）：绿壳纹路
  { id: 'seaturtle', name: '海龟', diff: { tier: 'normal', seed: 909 }, pal: { b: '#bcd8d0', g: '#4a9e58', G: '#2a6e38', y: '#e8d48a', k: '#17331c' }, chunk: [12, 24], hidden: 0.1,
    build() { const g = mkGrid(18, 14, 'b');
      paint(g, (x, y) => inE(x, y, 8, 7, 5.5, 4) ? 'g' : 0);
      paint(g, (x, y) => inE(x, y, 8, 7, 5.5, 4) && (x % 4 === 1 || y % 4 === 1) ? 'G' : 0);
      paint(g, (x, y) => inE(x, y, 2.5, 8, 2.4, 1.8) ? 'g' : 0);
      paint(g, (x, y) => inE(x, y, 13.5, 8, 2, 1.6) ? 'y' : 0);
      paint(g, (x, y) => inE(x, y, 13.8, 7.5, 0.7, 0.7) ? 'k' : 0);
      outline(g, ['b'], 'k'); return g; } },

  // 10. 神仙鱼（普通）：高身长鳍
  { id: 'angelfish', name: '神仙鱼', diff: { tier: 'normal', seed: 1010 }, pal: { b: '#e8ecf4', s: '#5a7ea8', y: '#ffd76a', w: '#fff', k: '#1c2c3e' }, chunk: [10, 20], hidden: 0.1,
    build() { const g = mkGrid(16, 18, 'b');
      paint(g, (x, y) => inTri(x, y, [8, 3.5], [4, 12], [12, 12]) ? 's' : 0);
      paint(g, (x, y) => inTri(x, y, [8, 3.5], [4, 12], [12, 12]) && x % 4 === 1 ? 'y' : 0);
      paint(g, (x, y) => inE(x, y, 3, 8, 1.8, 2.6) || inE(x, y, 13, 8, 1.8, 2.6) ? 'y' : 0);
      paint(g, (x, y) => inE(x, y, 7, 5.5, 0.9, 0.9) ? 'w' : 0);
      paint(g, (x, y) => inE(x, y, 7, 5.5, 0.45, 0.45) ? 'k' : 0);
      outline(g, ['b'], 'k'); return g; } },

  // 11. 小鲸鱼（普通）
  { id: 'whale', name: '小鲸鱼', diff: { tier: 'normal', seed: 1111 }, pal: { b: '#cfe0f4', B: '#3a6ea8', C: '#7fb2e0', w: '#fff', k: '#10243c' }, chunk: [12, 26], hidden: 0.1,
    build() { const g = mkGrid(20, 12, 'b');
      paint(g, (x, y) => inE(x, y, 8, 7, 7, 3.6) ? 'B' : 0);
      paint(g, (x, y) => inTri(x, y, [15.5, 7], [19.5, 3], [19.5, 11]) ? 'C' : 0);
      paint(g, (x, y) => inE(x, y, 3.5, 7.5, 0.9, 0.9) ? 'w' : 0);
      paint(g, (x, y) => inE(x, y, 3.5, 7.5, 0.45, 0.45) ? 'k' : 0);
      paint(g, (x, y) => x <= 2 && (y === 2 || y === 3) ? 'C' : 0);
      outline(g, ['b'], 'k'); return g; } },

  // 12. 狮子鱼（普通）：条纹长鳍
  { id: 'lionfish', name: '狮子鱼', diff: { tier: 'normal', seed: 1212 }, pal: { b: '#f0e4dc', r: '#c43c30', w: '#fff', k: '#33120e' }, chunk: [10, 20], hidden: 0.1,
    build() { const g = mkGrid(16, 14, 'b');
      paint(g, (x, y) => inE(x, y, 8, 7, 5, 4) ? 'r' : 0);
      paint(g, (x, y) => inE(x, y, 8, 7, 5, 4) && (x + y) % 4 === 0 ? 'w' : 0);
      for (const [cx, cy] of [[3, 3], [6, 2], [10, 2], [13, 3]]) paint(g, (x, y) => inE(x, y, cx, cy, 0.9, 3) ? 'r' : 0);
      paint(g, (x, y) => inE(x, y, 6.2, 6, 0.9, 0.9) ? 'w' : 0);
      outline(g, ['b'], 'k'); return g; } },

  // 13. 海鳗（普通）：波浪长身
  { id: 'moray', name: '海鳗', diff: { tier: 'normal', seed: 1313 }, pal: { b: '#d8e4dc', g: '#5a8a3a', y: '#d8c84a', k: '#1c2e12' }, chunk: [10, 20], hidden: 0.1,
    build() { const g = mkGrid(20, 12, 'b');
      paint(g, (x, y) => Math.abs(y + 0.5 - (6 + Math.sin((x + 0.5) / 3.2) * 2.6)) < 1.6 ? 'g' : 0);
      paint(g, (x, y) => Math.abs(y + 0.5 - (6 + Math.sin((x + 0.5) / 3.2) * 2.6)) < 1.6 && x % 4 === 2 ? 'y' : 0);
      paint(g, (x, y) => inE(x, y, 3, 4.2, 0.7, 0.7) ? 'k' : 0);
      outline(g, ['b'], 'k'); return g; } },

  // 14. 对虾（普通）
  { id: 'shrimp', name: '对虾', diff: { tier: 'normal', seed: 1414 }, pal: { b: '#e4ecf0', o: '#e8703a', O: '#b84a20', w: '#fff', k: '#33140a' }, chunk: [10, 18], hidden: 0.1,
    build() { const g = mkGrid(16, 14, 'b');
      paint(g, (x, y) => inE(x, y, 9, 8, 4.6, 3.4) ? 'o' : 0);
      paint(g, (x, y) => inTri(x, y, [4, 4], [7, 6.5], [6, 8]) ? 'O' : 0);
      paint(g, (x, y) => inE(x, y, 9, 8, 4.6, 3.4) && (x - y + 20) % 5 === 0 ? 'O' : 0);
      for (const cx of [5.5, 7, 8.5]) paint(g, (x, y) => Math.abs(x - cx) < 0.7 && y > 3 && y < 6.5 ? 'O' : 0);
      paint(g, (x, y) => inE(x, y, 6.4, 7.2, 0.8, 0.8) ? 'w' : 0);
      outline(g, ['b'], 'k'); return g; } },

  // 15. 鱿鱼（普通）：长身双鳍
  { id: 'squid', name: '鱿鱼', diff: { tier: 'normal', seed: 1515 }, pal: { b: '#e8e0f0', p: '#c46ab0', P: '#8a3a7e', w: '#fff', k: '#2a1226' }, chunk: [10, 20], hidden: 0.1,
    build() { const g = mkGrid(14, 18, 'b');
      paint(g, (x, y) => inTri(x, y, [7, 2], [4.5, 7], [9.5, 7]) ? 'p' : 0);
      paint(g, (x, y) => inE(x, y, 7, 10.5, 2.2, 3.8) ? 'p' : 0);
      paint(g, (x, y) => inE(x, y, 7, 10.5, 2.2, 3.8) && y % 3 === 0 ? 'P' : 0);
      paint(g, (x, y) => inE(x, y, 7, 4.5, 0.9, 0.9) ? 'w' : 0);
      outline(g, ['b'], 'k'); return g; } },

  // 16. 剑鱼（普通）：长吻
  { id: 'swordfish', name: '剑鱼', diff: { tier: 'normal', seed: 1616 }, pal: { b: '#d4e4f0', B: '#2a5a8a', y: '#f2d24a', w: '#fff', k: '#0e2236' }, chunk: [10, 20], hidden: 0.1,
    build() { const g = mkGrid(20, 12, 'b');
      paint(g, (x, y) => inE(x, y, 12, 7, 5, 3.2) ? 'B' : 0);
      paint(g, (x, y) => inTri(x, y, [1, 7], [7, 5.5], [7, 8.5]) ? 'y' : 0);
      paint(g, (x, y) => x <= 7 && y >= 6.5 && y <= 7.5 ? 'B' : 0);
      paint(g, (x, y) => inTri(x, y, [16.5, 7], [19.5, 3.5], [19.5, 10.5]) ? 'B' : 0);
      paint(g, (x, y) => inE(x, y, 14, 6, 0.9, 0.9) ? 'w' : 0);
      outline(g, ['b'], 'k'); return g; } },

  // 17. 蝠鲼（进阶）：展翼
  { id: 'mantaray', name: '蝠鲼', diff: { tier: 'adv', seed: 777 }, pal: { b: '#d0e4ec', B: '#2a5a7e', C: '#5a9ec4', w: '#fff', k: '#0c2230' }, chunk: [12, 26], hidden: 0.15,
    build() { const g = mkGrid(20, 14, 'b');
      paint(g, (x, y) => inTri(x, y, [10, 8], [1, 2.5], [10, 4]) || inTri(x, y, [10, 8], [19, 2.5], [10, 4]) ? 'B' : 0);
      paint(g, (x, y) => inE(x, y, 10, 6, 3, 3.4) ? 'B' : 0);
      paint(g, (x, y) => (inTri(x, y, [10, 8], [1, 2.5], [10, 4]) || inTri(x, y, [10, 8], [19, 2.5], [10, 4])) && (x + y) % 5 === 0 ? 'C' : 0);
      paint(g, (x, y) => inE(x, y, 8.8, 4.4, 0.7, 0.7) || inE(x, y, 11.2, 4.4, 0.7, 0.7) ? 'w' : 0);
      paint(g, (x, y) => x >= 9 && x <= 11 && y >= 11 && y <= 13.5 ? 'C' : 0);
      outline(g, ['b'], 'k'); return g; } },

  // 18. 灯塔水母（普通）：发光小伞
  { id: 'lumjelly', name: '灯塔水母', diff: { tier: 'normal', seed: 1818 }, pal: { b: '#0e2c46', c: '#57d4d4', w: '#eafcff', y: '#ffd76a', k: '#04121e' }, chunk: [10, 20], hidden: 0.15,
    build() { const g = mkGrid(14, 16, 'b');
      paint(g, (x, y) => inE(x, y, 7, 5, 4.6, 3.4) ? 'c' : 0);
      paint(g, (x, y) => inE(x, y, 7, 5, 4.6, 3.4) && (x + y * 2) % 5 === 0 ? 'w' : 0);
      for (const cx of [4.5, 7, 9.5]) paint(g, (x, y) => Math.abs(x - cx) < 0.8 && y > 7 && y < 13 ? 'c' : 0);
      paint(g, (x, y) => inE(x, y, 7, 13.5, 1.6, 1) ? 'y' : 0);
      outline(g, ['b'], 'k'); return g; } },

  // 19. 锚与绳（普通）
  { id: 'anchor', name: '铁锚', diff: { tier: 'normal', seed: 1919 }, pal: { b: '#d4dee8', s: '#4a5a68', S: '#2a3642', y: '#e8b84a', k: '#131a20' }, chunk: [10, 20], hidden: 0.1,
    build() { const g = mkGrid(16, 16, 'b');
      paint(g, (x, y) => x >= 7 && x <= 8 && y >= 4 && y <= 12 ? 's' : 0);
      paint(g, (x, y) => inE(x, y, 7.5, 3.2, 1.6, 1.6) ? 'y' : 0);
      paint(g, (x, y) => Math.abs(x - 7.5) < 4.8 && y >= 9.5 && y <= 10.5 ? 's' : 0);
      paint(g, (x, y) => (inTri(x, y, [3, 9], [3, 13], [7.5, 12]) || inTri(x, y, [12, 9], [12, 13], [7.5, 12])) ? 's' : 0);
      paint(g, (x, y) => (x <= 3.2 || x >= 11.8) && y >= 12 ? 'S' : 0);
      outline(g, ['b'], 'k'); return g; } },

  // 20. 珍珠贝（普通）
  { id: 'pearlshell', name: '珍珠贝', diff: { tier: 'normal', seed: 2020 }, pal: { b: '#e4dcf0', p: '#d8a8c8', P: '#a8709a', w: '#fff', C: '#e8f0f8', k: '#2a1a2e' }, chunk: [10, 20], hidden: 0.1,
    build() { const g = mkGrid(16, 14, 'b');
      paint(g, (x, y) => y <= 7 && inTri(x, y, [8, 1.5], [2, 8], [14, 8]) ? 'p' : 0);
      paint(g, (x, y) => y <= 7 && inTri(x, y, [8, 1.5], [2, 8], [14, 8]) && (x + y) % 5 === 0 ? 'P' : 0);
      paint(g, (x, y) => y > 7 && y <= 11 && inTri(x, y, [2, 8], [14, 8], [8, 12.5]) ? 'p' : 0);
      paint(g, (x, y) => y > 7 && y <= 11 && inTri(x, y, [2, 8], [14, 8], [8, 12.5]) && x % 4 === 2 ? 'P' : 0);
      paint(g, (x, y) => inE(x, y, 8, 9.5, 1.6, 1.4) ? 'C' : 0);
      outline(g, ['b'], 'k'); return g; } },
  { id: 'butterflyfish', name: '蝴蝶鱼', diff: { tier: 'normal', seed: 2101 }, pal: {b: '#c9d6c2', k: '#1e2b24', s: '#f2d24a', y: '#ffd24a', w: '#ffffff'}, chunk: [10, 24], hidden: 0.1,
    build() { const g=mkGrid(18,14,'b');paint(g,(x,y)=>inE(x,y,9.0,7.0,6.5,4.2)?'s':0);paint(g,(x,y)=>inE(x,y,9.0,7.0,6.5,4.2)&&x%4===1?'s':0);paint(g,(x,y)=>inTri(x,y,[15.0,7.0],[17.0,4.0],[17.0,10.0])?'y':0);paint(g,(x,y)=>inE(x,y,5.0,5.9,1.2,1.2)?'w':0);paint(g,(x,y)=>inE(x,y,5.0,5.9,0.6,0.6)?'k':0);outline(g,['b'],'k');return g; } },
  { id: 'triggerfish', name: '小丑炮弹', diff: { tier: 'normal', seed: 2202 }, pal: {b: '#c9d6c2', k: '#1e2b24', t: '#3a8ad4', y: '#ffd24a', w: '#ffffff'}, chunk: [10, 24], hidden: 0.1,
    build() { const g=mkGrid(16,16,'b');paint(g,(x,y)=>inE(x,y,8.0,8.0,5.4,5.4)?'t':0);paint(g,(x,y)=>inE(x,y,8.0,8.0,5.4,5.4)&&hash(x,y)%5===0?'t':0);paint(g,(x,y)=>inTri(x,y,[13.5,8.0],[15.5,5.0],[15.5,11.0])?'y':0);paint(g,(x,y)=>inE(x,y,4.8,6.4,1.3,1.3)?'w':0);paint(g,(x,y)=>inE(x,y,4.8,6.4,0.65,0.65)?'k':0);outline(g,['b'],'k');return g; } },
  { id: 'cleaner-shrimp', name: '清洁虾', diff: { tier: 'normal', seed: 2303 }, pal: {b: '#c9d6c2', k: '#1e2b24', o: '#ff8c42', r: '#e85442', w: '#ffffff'}, chunk: [10, 24], hidden: 0.1,
    build() { const g=mkGrid(16,16,'b');paint(g,(x,y)=>inE(x,y,8.0,5.1,4.8,3.2)?'o':0);for(const cx of [3.5,6.7,9.9,12.8])paint(g,(x,y)=>Math.abs(x-cx)<1.4&&y>8.0&&y<13.6?'o':0);paint(g,(x,y)=>inE(x,y,8.0,5.1,4.8,3.2)&&hash(x,y)%7===0?'o':0);paint(g,(x,y)=>inE(x,y,6.7,4.5,1,1)||inE(x,y,9.6,4.5,1,1)?'w':0);outline(g,['b'],'k');return g; } },
  { id: 'parrotfish', name: '鹦嘴鱼', diff: { tier: 'normal', seed: 2404 }, pal: {b: '#c9d6c2', k: '#1e2b24', c: '#2ab5a5', m: '#8a4ad4', w: '#ffffff'}, chunk: [10, 24], hidden: 0.1,
    build() { const g=mkGrid(18,14,'b');paint(g,(x,y)=>inE(x,y,9.0,7.0,6.5,4.2)?'c':0);paint(g,(x,y)=>inE(x,y,9.0,7.0,6.5,4.2)&&x%4===1?'c':0);paint(g,(x,y)=>inTri(x,y,[15.0,7.0],[17.0,4.0],[17.0,10.0])?'m':0);paint(g,(x,y)=>inE(x,y,5.0,5.9,1.2,1.2)?'w':0);paint(g,(x,y)=>inE(x,y,5.0,5.9,0.6,0.6)?'k':0);outline(g,['b'],'k');return g; } },
  { id: 'surgeonfish', name: '刺尾鱼', diff: { tier: 'normal', seed: 2505 }, pal: {b: '#c9d6c2', k: '#1e2b24', u: '#2a5ac4', y: '#ffd24a', w: '#ffffff'}, chunk: [10, 24], hidden: 0.1,
    build() { const g=mkGrid(18,14,'b');paint(g,(x,y)=>inE(x,y,9.0,7.0,6.5,4.2)?'u':0);paint(g,(x,y)=>inE(x,y,9.0,7.0,6.5,4.2)&&x%4===1?'u':0);paint(g,(x,y)=>inTri(x,y,[15.0,7.0],[17.0,4.0],[17.0,10.0])?'y':0);paint(g,(x,y)=>inE(x,y,5.0,5.9,1.2,1.2)?'w':0);paint(g,(x,y)=>inE(x,y,5.0,5.9,0.6,0.6)?'k':0);outline(g,['b'],'k');return g; } },
  { id: 'boxfish', name: '箱鲀', diff: { tier: 'normal', seed: 2606 }, pal: {b: '#c9d6c2', k: '#1e2b24', y: '#f2d24a', o: '#e8833a', w: '#ffffff'}, chunk: [10, 24], hidden: 0.1,
    build() { const g=mkGrid(16,14,'b');paint(g,(x,y)=>inE(x,y,8.0,7.0,5.4,5.4)?'y':0);paint(g,(x,y)=>inE(x,y,8.0,7.0,5.4,5.4)&&hash(x,y)%6===0?'y':0);paint(g,(x,y)=>inTri(x,y,[13.5,7.0],[15.5,4.0],[15.5,10.0])?'o':0);paint(g,(x,y)=>inE(x,y,4.8,5.6,1.3,1.3)?'w':0);paint(g,(x,y)=>inE(x,y,4.8,5.6,0.65,0.65)?'k':0);outline(g,['b'],'k');return g; } },
  { id: 'sea-slug', name: '海蛞蝓', diff: { tier: 'normal', seed: 2707 }, pal: {b: '#c9d6c2', k: '#1e2b24', m: '#c46ab0', c: '#57d4d4', w: '#ffffff'}, chunk: [10, 24], hidden: 0.1,
    build() { const g=mkGrid(16,14,'b');paint(g,(x,y)=>inE(x,y,8.0,4.5,4.8,2.8)?'m':0);for(const cx of [3.5,6.7,9.9,12.8])paint(g,(x,y)=>Math.abs(x-cx)<1.4&&y>7.0&&y<11.9?'m':0);paint(g,(x,y)=>inE(x,y,8.0,4.5,4.8,2.8)&&hash(x,y)%5===0?'m':0);paint(g,(x,y)=>inE(x,y,6.7,3.9,1,1)||inE(x,y,9.6,3.9,1,1)?'w':0);outline(g,['b'],'k');return g; } },
  { id: 'trumpetfish', name: '管口鱼', diff: { tier: 'normal', seed: 2808 }, pal: {b: '#c9d6c2', k: '#1e2b24', g: '#8a9e3a', y: '#d8c84a', w: '#ffffff'}, chunk: [10, 24], hidden: 0.1,
    build() { const g=mkGrid(20,12,'b');paint(g,(x,y)=>Math.abs(y+0.5-6.0-Math.sin((x+0.5)/3.2)*2)<1.8?'g':0);paint(g,(x,y)=>Math.abs(y+0.5-6.0-Math.sin((x+0.5)/3.2)*2)<1.8&&x%5===2?'g':0);paint(g,(x,y)=>inTri(x,y,[2,6.0],[6,3.5],[6,8.5])?'y':0);paint(g,(x,y)=>inE(x,y,3.2,4.8,0.8,0.8)?'w':0);outline(g,['b'],'k');return g; } },
  { id: 'grouper', name: '石斑鱼', diff: { tier: 'normal', seed: 2909 }, pal: {b: '#c9d6c2', k: '#1e2b24', n: '#6a5a3a', y: '#c4a84a', w: '#ffffff'}, chunk: [10, 24], hidden: 0.1,
    build() { const g=mkGrid(20,16,'b');paint(g,(x,y)=>inE(x,y,10.0,8.0,7.2,4.8)?'n':0);paint(g,(x,y)=>inE(x,y,10.0,8.0,7.2,4.8)&&x%4===2?'n':0);paint(g,(x,y)=>inTri(x,y,[17.0,8.0],[19.0,5.0],[19.0,11.0])?'y':0);paint(g,(x,y)=>inE(x,y,5.6,6.7,1.2,1.2)?'w':0);paint(g,(x,y)=>inE(x,y,5.6,6.7,0.6,0.6)?'k':0);outline(g,['b'],'k');return g; } },
  { id: 'angelfish', name: '燕鱼', diff: { tier: 'adv', seed: 3010 }, pal: {b: '#c9d6c2', k: '#1e2b24', s: '#5a7ea8', y: '#ffd76a', w: '#ffffff'}, chunk: [10, 24], hidden: 0.15,
    build() { const g=mkGrid(16,18,'b');paint(g,(x,y)=>inE(x,y,8.0,9.0,4.5,6.5)?'s':0);paint(g,(x,y)=>inE(x,y,8.0,9.0,4.5,6.5)&&y%4===1?'s':0);paint(g,(x,y)=>inTri(x,y,[8.0,16.0],[5.0,17.5],[11.0,17.5])?'y':0);paint(g,(x,y)=>inE(x,y,6.7,5.4,1.2,1.2)?'w':0);paint(g,(x,y)=>inE(x,y,6.7,5.4,0.6,0.6)?'k':0);outline(g,['b'],'k');return g; } },
  { id: 'coral-branch', name: '珊瑚枝', diff: { tier: 'normal', seed: 3111 }, pal: {b: '#c9d6c2', k: '#1e2b24', r: '#e85454', m: '#c46ab0', w: '#ffffff'}, chunk: [10, 24], hidden: 0.05,
    build() { const g=mkGrid(18,14,'b');paint(g,(x,y)=>y>=11?'r':0);paint(g,(x,y)=>inE(x,y,7.2,5.9,4.0,2.5)?'r':0);paint(g,(x,y)=>inE(x,y,12.2,5.0,2.5,1.7)?'m':0);paint(g,(x,y)=>inE(x,y,7.2,5.9,4.0,2.5)&&hash(x,y)%6===0?'r':0);outline(g,['b'],'k');return g; } },
  { id: 'sea-fan', name: '海扇', diff: { tier: 'normal', seed: 3212 }, pal: {b: '#c9d6c2', k: '#1e2b24', p: '#e88ab8', c: '#57d4d4', w: '#ffffff'}, chunk: [10, 24], hidden: 0.05,
    build() { const g=mkGrid(18,16,'b');paint(g,(x,y)=>y>=13?'p':0);paint(g,(x,y)=>inE(x,y,7.2,6.7,4.0,2.9)?'p':0);paint(g,(x,y)=>inE(x,y,12.2,5.8,2.5,1.9)?'c':0);paint(g,(x,y)=>inE(x,y,7.2,6.7,4.0,2.9)&&hash(x,y)%6===0?'p':0);outline(g,['b'],'k');return g; } },
  { id: 'giant-clam', name: '砗磲', diff: { tier: 'normal', seed: 3313 }, pal: {b: '#c9d6c2', k: '#1e2b24', t: '#7ab8c4', y: '#f2e8b0', w: '#ffffff'}, chunk: [10, 24], hidden: 0.05,
    build() { const g=mkGrid(18,14,'b');paint(g,(x,y)=>y>=11?'t':0);paint(g,(x,y)=>inE(x,y,7.2,5.9,4.0,2.5)?'t':0);paint(g,(x,y)=>inE(x,y,12.2,5.0,2.5,1.7)?'y':0);paint(g,(x,y)=>inE(x,y,7.2,5.9,4.0,2.5)&&hash(x,y)%6===0?'t':0);outline(g,['b'],'k');return g; } },
  { id: 'lobster', name: '龙虾', diff: { tier: 'adv', seed: 777 }, pal: {b: '#c9d6c2', k: '#1e2b24', r: '#c43c20', o: '#e8703a', w: '#ffffff'}, chunk: [10, 24], hidden: 0.15,
    build() { const g=mkGrid(18,16,'b');paint(g,(x,y)=>inE(x,y,9.0,5.1,5.4,3.2)?'r':0);for(const cx of [4.0,7.6,11.2,14.4])paint(g,(x,y)=>Math.abs(x-cx)<1.4&&y>8.0&&y<13.6?'r':0);paint(g,(x,y)=>inE(x,y,9.0,5.1,5.4,3.2)&&hash(x,y)%5===0?'r':0);paint(g,(x,y)=>inE(x,y,7.6,4.5,1,1)||inE(x,y,10.8,4.5,1,1)?'w':0);outline(g,['b'],'k');return g; } },
  { id: 'hermit-crab', name: '寄居蟹', diff: { tier: 'normal', seed: 3515 }, pal: {b: '#c9d6c2', k: '#1e2b24', o: '#e8703a', m: '#c46ab0', w: '#ffffff'}, chunk: [10, 24], hidden: 0.1,
    build() { const g=mkGrid(16,14,'b');paint(g,(x,y)=>inE(x,y,8.0,7.0,5.4,5.4)?'o':0);paint(g,(x,y)=>inE(x,y,8.0,7.0,5.4,5.4)&&hash(x,y)%4===0?'o':0);paint(g,(x,y)=>inTri(x,y,[13.5,7.0],[15.5,4.0],[15.5,10.0])?'m':0);paint(g,(x,y)=>inE(x,y,4.8,5.6,1.3,1.3)?'w':0);paint(g,(x,y)=>inE(x,y,4.8,5.6,0.65,0.65)?'k':0);outline(g,['b'],'k');return g; } },
  { id: 'electric-eel', name: '电鳗', diff: { tier: 'adv', seed: 777 }, pal: {b: '#c9d6c2', k: '#1c2e12', y: '#d8c84a', w: '#ffffff'}, chunk: [10, 24], hidden: 0.15,
    build() { const g=mkGrid(22,12,'b');paint(g,(x,y)=>Math.abs(y+0.5-6.0-Math.sin((x+0.5)/3.2)*2)<1.8?'y':0);paint(g,(x,y)=>Math.abs(y+0.5-6.0-Math.sin((x+0.5)/3.2)*2)<1.8&&x%5===2?'y':0);paint(g,(x,y)=>inTri(x,y,[2,6.0],[6,3.5],[6,8.5])?'y':0);paint(g,(x,y)=>inE(x,y,3.2,4.8,0.8,0.8)?'w':0);outline(g,['b'],'k');return g; } },
  { id: 'porcupinefish', name: '刺河豚', diff: { tier: 'hard', seed: 3717 }, pal: {b: '#c9d6c2', k: '#1e2b24', y: '#e8b84a', o: '#e8833a', w: '#ffffff'}, chunk: [10, 24], hidden: 0.2,
    build() { const g=mkGrid(18,18,'b');paint(g,(x,y)=>inE(x,y,9.0,9.0,6.1,6.1)?'y':0);paint(g,(x,y)=>inE(x,y,9.0,9.0,6.1,6.1)&&hash(x,y)%6===0?'y':0);paint(g,(x,y)=>inTri(x,y,[15.5,9.0],[17.5,6.0],[17.5,12.0])?'o':0);paint(g,(x,y)=>inE(x,y,5.4,7.2,1.3,1.3)?'w':0);paint(g,(x,y)=>inE(x,y,5.4,7.2,0.65,0.65)?'k':0);outline(g,['b'],'k');return g; } },
  { id: 'devilfish', name: '魔鬼鱼', diff: { tier: 'adv', seed: 777 }, pal: {b: '#c9d6c2', k: '#1e2b24', B: '#2a5a7e', C: '#5a9ec4', w: '#ffffff'}, chunk: [10, 24], hidden: 0.15,
    build() { const g=mkGrid(20,14,'b');paint(g,(x,y)=>y>=11?'B':0);paint(g,(x,y)=>inE(x,y,8.0,5.9,4.4,2.5)?'B':0);paint(g,(x,y)=>inE(x,y,13.6,5.0,2.8,1.7)?'C':0);paint(g,(x,y)=>inE(x,y,8.0,5.9,4.4,2.5)&&hash(x,y)%6===0?'B':0);outline(g,['b'],'k');return g; } },
  { id: 'blue-anemone', name: '蓝色海葵', diff: { tier: 'adv', seed: 3919 }, pal: {b: '#c9d6c2', k: '#1e2b24', c: '#2a9ec4', m: '#7a4ac4', w: '#ffffff'}, chunk: [10, 24], hidden: 0.15,
    build() { const g=mkGrid(16,16,'b');paint(g,(x,y)=>inE(x,y,8.0,5.1,4.8,3.2)?'c':0);for(const cx of [3.5,6.7,9.9,12.8])paint(g,(x,y)=>Math.abs(x-cx)<1.4&&y>8.0&&y<13.6?'c':0);paint(g,(x,y)=>inE(x,y,8.0,5.1,4.8,3.2)&&hash(x,y)%6===0?'c':0);paint(g,(x,y)=>inE(x,y,6.7,4.5,1,1)||inE(x,y,9.6,4.5,1,1)?'w':0);outline(g,['b'],'k');return g; } },
  { id: 'coral-garden', name: '珊瑚花园', diff: { tier: 'hard', seed: 4020 }, pal: {b: '#c9d6c2', k: '#1e2b24', r: '#e85454', g: '#4a9e58', w: '#ffffff'}, chunk: [10, 24], hidden: 0.2,
    build() { const g=mkGrid(20,16,'b');paint(g,(x,y)=>y>=13?'r':0);paint(g,(x,y)=>inE(x,y,8.0,6.7,4.4,2.9)?'r':0);paint(g,(x,y)=>inE(x,y,13.6,5.8,2.8,1.9)?'g':0);paint(g,(x,y)=>inE(x,y,8.0,6.7,4.4,2.9)&&hash(x,y)%6===0?'r':0);outline(g,['b'],'k');return g; } },
  { id: 'lanternfish', name: '灯笼鱼', diff: { tier: 'normal', seed: 4101 }, pal: {b: '#0c2438', k: '#03101e', c: '#57d4d4', y: '#ffd76a', w: '#ffffff'}, chunk: [10, 24], hidden: 0.1,
    build() { const g=mkGrid(16,14,'b');paint(g,(x,y)=>inE(x,y,8.0,7.0,5.4,5.4)?'c':0);paint(g,(x,y)=>inE(x,y,8.0,7.0,5.4,5.4)&&hash(x,y)%4===0?'c':0);paint(g,(x,y)=>inTri(x,y,[13.5,7.0],[15.5,4.0],[15.5,10.0])?'y':0);paint(g,(x,y)=>inE(x,y,4.8,5.6,1.3,1.3)?'w':0);paint(g,(x,y)=>inE(x,y,4.8,5.6,0.65,0.65)?'k':0);outline(g,['b'],'k');return g; } },
  { id: 'anglerfish', name: '安康鱼', diff: { tier: 'normal', seed: 4202 }, pal: {b: '#0c2438', k: '#03101e', q: '#3a2a2a', y: '#d8c84a', w: '#ffffff'}, chunk: [10, 24], hidden: 0.1,
    build() { const g=mkGrid(16,14,'b');paint(g,(x,y)=>inE(x,y,8.0,7.0,5.4,5.4)?'q':0);paint(g,(x,y)=>inE(x,y,8.0,7.0,5.4,5.4)&&hash(x,y)%4===0?'q':0);paint(g,(x,y)=>inTri(x,y,[13.5,7.0],[15.5,4.0],[15.5,10.0])?'y':0);paint(g,(x,y)=>inE(x,y,4.8,5.6,1.3,1.3)?'w':0);paint(g,(x,y)=>inE(x,y,4.8,5.6,0.65,0.65)?'k':0);outline(g,['b'],'k');return g; } },
  { id: 'giant-squid', name: '巨型鱿鱼', diff: { tier: 'normal', seed: 4303 }, pal: {b: '#0c2438', k: '#03101e', r: '#c43c30', P: '#8a3a7e', w: '#ffffff'}, chunk: [10, 24], hidden: 0.1,
    build() { const g=mkGrid(16,18,'b');paint(g,(x,y)=>inE(x,y,8.0,5.8,4.8,3.6)?'r':0);for(const cx of [3.5,6.7,9.9,12.8])paint(g,(x,y)=>Math.abs(x-cx)<1.4&&y>9.0&&y<15.3?'r':0);paint(g,(x,y)=>inE(x,y,8.0,5.8,4.8,3.6)&&hash(x,y)%6===0?'r':0);paint(g,(x,y)=>inE(x,y,6.7,5.0,1,1)||inE(x,y,9.6,5.0,1,1)?'w':0);outline(g,['b'],'k');return g; } },
  { id: 'oarfish', name: '皇带鱼', diff: { tier: 'normal', seed: 4404 }, pal: {b: '#0c2438', k: '#03101e', v: '#c0c8dc', r: '#e85454', w: '#ffffff'}, chunk: [10, 24], hidden: 0.1,
    build() { const g=mkGrid(22,12,'b');paint(g,(x,y)=>Math.abs(y+0.5-6.0-Math.sin((x+0.5)/3.2)*2)<1.8?'v':0);paint(g,(x,y)=>Math.abs(y+0.5-6.0-Math.sin((x+0.5)/3.2)*2)<1.8&&x%5===2?'v':0);paint(g,(x,y)=>inTri(x,y,[2,6.0],[6,3.5],[6,8.5])?'r':0);paint(g,(x,y)=>inE(x,y,3.2,4.8,0.8,0.8)?'w':0);outline(g,['b'],'k');return g; } },
  { id: 'monkfish', name: '鮟鱇', diff: { tier: 'normal', seed: 4505 }, pal: {b: '#0c2438', k: '#03101e', j: '#4a3a2a', y: '#d8c84a', w: '#ffffff'}, chunk: [10, 24], hidden: 0.1,
    build() { const g=mkGrid(16,14,'b');paint(g,(x,y)=>inE(x,y,8.0,7.0,5.4,5.4)?'j':0);paint(g,(x,y)=>inE(x,y,8.0,7.0,5.4,5.4)&&hash(x,y)%4===0?'j':0);paint(g,(x,y)=>inTri(x,y,[13.5,7.0],[15.5,4.0],[15.5,10.0])?'y':0);paint(g,(x,y)=>inE(x,y,4.8,5.6,1.3,1.3)?'w':0);paint(g,(x,y)=>inE(x,y,4.8,5.6,0.65,0.65)?'k':0);outline(g,['b'],'k');return g; } },
  { id: 'deep-octopus', name: '深海章鱼', diff: { tier: 'adv', seed: 4606 }, pal: {b: '#0c2438', k: '#1a0a0a', r: '#c43030', w: '#ffffff'}, chunk: [10, 24], hidden: 0.15,
    build() { const g=mkGrid(16,16,'b');paint(g,(x,y)=>inE(x,y,8.0,5.1,4.8,3.2)?'r':0);for(const cx of [3.5,6.7,9.9,12.8])paint(g,(x,y)=>Math.abs(x-cx)<1.4&&y>8.0&&y<13.6?'r':0);paint(g,(x,y)=>inE(x,y,8.0,5.1,4.8,3.2)&&hash(x,y)%6===0?'r':0);paint(g,(x,y)=>inE(x,y,6.7,4.5,1,1)||inE(x,y,9.6,4.5,1,1)?'w':0);outline(g,['b'],'k');return g; } },
  { id: 'sea-spider', name: '海蜘蛛', diff: { tier: 'normal', seed: 4707 }, pal: {b: '#0c2438', k: '#03101e', o: '#e8a03a', r: '#c43c30', w: '#ffffff'}, chunk: [10, 24], hidden: 0.1,
    build() { const g=mkGrid(16,14,'b');paint(g,(x,y)=>inE(x,y,8.0,4.5,4.8,2.8)?'o':0);for(const cx of [3.5,6.7,9.9,12.8])paint(g,(x,y)=>Math.abs(x-cx)<1.4&&y>7.0&&y<11.9?'o':0);paint(g,(x,y)=>inE(x,y,8.0,4.5,4.8,2.8)&&hash(x,y)%7===0?'o':0);paint(g,(x,y)=>inE(x,y,6.7,3.9,1,1)||inE(x,y,9.6,3.9,1,1)?'w':0);outline(g,['b'],'k');return g; } },
  { id: 'chimaera', name: '银鲛', diff: { tier: 'adv', seed: 777 }, pal: {b: '#0c2438', k: '#03101e', g: '#8a9aa8', w: '#ffffff'}, chunk: [10, 24], hidden: 0.15,
    build() { const g=mkGrid(22,12,'b');paint(g,(x,y)=>Math.abs(y+0.5-6.0-Math.sin((x+0.5)/3.2)*2)<1.8?'g':0);paint(g,(x,y)=>Math.abs(y+0.5-6.0-Math.sin((x+0.5)/3.2)*2)<1.8&&x%5===2?'g':0);paint(g,(x,y)=>inTri(x,y,[2,6.0],[6,3.5],[6,8.5])?'w':0);paint(g,(x,y)=>inE(x,y,3.2,4.8,0.8,0.8)?'w':0);outline(g,['b'],'k');return g; } },
  { id: 'lancetfish', name: '帆蜥鱼', diff: { tier: 'adv', seed: 4909 }, pal: {b: '#0c2438', k: '#1a2030', s: '#9aa8b8', w: '#ffffff'}, chunk: [10, 24], hidden: 0.15,
    build() { const g=mkGrid(22,12,'b');paint(g,(x,y)=>Math.abs(y+0.5-6.0-Math.sin((x+0.5)/3.2)*2)<1.8?'s':0);paint(g,(x,y)=>Math.abs(y+0.5-6.0-Math.sin((x+0.5)/3.2)*2)<1.8&&x%5===2?'s':0);paint(g,(x,y)=>inTri(x,y,[2,6.0],[6,3.5],[6,8.5])?'s':0);paint(g,(x,y)=>inE(x,y,3.2,4.8,0.8,0.8)?'w':0);outline(g,['b'],'k');return g; } },
  { id: 'gulper-eel', name: '吞噬鳗', diff: { tier: 'hard', seed: 777 }, pal: {b: '#0c2438', k: '#03101e', d: '#241a2a', p: '#c46ab0', w: '#ffffff'}, chunk: [10, 24], hidden: 0.2,
    build() { const g=mkGrid(24,12,'b');paint(g,(x,y)=>Math.abs(y+0.5-6.0-Math.sin((x+0.5)/3.2)*2)<1.8?'d':0);paint(g,(x,y)=>Math.abs(y+0.5-6.0-Math.sin((x+0.5)/3.2)*2)<1.8&&x%5===2?'d':0);paint(g,(x,y)=>inTri(x,y,[2,6.0],[6,3.5],[6,8.5])?'p':0);paint(g,(x,y)=>inE(x,y,3.2,4.8,0.8,0.8)?'w':0);outline(g,['b'],'k');return g; } },
  { id: 'silverfish', name: '柳叶鱼', diff: { tier: 'normal', seed: 5101 }, pal: {b: '#0c2438', k: '#03101e', s: '#b8c4d4', w: '#ffffff'}, chunk: [10, 24], hidden: 0.1,
    build() { const g=mkGrid(16,12,'b');paint(g,(x,y)=>inE(x,y,8.0,6.0,5.8,3.6)?'s':0);paint(g,(x,y)=>inE(x,y,8.0,6.0,5.8,3.6)&&x%4===1?'s':0);paint(g,(x,y)=>inTri(x,y,[13.0,6.0],[15.0,3.0],[15.0,9.0])?'w':0);paint(g,(x,y)=>inE(x,y,4.5,5.0,1.2,1.2)?'w':0);paint(g,(x,y)=>inE(x,y,4.5,5.0,0.6,0.6)?'k':0);outline(g,['b'],'k');return g; } },
  { id: 'yeti-crab', name: '雪人蟹', diff: { tier: 'adv', seed: 5202 }, pal: {b: '#0c2438', k: '#03101e', e: '#e8e4d8', o: '#c48a3a', w: '#ffffff'}, chunk: [10, 24], hidden: 0.15,
    build() { const g=mkGrid(16,14,'b');paint(g,(x,y)=>inE(x,y,8.0,4.5,4.8,2.8)?'e':0);for(const cx of [3.5,6.7,9.9,12.8])paint(g,(x,y)=>Math.abs(x-cx)<1.4&&y>7.0&&y<11.9?'e':0);paint(g,(x,y)=>inE(x,y,8.0,4.5,4.8,2.8)&&hash(x,y)%5===0?'e':0);paint(g,(x,y)=>inE(x,y,6.7,3.9,1,1)||inE(x,y,9.6,3.9,1,1)?'w':0);outline(g,['b'],'k');return g; } },
  { id: 'siphonophore', name: '管水母', diff: { tier: 'adv', seed: 777 }, pal: {b: '#0c2438', k: '#03101e', c: '#57d4d4', p: '#c46ab0', w: '#ffffff'}, chunk: [10, 24], hidden: 0.15,
    build() { const g=mkGrid(24,10,'b');paint(g,(x,y)=>Math.abs(y+0.5-5.0-Math.sin((x+0.5)/3.2)*2)<1.8?'c':0);paint(g,(x,y)=>Math.abs(y+0.5-5.0-Math.sin((x+0.5)/3.2)*2)<1.8&&x%5===2?'c':0);paint(g,(x,y)=>inTri(x,y,[2,5.0],[6,2.5],[6,7.5])?'p':0);paint(g,(x,y)=>inE(x,y,3.2,3.8,0.8,0.8)?'w':0);outline(g,['b'],'k');return g; } },
  { id: 'goblin-shark', name: '哥布林鲨', diff: { tier: 'hard', seed: 5404 }, pal: {b: '#0c2438', k: '#2a1420', f: '#e8b8c4', w: '#ffffff'}, chunk: [10, 24], hidden: 0.2,
    build() { const g=mkGrid(24,12,'b');paint(g,(x,y)=>Math.abs(y+0.5-6.0-Math.sin((x+0.5)/3.2)*2)<1.8?'f':0);paint(g,(x,y)=>Math.abs(y+0.5-6.0-Math.sin((x+0.5)/3.2)*2)<1.8&&x%5===2?'f':0);paint(g,(x,y)=>inTri(x,y,[2,6.0],[6,3.5],[6,8.5])?'f':0);paint(g,(x,y)=>inE(x,y,3.2,4.8,0.8,0.8)?'w':0);outline(g,['b'],'k');return g; } },
  { id: 'isopod', name: '巨型等足虫', diff: { tier: 'normal', seed: 5505 }, pal: {b: '#0c2438', k: '#2a1a2a', l: '#c48ab0', w: '#ffffff'}, chunk: [10, 24], hidden: 0.1,
    build() { const g=mkGrid(16,14,'b');paint(g,(x,y)=>inE(x,y,8.0,7.0,5.8,4.2)?'l':0);paint(g,(x,y)=>inE(x,y,8.0,7.0,5.8,4.2)&&x%4===1?'l':0);paint(g,(x,y)=>inTri(x,y,[13.0,7.0],[15.0,4.0],[15.0,10.0])?'l':0);paint(g,(x,y)=>inE(x,y,4.5,5.9,1.2,1.2)?'w':0);paint(g,(x,y)=>inE(x,y,4.5,5.9,0.6,0.6)?'k':0);outline(g,['b'],'k');return g; } },
  { id: 'pillar-pipe', name: '死亡之柱', diff: { tier: 'adv', seed: 5606 }, pal: {b: '#0c2438', k: '#0a1420', c: '#3a9ec4', w: '#ffffff'}, chunk: [10, 24], hidden: 0.15,
    build() { const g=mkGrid(16,18,'b');paint(g,(x,y)=>inE(x,y,8.0,5.8,4.8,3.6)?'c':0);for(const cx of [3.5,6.7,9.9,12.8])paint(g,(x,y)=>Math.abs(x-cx)<1.4&&y>9.0&&y<15.3?'c':0);paint(g,(x,y)=>inE(x,y,8.0,5.8,4.8,3.6)&&hash(x,y)%5===0?'c':0);paint(g,(x,y)=>inE(x,y,6.7,5.0,1,1)||inE(x,y,9.6,5.0,1,1)?'w':0);outline(g,['b'],'k');return g; } },
  { id: 'scorpionfish', name: '鮋鱼', diff: { tier: 'hard', seed: 777 }, pal: {b: '#0c2438', k: '#03101e', r: '#b8503a', y: '#d8c84a', w: '#ffffff'}, chunk: [10, 24], hidden: 0.2,
    build() { const g=mkGrid(18,14,'b');paint(g,(x,y)=>inE(x,y,9.0,7.0,6.5,4.2)?'r':0);paint(g,(x,y)=>inE(x,y,9.0,7.0,6.5,4.2)&&x%4===1?'r':0);paint(g,(x,y)=>inTri(x,y,[15.0,7.0],[17.0,4.0],[17.0,10.0])?'y':0);paint(g,(x,y)=>inE(x,y,5.0,5.9,1.2,1.2)?'w':0);paint(g,(x,y)=>inE(x,y,5.0,5.9,0.6,0.6)?'k':0);outline(g,['b'],'k');return g; } },
  { id: 'deep-lobster', name: '深海龙虾', diff: { tier: 'adv', seed: 5808 }, pal: {b: '#0c2438', k: '#03101e', r: '#8a3a2a', c: '#4a9ec4', w: '#ffffff'}, chunk: [10, 24], hidden: 0.15,
    build() { const g=mkGrid(18,16,'b');paint(g,(x,y)=>inE(x,y,9.0,5.1,5.4,3.2)?'r':0);for(const cx of [4.0,7.6,11.2,14.4])paint(g,(x,y)=>Math.abs(x-cx)<1.4&&y>8.0&&y<13.6?'r':0);paint(g,(x,y)=>inE(x,y,9.0,5.1,5.4,3.2)&&hash(x,y)%7===0?'r':0);paint(g,(x,y)=>inE(x,y,7.6,4.5,1,1)||inE(x,y,10.8,4.5,1,1)?'w':0);outline(g,['b'],'k');return g; } },
  { id: 'ghost-fish', name: '幽灵鱼', diff: { tier: 'adv', seed: 777 }, pal: {b: '#0c2438', k: '#1a2430', h: '#c4d8e4', w: '#ffffff'}, chunk: [10, 24], hidden: 0.15,
    build() { const g=mkGrid(16,14,'b');paint(g,(x,y)=>inE(x,y,8.0,7.0,5.8,4.2)?'h':0);paint(g,(x,y)=>inE(x,y,8.0,7.0,5.8,4.2)&&x%4===1?'h':0);paint(g,(x,y)=>inTri(x,y,[13.0,7.0],[15.0,4.0],[15.0,10.0])?'h':0);paint(g,(x,y)=>inE(x,y,4.5,5.9,1.2,1.2)?'w':0);paint(g,(x,y)=>inE(x,y,4.5,5.9,0.6,0.6)?'k':0);outline(g,['b'],'k');return g; } },
  { id: 'kraken', name: '大王乌贼', diff: { tier: 'hard', seed: 6010 }, pal: {b: '#0c2438', k: '#140a14', r: '#b43a3a', w: '#ffffff'}, chunk: [10, 24], hidden: 0.2,
    build() { const g=mkGrid(20,18,'b');paint(g,(x,y)=>inE(x,y,10.0,5.8,6.0,3.6)?'r':0);for(const cx of [4.4,8.4,12.4,16.0])paint(g,(x,y)=>Math.abs(x-cx)<1.4&&y>9.0&&y<15.3?'r':0);paint(g,(x,y)=>inE(x,y,10.0,5.8,6.0,3.6)&&hash(x,y)%6===0?'r':0);paint(g,(x,y)=>inE(x,y,8.4,5.0,1,1)||inE(x,y,12.0,5.0,1,1)?'w':0);outline(g,['b'],'k');return g; } }
];
