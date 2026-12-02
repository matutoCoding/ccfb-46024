// 泥料页：收缩率、生坯/烧成颜色、表面质感（PBR 参数）
import { badge, btn, card, fmt, h, numberField, textField } from '../dom';
import { deleteClay, getState, saveClay } from '../../lib/store';
import type { Clay } from '../../types';
import { uid } from '../../data/seed';

function emptyClay(): Clay {
  return {
    id: uid('clay'),
    name: '新泥料',
    shrinkage: 0.12,
    rawColor: '#8a5a44',
    firedColor: '#6b3f2c',
    roughness: 0.45,
    metalness: 0.02,
    clearcoat: 0.35,
    clearcoatRoughness: 0.5,
    textureNote: '',
    createdAt: Date.now(),
  };
}

export function claysPage(): HTMLElement {
  const { clays } = getState();

  const editor = (c: Clay): HTMLElement => {
    const draft: Clay = { ...c };
    const rerender = () => {
      wrap.replaceChildren(content());
    };
    const colorRow = (label: string, key: 'rawColor' | 'firedColor') =>
      h('label', { class: 'field' },
        h('span', { class: 'field-label' }, label),
        h('input', {
          type: 'color', value: draft[key],
          style: 'width:54px;height:34px;padding:2px',
          oninput: (e: Event) => {
            draft[key] = (e.target as HTMLInputElement).value;
          },
        }),
        h('span', { class: 'mono muted' }, draft[key]),
      );

    const content = () =>
      h('div', { class: 'card-body' },
        textField('名称', draft.name, (v) => (draft.name = v)),
        numberField('收缩率', draft.shrinkage * 100, 0.5, (v) => (draft.shrinkage = v / 100),
          { min: 1, max: 30, suffix: '%' }),
        colorRow('生坯颜色', 'rawColor'),
        colorRow('烧成颜色', 'firedColor'),
        numberField('粗糙度', draft.roughness, 0.05, (v) => (draft.roughness = v), { min: 0, max: 1 }),
        numberField('金属度', draft.metalness, 0.01, (v) => (draft.metalness = v), { min: 0, max: 1 }),
        numberField('清漆强度', draft.clearcoat, 0.05, (v) => (draft.clearcoat = v), { min: 0, max: 1 }),
        numberField('清漆粗糙度', draft.clearcoatRoughness, 0.05, (v) => (draft.clearcoatRoughness = v), { min: 0, max: 1 }),
        h('label', { class: 'field' },
          h('span', { class: 'field-label' }, '质感描述'),
          h('input', { type: 'text', value: draft.textureNote, oninput: (e: Event) => (draft.textureNote = (e.target as HTMLInputElement).value) }),
        ),
        h('div', { class: 'alert alert-info' },
          `线性收缩 ${fmt(draft.shrinkage * 100)}% → 烧成容量约为泥坯的 ${fmt((1 - draft.shrinkage) ** 3 * 100)}%`,
        ),
        h('div', { class: 'btn-row' },
          btn('保存泥料', async () => {
            await saveClay({ ...draft });
            rerender();
          }, 'primary'),
          clays.some((q) => q.id === draft.id)
            ? btn('删除', async () => {
                if (confirm(`删除泥料「${draft.name}」？`)) await deleteClay(draft.id);
              }, 'danger')
            : null,
        ),
      );

    const wrap = h('div', { class: 'card' },
      h('h3', { class: 'card-title' },
        h('span', { class: 'color-chip', style: `background:${c.firedColor}` }),
        c.name,
        badge(`收缩 ${fmt(c.shrinkage * 100)}%`, 'muted'),
      ),
      content(),
    );
    return wrap;
  };

  const list = h('div', { id: 'clay-list', class: 'grid-cards' }, ...clays.map(editor));

  return h('div', {},
    h('div', { class: 'page-head' },
      h('div', {},
        h('h2', {}, '泥料'),
        h('div', { class: 'sub' }, '收缩率决定烧成尺寸与容量换算；颜色与质感参数驱动烧成预览材质'),
      ),
      btn('+ 录入泥料', () => {
        list.append(editor(emptyClay()));
        list.lastElementChild?.scrollIntoView({ behavior: 'smooth' });
      }, 'primary'),
    ),
    list,
  );
}
