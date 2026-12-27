/** Whether a "via" is an AI key or app: any AI connection, not a person or a signing link. */
export function isAiVia(via: string | null | undefined): boolean {
  return typeof via === "string" && /^AI (key|app) "/.test(via);
}
