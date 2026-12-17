// Building the chosen files and handing them to the phone: the share sheet
// (so his email app opens with them attached) or a plain download.

import type { ISODate } from '../lib/dates';
import { fileBaseName, hasAnything, loadExportData, type ExportData, type IncludeKind } from './data';

export type FileType = 'pdf' | 'xlsx' | 'csv';
export const FILE_TYPES: FileType[] = ['pdf', 'xlsx', 'csv'];

const MIME: Record<FileType, string> = {
  pdf: 'application/pdf',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  csv: 'text/csv',
};

export class NothingToSend extends Error {}

export interface BuildRequest {
  start: ISODate;
  end: ISODate;
  kinds: IncludeKind[];
  types: FileType[];
  today: ISODate;
}

/** Load the data and build each file. The libraries load only now, the first time he sends. */
export async function buildFiles(req: BuildRequest): Promise<File[]> {
  const data = await loadExportData(req.start, req.end, req.kinds, req.today);
  if (!hasAnything(data)) throw new NothingToSend();
  const files: File[] = [];
  for (const type of FILE_TYPES) {
    if (!req.types.includes(type)) continue;
    files.push(new File([await build(type, data)], `${fileBaseName(data)}.${type}`, { type: MIME[type] }));
  }
  return files;
}

async function build(type: FileType, data: ExportData): Promise<Blob> {
  switch (type) {
    case 'pdf':
      return (await import('./pdf')).toPdf(data);
    case 'xlsx':
      return (await import('./xlsx')).toXlsx(data);
    case 'csv':
      return new Blob([(await import('./csv')).toCsv(data)], { type: MIME.csv });
  }
}

/** True when this phone can attach files to an email through the share sheet. */
export function canShareFiles(files: File[]): boolean {
  try {
    return typeof navigator.share === 'function' && typeof navigator.canShare === 'function' && navigator.canShare({ files });
  } catch {
    return false;
  }
}

/** Open the share sheet. Resolves false if he closed it without sending. */
export async function shareFiles(files: File[], title: string): Promise<boolean> {
  try {
    await navigator.share({ files, title, text: title });
    return true;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return false;
    throw err;
  }
}

export function downloadFiles(files: File[]): void {
  for (const file of files) {
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    a.style.display = 'none';
    document.body.append(a);
    a.click();
    a.remove();
    // Give the browser time to start the download before letting go of the file.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
}

/** Put the address on the clipboard so he can paste it into the To: line. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
