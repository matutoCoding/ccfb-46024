// 几何核心：向心 Catmull-Rom 样条、高斯-勒让德积分、法向壁厚偏移
// 坐标系：y = 高度(mm)，r = 旋转半径(mm)，绕 y 轴旋转

export interface YR {
  y: number;
  r: number;
}

/** 16 点高斯-勒让德节点（区间 [-1,1]） */
const GL16_NODES = [
  -0.09501250983763744, 0.09501250983763744,
  -0.28160355077925891, 0.28160355077925891,
  -0.45801677765722739, 0.45801677765722739,
  -0.61787624440264375, 0.61787624440264375,
  -0.75540440835500303, 0.75540440835500303,
  -0.86563120238783175, 0.86563120238783175,
  -0.94457502307323258, 0.94457502307323258,
  -0.98940093499164993, 0.98940093499164993,
];
const GL16_WEIGHTS = [
  0.189450610455068496, 0.189450610455068496,
  0.182603415044923589, 0.182603415044923589,
  0.169156519395002538, 0.169156519395002538,
  0.149595988816576732, 0.149595988816576732,
  0.124628971255533872, 0.124628971255533872,
  0.095158511682492785, 0.095158511682492785,
  0.062253523938647893, 0.062253523938647893,
  0.027152459411754095, 0.027152459411754095,
];

/** 向心 Catmull-Rom 样条（alpha=0.5），单调 y，返回按参数 t 求值的函数 */
export class CentripetalSpline {
  private px: number[];
  private py: number[];
  private tk: number[];
  readonly n: number;

  constructor(points: YR[]) {
    if (points.length < 2) throw new Error('样条至少需要 2 个控制点');
    const p = points.map((q) => ({ r: q.r, y: q.y }));
    // 钳制端点虚拟点
    p.unshift({ r: 2 * p[0].r - p[1].r, y: 2 * p[0].y - p[1].y });
    const last = p.length - 1;
    p.push({ r: 2 * p[last].r - p[last - 1].r, y: 2 * p[last].y - p[last - 1].y });

    this.px = p.map((q) => q.r);
    this.py = p.map((q) => q.y);
    const t = new Array<number>(p.length).fill(0);
    for (let i = 1; i < p.length; i++) {
      const dx = this.px[i] - this.px[i - 1];
      const dy = this.py[i] - this.py[i - 1];
      t[i] = t[i - 1] + Math.sqrt(Math.hypot(dx, dy));
    }
    this.tk = t;
    this.n = points.length;
  }

  /** 原始控制点 i（0..n-1）对应的参数 t */
  knotT(i: number): number {
    return this.tk[i + 1];
  }

  /** 在参数 t 处求值 */
  at(t: number): YR {
    const tk = this.tk;
    let i = 1;
    while (i < tk.length - 2 && t > tk[i + 1]) i++;
    const [t0, t1, t2, t3] = [tk[i - 1], tk[i], tk[i + 1], tk[i + 2]];
    const p = this.px;
    const q = this.py;
    const A1 = (a: number[], k: number) =>
      ((t1 - t) / (t1 - t0)) * a[k - 1] + ((t - t0) / (t1 - t0)) * a[k];
    const A2 = (a: number[], k: number) =>
      ((t2 - t) / (t2 - t1)) * a[k] + ((t - t1) / (t2 - t1)) * a[k + 1];
    const A3 = (a: number[], k: number) =>
      ((t3 - t) / (t3 - t2)) * a[k + 1] + ((t - t2) / (t3 - t2)) * a[k + 2];
    const B1 = (a: number[]) =>
      ((t2 - t) / (t2 - t0)) * A1(a, i) + ((t - t0) / (t2 - t0)) * A2(a, i);
    const B2 = (a: number[]) =>
      ((t3 - t) / (t3 - t1)) * A2(a, i) + ((t - t1) / (t3 - t1)) * A3(a, i);
    const C = (a: number[]) =>
      ((t2 - t) / (t2 - t1)) * B1(a) + ((t - t1) / (t2 - t1)) * B2(a);
    return { r: C(p), y: C(q) };
  }

  /** 二分查找 y 对应的参数 t（要求 y 单调） */
  tAtY(y: number): number {
    const tLo = this.knotT(0);
    const tHi = this.knotT(this.n - 1);
    if (y <= this.at(tLo).y) return tLo;
    if (y >= this.at(tHi).y) return tHi;
    let lo = tLo;
    let hi = tHi;
    for (let k = 0; k < 60; k++) {
      const mid = (lo + hi) / 2;
      if (this.at(mid).y < y) lo = mid;
      else hi = mid;
    }
    return (lo + hi) / 2;
  }

  /** 密采样轮廓折线 */
  sample(perSpan = 24): YR[] {
    const out: YR[] = [];
    for (let i = 0; i < this.n - 1; i++) {
      const t0 = this.knotT(i);
      const t1 = this.knotT(i + 1);
      for (let j = 0; j < perSpan; j++) {
        out.push(this.at(t0 + ((t1 - t0) * j) / perSpan));
      }
    }
    out.push(this.at(this.knotT(this.n - 1)));
    return out;
  }
}

/**
 * 旋转体积分：V = π ∫ r(t)² · y'(t) dt，逐控制点段做 16 点高斯积分。
 * 对样条曲线为高阶数值积分，误差远低于 0.01ml 量级。
 */
export function splineRevolutionVolume(spline: CentripetalSpline, y0: number, y1: number): number {
  const tStart = spline.tAtY(y0);
  const tEnd = spline.tAtY(y1);
  let vol = 0;
  const n = spline.n;
  for (let i = 0; i < n - 1; i++) {
    const ka = spline.knotT(i);
    const kb = spline.knotT(i + 1);
    const a = Math.max(ka, tStart);
    const b = Math.min(kb, tEnd);
    if (b <= a) continue;
    const half = (b - a) / 2;
    const mid = (a + b) / 2;
    let seg = 0;
    for (let g = 0; g < GL16_NODES.length; g++) {
      const t = mid + half * GL16_NODES[g];
      const p = spline.at(t);
      const eps = half * 1e-7;
      const dy = (spline.at(t + eps).y - spline.at(t - eps).y) / (2 * eps);
      seg += GL16_WEIGHTS[g] * p.r * p.r * dy;
    }
    vol += half * seg;
  }
  return Math.PI * vol;
}

/** 折线上按 y 线性插值求 r（y 需单调） */
export function radiusAt(poly: YR[], y: number): number {
  if (y <= poly[0].y) return poly[0].r;
  const last = poly.length - 1;
  if (y >= poly[last].y) return poly[last].r;
  let lo = 0;
  let hi = last;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (poly[mid].y <= y) lo = mid;
    else hi = mid;
  }
  const f = (y - poly[lo].y) / (poly[hi].y - poly[lo].y);
  return poly[lo].r + f * (poly[hi].r - poly[lo].r);
}

export interface InnerProfile {
  /** 平底高度 */
  floorY: number;
  /** 平底半径（= 内壁在 floorY 处的半径） */
  floorR: number;
  /** 内壁壁面折线，y 严格单调递增，首点即 (floorY, floorR) */
  wall: YR[];
}

/**
 * 内壁轮廓：沿控制折线法向偏移壁厚 t。
 * 返回平底信息 + y 严格单调的内壁折线（不含 (floorY,0) 中心重复点）。
 */
export function innerProfile(outer: YR[], thickness: number): InnerProfile {
  const offset: YR[] = [];
  for (let i = 0; i < outer.length; i++) {
    // 首末点用单侧邻边法线，避免被钳制虚拟端点污染
    const i0 = i === 0 ? 0 : i - 1;
    const i1 = i === outer.length - 1 ? i : i + 1;
    const prev = outer[i0];
    const next = outer[i1];
    let dy = next.y - prev.y;
    let dr = next.r - prev.r;
    const len = Math.hypot(dy, dr) || 1;
    dy /= len;
    dr /= len;
    // 法向 (dr, -dy)：r 分量为 -dy，竖直壁处指向轴心
    const ny = dr;
    const nr = -dy;
    offset.push({
      y: outer[i].y + thickness * ny,
      r: Math.max(0, outer[i].r + thickness * nr),
    });
  }
  const floorY = outer[0].y + thickness;
  const yMax = outer[outer.length - 1].y;
  const floorR = Math.max(0, radiusAt(offset, floorY));
  const wall: YR[] = [{ y: floorY, r: floorR }];
  for (const p of outer) {
    if (p.y <= floorY) continue;
    wall.push({ y: p.y, r: Math.max(0, radiusAt(offset, p.y)) });
  }
  if (wall[wall.length - 1].y < yMax) {
    wall.push({ y: yMax, r: Math.max(0, radiusAt(offset, yMax)) });
  }
  return { floorY, floorR, wall };
}

/**
 * 折线旋转体体积：逐段积分，支持竖直段（dy=0，平底/台阶）与水平段。
 * r 线性变化时 ∫r²dy = (rA²+rA·rB+rB²)·dy/3；dy=0 的水平段贡献为 0。
 */
export function polylineVolume(poly: YR[], y0: number, y1: number): number {
  let vol = 0;
  for (let i = 0; i < poly.length - 1; i++) {
    const pA = poly[i];
    const pB = poly[i + 1];
    if (pB.y <= y0 || pA.y >= y1) continue;
    const dy = pB.y - pA.y;
    if (Math.abs(dy) < 1e-12) continue; // 平底等 y 段，无体积贡献
    const t0 = Math.max(0, (y0 - pA.y) / dy);
    const t1 = Math.min(1, (y1 - pA.y) / dy);
    if (t1 <= t0) continue;
    const r0 = pA.r + (pB.r - pA.r) * t0;
    const r1 = pA.r + (pB.r - pA.r) * t1;
    const h = (t1 - t0) * dy;
    vol += ((r0 * r0 + r0 * r1 + r1 * r1) * h) / 3;
  }
  return Math.PI * vol;
}
