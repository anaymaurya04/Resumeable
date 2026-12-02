package com.anay.resumeable.services;

import com.anay.resumeable.models.InitRequest;
import com.anay.resumeable.models.UploadSession;
import com.anay.resumeable.models.UploadStatus;
import com.anay.resumeable.utils.HashUtil;
import lombok.RequiredArgsConstructor;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.stereotype.Service;
import org.springframework.web.bind.annotation.PathVariable;

import java.io.IOException;
import java.io.OutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardOpenOption;
import java.util.*;
import java.util.stream.Collectors;

import static java.lang.String.valueOf;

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

    public void saveChunk(String uploadId, int chunkIndex, String chunkHash, byte[] chunkData) {
        //storing in redis
        String redisKey = "upload:" + uploadId;
        if (Boolean.TRUE.equals(redisTemplate.opsForSet().isMember(redisKey, chunkIndex))){
            return;
        }
        String calculatedHash = HashUtil.sha256(chunkData);
        if(!calculatedHash.equals(chunkHash)){
            throw new RuntimeException("Chunk hash mismatch - possibly corrupt data");
        }
        Path path = Paths.get("upload",uploadId,valueOf(chunkIndex));
        try {
            Files.createDirectories(path.getParent());
            Files.write(path,chunkData);
        } catch (IOException e) {
            throw new RuntimeException(e);
        }
        redisTemplate.opsForSet().add(redisKey, chunkIndex);

        String chunkHashKey= "chunk: "+uploadId+":" +chunkIndex;
        redisTemplate.opsForValue().set(chunkHashKey, chunkHash);
    }
    public UploadStatus getStatus(String uploadId) {
        UploadSession session = sessions.get(uploadId);
        Set<Object> uploaded = redisTemplate.opsForSet().members("upload" + uploadId);
        Set<Integer> uploadedSet = uploaded == null
                ? new HashSet<>()
                : uploaded.stream().map(o->Integer.parseInt(o.toString()))
                  .collect(Collectors.toSet());

        List<Integer> missing = new ArrayList<>();
        for (int i=0; i<session.getTotalChunks();i++){
            if(!uploadedSet.contains(i)){
                missing.add(i);
            }
        }
        return new UploadStatus(uploadedSet,missing);
    }

    public void completeUpload(String uploadId, String fileHash) {
        UploadSession session = sessions.get(uploadId);
        if(session == null){
            throw new RuntimeException("Invalid Upload ID");
        }
        String redisKey = "upload: " + uploadId;
        Set<Object> uploaded = redisTemplate.opsForSet().members(redisKey);
        if(uploaded == null || uploaded.size()!= session.getTotalChunks()){
            throw new RuntimeException("Upload Incomplete");
        }
        Path finalPathFile = Paths.get("uploads", uploadId, session.getFilename());
        try {
            Files.createDirectories(finalPathFile.getParent());
            try(OutputStream outputStream = Files.newOutputStream(
                    finalPathFile,
                    StandardOpenOption.CREATE,
                    StandardOpenOption.TRUNCATE_EXISTING,
                    StandardOpenOption.WRITE))
            {
                for (int i=0; i< session.getTotalChunks();i++){
                    Path chunkPath = Paths.get("uploads", uploadId,String.valueOf(i));
                    if (!Files.exists(chunkPath)){
                        throw new RuntimeException("Missing Chunk: "+ i);
                    }
                    Files.copy(chunkPath, outputStream);
                }
            }
        } catch (IOException e){
            throw new RuntimeException("Fail to assemble file", e);
        }

        String calculatedFileHash = HashUtil.sha256file(finalPathFile);
        if(!calculatedFileHash.equals(fileHash)){
            try{
                Files.deleteIfExists(finalPathFile);
            }catch (IOException ignored){

            }
            throw new RuntimeException("Final file corrupted");
        }
        session.setStatus("COMPLETED");
        cleanup(uploadId,session);
    }

    private void cleanup(String uploadId, UploadSession session) {
        for (int i=0; i<session.getTotalChunks();i++){
            Path currentPath = Paths.get("uploads",uploadId,String.valueOf(i));
            try{
                Files.deleteIfExists(currentPath);
            } catch (IOException e) {
                throw new RuntimeException("Fail to delete chunk" + i, e);
            }
        }
        redisTemplate.delete("upload" + uploadId);
        for (int i = 0; i < session.getTotalChunks(); i++) {
            redisTemplate.delete("chunk: "+uploadId+":"+i);
        }
        try {
            Files.deleteIfExists(Paths.get("uploads",  uploadId));
        }catch (IOException ignored){}
    }
}
