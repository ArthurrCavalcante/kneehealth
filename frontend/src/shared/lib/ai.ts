const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001';

export interface GeneratedExercise {
  name: string;
  sets: number;
  reps_text: string;
  rest_seconds: number;
  notes: string;
}

export interface GeneratedWorkout {
  workout_name: string;
  exercises: GeneratedExercise[];
}

/** Gera um treino completo com a IA com base no perfil do usuário */
export const generateWorkout = async (
  painLevel: number,
  equipment: string,
  duration: string
): Promise<GeneratedWorkout | null> => {
  try {
    const res = await fetch(`${BACKEND_URL}/api/generate-workout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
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
): Promise<{ name: string; notes: string } | null> => {
  try {
    const res = await fetch(`${BACKEND_URL}/api/swap-exercise`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentExercise, painLevel }),
    });

    if (!res.ok) throw new Error('Erro na resposta do servidor');
    return await res.json();
  } catch (err) {
    console.error('Erro ao trocar exercício:', err);
    return null;
  }
};

export interface MealPlan {
  id: string;
  name: string;
  description: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

/** Pede à IA um cardápio fixo com base nas calorias alvo */
export const generateDiet = async (targetCalories: number): Promise<MealPlan[] | null> => {
  try {
    const res = await fetch(`${BACKEND_URL}/api/generate-diet`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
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
