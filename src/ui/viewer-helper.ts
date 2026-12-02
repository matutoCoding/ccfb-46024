// 3D 预览挂载与灯光调节复用
import { h } from './dom';
import { PotViewer, type ViewerLight } from '../lib/viewer';

export function mountViewer(canvas: HTMLCanvasElement): PotViewer {
  const viewer = new PotViewer(canvas);
  const ro = new ResizeObserver(() => viewer.resize());
  ro.observe(canvas);
  requestAnimationFrame(() => viewer.resize());
  return viewer;
}

export function lightControls(current: ViewerLight, onChange: (v: ViewerLight) => void): HTMLElement {
  const slider = (label: string, key: keyof ViewerLight) =>
    h('label', { class: 'field light-row' },
      h('span', { class: 'field-label' }, label),
      h('input', {
        type: 'range', min: '0', max: '2.5', step: '0.05', value: String(current[key]),
        oninput: (e: Event) => {
          current[key] = parseFloat((e.target as HTMLInputElement).value);
          onChange(current);
        },
      }),
    );
  return h('div', { class: 'card' },
    h('h3', { class: 'card-title' }, '灯光'),
    h('div', { class: 'card-body' },
      slider('环境光', 'ambient'),
      slider('主光', 'key'),
      slider('轮廓光', 'rim'),
    ),
  );
}
