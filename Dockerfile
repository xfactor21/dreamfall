# DREAMFALL private-room multiplayer server (apps/server) — WS-only image.
# The game website stays on Vercel (dreamfall.planet-x.co); this image is
# just the always-on room server Vercel cannot host. Runtime imports are
# node: builtins + ./room only (@dreamfall/protocol is type-only, erased),
# so no pnpm workspace install and no 40 MB game build in the image.
# Static file serving will 404 (no dist) — /health and the WebSocket
# upgrade are the whole job. Host injects PORT; server honours it.
FROM node:22-alpine
WORKDIR /app
# tsx is the server's only runtime need (runs the .ts sources directly).
RUN npm install --no-save --no-package-lock tsx@4.23.16 \
 && npm cache clean --force
COPY apps/server/src ./src
ENV NODE_ENV=production
# Documentation only; platforms route to $PORT.
EXPOSE 8932
CMD ["./node_modules/.bin/tsx", "src/index.ts"]
