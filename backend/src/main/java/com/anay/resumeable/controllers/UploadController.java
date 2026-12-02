package com.anay.resumeable.controllers;

import com.anay.resumeable.models.InitRequest;
import com.anay.resumeable.models.UploadSession;
import com.anay.resumeable.models.UploadStatus;
import com.anay.resumeable.services.UploadService;
import jdk.jfr.StackTrace;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/upload")
@RequiredArgsConstructor
public class UploadController {
    private final UploadService uploadService;

    @PostMapping("/init")
    public UploadSession init(@RequestBody InitRequest request){
        return uploadService.initUpload(request);
    }

    @PostMapping("/chunk")
    public ResponseEntity<?> uploadChunk(
            @RequestHeader String uploadId,
            @RequestHeader String chunkHash,
            @RequestHeader int chunkIndex,
            @RequestBody byte[] chunkData
    ){
        uploadService.saveChunk(uploadId, chunkIndex, chunkHash,chunkData);
        return ResponseEntity.ok().build();
    }


    @GetMapping("/status/{uploadId}")
    public UploadStatus status(@PathVariable String uploadId){
        return uploadService.getStatus(uploadId);
    }
    @PostMapping("/complete")
    public ResponseEntity<String> complete(
            @RequestParam String uploadId,
            @RequestParam String fileHash
    ){
        uploadService.completeUpload(uploadId, fileHash);
        return ResponseEntity.ok("Upload Completed");
    }

}
