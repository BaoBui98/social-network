# ==========================================
# STAGE 1: Build ứng dụng NestJS
# ==========================================
FROM node:18-alpine AS builder

WORKDIR /usr/src/app

# Copy các file quản lý package
COPY package*.json ./

# Cài đặt toàn bộ dependencies (bao gồm devDependencies để build NestJS)
RUN npm ci

# Copy toàn bộ mã nguồn
COPY . .

# Build ứng dụng NestJS ra thư mục dist/
RUN npm run build

# ==========================================
# STAGE 2: Production Run
# ==========================================
FROM node:18-alpine AS production

WORKDIR /usr/src/app

COPY package*.json ./

# Chỉ cài đặt dependencies cần thiết cho production (loại bỏ devDependencies)
RUN npm ci --only=production

# Copy thư mục dist từ Stage 1
COPY --from=builder /usr/src/app/dist ./dist

# Mở port 3000 (mặc định của NestJS)
EXPOSE 3000

# Chạy ứng dụng
CMD ["node", "dist/main"]