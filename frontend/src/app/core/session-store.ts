import { Injectable } from '@angular/core';

export interface StoredSession {
  uploadId: string;
  fingerprint: string;
  filename: string;
  size: number;
  chunkSize: number;
  totalChunks: number;
  done: number[];
}

const STORAGE_KEY = 'resumeable.session.v1';

function isStoredSession(value: unknown): value is StoredSession {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate['uploadId'] === 'string' &&
    typeof candidate['fingerprint'] === 'string' &&
    typeof candidate['filename'] === 'string' &&
    typeof candidate['size'] === 'number' &&
    typeof candidate['chunkSize'] === 'number' &&
    typeof candidate['totalChunks'] === 'number' &&
    Array.isArray(candidate['done']) &&
    candidate['done'].every((entry) => typeof entry === 'number')
  );
}

@Injectable({ providedIn: 'root' })
export class SessionStore {
  load(): StoredSession | null {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return null;
      }
      const parsed: unknown = JSON.parse(raw);
      if (!isStoredSession(parsed)) {
        this.clear();
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  save(session: StoredSession): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    } catch {
      // Storage can be unavailable in private windows. The transfer still works.
    }
  }

  clear(): void {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Nothing to do.
    }
  }
}
