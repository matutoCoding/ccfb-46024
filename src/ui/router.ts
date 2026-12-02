// hash 路由
import { clear, h } from './dom';

export type Route =
  | { page: 'library' }
  | { page: 'clays' }
  | { page: 'profile'; designId: string }
  | { page: 'accessories' }
  | { page: 'firing'; designId?: string }
  | { page: 'orders' };

export function parseHash(): Route {
  const raw = location.hash.replace(/^#\/?/, '');
  const [page, arg] = raw.split('/');
  switch (page) {
    case 'clays': return { page: 'clays' };
    case 'profile': return { page: 'profile', designId: arg };
    case 'accessories': return { page: 'accessories' };
    case 'firing': return { page: 'firing', designId: arg || undefined };
    case 'orders': return { page: 'orders' };
    default: return { page: 'library' };
  }
}

export function go(route: string) {
  location.hash = route;
}

const NAV = [
  { hash: '#/library', label: '壶型库' },
  { hash: '#/clays', label: '泥料' },
  { hash: '#/accessories', label: '配件' },
  { hash: '#/firing', label: '烧成预览' },
  { hash: '#/orders', label: '订单' },
];

export function mountShell(router: (r: Route) => void): HTMLElement {
  const view = h('div', { class: 'view', id: 'view' });
  const nav = h('nav', { class: 'side-nav' },
    h('div', { class: 'brand' }, h('strong', {}, '紫砂设计'), h('small', {}, '壶型 · 烧成预览')),
    ...NAV.map((n) => h('a', {
      href: n.hash,
      class: 'nav-link',
      'data-hash': n.hash,
    }, n.label)),
  );
  const shell = h('div', { class: 'shell' }, nav, h('main', { class: 'main' }, view));

  const syncActive = () => {
    nav.querySelectorAll<HTMLElement>('.nav-link').forEach((a) => {
      a.classList.toggle('active', location.hash.startsWith(a.dataset.hash || ''));
    });
  };
  window.addEventListener('hashchange', () => {
    syncActive();
    router(parseHash());
  });
  syncActive();
  return shell;
}

export function renderInto(view: HTMLElement, node: Node) {
  clear(view);
  view.append(node);
}
