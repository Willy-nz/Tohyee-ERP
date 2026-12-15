import Link from "next/link";
import { PageHeader } from "@/components/ui";
import styles from "./ai-files.module.css";

export function WorkshopHeader() {
  return (
    <PageHeader title="Workshop" actions={
      <Link className={styles.shortcut} href="/operations/workshop/photos">
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path d="M3 6.5h4l2-3h6l2 3h4a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-12a1 1 0 0 1 1-1Z" />
          <circle cx="12" cy="13" r="4" />
        </svg>
        Photos &amp; files
      </Link>
    } />
  );
}
