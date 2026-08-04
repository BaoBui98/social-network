# ==========================================
# STAGE 1: Build ứng dụng NestJS
# ==========================================
FROM node:22-alpine AS builder

WORKDIR /usr/src/app

# Copy các file quản lý package
COPY package*.json ./

# Cài đặt toàn bộ dependencies
RUN npm ci

# Copy toàn bộ mã nguồn
COPY . .

# Build ứng dụng NestJS
RUN npm run build

# ==========================================
# STAGE 2: Production Run
# ==========================================
FROM node:22-alpine AS production

WORKDIR /usr/src/app

COPY package*.json ./

# Chỉ cài production dependencies
RUN npm ci --omit=dev

# Copy file build
COPY --from=builder /usr/src/app/dist ./dist

EXPOSE 3000

CMD ["node", "dist/main"]