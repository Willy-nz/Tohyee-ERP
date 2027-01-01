import type { PlatformReviewWidget } from "@/lib/sales-platforms/connector";
import type { Gql } from "@/lib/sales-platforms/shopify-data";

/**
 * Reviews as the Judge.me app keeps them in a Shopify store (MKT42): bits of
 * the shop's own pages, in the shop's and each product's metafields. They hold
 * only the newest few for each product. Needs read_products.
 */

const PRODUCTS_PER_PAGE = 50;
const MAX_PAGES = 100;

const SHOP_QUERY = `query TohyeeShopReviews {
  shop { metafield(namespace: "judgeme", key: "all_reviews_0") { value } }
}`;
const PRODUCTS_QUERY = `query TohyeeProductReviews($first: Int!, $after: String) {
  products(first: $first, after: $after) {
    nodes { title metafield(namespace: "judgeme", key: "widget") { value } }
    pageInfo { hasNextPage endCursor }
  }
}`;

type Metafield = { value?: unknown } | null | undefined;
const html = (field: Metafield) => (typeof field?.value === "string" ? field.value : "");

export async function fetchShopifyReviewWidgets(gql: Gql): Promise<PlatformReviewWidget[]> {
  const shop = (await gql(SHOP_QUERY)).shop as { metafield?: Metafield } | null | undefined;
  const widgets: PlatformReviewWidget[] = [{ product: null, html: html(shop?.metafield) }];
  let after: string | null = null;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const products = (await gql(PRODUCTS_QUERY, { first: PRODUCTS_PER_PAGE, after })).products as
      | { nodes?: Array<{ title?: unknown; metafield?: Metafield }>; pageInfo?: { hasNextPage?: unknown; endCursor?: unknown } }
      | undefined;
    for (const product of products?.nodes ?? []) widgets.push({ product: typeof product.title === "string" ? product.title : null, html: html(product.metafield) });
    const next = products?.pageInfo;
    if (next?.hasNextPage !== true || typeof next.endCursor !== "string") break;
    after = next.endCursor;
  }
  return widgets.filter((widget) => widget.html);
}
