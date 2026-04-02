FROM node:22-alpine

# Install Chromium and its dependencies for Puppeteer
RUN apk add --no-cache chromium nss freetype harfbuzz ca-certificates ttf-freefont

# Tell Puppeteer to skip bundled Chromium download and use the installed package
ENV PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true
ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium-browser

WORKDIR /app
COPY --chown=node:node ./server/ /app/
USER node
RUN npm ci
ENTRYPOINT ["node", "index.js"]

