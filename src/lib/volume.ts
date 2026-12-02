// 容量引擎：积分法（基准） vs 渲染网格散度定理（独立对照），误差 < 1ml 校验
import type { PotDesign, ProfilePoint, VolumeResult } from '../types';
import {
  CentripetalSpline,
  splineRevolutionVolume,
  innerProfile,
  polylineVolume,
  type YR,
} from './geometry';
import { buildBodyGeometry } from './mesh';

/** 三角网格的散度定理有符号体积：V = 1/6 Σ (a · (b × c)) */
export function meshVolume(positions: Float32Array | number[], indices?: Uint32Array): number {
  let sum = 0;
  const tri = (ia: number, ib: number, ic: number) => {
    const ax = positions[ia * 3];
    const ay = positions[ia * 3 + 1];
    const az = positions[ia * 3 + 2];
    const bx = positions[ib * 3];
    const by = positions[ib * 3 + 1];
    const bz = positions[ib * 3 + 2];
    const cx = positions[ic * 3];
    const cy = positions[ic * 3 + 1];
    const cz = positions[ic * 3 + 2];
    sum += ax * (by * cz - bz * cy)
         + ay * (bz * cx - bx * cz)
         + az * (bx * cy - by * cx);
  };
  if (indices) {
    for (let i = 0; i < indices.length; i += 3) tri(indices[i], indices[i + 1], indices[i + 2]);
  } else {
    for (let i = 0; i < positions.length / 3; i += 3) tri(i, i + 1, i + 2);
  }
  return Math.abs(sum) / 6;
}

export interface CapacityInput {
  profile: ProfilePoint[];
  wallThickness: number;
  /** 水位上限高度（壶口内沿） */
  rimY: number;
}

/** 泥坯态容量计算，积分法与网格法双路并行 */
export function computeCapacity(input: CapacityInput): VolumeResult {
  const pts: YR[] = input.profile.map((p) => ({ y: p.y, r: p.r }));
  const spline = new CentripetalSpline(pts);
  const dense = spline.sample(32);
  const yBottom = dense[0].y;
  const waterY = Math.min(input.rimY, dense[dense.length - 1].y);

  // —— 路线 A：样条高斯积分（基准值）——
  const outerIntegral = splineRevolutionVolume(spline, yBottom, waterY); // mm³
  // 内壁基于控制折线法向偏移（直线段保持直线），再分段精确积分
  const controlPoly = pts;
  const inner = innerProfile(controlPoly, input.wallThickness);
  const innerBottom = inner.floorY;
  const innerCapacityMm3 = innerBottom >= waterY
    ? 0
    : polylineVolume(inner.wall, innerBottom, waterY);

  // —— 路线 B：实际渲染网格，散度定理（256 段圆周，刻面残差 <0.05ml）——
  const geom = buildBodyGeometry(input.profile, input.wallThickness, waterY, 256);
  const pos = geom.attributes.position.array as Float32Array;
  const idx = geom.index ? new Uint32Array(geom.index.array) : undefined;
  const meshMm3 = meshVolume(pos, idx);
  geom.dispose();

  const capacityIntegral = innerCapacityMm3 / 1000; // → ml
  const capacityMesh = meshMm3 / 1000;
  const errorMl = Math.abs(capacityIntegral - capacityMesh);
  const denom = Math.max(capacityIntegral, 1e-9);
  const errorPpm = (errorMl / denom) * 1e6;

  return {
    outerVolumeIntegral: outerIntegral / 1000,
    capacityIntegral,
    capacityMesh,
    errorMl,
    errorPpm,
    pass1ml: errorMl < 1,
    clayVolume: (outerIntegral - innerCapacityMm3) / 1000,
    waterY,
  };
}

export function designCapacity(design: PotDesign): VolumeResult {
  return computeCapacity({
    profile: design.profile,
    wallThickness: design.wallThickness,
    rimY: design.rimY,
  });
}
