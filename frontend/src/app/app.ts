import { Component, ElementRef, ViewChild, computed, inject, signal } from '@angular/core';
import { formatBytes, formatDuration, formatRate, shortHash } from './core/bytes';
import { matrixColumns } from './core/chunking';
import { etaSeconds, rateFromTimings } from './core/rate-meter';
import { TransferStore } from './core/transfer-store';

@Component({
  selector: 'app-root',
  imports: [],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  @ViewChild('picker') private picker?: ElementRef<HTMLInputElement>;

  readonly store = inject(TransferStore);
  readonly dragging = signal(false);

  readonly canDrop = computed(() => {
    const phase = this.store.phase();
    return phase === 'idle' || phase === 'resume-ready';
  });

  readonly percentLabel = computed(() => String(this.store.percent()).padStart(2, '0'));

  readonly parts = computed(() =>
    Array.from({ length: this.store.totalChunks() }, (_, index) => index),
  );

  readonly columns = computed(() => matrixColumns(this.store.totalChunks()));

  readonly fileMeta = computed(() => {
    const size = this.store.size();
    if (size <= 0) {
      return '';
    }
    return `${formatBytes(size)} · ${this.store.totalChunks()} parts`;
  });

  readonly rate = computed(() => rateFromTimings(this.store.timings()));
  readonly rateLabel = computed(() => (this.rate() > 0 ? formatRate(this.rate()) : '—'));

  readonly sizeLabel = computed(() => formatBytes(this.store.size()));

  readonly eta = computed(() => etaSeconds(this.store.remainingBytes(), this.rate()));
  readonly etaLabel = computed(() => {
    const seconds = this.eta();
    if (seconds === null) {
      return 'waiting for a part';
    }
    if (seconds === 0) {
      return 'finishing';
    }
    return `${formatDuration(seconds)} left`;
  });

  readonly bars = computed(() => {
    const timings = this.store.timings().slice(-26);
    const speeds = timings.map((timing) => timing.bytes / Math.max(1, timing.ms));
    const fastest = Math.max(...speeds, 1);
    return speeds.map((speed) => Math.max(6, Math.round((speed / fastest) * 100)));
  });

  readonly sessionLabel = computed(() => {
    const id = this.store.uploadId();
    return id ? `session ${shortHash(id)}` : 'no session';
  });

  readonly chunkLabel = computed(() => {
    const size = this.store.chunkSize();
    return size > 0 ? `${formatBytes(size)} parts` : '5.0 MB parts';
  });

  readonly phaseKicker = computed(() => {
    switch (this.store.phase()) {
      case 'restoring':
        return 'Restoring session';
      case 'resume-ready':
        return 'Partially stored';
      case 'uploading':
        return 'In transit';
      case 'paused':
        return 'Paused';
      case 'hashing':
        return 'Verifying';
      case 'complete':
        return 'Complete';
      default:
        return 'No transfer';
    }
  });

  readonly eventLabel = computed(() => {
    const store = this.store;
    if (store.error()) {
      return store.error() as string;
    }

    switch (store.phase()) {
      case 'restoring':
        return 'Checking the server for stored parts.';
      case 'resume-ready':
        return 'A session is waiting. Select the same file to continue.';
      case 'uploading': {
        const index = store.activeIndex();
        return index === null
          ? 'Preparing the next part.'
          : `Part ${index + 1} of ${store.totalChunks()} in flight.`;
      }
      case 'paused':
        return 'Paused. Stored parts are kept.';
      case 'hashing':
        return `All parts stored. Verifying the file digest — ${Math.round(store.hashProgress() * 100)}%.`;
      case 'complete':
        return 'Complete. The server verified the whole file.';
      default:
        return 'Nothing in transit.';
    }
  });

  constructor() {
    void this.store.restore();
  }

  openPicker(): void {
    const phase = this.store.phase();
    if (phase === 'idle' || phase === 'resume-ready') {
      this.picker?.nativeElement.click();
    }
  }

  onPick(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';

    if (file) {
      void this.store.pick(file);
    }
  }

  onDragOver(event: DragEvent): void {
    if (!this.canDrop()) {
      return;
    }
    event.preventDefault();
    this.dragging.set(true);
  }

  onDragLeave(event: DragEvent): void {
    const zone = event.currentTarget as HTMLElement | null;
    const next = event.relatedTarget as Node | null;
    if (zone && next && zone.contains(next)) {
      return;
    }
    this.dragging.set(false);
  }

  onDrop(event: DragEvent): void {
    if (!this.canDrop()) {
      return;
    }
    event.preventDefault();
    this.dragging.set(false);

    const file = event.dataTransfer?.files[0];
    if (file) {
      void this.store.pick(file);
    }
  }

  resume(): void {
    void this.store.resume();
  }

  newTransfer(): void {
    this.store.discard();
  }

  partTitle(index: number): string {
    const store = this.store;
    const label = `Part ${index + 1}`;

    if (store.done().includes(index)) {
      return `${label} — stored`;
    }
    if (store.failedIndex() === index && store.phase() === 'paused') {
      return `${label} — rejected`;
    }
    if (store.activeIndex() === index) {
      return `${label} — uploading`;
    }
    return `${label} — queued`;
  }
}
