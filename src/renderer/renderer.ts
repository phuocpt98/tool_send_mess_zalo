// NOTE: This file MUST stay a script (no top-level import/export) so tsc with
// module: "CommonJS" does not emit `Object.defineProperty(exports, ...)`,
// which throws `ReferenceError: exports is not defined` in the renderer and
// kills every event listener on the page.
type RecipientStatus = 'pending' | 'sending' | 'success' | 'failed' | 'skipped';
interface Recipient {
  index: number;
  phone: string;
  name: string;
  filePath: string;
  fileName: string;
  status: RecipientStatus;
  error?: string;
}
interface ScanInvalid { fileName: string; reason: string }
interface ScanResult {
  valid: Recipient[];
  invalid: ScanInvalid[];
  folderPath: string;
}
interface SendOnePayload { phone: string; filePath: string; caption: string }
interface SendOneResult {
  success: boolean;
  phone: string;
  filePath: string;
  error?: string;
  durationMs: number;
}
interface ProgressEvt {
  index: number;
  total: number;
  phone: string;
  name: string;
  fileName: string;
  status: 'sending' | 'success' | 'failed';
  error?: string;
}
interface SendSummary {
  total: number;
  success: number;
  failed: number;
  durationMs: number;
  logCsvPath: string;
  cancelled: boolean;
}

interface RendererApi {
  ping: () => Promise<string>;
  getDataDir: () => Promise<string>;
  openZaloDevTools: () => Promise<boolean>;
  pickFolder: () => Promise<string | null>;
  scanFolder: (folderPath: string) => Promise<ScanResult>;
  sendOne: (payload: SendOnePayload) => Promise<SendOneResult>;
  sendBatch: (payload: { recipients: Recipient[]; caption: string }) => Promise<SendSummary>;
  stop: () => Promise<void>;
  onProgress: (cb: (evt: ProgressEvt) => void) => () => void;
  reloadSelectors: () => Promise<boolean>;
}

interface Window { api: RendererApi }

const el = <T extends HTMLElement>(id: string): T => {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing #${id}`);
  return node as T;
};

const state: {
  folderPath: string | null;
  recipients: Recipient[];
} = { folderPath: null, recipients: [] };

function setStatus(text: string): void {
  el('status-line').textContent = text;
}

function renderTable(): void {
  const wrap = el('recipient-table-wrap');
  if (state.recipients.length === 0) {
    wrap.innerHTML = '<div class="placeholder">Chưa có file hợp lệ.</div>';
    return;
  }

  const rows = state.recipients.map((r) => `
    <tr data-index="${r.index}">
      <td class="col-idx">${r.index + 1}</td>
      <td class="col-phone">${escapeHtml(r.phone)}</td>
      <td class="col-name">${escapeHtml(r.name)}</td>
      <td class="col-status status-${r.status}">${statusIcon(r.status)}</td>
    </tr>
  `).join('');

  wrap.innerHTML = `
    <table class="recipients">
      <thead>
        <tr><th>#</th><th>SĐT</th><th>Tên</th><th></th></tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  `;
}

function renderInvalid(invalid: ScanResult['invalid']): void {
  const wrap = el<HTMLDetailsElement>('invalid-wrap');
  const list = el('invalid-list');
  if (invalid.length === 0) {
    wrap.hidden = true;
    list.innerHTML = '';
    return;
  }
  wrap.hidden = false;
  el('invalid-count').textContent = String(invalid.length);
  list.innerHTML = invalid
    .map((i) => `<li>${escapeHtml(i.fileName)} — ${escapeHtml(i.reason)}</li>`)
    .join('');
}

function updateCount(): void {
  el('recipient-count').textContent = `${state.recipients.length}/100`;
}

function updateSendButton(): void {
  const hasRecipients = state.recipients.length > 0;
  el<HTMLButtonElement>('btn-send').disabled = !hasRecipients;
  el<HTMLButtonElement>('btn-test-send').disabled = !hasRecipients;
}

function getCaption(): string {
  return el<HTMLTextAreaElement>('caption').value.trim();
}

async function handleTestSend(): Promise<void> {
  const first = state.recipients[0];
  if (!first) return;
  setStatus(`Đang gửi thử: ${first.phone} (${first.name})...`);
  el<HTMLButtonElement>('btn-test-send').disabled = true;
  try {
    const result = await window.api.sendOne({
      phone: first.phone,
      filePath: first.filePath,
      caption: getCaption(),
    });
    if (result.success) {
      setStatus(`✓ Gửi thành công ${first.phone} (${result.durationMs}ms)`);
    } else {
      setStatus(`✗ Gửi thất bại: ${result.error}`);
    }
  } catch (err) {
    setStatus(`Lỗi: ${(err as Error).message}`);
  } finally {
    el<HTMLButtonElement>('btn-test-send').disabled = false;
  }
}

async function handleReloadSelectors(): Promise<void> {
  await window.api.reloadSelectors();
  setStatus('Đã reload selectors từ config/zalo-selectors.json');
}

function statusIcon(s: Recipient['status']): string {
  return (
    { pending: '•', sending: '⏳', success: '✓', failed: '✗', skipped: '–' }[s] ?? '•'
  );
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (ch) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]!),
  );
}

async function handlePickFolder(): Promise<void> {
  const pick = await window.api.pickFolder();
  if (!pick) return;
  state.folderPath = pick;
  el('folder-path').textContent = pick;
  setStatus('Đang quét folder...');
  try {
    const result = await window.api.scanFolder(pick);
    state.recipients = result.valid;
    renderTable();
    renderInvalid(result.invalid);
    updateCount();
    updateSendButton();
    setStatus(`Quét xong: ${result.valid.length} hợp lệ, ${result.invalid.length} bỏ qua`);
  } catch (err) {
    setStatus(`Lỗi quét folder: ${(err as Error).message}`);
  }
}

function updateRowStatus(index: number, status: Recipient['status']): void {
  const r = state.recipients[index];
  if (!r) return;
  r.status = status;
  const row = document.querySelector<HTMLTableRowElement>(`tr[data-index="${index}"]`);
  if (!row) return;
  const cell = row.querySelector<HTMLTableCellElement>('.col-status');
  if (!cell) return;
  cell.className = `col-status status-${status}`;
  cell.textContent = statusIcon(status);
}

async function handleSendAll(): Promise<void> {
  if (state.recipients.length === 0) return;
  for (const r of state.recipients) r.status = 'pending';
  renderTable();

  el<HTMLButtonElement>('btn-send').disabled = true;
  el<HTMLButtonElement>('btn-stop').disabled = false;
  el<HTMLButtonElement>('btn-test-send').disabled = true;
  el<HTMLButtonElement>('btn-pick-folder').disabled = true;

  setStatus(`Bắt đầu gửi ${state.recipients.length} file...`);

  try {
    const summary = await window.api.sendBatch({
      recipients: state.recipients,
      caption: getCaption(),
    });
    const secs = Math.round(summary.durationMs / 1000);
    const tag = summary.cancelled ? 'Đã dừng' : 'Hoàn tất';
    setStatus(
      `${tag}: ${summary.success}/${summary.total} thành công, ${summary.failed} thất bại (${secs}s)`,
    );
  } catch (err) {
    setStatus(`Lỗi: ${(err as Error).message}`);
  } finally {
    el<HTMLButtonElement>('btn-send').disabled = false;
    el<HTMLButtonElement>('btn-stop').disabled = true;
    el<HTMLButtonElement>('btn-test-send').disabled = false;
    el<HTMLButtonElement>('btn-pick-folder').disabled = false;
  }
}

async function handleStop(): Promise<void> {
  await window.api.stop();
  setStatus('Đang dừng...');
}

function bootstrap(): void {
  el('btn-pick-folder').addEventListener('click', handlePickFolder);
  el('btn-test-send').addEventListener('click', handleTestSend);
  el('btn-send').addEventListener('click', handleSendAll);
  el('btn-stop').addEventListener('click', handleStop);
  el('btn-reload-selectors').addEventListener('click', handleReloadSelectors);
  el('btn-zalo-devtools').addEventListener('click', () => window.api.openZaloDevTools());

  window.api.onProgress((evt) => {
    updateRowStatus(evt.index, evt.status);
    if (evt.status === 'sending') {
      setStatus(`[${evt.index + 1}/${evt.total}] Đang gửi ${evt.phone} (${evt.name})...`);
    } else if (evt.status === 'failed') {
      setStatus(`[${evt.index + 1}/${evt.total}] ✗ ${evt.phone}: ${evt.error ?? 'lỗi'}`);
    }
  });

  window.api.getDataDir().then((dir) => setStatus(`Sẵn sàng — data: ${dir}`));
}

window.addEventListener('DOMContentLoaded', bootstrap);
