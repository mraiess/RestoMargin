FROM node:24-bookworm-slim
WORKDIR /opt/restomargin
COPY package*.json ./
RUN npm ci --omit=dev --no-fund --no-audit --ignore-scripts && npm cache clean --force
COPY src/ ./src/
COPY scripts/ ./scripts/
COPY web/ ./web/
RUN mkdir /data && chown node:node /data
USER node
WORKDIR /data
ENV RM_BIND=0.0.0.0
EXPOSE 3200
HEALTHCHECK --interval=20s --timeout=5s --start-period=5s --retries=3 CMD ["node","-e","fetch('http://127.0.0.1:3200/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["node","/opt/restomargin/scripts/serve.ts"]
