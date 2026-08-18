import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { GoogleGenerativeAI } from '@google/generative-ai';
import axios from 'axios';
import { requireAuth } from './src/middleware/auth.js';
import { validateRequest, generateWorkoutSchema, swapExerciseSchema, generateDietSchema } from './src/middleware/validate.js';

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 3001;

// Configuração do Gemini
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '');

// Rota 1: Gerador de Treino com IA (Gemini)
app.post('/api/generate-workout', requireAuth, validateRequest(generateWorkoutSchema), async (req, res) => {
  try {
    const { painLevel, equipment, duration, focus } = req.body;
    
    if (!process.env.GEMINI_API_KEY) {
      throw new Error("GEMINI_API_KEY não configurada.");
    }

    const prompt = `Atue como um fisioterapeuta e educador físico.
Crie um treino estruturado para um paciente com dor no joelho nível ${painLevel}/10.
Equipamento disponível: ${equipment}.
Duração aproximada: ${duration}.
Foco opcional: ${focus || 'Geral'}.

Regra de Segurança:
- Se a dor for > 6, apenas exercícios isométricos leves e de mobilidade.
- Se a dor for entre 3 e 6, evite impacto patelofemoral e flexões profundas (ex: agachamento profundo, afundo saltando).
- Se a dor for < 3, treino de fortalecimento com amplitude controlada.

Retorne EXATAMENTE UM JSON com a seguinte estrutura:
{
  "workout_name": "Nome do Treino",
  "exercises": [
    {
      "name": "Nome do Exercício",
      "sets": 3,
      "reps_text": "10 a 12 ou 30s",
      "rest_seconds": 60,
      "notes": "Dica de execução segura"
    }
  ]
}`;

    const model = genAI.getGenerativeModel({ 
      model: "gemini-1.5-flash", 
      generationConfig: { responseMimeType: "application/json" } 
    });
    
    const result = await model.generateContent(prompt);
    const responseText = result.response.text();
    const workoutData = JSON.parse(responseText);

    res.json(workoutData);

  } catch (error) {
    console.error('Erro na rota generate-workout:', error);
    // Fallback de segurança caso a IA falhe
    res.status(500).json({ 
      workout_name: "Treino de Recuperação Básico (Fallback)",
      exercises: [
        {
          name: "Agachamento Isométrico na Parede (Wall Sit)",
          sets: 3,
          reps_text: "30-45 segundos",
          rest_seconds: 60,
          notes: "Mantenha as costas 100% apoiadas. Evite descer abaixo de 90 graus."
        }
      ]
    });
  }
});

// Rota 2: Consumo de API Externa (Ex: Wger API para buscar catálogo de exercícios)
app.get('/api/external-exercises', async (req, res) => {
  try {
    const { search } = req.query;
    
    const response = await axios.get(`https://wger.de/api/v2/exerciseinfo/?term=${search || ''}&language=2&limit=5`);
    
    const exercises = response.data.results.map((ex) => ({
      id: ex.id.toString(),
      name: ex.name,
      description: ex.description ? ex.description.replace(/(<([^>]+)>)/gi, "") : "Sem descrição", 
      muscle_group: ex.category.name,
      equipment: 'Variável',
      patellar_impact: 'medium' 
    }));

    res.json({ results: exercises });
  } catch (error) {
    console.error('Erro ao buscar API externa:', error);
    res.status(500).json({ error: 'Erro ao buscar dados na API externa.' });
  }
});

// Rota 3: Trocar um exercício específico (Gemini)
app.post('/api/swap-exercise', requireAuth, validateRequest(swapExerciseSchema), async (req, res) => {
  try {
    const { currentExercise, painLevel } = req.body;
    
    if (!process.env.GEMINI_API_KEY) {
      throw new Error("GEMINI_API_KEY não configurada.");
    }

    const prompt = `O paciente está com dor nível ${painLevel}/10 no joelho e não consegue executar o exercício "${currentExercise}".
Atue como um fisioterapeuta. Sugira UM único exercício alternativo que trabalhe o mesmo grupo muscular, mas que tenha menor impacto ou compressão patelofemoral.

Retorne EXATAMENTE UM JSON:
{
  "name": "Nome do Novo Exercício",
  "notes": "Explicação do porquê é mais seguro"
}`;

    const model = genAI.getGenerativeModel({ 
      model: "gemini-1.5-flash", 
      generationConfig: { responseMimeType: "application/json" } 
    });
    
    const result = await model.generateContent(prompt);
    res.json(JSON.parse(result.response.text()));

  } catch (error) {
    console.error('Erro na rota swap-exercise:', error);
    res.status(500).json({ 
      name: "Alongamento Isométrico Leve (Fallback)", 
      notes: "Devido a uma falha no sistema, recomendamos um alongamento estático sem carga para evitar agravamento." 
    });
  }
});

// Rota 4: Gerador de Dieta com IA
app.post('/api/generate-diet', requireAuth, validateRequest(generateDietSchema), async (req, res) => {
  try {
    const { targetCalories } = req.body;
    
    if (!process.env.GEMINI_API_KEY) {
      throw new Error("GEMINI_API_KEY não configurada.");
    }

    const prompt = `Crie um plano alimentar saudável de 1 dia totalizando aproximadamente ${targetCalories} kcal.
Divida em 4 refeições: Café da Manhã, Almoço, Lanche da Tarde e Jantar.

Retorne EXATAMENTE UM ARRAY DE OBJETOS JSON com a seguinte estrutura:
[
  {
    "id": "meal-1",
    "name": "Café da Manhã",
    "description": "Exemplo prático do que comer e quantidades",
    "calories": 400,
    "protein_g": 30,
    "carbs_g": 40,
    "fat_g": 15
  }
]
Certifique-se de que a soma das calorias seja próxima de ${targetCalories}.`;

    const model = genAI.getGenerativeModel({ 
      model: "gemini-1.5-flash", 
      generationConfig: { responseMimeType: "application/json" } 
    });
    
    const result = await model.generateContent(prompt);
    const dietPlan = JSON.parse(result.response.text());
    res.json({ dietPlan });

  } catch (error) {
    console.error('Erro na rota generate-diet:', error);
    res.status(500).json({ error: 'Erro interno na geração de dieta.' });
  }
});

if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, () => {
    console.log(`Backend rodando na porta ${PORT}`);
  });
}

export default app;
