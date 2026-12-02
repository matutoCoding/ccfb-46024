// 容量引擎自检（Node 运行，无需浏览器）：
// 1) 圆柱/圆锥/球解析解对照积分法与网格法
// 2) 六种内置壶型积分法 vs 网格法误差 < 1ml
// 3) 烧成三次方缩放、出水几何公式
import assert from 'node:assert';
import { CentripetalSpline, splineRevolutionVolume, polylineVolume, innerProfile, type YR } from '../src/lib/geometry';
import { computeCapacity, meshVolume } from '../src/lib/volume';
import { closedRevolve } from '../src/lib/mesh';
import { requiredGreenCapacity, greenToFired } from '../src/lib/firing';
import { spoutTipY } from '../src/lib/pour';
import type { Accessory, ProfilePoint } from '../src/types';
import { LIBRARY_DESIGNS, LIBRARY_CLAYS } from '../src/data/seed';

const MM3_PER_ML = 1000;
let failures = 0;

function check(name: string, got: number, expect: number, tolMl: number) {
  const errMl = Math.abs(got - expect) / MM3_PER_ML;
  const ok = errMl <= tolMl;
  console.log(
    `${ok ? 'PASS' : 'FAIL'}  ${name.padEnd(34)} got=${(got / MM3_PER_ML).toFixed(4)}ml expect=${(expect / MM3_PER_ML).toFixed(4)}ml err=${errMl.toExponential(2)}ml`,
  );
  if (!ok) failures++;
}

// ---------- 解析几何体 ----------
// 圆柱 r=50 h=100 → π·2500·100
{
  const cyl: YR[] = [{ y: 0, r: 50 }, { y: 100, r: 50 }];
  const expect = Math.PI * 50 * 50 * 100;
  const spline = new CentripetalSpline(cyl);
  check('圆柱 样条GL积分', splineRevolutionVolume(spline, 0, 100), expect, 1e-6);
  check('圆柱 折线积分', polylineVolume(cyl, 0, 100), expect, 1e-9);
  const g = closedRevolve(cyl, 256);
  const pos = g.attributes.position.array as Float32Array;
  const idx = new Uint32Array(g.index!.array);
  check('圆柱 网格散度定理', meshVolume(pos, idx), expect, 0.1);
}

// 圆锥 r=60→0, h=120 → πr²h/3
{
  const cone: YR[] = [{ y: 0, r: 60 }, { y: 120, r: 0 }];
  const expect = (Math.PI * 60 * 60 * 120) / 3;
  const spline = new CentripetalSpline(cone);
  check('圆锥 样条GL积分', splineRevolutionVolume(spline, 0, 120), expect, 1e-5);
  const g = closedRevolve(cone, 256);
  check('圆锥 网格散度定理', meshVolume(g.attributes.position.array as Float32Array, new Uint32Array(g.index!.array)), expect, 0.1);
}

// 球 r=40，用 r(y)=sqrt(R²-(y-R)²) 折线逼近（64 段）
{
  const R = 40;
  const sphere: YR[] = [];
  for (let i = 0; i <= 64; i++) {
    const y = (2 * R * i) / 64;
    sphere.push({ y, r: Math.sqrt(Math.max(0, R * R - (y - R) ** 2)) });
  }
  const expect = (4 / 3) * Math.PI * R ** 3;
  check('球 折线积分(64段逼近)', polylineVolume(sphere, 0, 2 * R), expect, 0.5);
  const g = closedRevolve(sphere, 256);
  check('球 网格散度定理', meshVolume(g.attributes.position.array as Float32Array, new Uint32Array(g.index!.array)), expect, 0.5);
}

// ---------- 壁厚内腔：厚壁圆柱，内腔解析可算 ----------
// 外 r=50, h=100, 壁厚 5 → 内腔 r=45, 内底 y=5, 水位 y=95
{
  const cyl: ProfilePoint[] = [{ id: 'a', y: 0, r: 50 }, { id: 'b', y: 100, r: 50 }];
  const r = computeCapacity({ profile: cyl, wallThickness: 5, rimY: 95 });
  const expectMl = (Math.PI * 45 * 45 * 90) / MM3_PER_ML;
  const err = Math.abs(r.capacityIntegral - expectMl);
  console.log(`${err < 0.02 ? 'PASS' : 'FAIL'}  厚壁圆柱 内腔积分   got=${r.capacityIntegral.toFixed(4)}ml expect=${expectMl.toFixed(4)}ml err=${err.toExponential(2)}ml`);
  if (err >= 0.02) failures++;
  const meshErr = Math.abs(r.capacityMesh - expectMl);
  console.log(`${meshErr < 0.5 ? 'PASS' : 'FAIL'}  厚壁圆柱 内腔网格   got=${r.capacityMesh.toFixed(4)}ml err=${meshErr.toExponential(2)}ml (刻面残差)`);
  if (meshErr >= 0.5) failures++;
}

// ---------- 六种库壶型：积分 vs 网格，硬指标 <1ml ----------
console.log('\n— 库壶型容量双路校验 —');
for (const d of LIBRARY_DESIGNS) {
  const r = computeCapacity({ profile: d.profile, wallThickness: d.wallThickness, rimY: d.rimY });
  const ok = r.pass1ml;
  console.log(
    `${ok ? 'PASS' : 'FAIL'}  ${d.name.padEnd(6)} 容量=${r.capacityIntegral.toFixed(2)}ml 网格=${r.capacityMesh.toFixed(2)}ml 误差=${r.errorMl.toExponential(2)}ml (${r.errorPpm.toFixed(1)}ppm)`,
  );
  if (!ok) failures++;
}

// ---------- 烧成换算：s=0.12，容量 k³ ----------
{
  const clay = LIBRARY_CLAYS[0];
  const k = 1 - clay.shrinkage;
  const green = 300;
  const fired = green * k ** 3;
  const back = requiredGreenCapacity(fired, clay.shrinkage);
  const ok = Math.abs(back - green) < 1e-9 && Math.abs(greenToFired(100, clay.shrinkage) - 100 * k) < 1e-12;
  console.log(`${ok ? 'PASS' : 'FAIL'}  烧成 k³ 缩放往返 (k=${k.toFixed(3)}, ${green.toFixed(0)}ml→${fired.toFixed(2)}ml)`);
  if (!ok) failures++;
}

// ---------- 出水公式 ----------
{
  const spout: Accessory = {
    id: 's', kind: 'spout', name: 't', attachY: 60, length: 80, size: 10, angle: 15, baseDiameter: 14, createdAt: 0,
  };
  const expect = 60 + 80 * Math.sin((15 * Math.PI) / 180);
  const ok = Math.abs(spoutTipY(spout) - expect) < 1e-12;
  console.log(`${ok ? 'PASS' : 'FAIL'}  壶嘴尖端高度解析公式`);
  if (!ok) failures++;
}

console.log(`\n${failures === 0 ? '✅ 全部通过' : `❌ ${failures} 项失败`}`);
process.exit(failures === 0 ? 0 : 1);
