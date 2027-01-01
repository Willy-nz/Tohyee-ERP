import type { FetchLike } from "@/lib/sales-platforms/http";

/** Made-up reviews in the shape the Judge.me app keeps them in a Shopify store's metafields (MKT42). */
export type FakeReview = { id: string; stars?: number; name: string; at: string; product: string; title?: string; body: string };

export const reviewHtml = ({ id, stars = 5, name, at, product, title = "", body }: FakeReview) =>
  `<div class='jdgm-rev jdgm-divider-top' data-verified-buyer='false' data-review-id='${id}' data-review-language='' data-product-title='${product}' data-product-url='/products/x'> <div class='jdgm-rev__header'>  <div class='jdgm-rev__icon' > A </div>  <span class='jdgm-rev__rating' data-score='${stars}' tabindex='0' aria-label='${stars} star review' role='img'> <span class='jdgm-star jdgm--on'></span> </span> <time class='jdgm-rev__timestamp jdgm-spinner' datetime='${at}' data-content='x'></time>    <div class='jdgm-rev__br'></div> <span class='jdgm-rev__author-wrapper'> <span class='jdgm-rev__author'>${name}</span> <span class='jdgm-rev__location' >  </span>  </span> </div> <div class='jdgm-rev__content'>  <div class='jdgm-rev__custom-form'>  </div> <b class='jdgm-rev__title'>${title}</b> <div class='jdgm-rev__body'>${body}</div> <div class='jdgm-rev__pics'>  <a class='jdgm-rev__pic-link' href='https://example.com/a.jpeg?a=1&amp;b=2' aria-label='${name} review photo 1'> <img class='jdgm-rev__pic-img' alt='x'> </a>  </div> <div class='jdgm-rev__transparency-badge' data-badge-type=review_collected_from_store_visitor></div> </div> <div class='jdgm-rev__reply'> Thank you from the shop </div> </div>`;

export const widgetHtml = (reviews: FakeReview[]) =>
  `<div class='jdgm-rev-widg' data-number-of-reviews='${reviews.length}'> <style class='jdgm-temp-hiding-style'>.jdgm-rev-widg{ display: none }</style> <h2 class='jdgm-rev-widg__title'>Customer Reviews</h2> <div class='jdgm-gallery-data jdgm-hidden' data-json='[{&quot;body_html&quot;:&quot;\\u003cp\\u003eNot this one\\u003c/p\\u003e&quot;}]'></div> <div class='jdgm-histogram__row' data-rating=null tabindex='0'></div> <div class='jdgm-rev-widg__reviews'>${reviews.map(reviewHtml).join("")}</div> </div>`;

export type ReviewStore = { all: string | null; products: Array<{ title: string; widget: string | null }>; refuse: string | null; calls: string[] };

/** Answers the two review queries a page of two products at a time, and everything else with `rest`. */
export const fakeReviewStore = (state: ReviewStore, rest: FetchLike): FetchLike => async (input, init) => {
  const sent = typeof init?.body === "string" && init.body.startsWith("{") ? (JSON.parse(init.body) as { query: string; variables?: { after?: string | null } }) : null;
  const name = /query (TohyeeShopReviews|TohyeeProductReviews)/.exec(sent?.query ?? "")?.[1];
  if (!sent || !name) return rest(input, init);
  state.calls.push(name);
  if (state.refuse) return Response.json({ errors: [{ message: state.refuse, extensions: { code: "ACCESS_DENIED" } }] });
  const field = (value: string | null) => (value === null ? null : { value });
  if (name === "TohyeeShopReviews") return Response.json({ data: { shop: { metafield: field(state.all) } } });
  const from = Number(sent.variables?.after ?? 0);
  return Response.json({ data: { products: { nodes: state.products.slice(from, from + 2).map(({ title, widget }) => ({ title, metafield: field(widget) })), pageInfo: { hasNextPage: from + 2 < state.products.length, endCursor: String(from + 2) } } } });
};
