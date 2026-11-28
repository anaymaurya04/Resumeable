package com.anay.resumeable.controllers;

import com.anay.resumeable.models.UploadSession;
import com.anay.resumeable.services.UploadService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/upload")
@RequiredArgsConstructor
public class UploadController {
    private final UploadService uploadService;

    @PostMapping("/init")
    public UploadSession init(@RequestBody InitRequest request){
        return uploadService.initUpload(request);
    }
}
