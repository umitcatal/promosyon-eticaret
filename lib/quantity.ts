export const MAX_QUANTITY_PER_ITEM = 99999;

export const MAX_QUANTITY_DIGITS = String(MAX_QUANTITY_PER_ITEM).length;

export function clampQuantity(value: number, min = 1): number {
  const floor = Math.max(1, Math.min(MAX_QUANTITY_PER_ITEM, Math.trunc(min)));
  if (!Number.isFinite(value)) return floor;
  return Math.min(MAX_QUANTITY_PER_ITEM, Math.max(floor, Math.trunc(value)));
}
