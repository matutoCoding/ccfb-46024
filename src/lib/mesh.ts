// three.js 网格构建：壶身旋转壳、内腔封闭实体（供网格法体积校验）、参数化配件
import * as THREE from 'three';
import { CentripetalSpline, innerProfile, radiusAt, type InnerProfile, type YR } from './geometry';
import type { Accessory, ProfilePoint } from '../types';

export interface DenseProfile {
  spline: CentripetalSpline;
  outer: YR[];
  inner: InnerProfile;
  thickness: number;
}

export function buildDense(profile: ProfilePoint[], thickness: number, perSpan = 32): DenseProfile {
  const spline = new CentripetalSpline(profile.map((p) => ({ y: p.y, r: p.r })));
  const outer = spline.sample(perSpan);
  // 内壁基于原始控制折线偏移：保证直线段偏移后仍为直线，避免样条鼓曲缩腔
  const controlPoly = profile.map((p) => ({ y: p.y, r: p.r }));
  const inner = innerProfile(controlPoly, thickness);
  return { spline, outer, inner, thickness };
}

function ringPositions(poly: YR[], seg: number): { pos: number[]; rows: number } {
  const pos: number[] = [];
  for (const p of poly) {
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * Math.PI * 2;
      pos.push(p.r * Math.cos(a), p.y, p.r * Math.sin(a));
    }
  }
  return { pos, rows: poly.length };
}

function sideIndices(rows: number, seg: number): number[] {
  const idx: number[] = [];
  for (let i = 0; i < rows - 1; i++) {
    for (let j = 0; j < seg; j++) {
      const a = i * seg + j;
      const b = i * seg + ((j + 1) % seg);
      const c = (i + 1) * seg + j;
      const d = (i + 1) * seg + ((j + 1) % seg);
      idx.push(a, c, b, b, c, d);
    }
  }
  return idx;
}

function appendIdx(target: number[], src: number[], offset = 0) {
  for (let i = 0; i < src.length; i++) target.push(src[i] + offset);
}

/** 封闭旋转实体（两端加中心盖），用于散度定理体积计算 */
export function closedRevolve(polyIn: YR[], seg = 256): THREE.BufferGeometry {
  const poly = [...polyIn];
  const pos: number[] = [];
  const idx: number[] = [];
  const { pos: ringPos, rows } = ringPositions(poly, seg);
  appendIdx(pos, ringPos);
  appendIdx(idx, sideIndices(rows, seg));

  const addCap = (ringY: number, ringStart: number, top: boolean) => {
    const center = pos.length / 3;
    pos.push(0, ringY, 0);
    for (let j = 0; j < seg; j++) {
      const a = ringStart + j;
      const b = ringStart + ((j + 1) % seg);
      if (top) idx.push(center, b, a);
      else idx.push(center, a, b);
    }
  };
  if (poly[0].r > 1e-9) addCap(poly[0].y, 0, false);
  if (poly[rows - 1].r > 1e-9) addCap(poly[rows - 1].y, (rows - 1) * seg, true);

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * 容量校验用：内腔封闭实体。
 * 平底（中心顶点+扇形）→ 内壁环 → 水位顶盖，全程 watertight，供散度定理积分。
 */
export function buildBodyGeometry(
  profile: ProfilePoint[],
  thickness: number,
  waterY: number,
  seg = 256,
): THREE.BufferGeometry {
  const dense = buildDense(profile, thickness);
  const innerBottom = dense.inner.floorY;
  // wall：y 严格单调，首点 (floorY, floorR) 即平底边沿，末点封顶到水位面
  const wall = dense.inner.wall
    .filter((p) => p.y < waterY - 1e-9)
    .map((p) => ({ y: p.y, r: p.r }));
  const rTop = radiusAt(dense.inner.wall, waterY);
  wall.push({ y: waterY, r: Math.max(0, rTop) });
  const rows = wall.length;

  const pos: number[] = [];
  const idx: number[] = [];

  // 底中心（平底扇形与壁面第一环共用同一圈顶点，杜绝重合环退化面）
  const floorCenter = pos.length / 3;
  pos.push(0, innerBottom, 0);
  // 壁面环（第一环即平底边沿）
  const ringBase = pos.length / 3;
  for (const p of wall) {
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * Math.PI * 2;
      pos.push(p.r * Math.cos(a), p.y, p.r * Math.sin(a));
    }
  }
  // 平底扇形（与 closedRevolve 底盖同绕序约定）
  for (let j = 0; j < seg; j++) {
    idx.push(floorCenter, ringBase + j, ringBase + ((j + 1) % seg));
  }
  // 环与环（壁面朝外）
  for (let i = 0; i < rows - 1; i++) {
    for (let j = 0; j < seg; j++) {
      const a = ringBase + i * seg + j;
      const b = ringBase + i * seg + ((j + 1) % seg);
      const c = ringBase + (i + 1) * seg + j;
      const d = ringBase + (i + 1) * seg + ((j + 1) % seg);
      idx.push(a, c, b, b, c, d);
    }
  }

  // 水位顶盖（外法线 +y）
  const topCenter = pos.length / 3;
  pos.push(0, waterY, 0);
  const topRing = ringBase + (rows - 1) * seg;
  for (let j = 0; j < seg; j++) {
    idx.push(topCenter, topRing + ((j + 1) % seg), topRing + j);
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

/** 渲染用壶身壳（外壁+内壁+口沿环+底） */
export function buildBodyShell(dense: DenseProfile, seg = 96): THREE.BufferGeometry {
  const { outer, inner, thickness } = dense;
  const pos: number[] = [];
  const idx: number[] = [];

  // 外壁
  const outerRing = ringPositions(outer, seg);
  const outerBase = pos.length / 3;
  appendIdx(pos, outerRing.pos);
  appendIdx(idx, sideIndices(outerRing.rows, seg), outerBase);

  // 内壁（从内底到口沿，含平底中心）
  const innerBottom = inner.floorY;
  const innerPoly: YR[] = [{ y: innerBottom, r: 0 }, ...inner.wall];
  const innerRing = ringPositions(innerPoly, seg);
  const innerBase = pos.length / 3;
  appendIdx(pos, innerRing.pos);
  appendIdx(idx, sideIndices(innerRing.rows, seg), innerBase);

  // 口沿环：外壁顶圈 → 内壁顶圈
  const outerTop = outerBase + (outerRing.rows - 1) * seg;
  const innerTop = innerBase + (innerRing.rows - 1) * seg;
  for (let j = 0; j < seg; j++) {
    const oa = outerTop + j;
    const ob = outerTop + ((j + 1) % seg);
    const ia = innerTop + j;
    const ib = innerTop + ((j + 1) % seg);
    idx.push(oa, ia, ob, ob, ia, ib);
  }
  // 底盖
  const bottomCenter = pos.length / 3;
  pos.push(0, outer[0].y, 0);
  for (let j = 0; j < seg; j++) {
    idx.push(bottomCenter, j, (j + 1) % seg);
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** 沿曲线的变径圆管（壶嘴/壶把） */
function taperedTube(
  points: THREE.Vector3[],
  r0: number,
  r1: number,
  tubular = 48,
  radial = 16,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubular, false);
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= tubular; i++) {
    const t = i / tubular;
    const center = curve.getPointAt(t);
    const radius = r0 + (r1 - r0) * t;
    const n = frames.normals[i];
    const b = frames.binormals[i];
    for (let j = 0; j < radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const nx = Math.cos(a) * n.x + Math.sin(a) * b.x;
      const ny = Math.cos(a) * n.y + Math.sin(a) * b.y;
      const nz = Math.cos(a) * n.z + Math.sin(a) * b.z;
      pos.push(center.x + radius * nx, center.y + radius * ny, center.z + radius * nz);
    }
  }
  for (let i = 0; i < tubular; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * radial + j;
      const b = i * radial + ((j + 1) % radial);
      const c = (i + 1) * radial + j;
      const d = (i + 1) * radial + ((j + 1) % radial);
      idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function bodyRadiusAt(dense: DenseProfile, y: number): number {
  return radiusAt(dense.outer, y);
}

/** 壶嘴：根部在壶身表面，端部位置与 pour.spoutTipY 解析公式一致 */
export function buildSpout(acc: Accessory, dense: DenseProfile): THREE.BufferGeometry {
  const rad = (acc.angle * Math.PI) / 180;
  const rBody = bodyRadiusAt(dense, acc.attachY);
  const start = new THREE.Vector3(rBody - 2, acc.attachY, 0);
  const end = new THREE.Vector3(
    rBody + acc.length * Math.cos(rad),
    acc.attachY + acc.length * Math.sin(rad),
    0,
  );
  const mid1 = new THREE.Vector3(
    rBody + acc.length * 0.32 * Math.cos(rad),
    acc.attachY + acc.length * 0.18,
    0,
  );
  const mid2 = new THREE.Vector3(
    rBody + acc.length * 0.7 * Math.cos(rad),
    acc.attachY + acc.length * (0.55 * Math.sin(rad) + 0.12),
    0,
  );
  return taperedTube([start, mid1, mid2, end], acc.baseDiameter / 2, acc.size / 2);
}

/** 壶把：C 形耳圈，装在 -X 侧 */
export function buildHandle(acc: Accessory, dense: DenseProfile): THREE.BufferGeometry {
  const rTop = bodyRadiusAt(dense, acc.attachY + acc.size);
  const rBot = bodyRadiusAt(dense, acc.attachY);
  const reach = acc.length;
  const top = new THREE.Vector3(-rTop + 2, acc.attachY + acc.size, 0);
  const bot = new THREE.Vector3(-rBot + 2, acc.attachY, 0);
  const outerX = -Math.max(rTop, rBot) - reach;
  const midY = acc.attachY + acc.size / 2;
  const p1 = new THREE.Vector3(outerX * 0.55, acc.attachY + acc.size * 0.92, 0);
  const p2 = new THREE.Vector3(outerX, midY + acc.size * 0.12, 0);
  const p3 = new THREE.Vector3(outerX, midY - acc.size * 0.12, 0);
  const p4 = new THREE.Vector3(outerX * 0.55, acc.attachY + acc.size * 0.08, 0);
  return taperedTube([top, p1, p2, p3, p4, bot], acc.baseDiameter / 2, acc.baseDiameter / 2.1);
}

/** 壶盖：压盖式浅穹顶，座于口沿 */
export function buildLid(acc: Accessory, dense: DenseProfile): THREE.BufferGeometry {
  const rimY = dense.outer[dense.outer.length - 1].y;
  const rLid = radiusAt(dense.outer, rimY) - 0.8;
  const h = acc.size;
  const pts = [
    new THREE.Vector2(0, h * 0.95),
    new THREE.Vector2(rLid * 0.45, h * 1.02),
    new THREE.Vector2(rLid * 0.8, h * 0.72),
    new THREE.Vector2(rLid, h * 0.3),
    new THREE.Vector2(rLid, -1.5),
    new THREE.Vector2(rLid * 0.92, -2.5),
    new THREE.Vector2(0, -2.5),
  ];
  const g = new THREE.LatheGeometry(pts, 96);
  g.translate(0, rimY + 2.5, 0);
  g.computeVertexNormals();
  return g;
}

/** 壶钮：盖顶圆珠/桥钮简化为旋转体 */
export function buildKnob(acc: Accessory, lid?: Accessory): THREE.BufferGeometry {
  const r = acc.length / 2;
  const h = acc.size;
  const baseY = lid ? lid.size + 2.5 : 0;
  const pts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(r * 0.7, 0),
    new THREE.Vector2(r, h * 0.25),
    new THREE.Vector2(r * 0.85, h * 0.7),
    new THREE.Vector2(r * 0.45, h),
    new THREE.Vector2(0, h),
  ];
  const g = new THREE.LatheGeometry(pts, 64);
  g.translate(0, baseY, 0);
  g.computeVertexNormals();
  return g;
}
