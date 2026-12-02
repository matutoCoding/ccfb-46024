// 配件页：壶嘴/壶把/壶盖/壶钮参数化设计，参照壶身实时装配
import { badge, btn, card, fmt, h, numberField, selectField, textField } from '../dom';
import { deleteAccessory, getState, saveAccessory } from '../../lib/store';
import { PotViewer } from '../../lib/viewer';
import { registerDisposer } from '../lifecycle';
import { checkPour } from '../../lib/pour';
import type { Accessory, AccessoryKind, PotDesign } from '../../types';
import { uid } from '../../data/seed';

const KIND_LABEL: Record<AccessoryKind, string> = {
  spout: '壶嘴', handle: '壶把', lid: '壶盖', knob: '壶钮',
};

function emptyAccessory(kind: AccessoryKind): Accessory {
  return {
    id: uid('acc'),
    kind,
    name: `新${KIND_LABEL[kind]}`,
    attachY: kind === 'handle' ? 30 : 55,
    length: kind === 'knob' ? 16 : 60,
    size: kind === 'spout' ? 10 : kind === 'knob' ? 12 : kind === 'lid' ? 9 : 36,
    angle: kind === 'spout' ? 25 : 0,
    baseDiameter: kind === 'spout' ? 14 : kind === 'handle' ? 10 : 0,
    createdAt: Date.now(),
  };
}

export function accessoriesPage(): HTMLElement {
  const { accessories, designs } = getState();

  const refDesignId = designs[0]?.id ?? '';
  let refDesign: PotDesign = structuredClone(designs.find((d) => d.id === refDesignId) ?? designs[0]);
  let kindFilter: AccessoryKind = 'spout';
  let previewAcc: Accessory | null = null;
  let viewer: PotViewer | null = null;

  const viewerWrap = h('div', { class: 'canvas-wrap viewer-wrap' },
    h('canvas', { style: 'width:100%;height:100%;display:block' }));
  requestAnimationFrame(() => {
    viewer = new PotViewer(viewerWrap.querySelector('canvas')!);
    registerDisposer(() => viewer?.dispose());
    new ResizeObserver(() => viewer?.resize()).observe(viewerWrap);
    updatePreview();
  });

  const list = h('div', {});

  function updatePreview() {
    if (!viewer) return;
    const trial: PotDesign = structuredClone(refDesign);
    if (previewAcc) {
      trial.spoutId = previewAcc.kind === 'spout' ? previewAcc.id : trial.spoutId;
      trial.handleId = previewAcc.kind === 'handle' ? previewAcc.id : trial.handleId;
      trial.lidId = previewAcc.kind === 'lid' ? previewAcc.id : trial.lidId;
      trial.knobId = previewAcc.kind === 'knob' ? previewAcc.id : trial.knobId;
      viewer.rebuild(trial, [...accessories, previewAcc], false, trial.rimY);
    } else {
      viewer.rebuild(trial, accessories, false, trial.rimY);
    }
  }

  function editor(a: Accessory): HTMLElement {
    const draft: Accessory = { ...a };
    const isSpout = draft.kind === 'spout';

    const content = () => h('div', { class: 'card-body' },
      textField('名称', draft.name, (v) => (draft.name = v)),
      numberField('安装高度', draft.attachY, 1, (v) => { draft.attachY = v; updatePreview(); }, { suffix: 'mm' }),
      isSpout
        ? numberField('伸出长度', draft.length, 1, (v) => { draft.length = v; updatePreview(); }, { suffix: 'mm' })
        : draft.kind === 'handle'
          ? numberField('把圈外伸', draft.length, 1, (v) => { draft.length = v; updatePreview(); }, { suffix: 'mm' })
          : numberField('直径/宽度', draft.length, 1, (v) => { draft.length = v; updatePreview(); }, { suffix: 'mm' }),
      numberField(draft.kind === 'spout' ? '端口口径' : draft.kind === 'handle' ? '把圈高度' : draft.kind === 'lid' ? '盖面高度' : '钮高',
        draft.size, 0.5, (v) => { draft.size = v; updatePreview(); }, { suffix: 'mm' }),
      isSpout
        ? numberField('仰角', draft.angle, 1, (v) => { draft.angle = v; updatePreview(); }, { min: -10, max: 60, suffix: '°' })
        : null,
      draft.kind === 'spout' || draft.kind === 'handle'
        ? numberField('根部直径', draft.baseDiameter, 0.5, (v) => { draft.baseDiameter = v; updatePreview(); }, { suffix: 'mm' })
        : null,
      isSpout ? pourHint(draft) : null,
      h('div', { class: 'btn-row' },
        btn('预览装配', () => { previewAcc = { ...draft }; updatePreview(); }),
        btn('保存配件', async () => {
          await saveAccessory({ ...draft });
          previewAcc = { ...draft };
          toast('配件已保存');
        }, 'primary'),
        accessories.some((q) => q.id === draft.id)
          ? btn('删除', async () => { if (confirm(`删除「${draft.name}」？`)) await deleteAccessory(draft.id); }, 'danger')
          : null,
      ),
    );

    return h('div', { class: 'card' },
      h('h3', { class: 'card-title' }, draft.name, badge(KIND_LABEL[draft.kind], 'muted')),
      content(),
    );
  }

  function pourHint(spout: Accessory): HTMLElement {
    const pour = checkPour(refDesign, spout);
    return h('div', { class: `alert ${pour.ok ? 'alert-ok' : 'alert-warn'}` },
      `以参照壶型计：嘴口 ${fmt(pour.spoutTipY)}mm，壶口 ${fmt(pour.rimY)}mm —— ${pour.message}`);
  }

  function refreshList() {
    list.replaceChildren(...accessories.filter((a) => a.kind === kindFilter).map(editor));
  }
  refreshList();

  const tabs = h('div', { class: 'tab-row' },
    ...(Object.keys(KIND_LABEL) as AccessoryKind[]).map((k) =>
      h('button', {
        class: `tab ${k === kindFilter ? 'active' : ''}`,
        onclick: () => { kindFilter = k; tabs.querySelectorAll('.tab').forEach((t) => t.classList.remove('active')); tabs.querySelector(`[data-k="${k}"]`)?.classList.add('active'); refreshList(); },
        'data-k': k,
      }, KIND_LABEL[k]),
    ),
  );

  return h('div', {},
    h('div', { class: 'page-head' },
      h('div', {}, h('h2', {}, '配件设计'), h('div', { class: 'sub' }, '壶嘴、壶把、壶盖、壶钮单独参数化设计，装配到参照壶身看比例')),
      h('div', { class: 'btn-row' },
        selectField('参照壶型', refDesignId, designs.map((d) => ({ value: d.id, label: d.name })), (v) => {
          const found = designs.find((d) => d.id === v);
          if (found) { refDesign = structuredClone(found); viewer?.resetFrame(); updatePreview(); refreshList(); }
        }),
        btn('+ 新建配件', () => {
          const a = emptyAccessory(kindFilter);
          list.append(editor(a));
          list.lastElementChild?.scrollIntoView({ behavior: 'smooth' });
        }, 'primary'),
      ),
    ),
    h('div', { class: 'split' },
      h('div', {}, tabs, list),
      h('div', {},
        card('装配预览', viewerWrap),
        h('p', { class: 'muted', style: 'font-size:12px;line-height:1.7' },
          '壶嘴尖端高度 = 安装高度 + 伸出长度 × sin(仰角)；嘴口低于壶口会在轮廓页和此处同时报警。'),
      ),
    ),
  );
}

function toast(msg: string) {
  const t = h('div', { class: 'toast' }, msg);
  document.body.append(t);
  requestAnimationFrame(() => t.classList.add('show'));
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 250); }, 1800);
}
