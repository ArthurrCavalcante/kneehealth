import { supabase } from './supabase';

export interface ExerciseLog {
  exercise_id: string;
  weight_used: number;
  sets_completed: number;
}

export interface WorkoutExercise {
  id: string;
  workout_id: string;
  exercise_id: string;
  order_index: number;
  sets: number;
  reps_text: string;
  rest_seconds: number;
  exercises: {
    name: string;
    description: string | null;
    patellar_impact: string;
  };
}

export interface Workout {
  id: string;
  user_id: string;
  name: string;
  status: string;
  created_at: string;
  workout_exercises: WorkoutExercise[];
}

/** Busca o treino ativo mais recente do usuário */
export const getTodaysWorkout = async (userId: string): Promise<Workout | null> => {
  const { data, error } = await supabase
    .from('workouts')
    .select(`
      *,
      workout_exercises (
        id,
        workout_id,
        exercise_id,
        order_index,
        sets,
        reps_text,
        rest_seconds,
        exercises ( name, description, patellar_impact )
      )
    `)
    .eq('user_id', userId)
    .eq('status', 'active')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error || !data) {
    console.error('Erro ao buscar treino:', error);
    return null;
  }

  const sorted = {
    ...data,
    workout_exercises: [...(data.workout_exercises || [])].sort(
      (a, b) => a.order_index - b.order_index
    ),
  };

  return sorted as unknown as Workout;
};

/**
 * Salva um treino gerado pela IA usando a RPC transacional.
 * A RPC `create_workout_with_exercises` garante atomicidade e
 * tem permissão SECURITY DEFINER para inserir exercícios no catálogo.
 */
export const saveGeneratedWorkout = async (
  _userId: string,
  workoutName: string,
  exercises: { name: string; sets: number; reps_text: string; rest_seconds: number; notes: string; patellar_impact?: string }[]
): Promise<string | null> => {
  const { data, error } = await supabase.rpc('create_workout_with_exercises', {
    p_name: workoutName,
    p_exercises: exercises.map((ex, i) => ({
      name: ex.name,
      description: ex.notes || null,
      muscle_group: null,
      equipment: null,
      patellar_impact: ex.patellar_impact || 'medium',
      sets: ex.sets,
      reps_text: ex.reps_text,
      rest_seconds: ex.rest_seconds,
      order_index: i
    }))
  });

  if (error) {
    console.error('Erro ao salvar treino via RPC:', error);
    return null;
  }

  return data as string;
};

/** Salva o log de conclusão de treino com as cargas usadas */
export const saveWorkoutLog = async (
  userId: string,
  workoutId: string,
  painFelt: number,
  exerciseLogs: ExerciseLog[]
): Promise<boolean> => {
  // 1. Criar o log principal
  const { data: log, error: logErr } = await supabase
    .from('workout_logs')
    .insert({ user_id: userId, workout_id: workoutId, pain_felt: painFelt })
    .select('id')
    .single();

  if (logErr || !log) {
    console.error('Erro ao criar log:', logErr);
    return false;
  }

  // 2. Inserir os logs de cada exercício
  const logItems = exerciseLogs.map((el) => ({
    log_id: log.id,
    exercise_id: el.exercise_id,
    weight_used: el.weight_used,
    sets_completed: el.sets_completed,
  }));

  const { error: itemsErr } = await supabase
    .from('workout_log_exercises')
    .insert(logItems);

  if (itemsErr) {
    console.error('Erro ao salvar séries:', itemsErr);
    return false;
  }

  return true;
};

/**
 * Troca um exercício no treino atual usando a RPC transacional.
 * Persiste no banco — não é apenas visual.
 */
export const swapWorkoutExercise = async (
  workoutId: string,
  oldExerciseId: string,
  newExercise: { name: string; patellar_impact?: string }
): Promise<boolean> => {
  const { error } = await supabase.rpc('swap_workout_exercise', {
    p_workout_id: workoutId,
    p_old_exercise_id: oldExerciseId,
    p_new_exercise: {
      name: newExercise.name,
      patellar_impact: newExercise.patellar_impact || 'medium',
      description: null,
      muscle_group: null,
      equipment: null
    }
  });

  if (error) {
    console.error('Erro ao trocar exercício via RPC:', error);
    return false;
  }

  return true;
};

/** Busca o histórico de carga de um exercício específico para o usuário */
export const getWeightHistory = async (
  userId: string,
  exerciseId: string,
  limit = 6
): Promise<number[]> => {
  const { data, error } = await supabase
    .from('workout_log_exercises')
    .select(`weight_used, workout_logs!inner(user_id, completed_at)`)
    .eq('exercise_id', exerciseId)
    .eq('workout_logs.user_id', userId)
    .order('workout_logs.completed_at', { ascending: false })
    .limit(limit);

  if (error || !data) return [];
  return data.map((d) => d.weight_used).reverse();
};

/** Remove um exercício do treino atual */
export const removeExerciseFromWorkout = async (workoutExerciseId: string): Promise<boolean> => {
  const { error } = await supabase
    .from('workout_exercises')
    .delete()
    .eq('id', workoutExerciseId);

  if (error) {
    console.error('Erro ao remover exercício:', error);
    return false;
  }
  return true;
};

/** Atualiza séries e repetições de um exercício no treino atual */
export const updateWorkoutExercise = async (
  workoutExerciseId: string,
  sets: number,
  reps_text: string
): Promise<boolean> => {
  const { error } = await supabase
    .from('workout_exercises')
    .update({ sets, reps_text })
    .eq('id', workoutExerciseId);

  if (error) {
    console.error('Erro ao atualizar exercício:', error);
    return false;
  }
  return true;
};

/**
 * Adiciona um novo exercício ao treino usando a RPC.
 * Não insere diretamente na tabela exercises (sem permissão de INSERT por RLS).
 */
export const addExerciseToWorkout = async (
  workoutId: string,
  exerciseName: string,
  sets: number,
  reps_text: string,
  order_index: number
): Promise<boolean> => {
  // Primeiro verificar se o exercício já existe
  const { data: existingEx } = await supabase
    .from('exercises')
    .select('id')
    .ilike('name', exerciseName)
    .maybeSingle();

  if (existingEx) {
    // Exercício já existe: inserir diretamente na junction
    const { error } = await supabase.from('workout_exercises').insert({
      workout_id: workoutId,
      exercise_id: existingEx.id,
      sets,
      reps_text,
      order_index
    });
    return !error;
  }

  // Exercício novo: usar RPC para criar e vincular
  const { error } = await supabase.rpc('create_workout_with_exercises', {
    p_name: `__temp_add_${workoutId}`,
    p_exercises: [{ name: exerciseName, sets, reps_text, rest_seconds: 60, order_index, patellar_impact: 'medium' }]
  });

  // A RPC cria um workout novo; precisamos mover o exercise_id para o workout correto
  // Estratégia simplificada: buscar o exercise_id recém-criado e inserir no workout correto
  if (!error) {
    const { data: newEx } = await supabase
      .from('exercises')
      .select('id')
      .ilike('name', exerciseName)
      .maybeSingle();

    if (newEx) {
      // Remover o treino temporário criado pela RPC
      await supabase.from('workouts').delete().ilike('name', `__temp_add_${workoutId}`);

      const { error: insertErr } = await supabase.from('workout_exercises').insert({
        workout_id: workoutId,
        exercise_id: newEx.id,
        sets,
        reps_text,
        order_index
      });
      return !insertErr;
    }
  }

  return false;
};
