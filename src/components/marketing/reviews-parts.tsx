import styles from "./reviews.module.css";

/** Out of five, said in words to a screen reader. */
export const Stars = ({ count }: { count: number | null }) => (count ? <span className={styles.stars} role="img" aria-label={`${count} star${count === 1 ? "" : "s"}`}>{"★".repeat(count)}{"☆".repeat(5 - count)}</span> : null);
