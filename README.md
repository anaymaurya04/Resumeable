# Resumeable

Resumable file uploads, end to end: an Angular console on top of a Spring Boot + Redis upload service.

Files are hashed in the browser, sliced into 5 MB parts, uploaded one at a time, and tracked by the server. If the transfer stops — pause, refresh, crash — the console restores the session and continues from the first missing part.

## Stack

- **Frontend** (`frontend/`) — Angular 21, standalone components, signals, plain CSS. Hash routing of chunks with `js-sha256`.
- **Backend** (`backend/`) — Spring Boot 4, Redis for upload sessions and chunk indexes, local disk for chunk data.
- **Storage** — assembled files and in-flight chunks live in `backend/uploads/`.

## Run it

Prerequisites: Java 17+, Node 20+, and Redis on `localhost:6379`.

```bash
# Redis (Docker)
docker run -d --name resumeable-redis -p 6379:6379 redis:7-alpine

# Backend — http://localhost:8081
cd backend
./mvnw spring-boot:run

# Frontend — http://localhost:4200
cd frontend
npm install
npm start
```

The dev server proxies `/upload` to `http://localhost:8081` (`frontend/proxy.conf.json`).

Port 8081 is the project default because 8080 is frequently taken on dev machines; override with `SERVER_PORT=8080` if you prefer, and update the proxy target to match.

## API contract

| Endpoint | Request | Response |
| --- | --- | --- |
| `POST /upload/init` | JSON `{ fileName, fileSize }` | `{ uploadId, filename, totalChunks, chunkSize, status }` |
| `POST /upload/chunk` | raw bytes, headers `uploadId`, `chunkIndex`, `chunkHash` | `200` |
| `GET /upload/status/{uploadId}` | — | `{ uploadedChunks, missingChunk }` |
| `POST /upload/complete` | query `uploadId`, `fileHash` | `text/plain` |

The server verifies the SHA-256 of every part and of the assembled file before deleting the working chunks.

## Test and build

```bash
cd frontend
npm test -- --watch=false
npm run build

cd ../backend
./mvnw test
```

Current scope: one transfer at a time, no auth, no upload history.
