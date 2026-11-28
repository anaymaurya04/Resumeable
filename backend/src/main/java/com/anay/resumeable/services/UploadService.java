package com.anay.resumeable.services;

import com.anay.resumeable.controllers.InitRequest;
import com.anay.resumeable.models.UploadSession;
import lombok.RequiredArgsConstructor;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.stereotype.Service;

import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class UploadService {
    private static final long CHUNK_SIZE = 5*1024*1024;
    private final RedisTemplate<String,Object> redisTemplate;
    private final Map<String, UploadSession> sessions = new HashMap<>();
    public UploadSession initUpload(InitRequest request) {
        String uploadId = UUID.randomUUID().toString();
        int totalChunks = (int)Math.ceil((double) request.getFileSize() / CHUNK_SIZE);
        UploadSession session = new UploadSession(
                uploadId,
                request.getFileName(),
                totalChunks,
                CHUNK_SIZE,
                "INIT"
        );
        sessions.put(uploadId,session);
        return session;
    }
}
