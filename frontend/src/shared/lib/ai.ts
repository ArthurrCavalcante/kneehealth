import { supabase } from './supabase';

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001';

export interface GeneratedExercise {
  name: string;
  sets: number;
  reps_text: string;
  rest_seconds: number;
  notes: string;
  patellar_impact?: 'low' | 'medium' | 'high';
}

export interface GeneratedWorkout {
  workout_name: string;
  exercises: GeneratedExercise[];
}

export interface MealPlan {
  /** id gerado pelo servidor (crypto.randomUUID via ia.service.js) — opcional pois planos antigos podem não ter */
  id?: string;
  name: string;
  description: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

export interface MealAnalysis {
  name: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  confidence: 'alta' | 'média' | 'baixa';
}

const getAuthHeaders = async () => {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return {
    'Content-Type': 'application/json',
    ...(token ? { 'Authorization': `Bearer ${token}` } : {})
  };
};

/** Gera um treino completo com a IA com base no perfil do usuário */
export const generateWorkout = async (
  painLevel: number,
  equipment: string,
  duration: string
): Promise<GeneratedWorkout | null> => {
  try {
    const headers = await getAuthHeaders();
    const res = await fetch(`${BACKEND_URL}/api/generate-workout`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ painLevel, equipment, duration }),
    });

    if (!res.ok) throw new Error('Erro na resposta do servidor');
    return await res.json();
  } catch (err) {
    console.error('Erro ao gerar treino:', err);
    return null;
  }
};

/** Pede à IA um exercício substituto seguro para o joelho */
export const swapExercise = async (
  currentExercise: string,
  painLevel: number
): Promise<{ name: string; notes: string; patellar_impact?: string } | null> => {
  try {
    const headers = await getAuthHeaders();
    const res = await fetch(`${BACKEND_URL}/api/swap-exercise`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ currentExercise, painLevel }),
    });

    if (!res.ok) throw new Error('Erro na resposta do servidor');
    return await res.json();
  } catch (err) {
    console.error('Erro ao trocar exercício:', err);
    return null;
  }
};

/** Pede à IA um cardápio fixo com base nas calorias alvo */
export const generateDiet = async (targetCalories: number): Promise<MealPlan[] | null> => {
  try {
    const headers = await getAuthHeaders();
    const res = await fetch(`${BACKEND_URL}/api/generate-diet`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ targetCalories }),
    });

    if (!res.ok) throw new Error('Erro na resposta do servidor');
    const data = await res.json();
    return data.dietPlan || null;
  } catch (err) {
    console.error('Erro ao gerar dieta:', err);
    return null;
  }
};

/**
 * Analisa uma descrição de refeição em linguagem natural e retorna macros estimados via IA.
 * Substitui o Math.random() anterior com estimativas reais baseadas em Gemini.
 */
export const analyzeMeal = async (description: string): Promise<MealAnalysis | null> => {
  try {
    const headers = await getAuthHeaders();
    const res = await fetch(`${BACKEND_URL}/api/analyze-meal`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ description }),
    });

    if (!res.ok) throw new Error('Erro na resposta do servidor');
    return await res.json();
  } catch (err) {
    console.error('Erro ao analisar refeição:', err);
    return null;
  }
};
