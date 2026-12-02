package com.anay.resumeable.utils;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;

public class HashUtil {
    private static final String SHA_256 = "SHA-256";
    private static final HexFormat HEX_FORMAT = HexFormat.of();

    private HashUtil(){}
    public static String sha256(byte[] chunkData){
        try {
            return hash(chunkData);
        }catch (Exception e){
            throw new RuntimeException("Error Calculating Hash",e);
        }
    }
    public static String sha256file(Path path){
        try {
            return hash(Files.readAllBytes(path));
        } catch (IOException e) {
            throw new RuntimeException("Error reading the file hash",e);
        } catch (Exception e) {
            throw new RuntimeException("Error calculating file hash",e);
        }
    }
    

    private static String hash(byte[] chunkData) throws Exception {
        MessageDigest digest = MessageDigest.getInstance(SHA_256);
        return HEX_FORMAT.formatHex(digest.digest(chunkData));
    }
}
