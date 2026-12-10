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
];
