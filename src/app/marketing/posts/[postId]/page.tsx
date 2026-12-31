"use client";

import { useParams } from "next/navigation";
import { MarketingPage } from "@/components/marketing/marketing-page";
import { PostEditor } from "@/components/marketing/post-editor";

/** One post, story or email: what to copy and put up, beside its words and plan. */
export default function MarketingPostPage() {
  const { postId } = useParams<{ postId: string }>();
  return <MarketingPage>{(organisationId) => <PostEditor key={`${organisationId}:${postId}`} organisationId={organisationId} postId={postId} />}</MarketingPage>;
}
