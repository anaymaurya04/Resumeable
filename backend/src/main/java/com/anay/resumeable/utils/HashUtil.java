package com.anay.resumeable.utils;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;

public class HashUtil {
    private static final String SHA_256 = "SHA-256";
    private static final HexFormat HEX_FORMAT = HexFormat.of();
    private static final int BUFFER_SIZE = 64 * 1024;

    private HashUtil(){}

    public static String sha256(byte[] chunkData){
        try {
            MessageDigest digest = MessageDigest.getInstance(SHA_256);
            return HEX_FORMAT.formatHex(digest.digest(chunkData));
        }catch (NoSuchAlgorithmException e){
            throw new RuntimeException("Error Calculating Hash",e);
        }
    }

    public static String sha256file(Path path){
        try (InputStream input = Files.newInputStream(path)) {
            MessageDigest digest = MessageDigest.getInstance(SHA_256);
            byte[] buffer = new byte[BUFFER_SIZE];
            int read;
            while ((read = input.read(buffer)) != -1) {
                digest.update(buffer, 0, read);
            }
            return HEX_FORMAT.formatHex(digest.digest());
        } catch (IOException e) {
            throw new RuntimeException("Error reading the file hash",e);
        } catch (NoSuchAlgorithmException e) {
            throw new RuntimeException("Error calculating file hash",e);
        }
    }
}
