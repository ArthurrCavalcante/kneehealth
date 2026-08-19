# Stage 1: Build do React/Vite
FROM node:20-alpine AS builder

WORKDIR /app

# VITE_* vars precisam estar disponíveis em BUILD TIME (não runtime)
# pois são embedded nos arquivos JS durante npm run build
ARG VITE_SUPABASE_URL
ARG VITE_SUPABASE_ANON_KEY
ARG VITE_BACKEND_URL

ENV VITE_SUPABASE_URL=$VITE_SUPABASE_URL
ENV VITE_SUPABASE_ANON_KEY=$VITE_SUPABASE_ANON_KEY
ENV VITE_BACKEND_URL=$VITE_BACKEND_URL

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

# Stage 2: Servidor Nginx (apenas os assets estáticos compilados)
FROM nginx:alpine

# Configuração customizada com fallback para React Router
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Assets do build Vite
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
