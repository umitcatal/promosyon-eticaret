"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { getFavoriteIds, setFavorite } from "@/lib/favorites";
import { isProductAvailableToSite } from "@/lib/product-visibility";
import { getRequestSiteId } from "@/lib/site-request";

export type FavoritesState = { authenticated: boolean; ids: number[] };

export type SetFavoriteResult = {
  requiresAuth?: boolean;
  favorite?: boolean;
  error?: string;
};

export async function getFavoritesStateAction(): Promise<FavoritesState> {
  const user = await getCurrentUser();
  if (!user) return { authenticated: false, ids: [] };
  return { authenticated: true, ids: getFavoriteIds(user.id) };
}

const setSchema = z.object({
  productId: z.number().int().positive(),
  favorite: z.boolean(),
});

export async function setFavoriteAction(
  productId: number,
  favorite: boolean
): Promise<SetFavoriteResult> {
  const parsed = setSchema.safeParse({ productId, favorite });
  if (!parsed.success) return { error: "Geçersiz istek" };

  const user = await getCurrentUser();
  if (!user) return { requiresAuth: true };

  const siteId = await getRequestSiteId();
  if (!isProductAvailableToSite(siteId, parsed.data.productId)) {
    return { error: "Ürün bulunamadı" };
  }

  setFavorite(user.id, parsed.data.productId, parsed.data.favorite);
  refresh();

  return { favorite: parsed.data.favorite };
}
