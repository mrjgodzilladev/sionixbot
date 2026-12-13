# Receita Docker de exemplo do SionixBot (GOV-013) — opcional, não obrigatória.
# Build separado de runtime: TypeScript/devDeps ficam no estágio de build;
# a imagem final roda como usuário não-root com volume persistente em /data.
FROM node:26-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY . .
RUN npm run build

FROM node:26-bookworm-slim AS runtime
WORKDIR /app
COPY package.json package-lock.json ./
RUN node -e "const fs=require('fs');const p=JSON.parse(fs.readFileSync('package.json','utf8'));delete p.scripts.prestart;delete p.devDependencies;fs.writeFileSync('package.json',JSON.stringify(p,null,2))" \
    && npm ci --omit=dev --ignore-scripts --no-audit --no-fund \
    && npm cache clean --force \
    && mkdir -p /data && chown node:node /data
COPY --from=build /app/dist ./dist
COPY --from=build /app/web ./web
COPY --from=build /app/config.example.json /app/.env.example /app/LICENSE ./
COPY --from=build /app/MIGRATION_GUIDE.md ./MIGRATION_GUIDE.md
COPY --from=build /app/docs/migracao.md ./docs/migracao.md
COPY --from=build /app/docs/hospedagem.md ./docs/hospedagem.md
ENV DATA_DIR=/data NODE_ENV=production
VOLUME ["/data"]
USER node
CMD ["node", "dist/index.js"]
