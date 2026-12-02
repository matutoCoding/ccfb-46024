// 烧成换算：线性收缩 k=(1-s)，面积 k²，体积/容量 k³
import type { Clay, PotDesign, VolumeResult } from '../types';

export interface FiredDims {
  factor: number;
  /** 烧成后高度/直径等线性尺寸缩放因子对应的 mm 值 */
  firedHeight: number;
  firedMaxDiameter: number;
  /** 烧成后容量 ml */
  firedCapacity: number;
  /** 烧成后壶身泥料体积 ml */
  firedClayVolume: number;
}

export function firedDimensions(
  design: PotDesign,
  clay: Clay,
  green: VolumeResult,
): FiredDims {
  const k = 1 - clay.shrinkage;
  const height = design.profile[design.profile.length - 1].y - design.profile[0].y;
  const maxR = Math.max(...design.profile.map((p) => p.r));
  return {
    factor: k,
    firedHeight: height * k,
    firedMaxDiameter: maxR * 2 * k,
    firedCapacity: green.capacityIntegral * k * k * k,
    firedClayVolume: green.clayVolume * k * k * k,
  };
}

/** 给定目标烧成容量，反推泥坯需要做到的容量 */
export function requiredGreenCapacity(targetFiredMl: number, shrinkage: number): number {
  const k = 1 - shrinkage;
  return targetFiredMl / (k * k * k);
}

/** 泥坯线性尺寸 → 烧成尺寸 */
export function greenToFired(mm: number, shrinkage: number): number {
  return mm * (1 - shrinkage);
}

/** 烧成尺寸 → 泥坯尺寸（制坯参考） */
export function firedToGreen(mm: number, shrinkage: number): number {
  return mm / (1 - shrinkage);
}
