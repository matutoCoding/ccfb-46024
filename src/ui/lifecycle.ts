// 页面切换时的资源释放（RAF 循环、全局事件监听等）
const disposers: Array<() => void> = [];

export function registerDisposer(fn: () => void): void {
  disposers.push(fn);
}

export function runDisposers(): void {
  while (disposers.length) {
    const fn = disposers.pop();
    try {
      fn?.();
    } catch (err) {
      console.error('dispose error', err);
    }
  }
}
