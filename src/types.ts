// 全局领域类型定义 —— 单位约定：长度 mm，体积 ml，颜色为 sRGB 十六进制

/** 轮廓控制点（壶身右半边，y 为高度，r 为到中心轴半径） */
export interface ProfilePoint {
  id: string;
  y: number;
  r: number;
}

/** 泥料 */
export interface Clay {
  id: string;
  name: string;
  /** 烧成收缩率，0~1，如 0.12 表示 12% */
  shrinkage: number;
  /** 生坯颜色 */
  rawColor: string;
  /** 烧成颜色 */
  firedColor: string;
  /** 烧成后表面质感参数 */
  roughness: number;
  metalness: number;
  clearcoat: number;
  clearcoatRoughness: number;
  /** 质感描述 */
  textureNote: string;
  createdAt: number;
}

/** 配件类型 */
export type AccessoryKind = 'spout' | 'handle' | 'lid' | 'knob';

/** 配件（壶嘴/壶把/盖/钮）参数化设计 */
export interface Accessory {
  id: string;
  kind: AccessoryKind;
  name: string;
  /** 安装高度（mm，相对壶底） */
  attachY: number;
  /** 壶嘴/壶把：伸出长度；盖/钮：直径方向尺寸 */
  length: number;
  /** 壶嘴：端口径；壶把：把圈宽度；盖：盖面高度；钮：钮高 */
  size: number;
  /** 壶嘴仰角（度，水平为 0，向上为正）；其他配件预留 */
  angle: number;
  /** 壶嘴/壶把根部直径 */
  baseDiameter: number;
  createdAt: number;
}

/** 完整壶型设计方案 */
export interface PotDesign {
  id: string;
  name: string;
  /** 来源：库内置 / 复制改造 / 自定义 */
  source: 'library' | 'custom';
  /** 库壶型 id（若为复制改造） */
  basedOn?: string;
  profile: ProfilePoint[];
  /** 壁厚 mm */
  wallThickness: number;
  /** 壶口内沿高度 mm（容量计算的水位上限，通常取口沿 y） */
  rimY: number;
  spoutId?: string;
  handleId?: string;
  lidId?: string;
  knobId?: string;
  /** 选定泥料 */
  clayId?: string;
  /** 最近一次容量自检结果快照 */
  lastCheck?: VolumeCheck;
  updatedAt: number;
  createdAt: number;
}

/** 容量计算结果（泥坯态） */
export interface VolumeResult {
  /** 外轮廓包围体积（积分法）ml */
  outerVolumeIntegral: number;
  /** 内腔容量（积分法）ml */
  capacityIntegral: number;
  /** 内腔容量（渲染网格散度定理）ml */
  capacityMesh: number;
  /** 两种方法差值 ml（绝对值） */
  errorMl: number;
  /** 相对误差 */
  errorPpm: number;
  /** 网格体积相对积分体积误差是否 < 1ml */
  pass1ml: boolean;
  /** 壶身泥料体积 ml（外−内） */
  clayVolume: number;
  /** 计算水位上限 mm */
  waterY: number;
}

export interface VolumeCheck {
  at: number;
  capacityGreen: number;
  capacityFired: number;
  errorMl: number;
  pass: boolean;
}

/** 出水校验结果 */
export interface PourCheck {
  ok: boolean;
  spoutTipY: number;
  rimY: number;
  diff: number;
  message: string;
}

/** 订单 */
export interface Order {
  id: string;
  orderNo: string;
  customer: string;
  phone: string;
  designId: string;
  designName: string;
  clayId?: string;
  clayName?: string;
  quantity: number;
  /** 期望烧成后容量 ml */
  targetCapacityMl?: number;
  note: string;
  status: '待排产' | '制作中' | '待烧成' | '已完成';
  createdAt: number;
}

/** IndexedDB 存储名 */
export type StoreName = 'clays' | 'accessories' | 'designs' | 'orders';
