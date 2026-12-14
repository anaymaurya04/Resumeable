import { sha256 } from 'js-sha256';
import { describe, expect, it, vi } from 'vitest';
import { fingerprintFile } from '../core/sha256';
import type { StoredSession } from './session-store';
import { TransferStore } from './transfer-store';

interface InitRequest {
  fileName: string;
  fileSize: number;
}

class FakeApi {
  calls: { index: number; hash: string }[] = [];
  completedWith: string | null = null;
  statusResponse = { uploadedChunks: [] as number[], missingChunk: [] as number[] };
  initArgs: InitRequest | null = null;
  autoResolve = true;
  failNext = 0;
  started: (() => void) | null = null;
  private pending: { resolve: () => void; reject: (error: unknown) => void }[] = [];

  async init(fileName: string, fileSize: number) {
    this.initArgs = { fileName, fileSize };
    return {
      uploadId: '7f3a09c2-0000',
      filename: fileName,
      totalChunks: 2,
      chunkSize: 5,
      status: 'INIT',
    };
  }

  uploadChunk(_uploadId: string, index: number, hash: string): Promise<void> {
    this.calls.push({ index, hash });
    this.started?.();
    if (this.autoResolve) {
      if (this.failNext > 0) {
        this.failNext--;
        return Promise.reject(new Error('boom'));
      }
      return Promise.resolve();
    }
    return new Promise<void>((resolve, reject) => this.pending.push({ resolve, reject }));
  }

  async status() {
    return this.statusResponse;
  }

  async complete(_uploadId: string, fileHash: string) {
    this.completedWith = fileHash;
    return 'Upload Completed';
  }

  flush(index: number) {
    this.pending[index]?.resolve();
  }
}

class FakeStorage {
  current: StoredSession | null = null;
  saves: StoredSession[] = [];
  load() {
    return this.current;
  }
  save(session: StoredSession) {
    this.current = session;
    this.saves.push(session);
  }
  clear() {
    this.current = null;
  }
}

function fileOf(content: string): File {
  return new File([content], 'notes.bin', { type: 'application/octet-stream' });
}

function makeStore() {
  const api = new FakeApi();
  const storage = new FakeStorage();
  const store = new TransferStore(api as never, storage as never);
  return { api, storage, store };
}

describe('TransferStore', () => {
  it('uploads every part in order and completes with the whole-file digest', async () => {
    const { api, store } = makeStore();
    const file = fileOf('abcdefghij');

    await store.pick(file);

    expect(api.initArgs).toEqual({ fileName: 'notes.bin', fileSize: 10 });
    expect(api.calls.map((call) => call.index)).toEqual([0, 1]);
    expect(api.calls[0].hash).toBe(sha256('abcde'));
    expect(api.calls[1].hash).toBe(sha256('fghij'));
    expect(api.completedWith).toBe(sha256('abcdefghij'));
    expect(store.phase()).toBe('complete');
    expect(store.doneCount()).toBe(2);
    expect(store.percent()).toBe(100);
  });

  it('persists part progress so the session can be resumed', async () => {
    const { storage, store } = makeStore();

    await store.pick(fileOf('abcdefghij'));

    expect(storage.saves[0]?.uploadId).toBe('7f3a09c2-0000');
    expect(storage.saves[0]?.fingerprint).toBe(await fingerprintFile(fileOf('abcdefghij')));
    expect(storage.saves.at(-1)?.done).toEqual([0, 1]);
  });

  it('restores a stored session and uploads only the missing parts', async () => {
    const { api, storage, store } = makeStore();
    const file = fileOf('abcdefghij');
    storage.current = {
      uploadId: '7f3a09c2-0000',
      fingerprint: await fingerprintFile(file),
      filename: 'notes.bin',
      size: 10,
      chunkSize: 5,
      totalChunks: 2,
      done: [0],
    };
    api.statusResponse = { uploadedChunks: [0], missingChunk: [1] };

    await store.restore();
    expect(store.phase()).toBe('resume-ready');
    expect(store.percent()).toBe(50);

    await store.pick(file);

    expect(api.calls.map((call) => call.index)).toEqual([1]);
    expect(store.phase()).toBe('complete');
  });

  it('refuses a different file when a session is waiting to resume', async () => {
    const { api, storage, store } = makeStore();
    storage.current = {
      uploadId: '7f3a09c2-0000',
      fingerprint: 'not-this-file',
      filename: 'notes.bin',
      size: 10,
      chunkSize: 5,
      totalChunks: 2,
      done: [0],
    };

    await store.restore();
    await store.pick(fileOf('abcdefghij'));

    expect(store.phase()).toBe('resume-ready');
    expect(store.error()).toContain("doesn't match");
    expect(api.calls).toHaveLength(0);
  });

  it('keeps the stored session when the status check cannot reach the server', async () => {
    const { api, storage, store } = makeStore();
    const file = fileOf('abcdefghij');
    storage.current = {
      uploadId: '7f3a09c2-0000',
      fingerprint: await fingerprintFile(file),
      filename: 'notes.bin',
      size: 10,
      chunkSize: 5,
      totalChunks: 2,
      done: [0],
    };
    vi.spyOn(api, 'status').mockRejectedValue(new Error('offline'));

    await store.restore();

    expect(store.phase()).toBe('resume-ready');
    expect(store.error()).toBeTruthy();
    expect(store.doneCount()).toBe(1);
    expect(storage.current).not.toBeNull();
  });

  it('stops after the in-flight part when paused, then resumes from the server state', async () => {
    const { api, store } = makeStore();
    api.autoResolve = false;
    let started!: () => void;
    api.started = () => {
      started?.();
    };
    const startedPromise = new Promise<void>((resolve) => {
      started = resolve;
    });

    const run = store.pick(fileOf('abcdefghij'));
    await startedPromise;
    store.pause();
    expect(store.pausing()).toBe(true);
    api.flush(0);
    await run;

    expect(store.phase()).toBe('paused');
    expect(store.pausing()).toBe(false);
    expect(api.calls).toHaveLength(1);
    expect(store.doneBytes()).toBe(5);
    expect(store.timings()).toHaveLength(1);

    api.autoResolve = true;
    api.statusResponse = { uploadedChunks: [0], missingChunk: [1] };
    await store.resume();

    expect(api.calls.map((call) => call.index)).toEqual([0, 1]);
    expect(store.phase()).toBe('complete');
    expect(store.doneBytes()).toBe(10);
    expect(store.timings()).toHaveLength(2);
  });

  it('retries a failing part before giving up on it', async () => {
    const { api, store } = makeStore();
    api.failNext = 2;

    await store.pick(fileOf('abcdefghij'));

    expect(api.calls.map((call) => call.index)).toEqual([0, 0, 0, 1]);
    expect(store.phase()).toBe('complete');
  });

  it('pauses with an error when a part keeps failing', async () => {
    const { api, store } = makeStore();
    api.failNext = 99;

    await store.pick(fileOf('abcdefghij'));

    expect(store.phase()).toBe('paused');
    expect(store.failedIndex()).toBe(0);
    expect(store.error()).toBeTruthy();
  });

  it('discard wipes the stored session', async () => {
    const { storage, store } = makeStore();
    await store.pick(fileOf('abcdefghij'));

    store.discard();

    expect(storage.current).toBeNull();
    expect(store.phase()).toBe('idle');
    expect(store.doneCount()).toBe(0);
  });
});
