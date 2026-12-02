// 壶型库页：六种经典器型浏览、复制改造、新建自定义
import { badge, btn, card, fmt, h } from '../dom';
import { go } from '../router';
import { cloneDesign, getState, saveDesign } from '../../lib/store';
import { designCapacity } from '../../lib/volume';
import type { PotDesign } from '../../types';
import { uid } from '../../data/seed';

export function libraryPage(): HTMLElement {
  const { designs, clays } = getState();
  const clayName = (id?: string) => clays.find((c) => c.id === id)?.name ?? '未选泥料';

  const blankDesign = (): PotDesign => ({
    id: uid('design'),
    name: '自定义壶型',
    source: 'custom',
    profile: [
      { id: uid('p'), y: 0, r: 0 },
      { id: uid('p'), y: 15, r: 35 },
      { id: uid('p'), y: 45, r: 48 },
      { id: uid('p'), y: 75, r: 40 },
      { id: uid('p'), y: 90, r: 24 },
      { id: uid('p'), y: 92, r: 24 },
    ],
    wallThickness: 5,
    rimY: 86,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  });

  const doClone = async (d: PotDesign) => {
    const copy = cloneDesign(d, `${d.name}（改）`);
    await saveDesign(copy);
    go(`#/profile/${copy.id}`);
  };

  const cards = designs.map((d) => {
    let cap = 0;
    try {
      cap = designCapacity(d).capacityIntegral;
    } catch {
      cap = NaN;
    }
    const isLib = d.source === 'library';
    return h('div', { class: 'card shape-card', onclick: () => go(`#/profile/${d.id}`) },
      h('div', { class: 'card-title' },
        h('b', {}, d.name),
        isLib ? badge('经典器型', 'muted') : badge('自定义', 'ok'),
      ),
      h('div', { class: 'shape-meta' },
        h('span', {}, `泥坯容量约 ${fmt(cap)} ml`),
        h('span', {}, `壁厚 ${d.wallThickness}mm · 控制点 ${d.profile.length} 个`),
        h('span', {}, `泥料：${clayName(d.clayId)}`),
        d.basedOn ? h('span', { class: 'muted' }, `改自：${designs.find((q) => q.id === d.basedOn)?.name ?? '库壶'}`) : null,
      ),
      h('div', { class: 'btn-row', style: 'margin-top:12px' },
        h('div', { onclick: (e: Event) => e.stopPropagation() },
          btn('打开设计', () => go(`#/profile/${d.id}`)),
          btn('复制改造', () => doClone(d), 'primary'),
        ),
      ),
    );
  });

  return h('div', {},
    h('div', { class: 'page-head' },
      h('div', {},
        h('h2', {}, '壶型库'),
        h('div', { class: 'sub' }, '经典器型可直接复制改造，轮廓、配件、泥料独立编辑'),
      ),
      btn('+ 新建空白壶型', async () => {
        const d = blankDesign();
        await saveDesign(d);
        go(`#/profile/${d.id}`);
      }, 'primary'),
    ),
    h('div', { class: 'grid-cards' }, ...cards),
    card('使用说明',
      h('p', { class: 'muted', style: 'margin:0;line-height:1.7' },
        '点击卡片或「打开设计」进入轮廓设计页；库壶型受保护，请用「复制改造」生成自定义副本后再调整。',
        '所有方案自动保存在浏览器 IndexedDB，刷新不丢失。'),
    ),
  );
}
