FROM oven/bun:1.5.0-alpine AS build
WORKDIR /app
COPY package.json bun.lock ./
RUN bun ci
COPY . .
RUN bun run build:aot

FROM alpine:3.24.4
RUN apk add --no-cache ca-certificates chromium font-freefont libstdc++ \
    && addgroup -S pptruser && adduser -S -G pptruser pptruser
ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium-browser
WORKDIR /usr/src/app
RUN chown pptruser:pptruser .
COPY --from=build /app/bin/page-change-notifier ./
USER pptruser
ENTRYPOINT ["./page-change-notifier"]
