// 尺寸图 SVG 导出：半边轮廓+镜像、关键尺寸标注、泥坯/烧成对照
import type { Clay, PotDesign } from '../types';
import { CentripetalSpline } from './geometry';
import { designCapacity } from './volume';
import { firedDimensions } from './firing';
import { fmt } from '../ui/dom';

export function buildDimensionSvg(design: PotDesign, clay?: Clay): string {
  const spline = new CentripetalSpline(design.profile.map((p) => ({ y: p.y, r: p.r })));
  const dense = spline.sample(24);
  const maxY = design.profile[design.profile.length - 1].y;
  const maxR = Math.max(...design.profile.map((p) => p.r));
  const W = 760;
  const H = 620;
  const padL = 110;
  const padB = 90;
  const padT = 70;
  const scale = Math.min((W - padL - 180) / (maxR * 2.4), (H - padB - padT) / (maxY * 1.15));
  const cx = W / 2;
  const baseY = H - padB;
  const X = (r: number) => cx + r * scale;
  const Y = (y: number) => baseY - y * scale;

  const right = dense.map((p) => `${X(p.r).toFixed(1)},${Y(p.y).toFixed(1)}`).join(' ');
  const left = dense.map((p) => `${X(-p.r).toFixed(1)},${Y(p.y).toFixed(1)}`).reverse().join(' ');
  const rimR = design.profile[design.profile.length - 1].r;

  const vol = designCapacity(design);
  const fired = clay ? firedDimensions(design, clay, vol) : undefined;
  const dim = (x1: number, y1: number, x2: number, y2: number, text: string, tx: number, ty: number) => `
    <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#9e5a38" stroke-width="1.2" marker-start="url(#arr)" marker-end="url(#arr)"/>
    <text x="${tx}" y="${ty}" fill="#9e5a38" font-size="14" text-anchor="middle">${text}</text>`;

  const firedNote = clay
    ? `烧成（${clay.name}，收缩 ${fmt(clay.shrinkage * 100)}%）：高 ${fmt(fired!.firedHeight)}mm × 径 ${fmt(fired!.firedMaxDiameter)}mm，容量 ${fmt(fired!.firedCapacity, 1)}ml`
    : '未指定泥料，暂无烧成尺寸';

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Microsoft YaHei, sans-serif">
  <defs>
    <marker id="arr" markerWidth="8" markerHeight="8" refX="4" refY="4" orient="auto">
      <path d="M0,0 L8,4 L0,8 z" fill="#9e5a38"/>
    </marker>
  </defs>
  <rect width="100%" height="100%" fill="#fffdf8"/>
  <text x="${padL}" y="36" font-size="22" font-weight="700" fill="#3a2f28">${design.name} · 尺寸图</text>
  <text x="${padL}" y="56" font-size="13" fill="#7a6b5f">壁厚 ${design.wallThickness}mm ｜ 泥坯容量 ${fmt(vol.capacityIntegral, 1)}ml ｜ 容量校验误差 ${fmt(vol.errorMl, 3)}ml</text>

  <line x1="${cx}" y1="${Y(0) - 6}" x2="${cx}" y2="${Y(maxY) + 10}" stroke="#b06a45" stroke-dasharray="6 5" stroke-width="1"/>
  <polygon points="${right} ${left}" fill="#f0ddcf" fill-opacity="0.55" stroke="#8a4b2c" stroke-width="2" stroke-linejoin="round"/>
  <line x1="${X(-rimR)}" y1="${Y(design.rimY)}" x2="${X(rimR)}" y2="${Y(design.rimY)}" stroke="#3d5a75" stroke-dasharray="4 4" stroke-width="1.2"/>
  <text x="${X(rimR) + 8}" y="${Y(design.rimY) + 4}" font-size="12" fill="#3d5a75">壶口/水位 ${fmt(design.rimY)}mm</text>

  ${dim(cx, Y(0), cx, Y(maxY), `总高 ${fmt(maxY)}mm`, cx - 52, (Y(0) + Y(maxY)) / 2)}
  ${dim(X(-maxR), Y(0) + 26, X(maxR), Y(0) + 26, `最大直径 ${fmt(maxR * 2)}mm`, cx, Y(0) + 46)}
  ${dim(X(rimR), Y(maxY) - 8, X(-rimR), Y(maxY) - 8, `口径 ${fmt(rimR * 2)}mm`, cx, Y(maxY) - 16)}

  <text x="${padL}" y="${H - 48}" font-size="13" fill="#3a2f28">${firedNote}</text>
  <text x="${padL}" y="${H - 26}" font-size="12" fill="#7a6b5f">单位：mm ｜ 生成时间 ${new Date().toLocaleString('zh-CN')} ｜ 紫砂设计系统</text>
</svg>`;
}

export function downloadSvg(filename: string, svg: string) {
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
