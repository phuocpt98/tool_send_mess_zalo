import type { WebContents } from 'electron';
import { sleep, waitForSelector } from './wait-for-selector';
import { attachFileViaCdp } from './inject-file';
import type { ZaloSelectors } from './zalo-selectors';
import { dlog } from './debug-log';

export async function focusSearchAndType(
  wc: WebContents,
  selectors: ZaloSelectors,
  phone: string,
): Promise<void> {
  await waitForSelector(wc, selectors.searchInput, 20000);
  const sel = JSON.stringify(selectors.searchInput);
  const val = JSON.stringify(phone);
  const script = `
    (function () {
      var input = document.querySelector(${sel});
      if (!input) return false;
      input.focus();
      var proto = Object.getPrototypeOf(input);
      var setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
      setter.call(input, '');
      input.dispatchEvent(new Event('input', { bubbles: true }));
      setter.call(input, ${val});
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })();
  `;
  const ok = await wc.executeJavaScript(script, true);
  if (!ok) throw new Error('Cannot focus search input');
  await sleep(1200);
}

export async function clickSearchResult(
  wc: WebContents,
  selectors: ZaloSelectors,
  phone: string,
): Promise<void> {
  const attr = selectors.searchResultPhoneAttr;
  const itemSel = JSON.stringify(selectors.searchResultItem);
  const attrJs = JSON.stringify(attr);
  const phoneJs = JSON.stringify(phone);
  const script = `
    (function () {
      var deadline = Date.now() + 8000;
      function find() {
        var nodes = document.querySelectorAll(${itemSel});
        for (var i = 0; i < nodes.length; i++) {
          var v = nodes[i].getAttribute(${attrJs}) || '';
          var txt = (nodes[i].textContent || '');
          if (v.indexOf(${phoneJs}) !== -1 || txt.indexOf(${phoneJs}) !== -1) return nodes[i];
        }
        return null;
      }
      return new Promise(function (resolve, reject) {
        (function tick() {
          var node = find();
          if (node) { node.click(); resolve(true); return; }
          if (Date.now() > deadline) { reject(new Error('Không tìm thấy liên hệ')); return; }
          setTimeout(tick, 250);
        })();
      });
    })();
  `;
  await wc.executeJavaScript(script, true);
  await sleep(1200);
}

export async function typeCaption(
  wc: WebContents,
  selectors: ZaloSelectors,
  caption: string,
): Promise<void> {
  if (!caption) return;
  await waitForSelector(wc, selectors.composerInput, 10000);
  const sel = JSON.stringify(selectors.composerInput);
  const text = JSON.stringify(caption);
  const script = `
    (function () {
      var box = document.querySelector(${sel});
      if (!box) return false;
      box.focus();
      document.execCommand('selectAll', false, null);
      document.execCommand('delete', false, null);
      document.execCommand('insertText', false, ${text});
      box.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })();
  `;
  const ok = await wc.executeJavaScript(script, true);
  if (!ok) throw new Error('Cannot type caption');
  await sleep(500);
}

export async function attachFile(
  wc: WebContents,
  _selectors: ZaloSelectors,
  filePath: string,
): Promise<void> {
  // attachFileViaCdp drives the whole "open attach menu → click Tệp →
  // intercept file chooser" flow; no pre-click here to avoid double-toggling
  // the popover.
  await attachFileViaCdp(wc, filePath, _selectors.fileInput);
  await sleep(1500);
}

export async function clickSend(
  wc: WebContents,
  selectors: ZaloSelectors,
): Promise<void> {
  const sel = JSON.stringify(selectors.sendButton);
  const script = `
    (function () {
      var btn = document.querySelector(${sel});
      if (btn && !btn.disabled) { btn.click(); return true; }
      return false;
    })();
  `;
  const ok = await wc.executeJavaScript(script, true);
  if (!ok) {
    // Fallback: press Enter on composer
    const composerSel = JSON.stringify(selectors.composerInput);
    await wc.executeJavaScript(`
      (function () {
        var box = document.querySelector(${composerSel});
        if (!box) return;
        var ev = new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true });
        box.dispatchEvent(ev);
      })();
    `, true);
  }
  await sleep(1500);
}
