import { supabase } from './supabase';

export interface ExerciseLog {
  exercise_id: string;
  weight_used: number;
  sets_completed: number;
}

export interface WorkoutExercise {
  id: string;
  exercise_id: string;
  exercises: {
    id: string;
    name: string;
    description: string | null;
    muscle_group: string | null;
    patellar_impact: string;
  };
  sets: number;
  reps_text: string;
  rest_seconds: number;
  order_index: number;
}

export interface Workout {
  id: string;
  name: string;
  status: string;
  created_at: string;
  workout_exercises: WorkoutExercise[];
}

/** Busca o treino mais recente do usuário (hoje ou o último gerado) */
export const getTodaysWorkout = async (userId: string): Promise<Workout | null> => {
  const { data, error } = await supabase
    .from('workouts')
    .select(`
      id, name, status, created_at,
      workout_exercises (
        id, sets, reps_text, rest_seconds, order_index, exercise_id,
        exercises ( id, name, description, muscle_group, patellar_impact )
      )
    `)
    .eq('user_id', userId)
    .eq('status', 'active')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error('Erro ao buscar treino:', error);
    return null;
  }

  if (!data) return null;

  // Ordenar exercícios por order_index
  const sorted = {
    ...data,
    workout_exercises: [...(data.workout_exercises || [])].sort(
      (a, b) => a.order_index - b.order_index
    ),
  };

  return sorted as unknown as Workout;
};

/** Salva um treino gerado pela IA no banco de dados */
export const saveGeneratedWorkout = async (
  userId: string,
  workoutName: string,
  exercises: { name: string; sets: number; reps_text: string; rest_seconds: number; notes: string }[]
): Promise<string | null> => {
  // 1. Criar o workout
  const { data: workout, error: workoutErr } = await supabase
    .from('workouts')
    .insert({ user_id: userId, name: workoutName, status: 'active' })
    .select('id')
    .single();

  if (workoutErr || !workout) {
    console.error('Erro ao criar workout:', workoutErr);
    return null;
  }

  // 2. Para cada exercício, garantir que existe no catálogo (upsert pelo nome)
  for (let i = 0; i < exercises.length; i++) {
    const ex = exercises[i];

    // Tenta encontrar exercício com este nome
    let { data: existingEx } = await supabase
      .from('exercises')
      .select('id')
      .ilike('name', ex.name)
      .maybeSingle();

    // Se não existe, cria
    if (!existingEx) {
      const { data: newEx, error: exError } = await supabase
        .from('exercises')
        .insert({ name: ex.name, patellar_impact: 'medium' })
        .select('id')
        .single();
        
      if (exError) console.error('Erro ao inserir exercise:', exError);
      existingEx = newEx;
    }

    if (!existingEx) {
      console.error('Exercício ignorado pois existingEx é nulo:', ex.name);
      continue;
    }

    // 3. Criar o workout_exercise
    const { error: weError } = await supabase.from('workout_exercises').insert({
      workout_id: workout.id,
      exercise_id: existingEx.id,
      sets: ex.sets,
      reps_text: ex.reps_text,
      rest_seconds: ex.rest_seconds,
      order_index: i,
    });
    
    if (weError) console.error('Erro ao inserir workout_exercise:', weError);
  }

  return workout.id;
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

/** Adiciona um novo exercício ao treino (busca ou cria no catálogo) */
export const addExerciseToWorkout = async (
  workoutId: string,
  exerciseName: string,
  sets: number,
  reps_text: string,
  order_index: number
): Promise<boolean> => {
  // 1. Acha ou cria o exercício base
  let { data: existingEx } = await supabase
    .from('exercises')
    .select('id')
    .ilike('name', exerciseName)
    .maybeSingle();

  if (!existingEx) {
    const { data: newEx, error: exError } = await supabase
      .from('exercises')
      .insert({ name: exerciseName, patellar_impact: 'medium' })
      .select('id')
      .single();
    if (exError) return false;
    existingEx = newEx;
  }

  if (!existingEx) return false;

  // 2. Vincula ao treino
  const { error } = await supabase.from('workout_exercises').insert({
    workout_id: workoutId,
    exercise_id: existingEx.id,
    sets,
    reps_text,
    order_index
  });

  return !error;
};
