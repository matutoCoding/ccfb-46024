// 全局内存状态 + 订阅通知，所有写操作同步落 IndexedDB
import type { Accessory, Clay, Order, PotDesign, StoreName } from '../types';
import { db, ensureSeed } from './db';
import { uid } from '../data/seed';

interface State {
  clays: Clay[];
  accessories: Accessory[];
  designs: PotDesign[];
  orders: Order[];
  loaded: boolean;
}

const state: State = { clays: [], accessories: [], designs: [], orders: [], loaded: false };
const listeners = new Set<() => void>();

export function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function emit() {
  for (const fn of listeners) fn();
}

export async function loadState(): Promise<void> {
  await ensureSeed();
  const [clays, accessories, designs, orders] = await Promise.all([
    db.all<Clay>('clays'),
    db.all<Accessory>('accessories'),
    db.all<PotDesign>('designs'),
    db.all<Order>('orders'),
  ]);
  state.clays = clays.sort((a, b) => a.createdAt - b.createdAt);
  state.accessories = accessories.sort((a, b) => a.createdAt - b.createdAt);
  state.designs = designs.sort((a, b) => b.updatedAt - a.updatedAt);
  state.orders = orders.sort((a, b) => b.createdAt - a.createdAt);
  state.loaded = true;
  emit();
}

export const getState = () => state;

async function persist<T>(store: StoreName, value: T) {
  await db.put(store, value);
}

// ---------------- 泥料 ----------------
export async function saveClay(c: Clay): Promise<void> {
  await persist('clays', c);
  const i = state.clays.findIndex((q) => q.id === c.id);
  if (i >= 0) state.clays[i] = c;
  else state.clays.push(c);
  emit();
}
export async function deleteClay(id: string): Promise<void> {
  await db.remove('clays', id);
  state.clays = state.clays.filter((c) => c.id !== id);
  emit();
}

// ---------------- 配件 ----------------
export async function saveAccessory(a: Accessory): Promise<void> {
  await persist('accessories', a);
  const i = state.accessories.findIndex((q) => q.id === a.id);
  if (i >= 0) state.accessories[i] = a;
  else state.accessories.push(a);
  emit();
}
export async function deleteAccessory(id: string): Promise<void> {
  await db.remove('accessories', id);
  state.accessories = state.accessories.filter((a) => a.id !== id);
  emit();
}

// ---------------- 设计 ----------------
export async function saveDesign(d: PotDesign): Promise<void> {
  d.updatedAt = Date.now();
  await persist('designs', d);
  const i = state.designs.findIndex((q) => q.id === d.id);
  if (i >= 0) state.designs[i] = d;
  else state.designs.unshift(d);
  emit();
}
export async function deleteDesign(id: string): Promise<void> {
  await db.remove('designs', id);
  state.designs = state.designs.filter((d) => d.id !== id);
  emit();
}

/** 复制壶型（库壶型可复制改造），轮廓深拷贝、id 全部换新 */
export function cloneDesign(src: PotDesign, newName: string): PotDesign {
  return {
    ...structuredClone(src),
    id: uid('design'),
    name: newName,
    source: 'custom',
    basedOn: src.id,
    profile: src.profile.map((p) => ({ ...p, id: uid('p') })),
    lastCheck: undefined,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

// ---------------- 订单 ----------------
export async function saveOrder(o: Order): Promise<void> {
  await persist('orders', o);
  const i = state.orders.findIndex((q) => q.id === o.id);
  if (i >= 0) state.orders[i] = o;
  else state.orders.unshift(o);
  emit();
}
export async function deleteOrder(id: string): Promise<void> {
  await db.remove('orders', id);
  state.orders = state.orders.filter((o) => o.id !== id);
  emit();
}
