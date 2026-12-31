import { canChange } from "@/lib/ai/marketing-tools";
import { type AiTool, schema, type ToolContext } from "@/lib/ai/tools";
import type { OrgRunner } from "@/lib/db/org-transaction";
import { ConflictError, ValidationError } from "@/lib/errors";
import { getAd, setAdVideo } from "@/lib/marketing/ads";
import { getPost, setPostVideo } from "@/lib/marketing/posts";
import { workVideo } from "@/lib/work-photos/client";
import { workPhotoTarget } from "@/lib/work-photos/link";

/*
 * A finished video from the person's own AI (MKT28). The AI edits it wherever
 * it runs and saves it in BooBooHome's Work folder; this puts it on an ad or a
 * post, to preview and check in Tohyee.
 */

async function putVideo(run: OrgRunner, args: Record<string, unknown>, context: ToolContext) {
  canChange(context);
  const forAd = args.adId != null && args.adId !== "";
  if (forAd === (args.postId != null && args.postId !== "")) throw new ValidationError("Give one of adId or postId.");
  const { target, version } = await run(async (tx) => ({ version: (forAd ? await getAd(tx, args.adId) : await getPost(tx, args.postId)).version, target: await workPhotoTarget(tx) }));
  if (!target) throw new ConflictError("BooBooHome isn't linked, so there are no videos to use. An owner or admin can link it on the Work photos page in Tohyee.");
  const video = await workVideo(target, args.workPhotoId);
  const saved = await run<{ id: string; toCheck: boolean }>(async (tx) => (forAd ? setAdVideo(tx, args.adId, version, video, true) : setPostVideo(tx, args.postId, version, video, true)));
  return { ...(forAd ? { adId: saved.id } : { postId: saved.id }), video: video.name, toCheck: saved.toCheck, findItAt: forAd ? "Marketing › Ads" : "Marketing › Calendar" };
}

export const MARKETING_VIDEO_TOOLS: readonly AiTool[] = [
  {
    name: "set_marketing_video",
    title: "Put a video on an ad or post",
    description:
      "Puts a finished video on an ad (adId) or a post (postId), in place of any it has, for the person to preview and check. The video must already be in BooBooHome's Work folder: workPhotoId is from list_work_photos with kind video. One you've just saved there can take about five minutes to be listed. Leave the clips you made it from as they are. It's sent back to the person to check, and one already posted can't be changed.",
    level: "draft",
    inputSchema: schema({ adId: { type: "string" }, postId: { type: "string" }, workPhotoId: { type: "string", description: "From list_work_photos." } }, ["workPhotoId"]),
    run: (tx, args, context) => putVideo((work) => work(tx), args, context),
    runSteps: putVideo,
  },
];
