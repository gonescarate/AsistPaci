# Servidor de MPC Hospital (API). La app (móvil y web) se construye aparte con EAS / expo export.
# Construir: docker build -t mpc-servidor .      Arrancar: docker compose up -d   (ver docs/DESPLIEGUE.md)

# 1) Construcción: dependencias completas y servidor en un solo archivo.
FROM node:24-slim AS construccion
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY tsconfig.json memorial-datos.json ./
COPY server ./server
COPY src/logica ./src/logica
RUN npm run construir-servidor

# 2) Imagen final: solo Node y el servidor construido (sin node_modules, sin código fuente de la app).
FROM node:24-slim
ENV NODE_ENV=production \
    ENTORNO=produccion \
    PUERTO=8787 \
    RUTA_BD=/datos/mpc.db \
    CARPETA_SUBIDAS=/datos/subidas
WORKDIR /app
COPY --from=construccion /app/dist-servidor ./
# Usuario sin privilegios; los datos (base de datos e informes subidos) van en un volumen.
RUN mkdir -p /datos && chown -R node:node /datos
USER node
VOLUME ["/datos"]
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD node -e "fetch('http://localhost:8787/api/config').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "--enable-source-maps", "index.js"]
