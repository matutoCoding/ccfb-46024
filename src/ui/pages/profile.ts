// 轮廓设计页：半边轮廓编辑 + 3D 装配预览 + 容量/出水实时校验
import { badge, btn, card, clear, fmt, h, numberField, selectField, textField } from '../dom';
import { go } from '../router';
import { getState, saveDesign, cloneDesign } from '../../lib/store';
import { designCapacity } from '../../lib/volume';
import { firedDimensions } from '../../lib/firing';
import { checkPour } from '../../lib/pour';
import { ProfileEditor } from '../profile-editor';
import { PotViewer } from '../../lib/viewer';
import { registerDisposer } from '../lifecycle';
import type { Accessory, PotDesign, VolumeCheck } from '../../types';

export function profilePage(designId: string): HTMLElement {
  const { designs, accessories, clays } = getState();
  const original = designs.find((d) => d.id === designId);
  if (!original) {
    return h('div', { class: 'empty' }, '未找到该壶型，',
      h('a', { href: '#/library' }, '返回壶型库'));
  }
  const design: PotDesign = structuredClone(original);
  const isLib = design.source === 'library';

  const page = h('div', {});
  let editor: ProfileEditor | null = null;
  let viewer: PotViewer | null = null;

  const accOf = (kind: Accessory['kind']) => accessories.filter((a) => a.kind === kind);
  const findAcc = (id?: string) => accessories.find((a) => a.id === id);
  const getClay = () => clays.find((c) => c.id === design.clayId);

  // ---------- 右侧统计面板 ----------
  const statsPanel = h('div', {});
  const pourPanel = h('div', {});

  function refreshStats() {
    let vol;
    try {
      vol = designCapacity(design);
    } catch (err) {
      clear(statsPanel);
      statsPanel.append(h('div', { class: 'alert alert-warn' }, `轮廓无法计算：${(err as Error).message}`));
      return;
    }
    const fired = getClay() ? firedDimensions(design, getClay()!, vol) : undefined;
    const height = design.profile[design.profile.length - 1].y - design.profile[0].y;
    const maxD = Math.max(...design.profile.map((p) => p.r)) * 2;

    const stat = (k: string, v: string, sub?: string) =>
      h('div', { class: 'stat' }, h('span', { class: 'k' }, k), h('span', { class: 'v mono' }, v, sub ? h('small', {}, ` ${sub}`) : null));

    clear(statsPanel);
    statsPanel.append(
      h('div', { class: 'stat-grid' },
        stat('泥坯容量（积分）', `${fmt(vol.capacityIntegral, 2)}`, 'ml'),
        stat('泥坯容量（网格）', `${fmt(vol.capacityMesh, 2)}`, 'ml'),
        stat('两路误差', `${fmt(vol.errorMl, 3)}`, 'ml'),
        stat('相对误差', `${fmt(vol.errorPpm, 0)}`, 'ppm'),
        stat('泥坯高度', `${fmt(height)}`, 'mm'),
        stat('泥坯最大直径', `${fmt(maxD)}`, 'mm'),
        fired ? stat('烧成后容量', `${fmt(fired.firedCapacity, 2)}`, 'ml') : stat('烧成后容量', '选泥料', ''),
        fired ? stat('烧成高度/直径', `${fmt(fired.firedHeight)} / ${fmt(fired.firedMaxDiameter)}`, 'mm') : stat('烧成尺寸', '选泥料', ''),
      ),
      h('div', { style: 'margin-top:10px' },
        vol.pass1ml
          ? h('div', { class: 'alert alert-ok' },
              `✓ 网格体积积分误差 ${fmt(vol.errorMl, 3)}ml < 1ml，容量校验通过`)
          : h('div', { class: 'alert alert-warn' },
              `✗ 两路误差 ${fmt(vol.errorMl, 2)}ml 超过 1ml，请检查轮廓控制点`),
      ),
    );
    design.lastCheck = {
      at: Date.now(),
      capacityGreen: vol.capacityIntegral,
      capacityFired: fired?.firedCapacity ?? NaN,
      errorMl: vol.errorMl,
      pass: vol.pass1ml,
    } satisfies VolumeCheck;

    // 出水校验
    clear(pourPanel);
    const pour = checkPour(design, findAcc(design.spoutId));
    pourPanel.append(
      h('div', { class: `alert ${pour.ok ? 'alert-ok' : 'alert-warn'}` }, pour.message),
      h('div', { class: 'two-col', style: 'margin-top:8px' },
        h('div', { class: 'stat' }, h('span', { class: 'k' }, '壶嘴口高度'), h('span', { class: 'v mono' }, `${fmt(pour.spoutTipY)} mm`)),
        h('div', { class: 'stat' }, h('span', { class: 'k' }, '壶口高度'), h('span', { class: 'v mono' }, `${fmt(pour.rimY)} mm`)),
      ),
    );
  }

  function refreshViewer() {
    if (!viewer) return;
    viewer.setClay(getClay(), false);
    viewer.rebuild(design, accessories, true, design.rimY);
  }

  const refreshAll = () => {
    refreshStats();
    refreshViewer();
  };

  const onProfileChange = () => {
    refreshStats();
    refreshViewer();
  };

  // 拖拽时 pointermove 高频触发，用 rAF 合并为每帧最多一次重算
  let rafPending = false;
  const scheduleChange = () => {
    if (rafPending) return;
    rafPending = true;
    requestAnimationFrame(() => {
      rafPending = false;
      onProfileChange();
    });
  };

  // ---------- 左：2D 编辑器 ----------
  const canvasWrap = h('div', { class: 'canvas-wrap profile-wrap' });
  requestAnimationFrame(() => {
    editor = new ProfileEditor(design.profile, (pts) => {
      design.profile = pts;
      scheduleChange();
    });
    registerDisposer(() => editor?.dispose());
    const c = editor.el;
    c.style.width = '100%';
    c.style.height = '100%';
    canvasWrap.append(c);
  });

  const viewerWrap = h('div', { class: 'canvas-wrap viewer-wrap' });
  viewerWrap.append(h('canvas', { style: 'width:100%;height:100%;display:block' }));
  requestAnimationFrame(() => {
    viewer = new PotViewer(viewerWrap.querySelector('canvas')!);
    registerDisposer(() => viewer?.dispose());
    refreshViewer();
    new ResizeObserver(() => viewer?.resize()).observe(viewerWrap);
  });

  // ---------- 控制点数值表 ----------
  const pointTable = h('div', {});
  function refreshTable() {
    clear(pointTable);
    pointTable.append(
      h('table', {},
        h('thead', {}, h('tr', {}, h('th', {}, '#'), h('th', {}, 'y 高度(mm)'), h('th', {}, 'r 半径(mm)'), h('th', {}, ''))),
        h('tbody', {},
          ...design.profile.map((p, i) => h('tr', {},
            h('td', {}, String(i + 1)),
            h('td', {}, h('input', {
              type: 'number', value: String(p.y), step: '0.5',
              onchange: (e: Event) => {
                p.y = parseFloat((e.target as HTMLInputElement).value);
                editor?.setPoints(design.profile);
                onProfileChange();
              },
            })),
            h('td', {}, h('input', {
              type: 'number', value: String(p.r), step: '0.5', disabled: i === 0,
              onchange: (e: Event) => {
                p.r = i === 0 ? 0 : parseFloat((e.target as HTMLInputElement).value);
                editor?.setPoints(design.profile);
                onProfileChange();
              },
            })),
            h('td', {}, i > 0 && design.profile.length > 3
              ? btn('删', () => {
                  design.profile.splice(i, 1);
                  editor?.setPoints(design.profile);
                  refreshTable();
                  onProfileChange();
                }, 'danger')
              : null),
          )),
        ),
      ),
    );
  }
  refreshTable();

  const side = h('div', {},
    card('方案信息',
      textField('壶型名称', design.name, (v) => (design.name = v)),
      h('div', { class: 'field' },
        h('span', { class: 'field-label' }, '来源'),
        isLib ? badge('经典器型（建议复制改造）', 'muted') : badge('自定义', 'ok'),
      ),
    ),
    card('壁厚与壶口',
      numberField('壁厚', design.wallThickness, 0.5, (v) => { design.wallThickness = v; onProfileChange(); }, { min: 2, max: 12, suffix: 'mm' }),
      numberField('壶口高度', design.rimY, 1, (v) => { design.rimY = v; onProfileChange(); }, { suffix: 'mm（容量水位上限）' }),
    ),
    card('泥料与配件',
      selectField('泥料', design.clayId ?? '', clays.map((c) => ({ value: c.id, label: `${c.name}（收缩 ${fmt(c.shrinkage * 100)}%）` })),
        (v) => { design.clayId = v; refreshAll(); }),
      selectField('壶嘴', design.spoutId ?? '', accOf('spout').map((a) => ({ value: a.id, label: a.name })),
        (v) => { design.spoutId = v; onProfileChange(); }),
      selectField('壶把', design.handleId ?? '', accOf('handle').map((a) => ({ value: a.id, label: a.name })),
        (v) => { design.handleId = v; onProfileChange(); }),
      selectField('壶盖', design.lidId ?? '', accOf('lid').map((a) => ({ value: a.id, label: a.name })),
        (v) => { design.lidId = v; onProfileChange(); }),
      selectField('壶钮', design.knobId ?? '', accOf('knob').map((a) => ({ value: a.id, label: a.name })),
        (v) => { design.knobId = v; onProfileChange(); }),
      h('div', { class: 'muted', style: 'font-size:12px' }, '配件参数在「配件」页设计，装配后在此查看整体比例'),
    ),
    card('容量校验', statsPanel),
    card('出水校验', pourPanel),
    h('div', { class: 'btn-row' },
      isLib
        ? btn('另存为自定义副本', async () => {
            // cloneDesign 已深拷贝轮廓并换新 id，保留当前未保存的调整
            const copy = cloneDesign(design, `${design.name}（改）`);
            await saveDesign(copy);
            toast('已生成自定义副本并保存');
            go(`#/profile/${copy.id}`);
          }, 'primary')
        : btn('保存方案', async () => {
            await saveDesign(design);
            toast('已保存到 IndexedDB');
          }, 'primary'),
      btn('返回壶型库', () => go('#/library')),
      btn('去烧成预览', () => go(`#/firing/${design.id}`)),
    ),
  );

  refreshStats();

  const headNodes: Node[] = [
    h('div', { class: 'page-head' },
      h('h2', {}, `轮廓设计 · ${design.name}`),
      h('div', { class: 'sub' }, '画右半边轮廓，绕轴旋转生成壶身；曲线为向心 Catmull-Rom 样条'),
    ),
  ];
  if (isLib) {
    headNodes.push(h('div', { class: 'alert alert-info', style: 'margin-bottom:14px' },
      '当前是经典器型原件，库壶型受保护：调整后请点右侧「另存为自定义副本」，不会改动原始器型。'));
  }
  headNodes.push(
    h('div', { class: 'split' },
      h('div', {},
        card('半边轮廓（r-y 平面）', canvasWrap),
        card('控制点精确数值', pointTable),
        card('3D 装配预览（泥坯态）', viewerWrap),
      ),
      side,
    ),
  );
  page.replaceChildren(...headNodes);
  return page;
}

function toast(msg: string) {
  const t = h('div', { class: 'toast' }, msg);
  document.body.append(t);
  requestAnimationFrame(() => t.classList.add('show'));
  setTimeout(() => {
    t.classList.remove('show');
    setTimeout(() => t.remove(), 250);
  }, 1800);
}
