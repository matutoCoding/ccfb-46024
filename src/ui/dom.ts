// 极简 DOM 构建辅助
export type Child = Node | string | undefined | null | false;

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, unknown> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = String(v);
    else if (k === 'html') el.innerHTML = String(v);
    else if (k.startsWith('on') && typeof v === 'function') {
      el.addEventListener(k.slice(2).toLowerCase(), v as EventListener);
    } else if (k === 'value') {
      (el as HTMLInputElement).value = String(v);
    } else el.setAttribute(k, String(v));
  }
  for (const c of children) {
    if (c === undefined || c === null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export function clear(el: HTMLElement) {
  el.replaceChildren();
}

export function numberField(
  label: string,
  value: number,
  step: number,
  onChange: (v: number) => void,
  opts: { min?: number; max?: number; suffix?: string } = {},
): HTMLElement {
  return h('label', { class: 'field' },
    h('span', { class: 'field-label' }, label),
    h('input', {
      type: 'number',
      value: Number(value.toFixed(3)),
      step: String(step),
      ...(opts.min !== undefined ? { min: opts.min } : {}),
      ...(opts.max !== undefined ? { max: opts.max } : {}),
      oninput: (e: Event) => {
        const v = parseFloat((e.target as HTMLInputElement).value);
        if (!Number.isNaN(v)) onChange(v);
      },
    }),
    opts.suffix ? h('em', { class: 'field-suffix' }, opts.suffix) : (null as Child),
  );
}

export function textField(label: string, value: string, onChange: (v: string) => void): HTMLElement {
  return h('label', { class: 'field' },
    h('span', { class: 'field-label' }, label),
    h('input', { type: 'text', value, oninput: (e: Event) => onChange((e.target as HTMLInputElement).value) }),
  );
}

export function selectField<T extends string>(
  label: string,
  value: T | '',
  options: { value: T; label: string }[],
  onChange: (v: T) => void,
): HTMLElement {
  const sel = h('select', { onchange: (e: Event) => onChange((e.target as HTMLSelectElement).value as T) },
    h('option', { value: '' }, '— 未选择 —'),
    ...options.map((o) => h('option', { value: o.value, ...(o.value === value ? { selected: true } : {}) }, o.label)),
  );
  return h('label', { class: 'field' }, h('span', { class: 'field-label' }, label), sel);
}

export function btn(label: string, onClick: () => void, kind: 'primary' | 'ghost' | 'danger' = 'ghost'): HTMLButtonElement {
  return h('button', { class: `btn btn-${kind}`, onclick: onClick }, label);
}

export function badge(text: string, tone: 'ok' | 'warn' | 'muted' = 'muted'): HTMLElement {
  return h('span', { class: `badge badge-${tone}` }, text);
}

export function card(title: string, ...children: Child[]): HTMLElement {
  return h('section', { class: 'card' },
    h('h3', { class: 'card-title' }, title),
    h('div', { class: 'card-body' }, ...children),
  );
}

export function fmt(n: number, digits = 1): string {
  return n.toLocaleString('zh-CN', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
