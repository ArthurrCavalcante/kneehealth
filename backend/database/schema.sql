-- Tabela de Exercícios (Catálogo Global)
CREATE TABLE IF NOT EXISTS public.exercises (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  name text NOT NULL,
  description text,
  muscle_group text,
  equipment text,
  patellar_impact text DEFAULT 'medium',
  created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Tabela de Treinos do Usuário
CREATE TABLE IF NOT EXISTS public.workouts (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  name text NOT NULL,
  status text DEFAULT 'active',
  created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Relação de Exercícios dentro de um Treino
CREATE TABLE IF NOT EXISTS public.workout_exercises (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  workout_id uuid REFERENCES public.workouts(id) ON DELETE CASCADE,
  exercise_id uuid REFERENCES public.exercises(id) ON DELETE CASCADE,
  sets integer DEFAULT 3,
  reps_text text DEFAULT '10-12',
  rest_seconds integer DEFAULT 60,
  order_index integer DEFAULT 0
);

-- Histórico de Execução Diária
CREATE TABLE IF NOT EXISTS public.workout_logs (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  workout_id uuid REFERENCES public.workouts(id) ON DELETE CASCADE,
  completed_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL,
  pain_felt integer DEFAULT 0
);

-- Relação de Cargas (Séries executadas no Log)
CREATE TABLE IF NOT EXISTS public.workout_log_exercises (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  log_id uuid REFERENCES public.workout_logs(id) ON DELETE CASCADE,
  exercise_id uuid REFERENCES public.exercises(id) ON DELETE CASCADE,
  weight_used numeric DEFAULT 0,
  sets_completed integer DEFAULT 0
);

-- Tabela de Histórico de Dor Diário
CREATE TABLE IF NOT EXISTS public.pain_logs (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  pain_level integer NOT NULL,
  locations text[] DEFAULT '{}',
  weight numeric,
  logged_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Adicionar dieta na tabela profiles (assumindo que o Supabase Auth cria a profiles)
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS diet_plan jsonb DEFAULT '[]'::jsonb;

-- Segurança RLS (Row Level Security)
ALTER TABLE public.workouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workout_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pain_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Usuários podem ver apenas seus treinos" ON public.workouts FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Usuários podem criar seus treinos" ON public.workouts FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Usuários podem ver apenas seus logs" ON public.workout_logs FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Usuários podem criar seus logs" ON public.workout_logs FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Usuários veem apenas seus registros de dor" ON public.pain_logs FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Usuários podem inserir registros de dor" ON public.pain_logs FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Recarregar cache da API do Supabase
NOTIFY pgrst, 'reload schema';
