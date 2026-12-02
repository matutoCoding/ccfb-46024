// 内置测试数据：六种经典壶型、四种泥料、每壶一套配件
import type { Accessory, Clay, PotDesign, ProfilePoint } from '../types';

let counter = 0;
export function uid(prefix = 'id'): string {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}-${counter}-${Math.random().toString(36).slice(2, 7)}`;
}

const pt = (y: number, r: number): ProfilePoint => ({ id: uid('p'), y, r });

// ---------------- 四种泥料 ----------------
export const LIBRARY_CLAYS: Clay[] = [
  {
    id: 'clay-zini',
    name: '紫泥',
    shrinkage: 0.12,
    rawColor: '#7a5546',
    firedColor: '#5b3a2c',
    roughness: 0.45,
    metalness: 0.02,
    clearcoat: 0.35,
    clearcoatRoughness: 0.5,
    textureNote: '温润亚光，隐现细砂，烧成呈紫棕',
    createdAt: 1733000000000,
  },
  {
    id: 'clay-zhuni',
    name: '朱泥',
    shrinkage: 0.18,
    rawColor: '#b06048',
    firedColor: '#9e3f2c',
    roughness: 0.28,
    metalness: 0.03,
    clearcoat: 0.6,
    clearcoatRoughness: 0.25,
    textureNote: '泥质细腻，烧成光洁红润，收缩大易变形',
    createdAt: 1733000000001,
  },
  {
    id: 'clay-duanni',
    name: '段泥',
    shrinkage: 0.13,
    rawColor: '#bdae82',
    firedColor: '#c2a05c',
    roughness: 0.55,
    metalness: 0.01,
    clearcoat: 0.2,
    clearcoatRoughness: 0.6,
    textureNote: '梨皮粗砂质感，米黄偏金，颗粒明显',
    createdAt: 1733000000002,
  },
  {
    id: 'clay-dicaoqing',
    name: '底槽清',
    shrinkage: 0.11,
    rawColor: '#63503c',
    firedColor: '#4a3626',
    roughness: 0.38,
    metalness: 0.02,
    clearcoat: 0.45,
    clearcoatRoughness: 0.4,
    textureNote: '泥色沉稳厚重，温润发色深，古雅',
    createdAt: 1733000000003,
  },
];

// ---------------- 六种壶型轮廓（y=高度mm，r=半径mm） ----------------
interface ShapeDef {
  name: string;
  wall: number;
  rimY: number;
  profile: [number, number][];
  spout: [number, number, number]; // attachY, length, angle
  handle: [number, number]; // attachY, span
}

const SHAPES: ShapeDef[] = [
  {
    name: '西施',
    wall: 5,
    rimY: 80,
    profile: [[0, 0], [6, 34], [14, 46], [30, 52], [50, 50], [66, 42], [78, 28], [84, 22], [86, 22]],
    spout: [56, 62, 25],
    handle: [28, 38],
  },
  {
    name: '石瓢',
    wall: 5,
    rimY: 72,
    profile: [[0, 0], [8, 40], [20, 48], [36, 46], [52, 38], [64, 28], [72, 20], [76, 18], [78, 18]],
    spout: [48, 58, 26],
    handle: [22, 34],
  },
  {
    name: '仿古',
    wall: 5,
    rimY: 90,
    profile: [[0, 0], [8, 38], [22, 48], [44, 52], [66, 48], [80, 38], [88, 26], [93, 23], [96, 24]],
    spout: [60, 68, 27],
    handle: [32, 42],
  },
  {
    name: '井栏',
    wall: 4.5,
    rimY: 82,
    profile: [[0, 0], [6, 40], [16, 46], [40, 47], [64, 45], [78, 40], [84, 34], [88, 33]],
    spout: [54, 60, 28],
    handle: [28, 40],
  },
  {
    name: '掇球',
    wall: 5,
    rimY: 116,
    profile: [[0, 0], [10, 30], [24, 44], [44, 52], [66, 50], [84, 40], [98, 28], [108, 20], [114, 18], [118, 19], [122, 20]],
    spout: [78, 72, 32],
    handle: [42, 52],
  },
  {
    name: '水平',
    wall: 4,
    rimY: 66,
    profile: [[0, 0], [6, 28], [14, 38], [30, 42], [46, 40], [58, 32], [66, 22], [70, 18], [72, 18]],
    spout: [44, 48, 28],
    handle: [22, 30],
  },
];

export const LIBRARY_ACCESSORIES: Accessory[] = [];
export const LIBRARY_DESIGNS: PotDesign[] = [];

SHAPES.forEach((s, i) => {
  const key = s.name;
  const maxR = Math.max(...s.profile.map((q) => q[1]));
  const spoutId = `acc-spout-${i}`;
  const handleId = `acc-handle-${i}`;
  const lidId = `acc-lid-${i}`;
  const knobId = `acc-knob-${i}`;
  const base = 1733100000000 + i * 1000;

  LIBRARY_ACCESSORIES.push(
    {
      id: spoutId, kind: 'spout', name: `${key}·一捺嘴`,
      attachY: s.spout[0], length: s.spout[1], size: 10, angle: s.spout[2],
      baseDiameter: 14, createdAt: base,
    },
    {
      id: handleId, kind: 'handle', name: `${key}·耳圈把`,
      attachY: s.handle[0], length: 30, size: s.handle[1], angle: 0,
      baseDiameter: 10, createdAt: base + 1,
    },
    {
      id: lidId, kind: 'lid', name: `${key}·压盖`,
      attachY: 0, length: maxR * 2 - 4, size: 9, angle: 0,
      baseDiameter: 0, createdAt: base + 2,
    },
    {
      id: knobId, kind: 'knob', name: `${key}·圆珠钮`,
      attachY: 0, length: 16, size: 12, angle: 0,
      baseDiameter: 0, createdAt: base + 3,
    },
  );

  LIBRARY_DESIGNS.push({
    id: `design-${i}`,
    name: `${key}壶`,
    source: 'library',
    profile: s.profile.map(([y, r]) => pt(y, r)),
    wallThickness: s.wall,
    rimY: s.rimY,
    spoutId,
    handleId,
    lidId,
    knobId,
    clayId: LIBRARY_CLAYS[i % LIBRARY_CLAYS.length].id,
    updatedAt: base,
    createdAt: base,
  });
});
