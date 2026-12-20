import {
  queryAllProducts,
  queryCollectionProductsBySlug,
  queryProductsByCategorySlug,
  querySearchProducts,
} from "@/lib/queries";
import { normalizeProductPageSize } from "@/lib/product-list-settings";
import { getRequestSiteId } from "@/lib/site-request";

type ProductListResult = {
  items: unknown[];
  total: number;
  page: number;
  pageSize: number;
};

const NO_STORE = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  const url = new URL(request.url);
  const list = url.searchParams.get("list") ?? "all";
  const slug = url.searchParams.get("slug") ?? undefined;
  const q = url.searchParams.get("q") ?? undefined;
  const sort = url.searchParams.get("sort") ?? undefined;
  const page = Math.max(
    1,
    Math.floor(Number(url.searchParams.get("page") ?? "1")) || 1
  );
  const pageSize = normalizeProductPageSize(
    Number(url.searchParams.get("pageSize"))
  );

  try {
    const siteId = await getRequestSiteId();
    let result: ProductListResult | null;

    switch (list) {
      case "all":
        result = queryAllProducts(siteId, { page, sort, pageSize });
        break;
      case "category": {
        if (!slug) {
          return Response.json(
            { error: "slug parametresi gerekli." },
            { status: 400, headers: NO_STORE }
          );
        }
        result = queryProductsByCategorySlug(siteId, slug, {
          page,
          sort,
          pageSize,
        });
        break;
      }
      case "collection": {
        if (!slug) {
          return Response.json(
            { error: "slug parametresi gerekli." },
            { status: 400, headers: NO_STORE }
          );
        }
        result = queryCollectionProductsBySlug(siteId, slug, {
          page,
          pageSize,
        });
        break;
      }
      case "search":
        result = querySearchProducts(siteId, q ?? "", { page, pageSize });
        break;
      default:
        return Response.json(
          { error: "Bilinmeyen liste türü." },
          { status: 400, headers: NO_STORE }
        );
    }

    if (!result) {
      return Response.json(
        { error: "Liste bulunamadı." },
        { status: 404, headers: NO_STORE }
      );
    }

    return Response.json(
      {
        items: result.items,
        total: result.total,
        page: result.page,
        pageSize: result.pageSize,
        hasMore: result.page * result.pageSize < result.total,
      },
      { headers: NO_STORE }
    );
  } catch (error) {
    console.error("product-list api", error);
    return Response.json(
      { error: "Ürünler şu anda yüklenemiyor." },
      { status: 500, headers: NO_STORE }
    );
  }
}
