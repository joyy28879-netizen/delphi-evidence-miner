FROM node:22-alpine

WORKDIR /app

COPY package.json ./
COPY server.mjs ./
COPY bin ./bin
COPY lib ./lib
COPY public ./public
COPY FEEDBACK_REPORT.md ./

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=3197
ENV DELPHI_MODE=dry-run

EXPOSE 3197

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3197) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server.mjs"]
