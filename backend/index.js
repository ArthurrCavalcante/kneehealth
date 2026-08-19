import './src/config/env.js'; // DEVE ser o primeiro import — carrega o .env antes de tudo
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import axios from 'axios';
import { requireAuth } from './src/middleware/auth.js';
import { validateRequest, generateWorkoutSchema, swapExerciseSchema, generateDietSchema, analyzeMealSchema } from './src/middleware/validate.js';
import { generateWorkoutFromAI, getSwapExerciseFromAI, generateDietFromAI, analyzeMealFromAI } from './src/services/ia.service.js';

const app = express();
const PORT = process.env.PORT || 3001;

// Segurança: Helmet e restrição de CORS
app.use(helmet());
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:5173',
  credentials: true
}));
app.use(express.json());

// Limite de requisições gerais (Rate Limiting)
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutos
  max: 100,
  message: { error: 'Muitas requisições deste IP, tente novamente mais tarde.' }
});
app.use(limiter);

// Rate limit específico para rotas de IA
const aiLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hora
  max: 20,
  message: { error: 'Limite de uso da IA atingido (20 requisições/hora).' }
});

// Health check
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Rota 1: Gerador de Treino com IA
app.post('/api/generate-workout', requireAuth, aiLimiter, validateRequest(generateWorkoutSchema), async (req, res, next) => {
  try {
    const { painLevel, equipment, duration } = req.body;
    const workout = await generateWorkoutFromAI(painLevel, equipment, duration);
    res.json(workout);
  } catch (error) {
    next(error);
  }
});

// Rota 2: Buscar Exercícios em API Externa (Wger)
app.get('/api/external-exercises', requireAuth, async (req, res, next) => {
  try {
    const { search } = req.query;
    if (!search || typeof search !== 'string' || search.length > 50) {
      return res.status(400).json({ error: 'Busca inválida ou muito longa' });
    }

    const url = `https://wger.de/api/v2/exerciseinfo/?language=2&limit=5&name=${encodeURIComponent(search)}`;
    const response = await axios.get(url, { timeout: 5000 });

    const exercises = (response.data.results || []).map(ex => ({
      name: ex.name || '',
      description: (ex.description || '').replace(/<[^>]*>?/gm, ''),
      muscle_group: ex.category?.name || 'Vários',
      equipment: (ex.equipment || []).map(eq => eq.name).join(', ') || 'Nenhum'
    }));

    res.json({ results: exercises });
  } catch (error) {
    console.error('Erro na API externa (Wger):', error.message);
    res.status(502).json({ error: 'Falha ao comunicar com catálogo externo' });
  }
});

// Rota 3: Trocar Exercício
app.post('/api/swap-exercise', requireAuth, aiLimiter, validateRequest(swapExerciseSchema), async (req, res, next) => {
  try {
    const { currentExercise, painLevel } = req.body;
    const swap = await getSwapExerciseFromAI(currentExercise, painLevel);
    res.json(swap);
  } catch (error) {
    next(error);
  }
});

// Rota 4: Gerador de Dieta
app.post('/api/generate-diet', requireAuth, aiLimiter, validateRequest(generateDietSchema), async (req, res, next) => {
  try {
    const { targetCalories } = req.body;
    const diet = await generateDietFromAI(targetCalories);
    res.json({ dietPlan: diet.dietPlan });
  } catch (error) {
    next(error);
  }
});

// Rota 5: Analisar Refeição por Texto (substitui Math.random())
app.post('/api/analyze-meal', requireAuth, aiLimiter, validateRequest(analyzeMealSchema), async (req, res, next) => {
  try {
    const { description } = req.body;
    const analysis = await analyzeMealFromAI(description);
    res.json(analysis);
  } catch (error) {
    next(error);
  }
});

// Middleware Global de Tratamento de Erros
app.use((err, req, res, _next) => {
  console.error('Unhandled Error:', err.message);

  if (err.message && err.message.startsWith('CLINICAL_RESTRICTION:')) {
    return res.status(403).json({
      error: 'Restrição Clínica',
      details: err.message.replace('CLINICAL_RESTRICTION: ', '')
    });
  }

  res.status(500).json({ error: 'Erro interno do servidor' });
});

if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, () => {
    console.log(`Backend rodando na porta ${PORT}`);
  });
}

export default app;
