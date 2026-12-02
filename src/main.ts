// 应用入口：加载状态 → 挂载外壳 → hash 路由分发
import './styles.css';
import { h } from './ui/dom';
import { mountShell, parseHash, renderInto, type Route } from './ui/router';
import { runDisposers } from './ui/lifecycle';
import { loadState, subscribe } from './lib/store';
import { libraryPage } from './ui/pages/library';
import { claysPage } from './ui/pages/clays';
import { profilePage } from './ui/pages/profile';
import { accessoriesPage } from './ui/pages/accessories';
import { firingPage } from './ui/pages/firing';
import { ordersPage } from './ui/pages/orders';

function routePage(r: Route): Node {
  switch (r.page) {
    case 'library': return libraryPage();
    case 'clays': return claysPage();
    case 'profile': return profilePage(r.designId);
    case 'accessories': return accessoriesPage();
    case 'firing': return firingPage(r.designId);
    case 'orders': return ordersPage();
  }
}

async function main() {
  const app = document.getElementById('app')!;
  app.append(h('div', { class: 'empty' }, '正在加载本地数据…'));

  await loadState();
  app.replaceChildren();
  const shell = mountShell((r: Route) => {
    runDisposers();
    renderInto(document.getElementById('view')!, routePage(r));
  });
  app.append(shell);
  runDisposers();
  renderInto(document.getElementById('view')!, routePage(parseHash()));

  // 数据变化时重渲染当前页（编辑器页面除外，避免打断拖拽）
  subscribe(() => {
    const r = parseHash();
    if (r.page === 'profile') return;
    runDisposers();
    renderInto(document.getElementById('view')!, routePage(r));
  });
}

main().catch((err) => {
  document.getElementById('app')!.replaceChildren(
    h('div', { class: 'alert alert-warn', style: 'margin:40px' }, `启动失败：${String(err)}`),
  );
  console.error(err);
});
