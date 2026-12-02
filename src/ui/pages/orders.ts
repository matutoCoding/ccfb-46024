// 订单页：按客户存方案，状态流转，导出尺寸图 SVG
import { badge, btn, card, fmt, h, numberField, selectField, textField } from '../dom';
import { getState, saveOrder, deleteOrder } from '../../lib/store';
import { designCapacity } from '../../lib/volume';
import { firedDimensions } from '../../lib/firing';
import { buildDimensionSvg, downloadSvg } from '../../lib/dimensions';
import type { Order } from '../../types';
import { uid } from '../../data/seed';

const STATUSES: Order['status'][] = ['待排产', '制作中', '待烧成', '已完成'];

function emptyOrder(designId = ''): Order {
  return {
    id: uid('order'),
    orderNo: `SO-${new Date().getFullYear()}-${String(Math.floor(Math.random() * 9000) + 1000)}`,
    customer: '',
    phone: '',
    designId,
    designName: getState().designs.find((d) => d.id === designId)?.name ?? '',
    clayId: getState().designs.find((d) => d.id === designId)?.clayId,
    clayName: undefined,
    quantity: 1,
    targetCapacityMl: undefined,
    note: '',
    status: '待排产',
    createdAt: Date.now(),
  };
}

export function ordersPage(): HTMLElement {
  const { orders, designs, clays } = getState();

  const editor = (o: Order): HTMLElement => {
    const draft: Order = { ...o };

    const summary = () => {
      const d2 = designs.find((d) => d.id === draft.designId);
      const c2 = clays.find((c) => c.id === draft.clayId);
      if (!d2) return h('div', { class: 'alert alert-warn' }, '关联壶型已删除，请重新选择');
      const vol = designCapacity(d2);
      const fired = c2 ? firedDimensions(d2, c2, vol) : undefined;
      return h('div', { class: 'stat-grid' },
        h('div', { class: 'stat' }, h('span', { class: 'k' }, '泥坯容量'), h('span', { class: 'v mono' }, `${fmt(vol.capacityIntegral, 1)} ml`)),
        h('div', { class: 'stat' }, h('span', { class: 'k' }, '烧成容量'), h('span', { class: 'v mono' }, fired ? `${fmt(fired.firedCapacity, 1)} ml` : '—')),
        h('div', { class: 'stat' }, h('span', { class: 'k' }, '泥坯高×径'), h('span', { class: 'v mono', style: 'font-size:14px' },
          `${fmt(d2.profile.at(-1)!.y)} × ${fmt(Math.max(...d2.profile.map((p) => p.r)) * 2)}`)),
        h('div', { class: 'stat' }, h('span', { class: 'k' }, '校验误差'), h('span', { class: 'v mono' }, `${fmt(vol.errorMl, 2)} ml`)),
      );
    };

    const wrap = h('div', { class: 'card' },
      h('h3', { class: 'card-title' }, draft.orderNo || '新订单',
        badge(draft.status, draft.status === '已完成' ? 'ok' : draft.status === '待排产' ? 'muted' : 'warn')),
      h('div', { class: 'card-body' },
        h('div', { class: 'two-col' },
          textField('客户姓名', draft.customer, (v) => (draft.customer = v)),
          textField('联系电话', draft.phone, (v) => (draft.phone = v)),
        ),
        selectField('壶型方案', draft.designId, designs.map((d) => ({ value: d.id, label: d.name })), (v) => {
          draft.designId = v;
          draft.designName = designs.find((d) => d.id === v)?.name ?? '';
          wrap.querySelector('.order-summary')?.replaceChildren(summary());
        }),
        selectField('指定泥料', draft.clayId ?? '', clays.map((c) => ({ value: c.id, label: c.name })), (v) => {
          draft.clayId = v;
          draft.clayName = clays.find((c) => c.id === v)?.name;
          wrap.querySelector('.order-summary')?.replaceChildren(summary());
        }),
        h('div', { class: 'two-col' },
          numberField('数量', draft.quantity, 1, (v) => (draft.quantity = Math.max(1, Math.round(v))), { suffix: '把' }),
          numberField('目标烧成容量', draft.targetCapacityMl ?? 0, 5, (v) => (draft.targetCapacityMl = v), { suffix: 'ml（可选）' }),
        ),
        selectField('订单状态', draft.status, STATUSES.map((s) => ({ value: s, label: s })), (v) => (draft.status = v)),
        textField('备注', draft.note, (v) => (draft.note = v)),
        h('div', { class: 'order-summary' }, summary()),
        h('div', { class: 'btn-row' },
          btn('保存订单', async () => {
            if (!draft.customer.trim()) { alert('请填写客户姓名'); return; }
            if (!draft.designId) { alert('请选择壶型方案'); return; }
            await saveOrder({ ...draft });
            toast('订单已保存');
          }, 'primary'),
          btn('导出尺寸图', () => {
            const d = designs.find((q) => q.id === draft.designId);
            if (!d) { alert('请先选择壶型方案'); return; }
            const c = clays.find((q) => q.id === draft.clayId);
            downloadSvg(`${draft.orderNo || 'order'}-${d.name}.svg`, buildDimensionSvg(d, c));
          }),
          orders.some((q) => q.id === draft.id)
            ? btn('删除订单', async () => { if (confirm('删除该订单？')) await deleteOrder(draft.id); }, 'danger')
            : null,
        ),
      ),
    );
    return wrap;
  };

  const list = h('div', {}, ...orders.map(editor));

  return h('div', {},
    h('div', { class: 'page-head' },
      h('div', {}, h('h2', {}, '订单'), h('div', { class: 'sub' }, '按客户保存定制方案，尺寸图含泥坯/烧成双尺寸，可直接导出 SVG')),
      btn('+ 新建订单', () => {
        list.prepend(editor(emptyOrder()));
        list.firstElementChild?.scrollIntoView({ behavior: 'smooth' });
      }, 'primary'),
    ),
    orders.length === 0
      ? h('div', { class: 'card empty' }, '还没有订单，点击右上角新建')
      : list,
  );
}

function toast(msg: string) {
  const t = h('div', { class: 'toast' }, msg);
  document.body.append(t);
  requestAnimationFrame(() => t.classList.add('show'));
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 250); }, 1800);
}
