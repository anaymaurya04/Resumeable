package com.anay.resumeable.controllers;

import com.anay.resumeable.models.UploadSession;
import com.anay.resumeable.services.UploadService;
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
}
