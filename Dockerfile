# Multi-stage Dockerfile para aplicação Full-Stack (Vite + Express)
# Estágio de compilação
FROM node:20-alpine AS builder

WORKDIR /app

# Copia arquivos de dependência
COPY package*.json ./

# Instala todas as dependências (forçando devDependencies mesmo se NODE_ENV=production estiver definido no EasyPanel)
RUN npm ci --include=dev || npm install --include=dev

# Copia todo o código-fonte da aplicação
COPY . .

# Executa o build da aplicação frontend e backend
RUN npm run build

# Estágio de produção
FROM node:20-alpine AS runner

WORKDIR /app

# Define a variável de ambiente para produção
ENV NODE_ENV=production

# Copia o package.json e package-lock.json do builder
COPY package*.json ./

# Instala apenas as dependências de produção necessárias pelo servidor express integrado
RUN npm ci --omit=dev || npm install --omit=dev

# Copia o bundle gerado do build
COPY --from=builder /app/dist ./dist

# Expõe a porta 3000 exigida pela infraestrutura original
EXPOSE 3000

# Variáveis de ambiente padrão se aplicável
ENV PORT=3000

# Comando para iniciar o servidor express compilado
CMD ["npm", "run", "start"]
