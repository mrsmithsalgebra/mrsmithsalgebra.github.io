FROM node:22-bookworm-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates git \
  && rm -rf /var/lib/apt/lists/* \
  && corepack enable \
  && corepack prepare pnpm@10.18.3 --activate

WORKDIR /opt
RUN git clone --depth 1 https://github.com/MercuryWorkshop/Scramjet-App.git scramjet-app
WORKDIR /opt/scramjet-app
RUN pnpm install --frozen-lockfile
COPY cloudflare/scramjet/index.js /opt/scramjet-app/src/index.js

ENV NODE_ENV=production
ENV PORT=8080
EXPOSE 8080
CMD ["pnpm", "start"]
