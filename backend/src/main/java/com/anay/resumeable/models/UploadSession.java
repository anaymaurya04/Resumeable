package com.anay.resumeable.models;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@AllArgsConstructor
@NoArgsConstructor
public class UploadSession {
    private String uploadId;
    private String filename;
    private int totalChunks;
    private long chunkSize;
    private String status;
}
