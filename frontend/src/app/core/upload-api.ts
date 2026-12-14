import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';

export interface UploadSession {
  uploadId: string;
  filename: string;
  totalChunks: number;
  chunkSize: number;
  status: string;
}

export interface UploadStatus {
  uploadedChunks: number[];
  missingChunk: number[];
}

@Injectable({ providedIn: 'root' })
export class UploadApi {
  constructor(private readonly http: HttpClient) {}

  init(fileName: string, fileSize: number): Promise<UploadSession> {
    return firstValueFrom(this.http.post<UploadSession>('/upload/init', { fileName, fileSize }));
  }

  uploadChunk(uploadId: string, index: number, hash: string, data: Blob): Promise<void> {
    return firstValueFrom(
      this.http.post<void>('/upload/chunk', data, {
        headers: new HttpHeaders({
          uploadId,
          chunkIndex: String(index),
          chunkHash: hash,
          'Content-Type': 'application/octet-stream',
        }),
      }),
    );
  }

  status(uploadId: string): Promise<UploadStatus> {
    return firstValueFrom(this.http.get<UploadStatus>(`/upload/status/${uploadId}`));
  }

  complete(uploadId: string, fileHash: string): Promise<string> {
    return firstValueFrom(
      this.http.post('/upload/complete', null, {
        params: { uploadId, fileHash },
        responseType: 'text',
      }),
    );
  }
}
