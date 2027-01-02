/** Copies text. Returns false when the browser refuses. */
export const copyText = async (text: string) => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older browsers, and pages without clipboard permission.
    const box = document.createElement("textarea");
    box.value = text;
    box.style.cssText = "position:fixed;top:0;opacity:0";
    document.body.appendChild(box);
    box.select();
    try {
      return document.execCommand("copy");
    } catch {
      return false;
    } finally {
      box.remove();
    }
  }
};
