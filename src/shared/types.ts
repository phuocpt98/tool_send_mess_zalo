export interface Recipient {
  index: number;
  phone: string;
  name: string;
  filePath: string;
  fileName: string;
  status: 'pending' | 'sending' | 'success' | 'failed' | 'skipped';
  error?: string;
}

export interface ScanInvalid {
  fileName: string;
  reason: string;
}

export interface ScanResult {
  valid: Recipient[];
  invalid: ScanInvalid[];
  folderPath: string;
}

export interface SendJob {
  recipients: Recipient[];
  caption: string;
}

export interface ProgressEvent {
  index: number;
  total: number;
  phone: string;
  name: string;
  fileName: string;
  status: 'sending' | 'success' | 'failed';
  error?: string;
}

export interface SendSummary {
  total: number;
  success: number;
  failed: number;
  durationMs: number;
  logCsvPath: string;
  cancelled: boolean;
}

export interface SendOnePayload {
  phone: string;
  filePath: string;
  caption: string;
}

export interface SendOneResult {
  success: boolean;
  phone: string;
  filePath: string;
  error?: string;
  durationMs: number;
}
