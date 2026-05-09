/**
 * Triggers a download via a hidden <a download> element.
 *
 * IMPORTANT: This function MUST be called inside the same user-gesture stack
 * as the click that initiated it. Any `await` BEFORE calling this in Chrome
 * or Safari will cause popup blockers to swallow the resulting tab/download
 * (which was the root cause of the historical "click twice to download" bug
 * in the Slides pages).
 *
 * If you need to fetch the URL asynchronously, cache the URL on the job/state
 * and call this synchronously on subsequent clicks, OR keep the await chain
 * minimal and accept that some browsers may still block the FIRST click.
 */
export function triggerDirectDownload(url: string, filename?: string) {
  const a = document.createElement('a');
  a.href = url;
  if (filename) a.download = filename;
  a.rel = 'noopener';
  a.target = '_blank';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => a.remove(), 100);
}
