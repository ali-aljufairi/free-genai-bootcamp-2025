FROM golang:1.24-alpine AS build

WORKDIR /app

COPY go.mod go.sum ./
RUN go mod download

COPY cmd/api ./cmd/api
COPY internal ./internal

RUN CGO_ENABLED=0 GOOS=linux go build -mod=readonly -trimpath -o main ./cmd/api

FROM alpine:3.20.1 AS prod
WORKDIR /app
COPY --from=build /app/main /app/main
COPY --from=build /app/internal/handlers/furigana/NOTICE.txt /app/licenses/ipa-NOTICE.txt
EXPOSE 8080
CMD ["./main"]
