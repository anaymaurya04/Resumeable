import { Injectable, computed, signal } from '@angular/core';
import { planChunks, type Chunk } from './chunking';
import { type PartTiming } from './rate-meter';
import { fingerprintFile, hashBlob, hashFile } from './sha256';
import { SessionStore, type StoredSession } from './session-store';
import { UploadApi } from './upload-api';

export type TransferPhase =
  | 'idle'
  | 'restoring'
  | 'resume-ready'
  | 'uploading'
  | 'paused'
  | 'hashing'
  | 'complete';

const MAX_ATTEMPTS = 3;

@Injectable({ providedIn: 'root' })
export class TransferStore {
  private readonly _phase = signal<TransferPhase>('idle');
  private readonly _uploadId = signal<string | null>(null);
  private readonly _filename = signal('');
  private readonly _size = signal(0);
  private readonly _chunkSize = signal(0);
  private readonly _totalChunks = signal(0);
  private readonly _done = signal<readonly number[]>([]);
  private readonly _activeIndex = signal<number | null>(null);
  private readonly _error = signal<string | null>(null);
  private readonly _failedIndex = signal<number | null>(null);
  private readonly _hashProgress = signal(0);
  private readonly _timings = signal<readonly PartTiming[]>([]);
  private readonly _pausing = signal(false);

  readonly phase = this._phase.asReadonly();
  readonly uploadId = this._uploadId.asReadonly();
  readonly filename = this._filename.asReadonly();
  readonly size = this._size.asReadonly();
  readonly chunkSize = this._chunkSize.asReadonly();
  readonly totalChunks = this._totalChunks.asReadonly();
  readonly done = this._done.asReadonly();
  readonly activeIndex = this._activeIndex.asReadonly();
  readonly error = this._error.asReadonly();
  readonly failedIndex = this._failedIndex.asReadonly();
  readonly hashProgress = this._hashProgress.asReadonly();
  readonly timings = this._timings.asReadonly();
  readonly pausing = this._pausing.asReadonly();

  readonly doneCount = computed(() => this._done().length);
  readonly doneBytes = computed(() => {
    const size = this._size();
    const chunkSize = this._chunkSize();
    if (size === 0 || chunkSize === 0) {
      return 0;
    }
    return this._done().reduce((sum, index) => {
      const start = index * chunkSize;
      const end = Math.min(start + chunkSize, size);
      return sum + Math.max(0, end - start);
    }, 0);
  });
  readonly remainingBytes = computed(() => Math.max(0, this._size() - this.doneBytes()));
  readonly percent = computed(() => {
    const total = this._totalChunks();
    if (total === 0) {
      return 0;
    }
    return Math.round((this._done().length / total) * 100);
  });

  private activeFile: File | null = null;
  private resumeSession: StoredSession | null = null;
  private missing: number[] = [];
  private pauseRequested = false;

  constructor(
    private readonly api: UploadApi,
    private readonly storage: SessionStore,
  ) {}

  async restore(): Promise<void> {
    const stored = this.storage.load();
    if (!stored) {
      return;
    }

    this.reset();
    this.resumeSession = stored;
    this._phase.set('restoring');
    this._uploadId.set(stored.uploadId);
    this._filename.set(stored.filename);
    this._size.set(stored.size);
    this._chunkSize.set(stored.chunkSize);
    this._totalChunks.set(stored.totalChunks);
    this._done.set(sortIndexes(stored.done));

    try {
      const status = await this.api.status(stored.uploadId);
      const uploaded = sortIndexes(status.uploadedChunks);
      this._done.set(uploaded);
      this.missing = missingIndexes(stored.totalChunks, uploaded);
      this._phase.set('resume-ready');
      this.persist();
    } catch {
      this.missing = missingIndexes(stored.totalChunks, this._done());
      this._error.set(
        'Could not reach the server. This session is saved — select the file to try again.',
      );
      this._phase.set('resume-ready');
    }
  }

  async pick(file: File): Promise<void> {
    if (this._phase() === 'uploading' || this._phase() === 'hashing') {
      return;
    }

    if (this._phase() === 'resume-ready') {
      await this.pickForResume(file);
      return;
    }

    this.reset();
    this.activeFile = file;
    this._filename.set(file.name);
    this._size.set(file.size);
    this._phase.set('uploading');

    try {
      const session = await this.api.init(file.name, file.size);
      this._uploadId.set(session.uploadId);
      this._filename.set(session.filename);
      this._chunkSize.set(session.chunkSize);
      this._totalChunks.set(session.totalChunks);
      this._done.set([]);
      this.missing = range(session.totalChunks);
      this.persist({ fingerprint: await fingerprintFile(file) });

      const chunks = planChunks(file.size, session.chunkSize);
      await this.transfer(file, chunks);
    } catch (error) {
      this.fail(error);
    }
  }

  async resume(): Promise<void> {
    const file = this.activeFile;
    const uploadId = this._uploadId();
    if (!file || !uploadId || this._phase() !== 'paused') {
      return;
    }

    this._error.set(null);
    this._failedIndex.set(null);
    this.pauseRequested = false;
    this._pausing.set(false);
    this._phase.set('uploading');

    try {
      const status = await this.api.status(uploadId);
      const uploaded = sortIndexes(status.uploadedChunks);
      this._done.set(uploaded);
      this.missing = missingIndexes(this._totalChunks(), uploaded);
      this.persist();

      const chunks = planChunks(file.size, this._chunkSize());
      await this.transfer(file, chunks);
    } catch (error) {
      this.fail(error);
    }
  }

  pause(): void {
    if (this._phase() === 'uploading' && !this.pauseRequested) {
      this.pauseRequested = true;
      this._pausing.set(true);
    }
  }

  discard(): void {
    this.storage.clear();
    this.reset();
  }

  private async pickForResume(file: File): Promise<void> {
    const expected = this.resumeSession?.fingerprint;
    const actual = await fingerprintFile(file);

    if (expected && actual !== expected) {
      this._error.set(
        `This file doesn't match ${this._filename() || 'the stored transfer'}. Pick the same file to resume.`,
      );
      this._phase.set('resume-ready');
      return;
    }

    this.activeFile = file;
    if (this.missing.length === 0) {
      this.missing = missingIndexes(this._totalChunks(), this._done());
    }

    this._error.set(null);
    this._failedIndex.set(null);
    this.pauseRequested = false;
    this._pausing.set(false);
    this._phase.set('uploading');
    this.persist();

    const chunks = planChunks(file.size, this._chunkSize());
    await this.transfer(file, chunks);
  }

  private async transfer(file: File, chunks: Chunk[]): Promise<void> {
    for (const index of this.missing) {
      if (this.pauseRequested) {
        break;
      }

      const chunk = chunks[index];
      if (!chunk) {
        continue;
      }

      this._activeIndex.set(index);
      const blob = file.slice(chunk.start, chunk.end);
      const hash = await hashBlob(blob);
      const startedAt = performance.now();
      const sent = await this.send(index, hash, blob);

      if (sent) {
        this.recordTiming(blob.size, performance.now() - startedAt);
      }

      if (!sent) {
        this._activeIndex.set(null);
        this.pauseRequested = false;
        this._pausing.set(false);
        this._phase.set('paused');
        this.persist();
        return;
      }

      this.addDone(index);
      this.persist();
    }

    this._activeIndex.set(null);

    if (this.pauseRequested) {
      this.pauseRequested = false;
      this._pausing.set(false);
      this._phase.set('paused');
      this.persist();
      return;
    }

    await this.finish(file);
  }

  private async send(index: number, hash: string, blob: Blob): Promise<boolean> {
    const uploadId = this._uploadId();
    if (!uploadId) {
      return false;
    }

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      try {
        await this.api.uploadChunk(uploadId, index, hash, blob);
        return true;
      } catch (error) {
        if (attempt === MAX_ATTEMPTS) {
          this._failedIndex.set(index);
          this.fail(error);
          return false;
        }
      }
    }

    return false;
  }

  private async finish(file: File): Promise<void> {
    const uploadId = this._uploadId();
    if (!uploadId) {
      return;
    }

    this._phase.set('hashing');
    this._hashProgress.set(0);

    try {
      const digest = await hashFile(file, (ratio) => this._hashProgress.set(ratio));
      await this.api.complete(uploadId, digest);
      this._phase.set('complete');
      this._hashProgress.set(1);
      this._pausing.set(false);
      this.persist();
      this.storage.clear();
    } catch (error) {
      this.fail(error);
    }
  }

  private addDone(index: number): void {
    const next = new Set(this._done());
    next.add(index);
    this._done.set(sortIndexes([...next]));
  }

  private recordTiming(bytes: number, ms: number): void {
    this._timings.set([...this._timings(), { bytes, ms }].slice(-60));
  }

  private persist(patch: { fingerprint?: string } = {}): void {
    const uploadId = this._uploadId();
    if (!uploadId) {
      return;
    }

    const previous = this.resumeSession;
    const fingerprint = patch.fingerprint ?? previous?.fingerprint;
    if (!fingerprint) {
      return;
    }

    this.resumeSession = {
      uploadId,
      fingerprint,
      filename: this._filename(),
      size: this._size(),
      chunkSize: this._chunkSize(),
      totalChunks: this._totalChunks(),
      done: [...this._done()],
    };
    this.storage.save(this.resumeSession);
  }

  private fail(error: unknown): void {
    this._error.set(errorMessage(error));
    this._pausing.set(false);
    this._phase.set('paused');
  }

  private reset(): void {
    this._phase.set('idle');
    this._uploadId.set(null);
    this._filename.set('');
    this._size.set(0);
    this._chunkSize.set(0);
    this._totalChunks.set(0);
    this._done.set([]);
    this._activeIndex.set(null);
    this._error.set(null);
    this._failedIndex.set(null);
    this._hashProgress.set(0);
    this._timings.set([]);
    this._pausing.set(false);
    this.activeFile = null;
    this.resumeSession = null;
    this.missing = [];
    this.pauseRequested = false;
  }
}

function range(total: number): number[] {
  return Array.from({ length: total }, (_, index) => index);
}

function sortIndexes(indexes: readonly number[]): number[] {
  return [...indexes].sort((a, b) => a - b);
}

function missingIndexes(total: number, uploaded: readonly number[]): number[] {
  const present = new Set(uploaded);
  return range(total).filter((index) => !present.has(index));
}

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  if (typeof error === 'string' && error) {
    return error;
  }
  return 'The transfer stopped unexpectedly.';
}
