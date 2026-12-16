# KneeHealth 🦵

KneeHealth é uma aplicação *fullstack* focada em auxiliar indivíduos com dor patelofemoral. Diferente de aplicativos genéricos de fitness, o KneeHealth leva em consideração os níveis diários de dor e ajusta treinos dinamicamente utilizando IA (Google Gemini).

## 🚀 Tecnologias Utilizadas
- **Frontend:** React + TypeScript (Vite), Lucide-React para iconografia.
- **Backend:** Node.js + Express
- **Banco de Dados:** Supabase (PostgreSQL + RLS)
- **Inteligência Artificial:** Google Gemini SDK (`@google/generative-ai`)

## 🏗 Arquitetura
A aplicação adota um padrão de clientes desacoplados:
- O **Frontend** se comunica diretamente com o Supabase para operações CRUD rápidas (histórico de dor, treinos salvos, perfil) visando menor latência.
- O **Backend** atua como uma camada segura (BFF - Backend For Frontend) que esconde a chave de API do Gemini e orquestra os prompts (Prompt Engineering Estruturado) de reabilitação.

## 🛠 Como rodar localmente

### 1. Clonar e instalar
```bash
git clone https://github.com/ArthurrCavalcante/kneehealth.git
cd KneeHealth

# Instalar dependências do frontend
cd frontend
npm install

# Instalar dependências do backend
cd ../backend
npm install
```

### 2. Variáveis de Ambiente
Crie um arquivo `.env` na pasta `backend` com:
```env
GEMINI_API_KEY=sua_chave_gemini_aqui
PORT=3001
```

Crie um arquivo `.env.local` na pasta `frontend` com:
```env
VITE_SUPABASE_URL=sua_url_supabase
VITE_SUPABASE_ANON_KEY=sua_anon_key
VITE_BACKEND_URL=http://localhost:3001
```

### 🚀 Como Executar

### Opção 1: Via Docker (Recomendado)
Certifique-se de ter o Docker e Docker Compose instalados.
Na raiz do projeto, execute:
```bash
docker-compose up --build
```
- Frontend: `http://localhost:5173`
- Backend: `http://localhost:3001`

### Opção 2: Execução Manual

#### Pré-requisitos
- Node.js v20+
- Chave da API do Google Gemini
- Conta no Supabase (com projeto configurado)

#### Backend
```bash
cd backend
npm install
npm start
```

#### Frontend
```bash
cd frontend
npm install
npm run dev
```

### 4. Testes
No terminal do backend:
```bash
npm run test
```
