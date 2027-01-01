"use client";

import { Card, ui } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import { lookBack, type RankedPost } from "@/lib/marketing/working-rules";
import { AiDialog, SendToAi } from "./ai-brief";
import styles from "./reviews.module.css";

/** What to ask the person's own AI for a look back over the month (MKT45). */
export const lookBackBrief = (organisation: string) =>
  [
    `Use Tohyee, organisation "${organisation}". Start with get_marketing_overview, and follow my brand notes.`,
    "Look back over my last 30 days of marketing with get_marketing_results (28 days, then 90 to see what's usual for me) and list_marketing_posts. Judge my posts only against my own others, and keep boosted ones apart.",
    "First ask me for a screenshot of my Instagram profile. When you have it, check the bio, the photo, the highlights and the pinned posts, and say what you'd change.",
    "Then tell me, in a few short points: what worked, what didn't, and what to make more of. Finish with the one thing to do first. Say so when there isn't enough to go on. Don't change anything in Tohyee until I say so.",
  ].join("\n\n");

/** The last 30 days in three lines, and a way to go through them with an AI. */
export function LookBack({ posts }: { posts: RankedPost[] }) {
  const { current } = useWorkspace();
  return (
    <Card
      title="Last 30 days"
      actions={
        <AiDialog button="Look back with Claude" label="Look back with your AI" size="small">
          <div className={ui.stack}>
            <h2>Look back with your AI</h2>
            <SendToAi brief={lookBackBrief(current?.displayName ?? "")} />
          </div>
        </AiDialog>
      }
    >
      <ul className={styles.plain}>{lookBack(posts).map((line) => <li key={line}>{line}</li>)}</ul>
    </Card>
  );
}
