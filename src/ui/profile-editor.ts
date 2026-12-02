// 2D 半边轮廓编辑器：r(横轴)-y(纵轴)，控制点拖拽/增删，镜像预览
import { h } from './dom';
import type { ProfilePoint } from '../types';
import { CentripetalSpline } from '../lib/geometry';
import { uid } from '../data/seed';

export class ProfileEditor {
  readonly el: HTMLCanvasElement;
  private points: ProfilePoint[];
  private onChange: (points: ProfilePoint[]) => void;
  private scale = 1;
  private pad = 46;
  private dragId: string | null = null;
  private hoverId: string | null = null;

  constructor(points: ProfilePoint[], onChange: (points: ProfilePoint[]) => void) {
    this.points = points;
    this.onChange = onChange;
    this.el = h('canvas', { width: 560, height: 420 }) as HTMLCanvasElement;
    this.el.style.touchAction = 'none';
    this.el.addEventListener('pointerdown', this.onDown);
    this.el.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);
    this.el.addEventListener('dblclick', this.onDblClick);
    this.draw();
  }

  setPoints(points: ProfilePoint[]) {
    this.points = points;
    this.draw();
  }

  private get bounds() {
    const maxY = Math.max(...this.points.map((p) => p.y));
    const maxR = Math.max(...this.points.map((p) => p.r));
    return { maxY: maxY * 1.12, maxR: maxR * 1.18 };
  }

  private toScreen(y: number, r: number): [number, number] {
    const w = this.el.width;
    const h = this.el.height;
    const { maxY, maxR } = this.bounds;
    const x = this.pad + (r / maxR) * (w - 2 * this.pad);
    const sy = h - this.pad - (y / maxY) * (h - 2 * this.pad);
    return [x, sy];
  }

  private toData(sx: number, sy: number): [number, number] {
    const w = this.el.width;
    const h = this.el.height;
    const { maxY, maxR } = this.bounds;
    const r = ((sx - this.pad) / (w - 2 * this.pad)) * maxR;
    const y = ((h - this.pad - sy) / (h - 2 * this.pad)) * maxY;
    return [Math.max(0, y), Math.max(0, r)];
  }

  private hitTest(sx: number, sy: number): ProfilePoint | null {
    for (let i = this.points.length - 1; i >= 0; i--) {
      const [x, y] = this.toScreen(this.points[i].y, this.points[i].r);
      if (Math.hypot(x - sx, y - sy) <= 9) return this.points[i];
    }
    return null;
  }

  private eventPos(e: PointerEvent): [number, number] {
    const rect = this.el.getBoundingClientRect();
    return [
      ((e.clientX - rect.left) / rect.width) * this.el.width,
      ((e.clientY - rect.top) / rect.height) * this.el.height,
    ];
  }

  private onDown = (e: PointerEvent) => {
    const [sx, sy] = this.eventPos(e);
    const hit = this.hitTest(sx, sy);
    if (hit) {
      this.dragId = hit.id;
      this.el.setPointerCapture(e.pointerId);
    }
  };

  private onMove = (e: PointerEvent) => {
    const [sx, sy] = this.eventPos(e);
    if (!this.dragId) {
      this.hoverId = this.hitTest(sx, sy)?.id ?? null;
      this.el.style.cursor = this.hoverId ? 'grab' : 'crosshair';
      this.draw();
      return;
    }
    const [y, r] = this.toData(sx, sy);
    const p = this.points.find((q) => q.id === this.dragId);
    if (!p) return;
    const idx = this.points.indexOf(p);
    const prev = this.points[idx - 1];
    const next = this.points[idx + 1];
    // 保持 y 单调、r 非负；首点必须在轴线上
    let ny = y;
    if (prev) ny = Math.max(ny, prev.y + 1);
    if (next) ny = Math.min(ny, next.y - 1);
    p.y = Number(ny.toFixed(2));
    p.r = idx === 0 ? 0 : Number(r.toFixed(2));
    this.onChange(this.points);
    this.draw();
  };

  private onUp = () => {
    this.dragId = null;
  };

  private onDblClick = (e: MouseEvent) => {
    const rect = this.el.getBoundingClientRect();
    const sx = ((e.clientX - rect.left) / rect.width) * this.el.width;
    const sy = ((e.clientY - rect.top) / rect.height) * this.el.height;
    const hit = this.hitTest(sx, sy);
    if (hit && this.points.length > 3 && hit.id !== this.points[0].id) {
      this.points = this.points.filter((p) => p.id !== hit.id);
      this.onChange(this.points);
      this.draw();
      return;
    }
    // 空白处双击：在样条曲线上按 y 插入新控制点
    const [y, r] = this.toData(sx, sy);
    let insertAt = this.points.findIndex((p) => p.y > y);
    if (insertAt <= 0) return;
    const spline = new CentripetalSpline(this.points.map((p) => ({ y: p.y, r: p.r })));
    const onCurve = spline.at(spline.tAtY(y));
    this.points.splice(insertAt, 0, { id: uid('p'), y: Number(y.toFixed(2)), r: Number(onCurve.r.toFixed(2)) });
    this.onChange(this.points);
    this.draw();
  };

  private draw() {
    const ctx = this.el.getContext('2d')!;
    const w = this.el.width;
    const h = this.el.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#fbf8f2';
    ctx.fillRect(0, 0, w, h);

    const { maxY, maxR } = this.bounds;
    // 网格 + 刻度
    ctx.strokeStyle = '#ece4d7';
    ctx.fillStyle = '#9a8d7e';
    ctx.font = '11px sans-serif';
    ctx.lineWidth = 1;
    for (let gy = 0; gy <= maxY; gy += 20) {
      const [, sy] = this.toScreen(gy, 0);
      ctx.beginPath();
      ctx.moveTo(this.pad - 6, sy);
      ctx.lineTo(w - 12, sy);
      ctx.stroke();
      ctx.fillText(`${gy}`, 8, sy + 4);
    }
    for (let gr = 0; gr <= maxR; gr += 20) {
      const [sx] = this.toScreen(0, gr);
      ctx.beginPath();
      ctx.moveTo(sx, 12);
      ctx.lineTo(sx, h - this.pad + 6);
      ctx.stroke();
      ctx.fillText(`${gr}`, sx - 8, h - this.pad + 20);
    }

    // 轴线
    const [, axisY] = this.toScreen(0, 0);
    ctx.strokeStyle = '#b06a45';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(this.pad - 6, axisY);
    ctx.lineTo(w - 12, axisY);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#b06a45';
    ctx.fillText('旋转轴 r=0 → 高度 y(mm)', this.pad, axisY - 8);

    const spline = new CentripetalSpline(this.points.map((p) => ({ y: p.y, r: p.r })));
    const dense = spline.sample(20);
    const trace = (mirror: boolean) => {
      ctx.beginPath();
      dense.forEach((p, i) => {
        const [x, y] = this.toScreen(p.y, p.r);
        const xx = mirror ? 2 * this.toScreen(0, 0)[0] - x : x;
        if (i === 0) ctx.moveTo(xx, y);
        else ctx.lineTo(xx, y);
      });
    };
    // 镜像半边（淡色）
    ctx.strokeStyle = '#d8b9a4';
    ctx.lineWidth = 2;
    trace(true);
    ctx.stroke();
    // 主半边
    ctx.strokeStyle = '#8a4b2c';
    ctx.lineWidth = 2.5;
    trace(false);
    ctx.stroke();
    // 控制折线
    ctx.strokeStyle = '#c9b39f';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    this.points.forEach((p, i) => {
      const [x, y] = this.toScreen(p.y, p.r);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.setLineDash([]);

    // 控制点
    for (const p of this.points) {
      const [x, y] = this.toScreen(p.y, p.r);
      ctx.beginPath();
      ctx.arc(x, y, p.id === this.hoverId ? 7 : 5.5, 0, Math.PI * 2);
      ctx.fillStyle = p.id === this.hoverId ? '#c2693f' : '#fff';
      ctx.fill();
      ctx.strokeStyle = '#8a4b2c';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.fillStyle = '#7a6b5f';
    ctx.font = '12px sans-serif';
    ctx.fillText('拖拽控制点调整 · 双击空白加点 · 双击控制点删除（首点除外）', this.pad, 22);
  }

  dispose() {
    this.el.removeEventListener('pointerdown', this.onDown);
    this.el.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
    this.el.removeEventListener('dblclick', this.onDblClick);
  }
}
