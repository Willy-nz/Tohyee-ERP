/**
 * Copies, also on a server without https, where browsers have only the old
 * way. That way copies what's selected, and while a window is open nothing
 * behind it can be selected, so the words go inside the window. Throws when
 * they weren't copied.
 */
export async function copyText(text: string): Promise<void> {
  if (navigator.clipboard) return navigator.clipboard.writeText(text);
  const before = document.activeElement;
  const box = document.createElement("textarea");
  box.value = text;
  box.style.position = "fixed";
  box.style.opacity = "0";
  ([...document.querySelectorAll("dialog:modal")].at(-1) ?? document.body).append(box);
  box.select();
  // The browser can say it copied when it had nothing selected.
  const done = document.activeElement === box && document.execCommand("copy");
  box.remove();
  if (before instanceof HTMLElement) before.focus();
  if (!done) throw new Error("Not copied.");
}
