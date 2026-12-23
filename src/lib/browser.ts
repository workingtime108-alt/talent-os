/** Browsers offer `crypto.randomUUID` and the clipboard API only over HTTPS or localhost. A self-hosted copy opened by its LAN address has neither. */
export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");

export async function copyText(text: string) {
  if (navigator.clipboard) return navigator.clipboard.writeText(text);
  const from = document.activeElement as HTMLElement | null, area = document.createElement("textarea");
  area.value = text;
  area.className = "fixed top-0 left-0 opacity-0";
  // Focus cannot leave an open modal dialog, so the field has to sit inside it.
  (from?.closest("dialog") ?? document.body).append(area);
  area.select();
  const copied = document.execCommand("copy");
  area.remove();
  from?.focus();
  if (!copied) throw new Error("Copying was blocked");
}
