FROM node:22-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .

EXPOSE 3333

CMD ["sh", "-c", "npx node-pg-migrate up -m migrations && node src/db/seed.js && node src/server.js"]

