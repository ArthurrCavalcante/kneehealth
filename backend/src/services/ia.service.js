import '../config/env.js';
import { GoogleGenerativeAI, SchemaType } from '@google/generative-ai';
import { z } from 'zod';

// ============================================================
// Regra clínica centralizada (mesma do frontend/clinicalPolicy.ts)
// ============================================================
const CLINICAL_PAIN_THRESHOLD = 6;

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '');

// ============================================================
// Schemas Gemini (define formato de saída da IA)
// ============================================================

const workoutGeminiSchema = {
  type: SchemaType.OBJECT,
  properties: {
    workout_name: { type: SchemaType.STRING },
    exercises: {
      type: SchemaType.ARRAY,
      items: {
        type: SchemaType.OBJECT,
        properties: {
          name: { type: SchemaType.STRING },
          sets: { type: SchemaType.INTEGER },
          reps_text: { type: SchemaType.STRING },
          rest_seconds: { type: SchemaType.INTEGER },
          notes: { type: SchemaType.STRING },
          patellar_impact: { type: SchemaType.STRING }
        },
        required: ['name', 'sets', 'reps_text', 'rest_seconds', 'notes', 'patellar_impact']
      }
    }
  },
  required: ['workout_name', 'exercises']
};

// Schema Zod para validação semântica APÓS resposta da IA
const workoutSemanticSchema = z.object({
  workout_name: z.string().min(1).max(200),
  exercises: z.array(z.object({
    name: z.string().min(1).max(200),
    sets: z.number().int().min(1).max(5),
    reps_text: z.string().min(1).max(50),
    rest_seconds: z.number().int().min(15).max(300),
    notes: z.string().max(500),
    patellar_impact: z.enum(['low', 'medium', 'high']).default('medium')
  })).min(1).max(8)
});

const swapGeminiSchema = {
  type: SchemaType.OBJECT,
  properties: {
    name: { type: SchemaType.STRING },
    notes: { type: SchemaType.STRING },
    patellar_impact: { type: SchemaType.STRING }
  },
  required: ['name', 'notes', 'patellar_impact']
};

const dietGeminiSchema = {
  type: SchemaType.OBJECT,
  properties: {
    dietPlan: {
      type: SchemaType.ARRAY,
      items: {
        type: SchemaType.OBJECT,
        properties: {
          name: { type: SchemaType.STRING },
          description: { type: SchemaType.STRING },
          calories: { type: SchemaType.INTEGER },
          protein_g: { type: SchemaType.NUMBER },
          carbs_g: { type: SchemaType.NUMBER },
          fat_g: { type: SchemaType.NUMBER }
        },
        required: ['name', 'description', 'calories', 'protein_g', 'carbs_g', 'fat_g']
      }
    }
  },
  required: ['dietPlan']
};

// Schema Zod para validação semântica da dieta
const dietSemanticSchema = z.object({
  dietPlan: z.array(z.object({
    name: z.string().min(1),
    description: z.string(),
    calories: z.number().int().min(0).max(2000),
    protein_g: z.number().min(0).max(200),
    carbs_g: z.number().min(0).max(400),
    fat_g: z.number().min(0).max(150)
  })).min(1).max(8)
});

const mealGeminiSchema = {
  type: SchemaType.OBJECT,
  properties: {
    name: { type: SchemaType.STRING },
    calories: { type: SchemaType.INTEGER },
    protein_g: { type: SchemaType.NUMBER },
    carbs_g: { type: SchemaType.NUMBER },
    fat_g: { type: SchemaType.NUMBER },
    confidence: { type: SchemaType.STRING }
  },
  required: ['name', 'calories', 'protein_g', 'carbs_g', 'fat_g', 'confidence']
};

const mealSemanticSchema = z.object({
  name: z.string().min(1).max(200),
  calories: z.number().int().min(0).max(3000),
  protein_g: z.number().min(0).max(200),
  carbs_g: z.number().min(0).max(400),
  fat_g: z.number().min(0).max(200),
  confidence: z.enum(['alta', 'média', 'baixa']).default('média')
});

// ============================================================
// Helpers
// ============================================================

function getModel(schema) {
  return genAI.getGenerativeModel({
    model: 'gemini-2.5-flash',
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: schema
    }
  });
}

function validateSemantic(zodSchema, data, context) {
  const result = zodSchema.safeParse(data);
  if (!result.success) {
    const issues = result.error.issues || result.error.errors || [];
    console.error(`[IA] Validação semântica falhou (${context}):`, issues);
    throw new Error(`IA retornou dados inválidos: ${issues.map(i => i.message).join(', ')}`);
  }
  return result.data;
}

// ============================================================
// Red flags clínicos para incluir no prompt
// ============================================================
const RED_FLAGS_PROMPT = `
IMPORTANTE — Red flags clínicos que IMPEDEM qualquer exercício (retorne um treino vazio com warning):
- Trauma recente no joelho (quedas, torções fortes)
- Incapacidade de apoiar o peso corporal no membro
- Inchaço súbito ou severo
- Travamento articular
- Instabilidade ao caminhar
- Febre associada à dor articular
- Pós-operatório recente (menos de 6 semanas)
- Dor noturna que acorda o paciente
- Histórico de diagnóstico sem orientação do fisioterapeuta atual
Se qualquer um desses for mencionado, não gere exercícios.`;

// ============================================================
// Exports
// ============================================================

export const generateWorkoutFromAI = async (painLevel, equipment, duration) => {
  if (painLevel > CLINICAL_PAIN_THRESHOLD) {
    throw new Error('CLINICAL_RESTRICTION: Dor severa identificada. Atividade física contraindicada sem avaliação médica.');
  }

  const model = getModel(workoutGeminiSchema);

  const painGuidance = painLevel > 4
    ? 'Use APENAS exercícios isométricos e de cadeia cinética fechada de baixo impacto. Nenhum exercício que gere dor acima de 3/10.'
    : painLevel > 2
    ? 'Prefira cadeia cinética fechada controlada e exercícios de mobilidade. Evite joelho varo/valgo excessivo.'
    : 'Permite progressão cuidadosa incluindo cadeia aberta leve.';

  const prompt = `Você é fisioterapeuta especialista em síndrome da dor femoropatelar.
Dor atual (0-10): ${painLevel}
Equipamentos disponíveis: ${equipment}
Duração alvo: ${duration} minutos

${painGuidance}
${RED_FLAGS_PROMPT}

Gere um treino seguro com no máximo 6 exercícios, séries entre 1-5, descanso entre 30-180 segundos.
Para patellar_impact use apenas: low, medium, high.`;

  const result = await model.generateContent(prompt);
  const raw = JSON.parse(result.response.text());
  return validateSemantic(workoutSemanticSchema, raw, 'generateWorkout');
};

export const getSwapExerciseFromAI = async (currentExercise, painLevel) => {
  if (painLevel > CLINICAL_PAIN_THRESHOLD) {
    throw new Error('CLINICAL_RESTRICTION: Dor severa identificada.');
  }

  const model = getModel(swapGeminiSchema);

  const prompt = `Você é fisioterapeuta especialista em joelho. Sugira um exercício substituto para "${currentExercise}".
Nível de dor: ${painLevel}/10.
O substituto deve ter menor impacto na patela e ser mais seguro.
Para patellar_impact use apenas: low, medium, high.`;

  const result = await model.generateContent(prompt);
  return JSON.parse(result.response.text());
};

export const generateDietFromAI = async (targetCalories) => {
  const model = getModel(dietGeminiSchema);

  const prompt = `Você é nutricionista esportivo. Crie um cardápio diário equilibrado com meta de ${targetCalories} kcal.
Foco: recuperação articular (rico em colágeno, ômega-3, vitamina C, zinco).
Gere entre 4-6 refeições. A soma das calorias deve se aproximar de ${targetCalories}.
Cada refeição: calories entre 100-900, protein_g/carbs_g/fat_g positivos.`;

  const result = await model.generateContent(prompt);
  const raw = JSON.parse(result.response.text());
  const validated = validateSemantic(dietSemanticSchema, raw, 'generateDiet');

  // Adicionar id único para cada refeição do plano (para chaves React)
  return {
    dietPlan: validated.dietPlan.map((meal, i) => ({
      id: `meal-${Date.now()}-${i}`,
      ...meal
    }))
  };
};

export const analyzeMealFromAI = async (description) => {
  const model = getModel(mealGeminiSchema);

  const prompt = `Você é nutricionista. Analise a seguinte descrição de refeição e estime os valores nutricionais.
Refeição: "${description}"

Retorne uma estimativa baseada em porções típicas brasileiras.
Campo "confidence": "alta" se a descrição for precisa, "média" se estimativa, "baixa" se muito vaga.
calories: total de kcal (inteiro, mínimo 0, máximo 3000)
protein_g, carbs_g, fat_g: gramas (números positivos)
name: nome curto da refeição (máximo 100 caracteres)`;

  const result = await model.generateContent(prompt);
  const raw = JSON.parse(result.response.text());
  return validateSemantic(mealSemanticSchema, raw, 'analyzeMeal');
};
