import type { WebContents } from 'electron';

export async function waitForSelector(
  wc: WebContents,
  selector: string,
  timeoutMs = 15000,
  pollMs = 250,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const script = `!!document.querySelector(${JSON.stringify(selector)})`;
    const found = await wc.executeJavaScript(script, true);
    if (found) return;
    await sleep(pollMs);
  }
  throw new Error(`Timeout waiting for selector: ${selector}`);
}

export async function waitForSelectorAttr(
  wc: WebContents,
  selector: string,
  attr: string,
  value: string,
  timeoutMs = 15000,
  pollMs = 250,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  const sel = JSON.stringify(selector);
  const attrJs = JSON.stringify(attr);
  const valJs = JSON.stringify(value);
  const script = `
    (function () {
      var nodes = document.querySelectorAll(${sel});
      for (var i = 0; i < nodes.length; i++) {
        var v = nodes[i].getAttribute(${attrJs});
        if (v && v.indexOf(${valJs}) !== -1) return true;
      }
      return false;
    })();
  `;
  while (Date.now() < deadline) {
    const found = await wc.executeJavaScript(script, true);
    if (found) return;
    await sleep(pollMs);
  }
  throw new Error(`Timeout waiting for ${selector}[${attr}~="${value}"]`);
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
