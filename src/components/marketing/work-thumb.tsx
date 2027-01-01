"use client";

import { useState } from "react";
import { useApiData } from "@/components/hooks";
import type { Post } from "@/lib/marketing/posts";
import type { WorkPhotoPage } from "@/lib/work-photos/types";

export const workPhotoUrl = (organisationId: string, id: string, size: "small" | "large" = "small") => `/api/work-photos/${id}?${new URLSearchParams({ organisationId, size })}`;
/** Its picture: the cover chosen for it, else its clip's own. */
export const pictureOf = (post: Pick<Post, "coverId" | "videoId"> | null) => post?.coverId ?? post?.videoId ?? null;

/** Whether BooBooHome answers, asked once, so pictures aren't each waited for when it's away. */
export function useWorkPictures(organisationId: string, wanted: boolean): boolean {
  return useApiData<WorkPhotoPage>(wanted ? "/api/work-photos" : null, { organisationId }).data?.linked === true;
}

/** A small picture from BooBooHome, or nothing when it can't be had. */
export function WorkThumb({ organisationId, id, className }: { organisationId: string; id: string; className?: string }) {
  const [gone, setGone] = useState<string | null>(null);
  if (gone === id) return null;
  // eslint-disable-next-line @next/next/no-img-element -- passed through from BooBooHome, signed in and already small
  return <img className={className} src={workPhotoUrl(organisationId, id)} alt="" loading="lazy" draggable={false} onError={() => setGone(id)} />;
}
