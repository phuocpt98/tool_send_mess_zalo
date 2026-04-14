import type { WebContents } from 'electron';
import { dlog } from './debug-log';

/**
 * Attach a file to Zalo's composer by intercepting the native file chooser.
 *
 * 1. Page.setInterceptFileChooserDialog → suppress OS picker.
 * 2. Press Escape → clear any stale popover from the previous run.
 * 3. Click attach icon: first CDP Input.dispatchMouseEvent (trusted), then
 *    DOM .click() on the same element as a belt-and-suspenders fallback.
 * 4. Diagnostic dump (what's visible, what element is at the click point).
 * 5. Wait for popover → click "Tệp" the same way.
 * 6. Zalo internally triggers inputFile.click(); Page.fileChooserOpened fires
 *    and we feed our path via DOM.setFileInputFiles(backendNodeId, files).
 */
export async function attachFileViaCdp(
  wc: WebContents,
  filePath: string,
  fileInputSelector: string,
): Promise<void> {
  const dbg = wc.debugger;
  let attached = false;

  dlog('attachFileViaCdp:start', { filePath, url: wc.getURL() });

  try {
    if (!dbg.isAttached()) {
      dbg.attach('1.3');
      attached = true;
    }

    await dbg.sendCommand('Page.enable');
    await dbg.sendCommand('Page.setInterceptFileChooserDialog', { enabled: true });
    dlog('attachFileViaCdp:intercept-enabled');

    await pressEscape(dbg);
    await sleep(150);

    // ---- click attach icon ----
    const attachPoint = await wc.executeJavaScript(ATTACH_LOCATOR_SCRIPT, true) as Point | null;
    dlog('attachFileViaCdp:attach-point', attachPoint);
    if (!attachPoint) throw new Error('attach button not locatable');

    await trustedClick(dbg, attachPoint);
    await sleep(250);
    await wc.executeJavaScript(ATTACH_DOM_CLICK_SCRIPT, true).catch(() => null);
    await sleep(400);

    const diag = await wc.executeJavaScript(diagScript(attachPoint), true) as unknown;
    dlog('attachFileViaCdp:post-attach-diag', diag);

    // ---- now set up chooser listener (only once we're about to click File) ----
    const chooserPromise = waitForFileChooser(dbg, 8000, fileInputSelector);

    // ---- click "Tệp" / "File" item ----
    const filePoint = await waitFor(wc, FILE_OPTION_LOCATOR_SCRIPT, 3000);
    dlog('attachFileViaCdp:file-option-point', filePoint);
    if (!filePoint) {
      chooserPromise.cancel();
      throw new Error('file option not found in popover');
    }
    await trustedClick(dbg, filePoint);
    await sleep(150);
    await wc.executeJavaScript(FILE_OPTION_DOM_CLICK_SCRIPT, true).catch(() => null);

    const backendNodeId = await chooserPromise.promise;

    await dbg.sendCommand('DOM.setFileInputFiles', {
      backendNodeId,
      files: [filePath],
    });
    dlog('attachFileViaCdp:setFileInputFiles-ok', { backendNodeId });
  } catch (err) {
    dlog('attachFileViaCdp:ERROR', (err as Error).message);
    throw err;
  } finally {
    try {
      await dbg.sendCommand('Page.setInterceptFileChooserDialog', { enabled: false });
    } catch { /* noop */ }
    if (attached) {
      try { dbg.detach(); } catch { /* noop */ }
    }
  }
}

interface Point { x: number; y: number; w: number; h: number; label?: string }

interface CancellableChooser {
  promise: Promise<number>;
  cancel(): void;
}

function waitForFileChooser(
  dbg: Electron.Debugger,
  timeoutMs: number,
  hint: string,
): CancellableChooser {
  let cancelled = false;
  let settle: (() => void) | null = null;
  const promise = new Promise<number>((resolve, reject) => {
    const timer = setTimeout(() => {
      dbg.off('message', onMessage);
      if (!cancelled) reject(new Error(`File chooser did not open (selector hint: ${hint})`));
    }, timeoutMs);

    function onMessage(_event: Electron.Event, method: string, params: unknown): void {
      if (method === 'Page.fileChooserOpened') {
        const p = params as { backendNodeId?: number; mode?: string };
        dlog('Page.fileChooserOpened', p);
        if (typeof p.backendNodeId === 'number') {
          clearTimeout(timer);
          dbg.off('message', onMessage);
          resolve(p.backendNodeId);
        }
      }
    }
    dbg.on('message', onMessage);

    settle = () => {
      cancelled = true;
      clearTimeout(timer);
      dbg.off('message', onMessage);
      resolve(-1); // will never be consumed; we throw before awaiting
    };
  });
  // Silence unhandled rejection if caller throws before awaiting.
  promise.catch(() => { /* swallowed on cancel path */ });
  return { promise, cancel: () => settle?.() };
}

async function trustedClick(dbg: Electron.Debugger, p: Point): Promise<void> {
  const x = p.x + p.w / 2;
  const y = p.y + p.h / 2;
  await dbg.sendCommand('Input.dispatchMouseEvent', {
    type: 'mouseMoved', x, y, button: 'none', buttons: 0,
  });
  await dbg.sendCommand('Input.dispatchMouseEvent', {
    type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1,
  });
  await dbg.sendCommand('Input.dispatchMouseEvent', {
    type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1,
  });
}

async function pressEscape(dbg: Electron.Debugger): Promise<void> {
  await dbg.sendCommand('Input.dispatchKeyEvent', {
    type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27,
  });
  await dbg.sendCommand('Input.dispatchKeyEvent', {
    type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27,
  });
}

async function waitFor(wc: WebContents, script: string, timeoutMs: number): Promise<Point | null> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const p = await wc.executeJavaScript(script, true) as Point | null;
    if (p) return p;
    await sleep(150);
  }
  return null;
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

const ATTACH_LOCATOR_SCRIPT = `
  (function () {
    function visible(el) {
      if (!el) return false;
      var r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return false;
      var cs = getComputedStyle(el);
      return cs.visibility !== 'hidden' && cs.display !== 'none' && cs.pointerEvents !== 'none';
    }
    function hay(el) {
      return ((el.getAttribute('title') || '') + ' ' +
              (el.getAttribute('aria-label') || '') + ' ' +
              (el.getAttribute('data-translate-title') || '') + ' ' +
              (el.className || '')).toLowerCase();
    }
    var needles = ['đính kèm', 'dinh kem', 'str_tooltip_attach', 'btnattachment'];
    var all = document.querySelectorAll('*');
    var best = null;
    for (var i = 0; i < all.length; i++) {
      var s = hay(all[i]);
      var hit = false;
      for (var j = 0; j < needles.length; j++) if (s.indexOf(needles[j]) !== -1) { hit = true; break; }
      if (!hit) continue;
      if (!visible(all[i])) continue;
      var r = all[i].getBoundingClientRect();
      if (r.width > 60 || r.height > 60) continue;
      best = all[i];
      break;
    }
    if (!best) return null;
    var rect = best.getBoundingClientRect();
    return { x: rect.left, y: rect.top, w: rect.width, h: rect.height, label: (best.getAttribute('title') || '').slice(0, 40) };
  })();
`;

const ATTACH_DOM_CLICK_SCRIPT = `
  (function () {
    function visible(el) {
      if (!el) return false;
      var r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    }
    function hay(el) {
      return ((el.getAttribute('title') || '') + ' ' +
              (el.getAttribute('aria-label') || '') + ' ' +
              (el.className || '')).toLowerCase();
    }
    var needles = ['đính kèm', 'str_tooltip_attach', 'btnattachment'];
    var all = document.querySelectorAll('*');
    for (var i = 0; i < all.length; i++) {
      var s = hay(all[i]);
      var hit = false;
      for (var j = 0; j < needles.length; j++) if (s.indexOf(needles[j]) !== -1) { hit = true; break; }
      if (!hit) continue;
      if (!visible(all[i])) continue;
      var r = all[i].getBoundingClientRect();
      if (r.width > 60 || r.height > 60) continue;
      try { all[i].click(); } catch (e) {}
      return true;
    }
    return false;
  })();
`;

function diagScript(attachPoint: Point): string {
  const cx = attachPoint.x + attachPoint.w / 2;
  const cy = attachPoint.y + attachPoint.h / 2;
  return `
    (function () {
      var target = document.elementFromPoint(${cx}, ${cy});
      var targetInfo = target ? {
        tag: target.tagName,
        id: target.id || null,
        cls: (target.className && typeof target.className === 'string') ? target.className.slice(0, 120) : null,
        title: target.getAttribute && target.getAttribute('title'),
      } : null;

      var popoverCandidates = [];
      var sels = ['[role=menu]', '[role=listbox]', '.popup-wrap', '.popover', '.dropdown-menu',
                  '[class*="attach" i]', '[class*="popover" i]', '[class*="menu" i]'];
      for (var i = 0; i < sels.length; i++) {
        var nodes = document.querySelectorAll(sels[i]);
        for (var j = 0; j < nodes.length; j++) {
          var r = nodes[j].getBoundingClientRect();
          if (r.width > 0 && r.height > 0) {
            popoverCandidates.push({
              sel: sels[i],
              cls: (nodes[j].className && typeof nodes[j].className === 'string') ? nodes[j].className.slice(0, 80) : null,
              text: (nodes[j].textContent || '').trim().slice(0, 80),
            });
            if (popoverCandidates.length >= 8) break;
          }
        }
        if (popoverCandidates.length >= 8) break;
      }

      var fileTextHits = [];
      var labels = ['tệp', 'tệp tin', 'file', 'gửi file', 'send file'];
      var all = document.querySelectorAll('div,span,li,a,button,[role="menuitem"]');
      for (var k = 0; k < all.length && fileTextHits.length < 10; k++) {
        var t = (all[k].textContent || '').trim().toLowerCase();
        if (!t || t.length > 30) continue;
        if (labels.indexOf(t) === -1) continue;
        var rr = all[k].getBoundingClientRect();
        if (rr.width === 0 || rr.height === 0) continue;
        fileTextHits.push({
          text: t,
          tag: all[k].tagName,
          cls: (all[k].className && typeof all[k].className === 'string') ? all[k].className.slice(0, 80) : null,
          x: Math.round(rr.left), y: Math.round(rr.top),
        });
      }

      return { elementAtClickPoint: targetInfo, popovers: popoverCandidates, fileTexts: fileTextHits };
    })();
  `;
}

const FILE_OPTION_LOCATOR_SCRIPT = `
  (function () {
    function visible(el) {
      if (!el) return false;
      var r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return false;
      var cs = getComputedStyle(el);
      return cs.visibility !== 'hidden' && cs.display !== 'none';
    }
    // Restrict search to visible popovers / menus — this excludes the sidebar
    // "File" tab (a .tab-item) which otherwise matches the word "file".
    var containers = document.querySelectorAll(
      '[role="menu"], [role="listbox"], .popup-wrap, .popover, .dropdown-menu, ' +
      '[class*="popover" i], [class*="zmenu" i], [class*="attach-menu" i]'
    );
    var roots = [];
    for (var c = 0; c < containers.length; c++) if (visible(containers[c])) roots.push(containers[c]);
    if (!roots.length) return null;

    // Exact labels first, then substring match containing "file" or "tệp".
    var exact = ['tệp', 'tệp tin', 'file', 'chọn file', 'chọn tệp', 'gửi file', 'send file', 'upload file', 'choose file', 'select file'];
    var best = null;
    for (var pass = 0; pass < 2 && !best; pass++) {
      for (var k = 0; k < roots.length && !best; k++) {
        var els = roots[k].querySelectorAll('div, span, li, a, button, [role="menuitem"], [role="button"], .zmenu-item');
        for (var i = 0; i < els.length; i++) {
          var t = (els[i].textContent || '').trim().toLowerCase();
          if (!t || t.length > 40) continue;
          var matched = pass === 0
            ? (exact.indexOf(t) !== -1)
            : (t.indexOf('file') !== -1 || t.indexOf('tệp') !== -1);
          if (!matched) continue;
          if (!visible(els[i])) continue;
          best = els[i];
          break;
        }
      }
    }
    if (!best) return null;
    var clickable = best.closest('.zmenu-item, [role="menuitem"], [role="button"], label, button') || best;
    var rect = clickable.getBoundingClientRect();
    return { x: rect.left, y: rect.top, w: rect.width, h: rect.height, label: (best.textContent || '').trim().slice(0, 30) };
  })();
`;

const FILE_OPTION_DOM_CLICK_SCRIPT = `
  (function () {
    function visible(el) {
      if (!el) return false;
      var r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    }
    var labels = ['tệp', 'tệp tin', 'file', 'chọn file', 'chọn tệp', 'gửi file', 'send file', 'upload file', 'choose file', 'select file'];
    var els = document.querySelectorAll('div, span, li, a, button, [role="menuitem"]');
    for (var i = 0; i < els.length; i++) {
      var t = (els[i].textContent || '').trim().toLowerCase();
      if (labels.indexOf(t) === -1) continue;
      if (!visible(els[i])) continue;
      var clickable = els[i].closest('[role="menuitem"], [role="button"], label, button') || els[i];
      try { clickable.click(); } catch (e) {}
      return true;
    }
    return false;
  })();
`;
