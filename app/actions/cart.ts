"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCart, saveCart } from "@/lib/cart";
import { siteVisibleWhere } from "@/lib/product-visibility";
import { MAX_QUANTITY_PER_ITEM } from "@/lib/quantity";
import { getRequestSiteId } from "@/lib/site-request";

const addSchema = z.object({
  variantId: z.coerce.number().int().positive(),
  quantity: z.coerce.number().int().min(1).max(MAX_QUANTITY_PER_ITEM),
});

async function isVariantAvailable(variantId: number): Promise<boolean> {
  const siteId = await getRequestSiteId();
  const row = db
    .prepare(
      `SELECT v.id FROM variants v
       JOIN products p ON p.id = v.product_id
       WHERE v.id = ? AND v.active = 1 AND v.is_hidden = 0
         AND p.active = 1 AND ${siteVisibleWhere(siteId, "p")}`
    )
    .get(variantId);
  return Boolean(row);
}

export async function addToCartAction(formData: FormData): Promise<void> {
  const parsed = addSchema.safeParse({
    variantId: formData.get("variantId"),
    quantity: formData.get("quantity") ?? 1,
  });
  if (!parsed.success) return;

  if (!(await isVariantAvailable(parsed.data.variantId))) return;

  const cart = await getCart();
  const key = String(parsed.data.variantId);
  cart[key] = Math.min(
    (cart[key] ?? 0) + parsed.data.quantity,
    MAX_QUANTITY_PER_ITEM
  );
  await saveCart(cart);
  refresh();
}

export async function updateCartItemAction(formData: FormData): Promise<void> {
  const parsed = addSchema.safeParse({
    variantId: formData.get("variantId"),
    quantity: formData.get("quantity"),
  });
  if (!parsed.success) return;

  const cart = await getCart();
  const key = String(parsed.data.variantId);
  if (!(await isVariantAvailable(parsed.data.variantId))) {
    delete cart[key];
    await saveCart(cart);
    refresh();
    return;
  }
  if (parsed.data.quantity <= 0) {
    delete cart[key];
  } else {
    cart[key] = parsed.data.quantity;
  }
  await saveCart(cart);
  refresh();
}

export async function removeCartItemAction(formData: FormData): Promise<void> {
  const variantId = Number(formData.get("variantId"));
  if (!Number.isInteger(variantId) || variantId <= 0) return;
  const cart = await getCart();
  delete cart[String(variantId)];
  await saveCart(cart);
  refresh();
}
