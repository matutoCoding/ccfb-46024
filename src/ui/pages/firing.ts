// 烧成预览页：泥坯/烧成材质切换、灯光调节、烧成尺寸与容量换算
import { badge, btn, card, fmt, h, selectField } from '../dom';
import { go } from '../router';
import { getState } from '../../lib/store';
import { designCapacity } from '../../lib/volume';
import { firedDimensions, requiredGreenCapacity } from '../../lib/firing';
import { PotViewer, type ViewerLight } from '../../lib/viewer';
import { lightControls } from '../viewer-helper';
import { saveDesign } from '../../lib/store';
import { registerDisposer } from '../lifecycle';

export function firingPage(designId?: string): HTMLElement {
  const { designs, clays } = getState();
  if (!designs.length) return h('div', { class: 'empty' }, '暂无壶型');

  let design = designs.find((d) => d.id === designId) ?? designs[0];
  let firedMode = true;
  let viewer: PotViewer | null = null;
  const light: ViewerLight = { ambient: 0.7, key: 1.2, rim: 0.5 };

  const viewerWrap = h('div', { class: 'canvas-wrap viewer-wrap' },
    h('canvas', { style: 'width:100%;height:100%;display:block' }));
  const info = h('div', {});

  const getClay = () => clays.find((c) => c.id === design.clayId);
  const applyViewer = () => {
    if (!viewer) return;
    viewer.setClay(getClay(), firedMode);
    viewer.setLight(light);
    viewer.rebuild(design, getState().accessories, false, design.rimY);
  };

  function refreshInfo() {
    const clay = getClay();
    const vol = designCapacity(design);
    const height = design.profile[design.profile.length - 1].y - design.profile[0].y;
    const maxD = Math.max(...design.profile.map((p) => p.r)) * 2;
    const fired = clay ? firedDimensions(design, clay, vol) : undefined;
    const k = clay ? 1 - clay.shrinkage : 1;

    const stat = (name: string, v: string, sub = '') =>
      h('div', { class: 'stat' }, h('span', { class: 'k' }, name), h('span', { class: 'v mono' }, v, h('small', {}, ` ${sub}`)));

    const nodes: Node[] = [
      h('div', { class: 'stat-grid' },
        stat('泥坯高度', fmt(height), 'mm'),
        stat('烧成高度', fired ? fmt(fired.firedHeight) : '—', 'mm'),
        stat('泥坯最大直径', fmt(maxD), 'mm'),
        stat('烧成最大直径', fired ? fmt(fired.firedMaxDiameter) : '—', 'mm'),
        stat('泥坯容量', fmt(vol.capacityIntegral, 2), 'ml'),
        stat('烧成容量', fired ? fmt(fired.firedCapacity, 2) : '—', 'ml'),
      ),
      clay
        ? h('div', { class: 'alert alert-info', style: 'margin-top:10px' },
            `线性收缩因子 k=${fmt(k, 4)}（收缩率 ${fmt(clay.shrinkage * 100)}%）；容量按 k³=${fmt(k ** 3, 4)} 缩放。`,
            h('br'),
            `若客户要求烧成后 250ml，泥坯需做到 ${fmt(requiredGreenCapacity(250, clay.shrinkage), 1)}ml。`,
          )
        : h('div', { class: 'alert alert-warn', style: 'margin-top:10px' }, '该壶型未选泥料，无法计算烧成尺寸'),
    ];
    if (clay) {
      nodes.push(card('泥料质感参数',
        h('table', {},
          h('tbody', {},
            h('tr', {}, h('td', {}, '生坯颜色'), h('td', {}, h('span', { class: 'color-chip', style: `background:${clay.rawColor}` }), clay.rawColor)),
            h('tr', {}, h('td', {}, '烧成颜色'), h('td', {}, h('span', { class: 'color-chip', style: `background:${clay.firedColor}` }), clay.firedColor)),
            h('tr', {}, h('td', {}, '粗糙度'), h('td', { class: 'mono' }, String(clay.roughness))),
            h('tr', {}, h('td', {}, '清漆强度'), h('td', { class: 'mono' }, String(clay.clearcoat))),
            h('tr', {}, h('td', {}, '质感描述'), h('td', {}, clay.textureNote)),
          ),
        ),
      ));
    }
    nodes.push(h('div', { class: 'alert', style: 'background:#faf6ef;border:1px solid var(--line);margin-top:10px' },
      `容量双路校验：积分 ${fmt(vol.capacityIntegral, 2)}ml / 网格 ${fmt(vol.capacityMesh, 2)}ml，误差 ${fmt(vol.errorMl, 3)}ml`,
      vol.pass1ml ? badge(' <1ml 通过', 'ok') : badge(' 超差', 'warn'),
    ));
    info.replaceChildren(...nodes);
  }

  requestAnimationFrame(() => {
    viewer = new PotViewer(viewerWrap.querySelector('canvas')!);
    registerDisposer(() => viewer?.dispose());
    new ResizeObserver(() => viewer?.resize()).observe(viewerWrap);
    applyViewer();
  });

  const modeRow = h('div', { class: 'btn-row' });
  function syncMode() {
    modeRow.replaceChildren(
      btn('泥坯态', () => { firedMode = false; syncMode(); }, firedMode ? 'ghost' : 'primary'),
      btn('烧成态', () => { firedMode = true; syncMode(); }, firedMode ? 'primary' : 'ghost'),
    );
    applyViewer();
  }
  syncMode();

  refreshInfo();

  return h('div', {},
    h('div', { class: 'page-head' },
      h('div', {}, h('h2', {}, '烧成预览'), h('div', { class: 'sub' }, '按泥料收缩率换算烧成尺寸，PBR 材质预览烧成颜色与表面光泽')),
      btn('去轮廓设计', () => go(`#/profile/${design.id}`)),
    ),
    h('div', { class: 'split' },
      h('div', {},
        card('预览', modeRow, viewerWrap),
        lightControls(light, () => viewer?.setLight(light)),
      ),
      h('div', {},
        card('壶型与泥料',
          selectField('壶型', design.id, designs.map((d) => ({ value: d.id, label: d.name })), (v) => {
            design = designs.find((d) => d.id === v)!;
            viewer?.resetFrame();
            refreshInfo();
            applyViewer();
          }),
          selectField('泥料', design.clayId ?? '', clays.map((c) => ({ value: c.id, label: c.name })), async (v) => {
            design = { ...design, clayId: v };
            await saveDesign(design);
            refreshInfo();
            applyViewer();
          }),
        ),
        card('烧成尺寸与容量', info),
      ),
    ),
  );
}
