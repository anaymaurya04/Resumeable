package com.anay.resumeable.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

//allows frontend application running on localhost 4200 and 8082 to make HTTP requests to the backend
@Configuration
public class WebConfig implements WebMvcConfigurer {
    @Override
    public void addCorsMappings(CorsRegistry registry){
        registry.addMapping("/upload/**")
                .allowedOrigins("http://localhost:4200","http://localhost:8082")
                .allowedMethods("GET","POST","DELETE","OPTIONS")
                .allowedHeaders("*");

    }
}
