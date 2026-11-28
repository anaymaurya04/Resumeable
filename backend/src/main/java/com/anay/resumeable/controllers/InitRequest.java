package com.anay.resumeable.controllers;

import lombok.Data;

@Data
public class InitRequest {
    private String fileName;
    private long fileSize;
}
