FROM node:22-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY index.html ./
COPY src src
COPY shared shared
COPY server server
RUN npm run build && chown -R node:node /app
USER node
ENV PORT=7860
EXPOSE 7860
CMD ["node","server/index.js"]
