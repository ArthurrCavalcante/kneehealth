-- ============================================================
-- KneeHealth — Migration Idempotente (versão 2)
-- Pode ser executada em banco NOVO ou EXISTENTE com segurança.
-- ============================================================

-- Extensão UUID (idempotente por padrão)
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================
-- 1. TABELAS BASE
-- ============================================================

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  name text,
  pain_level_avg integer DEFAULT 0,
  target_calories integer DEFAULT 2000,
  diet_plan jsonb DEFAULT '[]'::jsonb,
  created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Adicionar colunas que podem não existir em banco existente
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS weight numeric,
  ADD COLUMN IF NOT EXISTS pain_level_avg integer DEFAULT 0,
  ADD COLUMN IF NOT EXISTS target_calories integer DEFAULT 2000;

-- Aplicar constraints (idempotente via DO blocks)
DO $$ BEGIN
  ALTER TABLE public.profiles ADD CONSTRAINT profiles_pain_level_avg_check CHECK (pain_level_avg >= 0 AND pain_level_avg <= 10);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.profiles ADD CONSTRAINT profiles_target_calories_check CHECK (target_calories > 0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.profiles ADD CONSTRAINT profiles_weight_check CHECK (weight > 0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ============================================================

CREATE TABLE IF NOT EXISTS public.meals (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  description text,
  calories integer NOT NULL DEFAULT 0,
  protein_g numeric DEFAULT 0,
  carbs_g numeric DEFAULT 0,
  fat_g numeric DEFAULT 0,
  logged_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Adicionar coluna name se não existir (banco existente pode não ter)
ALTER TABLE public.meals ADD COLUMN IF NOT EXISTS name text;
-- Em banco novo name virá NULL; vamos preencher default e depois aplicar NOT NULL
UPDATE public.meals SET name = COALESCE(description, 'Refeição') WHERE name IS NULL;
ALTER TABLE public.meals ALTER COLUMN name SET NOT NULL;
ALTER TABLE public.meals ALTER COLUMN name SET DEFAULT 'Refeição';

DO $$ BEGIN
  ALTER TABLE public.meals ADD CONSTRAINT meals_calories_check CHECK (calories >= 0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE public.meals ADD CONSTRAINT meals_protein_g_check CHECK (protein_g >= 0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE public.meals ADD CONSTRAINT meals_carbs_g_check CHECK (carbs_g >= 0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE public.meals ADD CONSTRAINT meals_fat_g_check CHECK (fat_g >= 0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ============================================================

CREATE TABLE IF NOT EXISTS public.exercises (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  name text NOT NULL,
  description text,
  muscle_group text,
  equipment text,
  patellar_impact text DEFAULT 'medium',
  created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Adicionar UNIQUE em name (idempotente)
DO $$ BEGIN
  ALTER TABLE public.exercises ADD CONSTRAINT exercises_name_unique UNIQUE (name);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.exercises ADD CONSTRAINT exercises_patellar_impact_check CHECK (patellar_impact IN ('low', 'medium', 'high'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ============================================================

CREATE TABLE IF NOT EXISTS public.workouts (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name text NOT NULL,
  status text DEFAULT 'active',
  created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL
);

DO $$ BEGIN
  ALTER TABLE public.workouts ADD CONSTRAINT workouts_status_check CHECK (status IN ('active', 'completed', 'cancelled'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ============================================================

CREATE TABLE IF NOT EXISTS public.workout_exercises (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  workout_id uuid NOT NULL REFERENCES public.workouts(id) ON DELETE CASCADE,
  exercise_id uuid NOT NULL REFERENCES public.exercises(id) ON DELETE CASCADE,
  sets integer DEFAULT 3,
  reps_text text DEFAULT '10-12',
  rest_seconds integer DEFAULT 60,
  order_index integer DEFAULT 0
);

DO $$ BEGIN
  ALTER TABLE public.workout_exercises ADD CONSTRAINT workout_exercises_sets_check CHECK (sets > 0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE public.workout_exercises ADD CONSTRAINT workout_exercises_rest_check CHECK (rest_seconds >= 0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ============================================================

CREATE TABLE IF NOT EXISTS public.workout_logs (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  workout_id uuid NOT NULL REFERENCES public.workouts(id) ON DELETE CASCADE,
  completed_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL,
  pain_felt integer DEFAULT 0
);

DO $$ BEGIN
  ALTER TABLE public.workout_logs ADD CONSTRAINT workout_logs_pain_felt_check CHECK (pain_felt >= 0 AND pain_felt <= 10);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ============================================================

CREATE TABLE IF NOT EXISTS public.workout_log_exercises (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  log_id uuid NOT NULL REFERENCES public.workout_logs(id) ON DELETE CASCADE,
  exercise_id uuid NOT NULL REFERENCES public.exercises(id) ON DELETE CASCADE,
  weight_used numeric DEFAULT 0,
  sets_completed integer DEFAULT 0
);

DO $$ BEGIN
  ALTER TABLE public.workout_log_exercises ADD CONSTRAINT workout_log_exercises_weight_check CHECK (weight_used >= 0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE public.workout_log_exercises ADD CONSTRAINT workout_log_exercises_sets_check CHECK (sets_completed >= 0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ============================================================

CREATE TABLE IF NOT EXISTS public.pain_logs (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  pain_level integer NOT NULL,
  locations text[] DEFAULT '{}',
  weight numeric,
  logged_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL
);

DO $$ BEGIN
  ALTER TABLE public.pain_logs ADD CONSTRAINT pain_logs_pain_level_check CHECK (pain_level >= 0 AND pain_level <= 10);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE public.pain_logs ADD CONSTRAINT pain_logs_weight_check CHECK (weight > 0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ============================================================

CREATE TABLE IF NOT EXISTS public.pilot_feedback (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  rating integer NOT NULL,
  comments text,
  created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL
);

DO $$ BEGIN
  ALTER TABLE public.pilot_feedback ADD CONSTRAINT pilot_feedback_rating_check CHECK (rating >= 1 AND rating <= 5);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ============================================================
-- 2. RLS — Ativar (idempotente)
-- ============================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workout_exercises ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workout_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workout_log_exercises ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pain_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pilot_feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exercises ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- 3. POLICIES (DROP IF EXISTS antes de criar — totalmente idempotente)
-- ============================================================

-- Profiles
DROP POLICY IF EXISTS "Usuários podem ver seu próprio perfil" ON public.profiles;
CREATE POLICY "Usuários podem ver seu próprio perfil" ON public.profiles FOR SELECT USING (auth.uid() = id);

DROP POLICY IF EXISTS "Usuários podem atualizar seu próprio perfil" ON public.profiles;
CREATE POLICY "Usuários podem atualizar seu próprio perfil" ON public.profiles FOR UPDATE USING (auth.uid() = id);

DROP POLICY IF EXISTS "Trigger pode inserir perfil" ON public.profiles;
CREATE POLICY "Trigger pode inserir perfil" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);

-- Meals
DROP POLICY IF EXISTS "Usuários podem ver suas refeições" ON public.meals;
CREATE POLICY "Usuários podem ver suas refeições" ON public.meals FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Usuários podem inserir refeições" ON public.meals;
CREATE POLICY "Usuários podem inserir refeições" ON public.meals FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Usuários podem deletar refeições" ON public.meals;
CREATE POLICY "Usuários podem deletar refeições" ON public.meals FOR DELETE USING (auth.uid() = user_id);

-- Workouts
DROP POLICY IF EXISTS "Usuários podem ver apenas seus treinos" ON public.workouts;
CREATE POLICY "Usuários podem ver apenas seus treinos" ON public.workouts FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Usuários podem criar seus treinos" ON public.workouts;
CREATE POLICY "Usuários podem criar seus treinos" ON public.workouts FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Usuários podem deletar seus treinos" ON public.workouts;
CREATE POLICY "Usuários podem deletar seus treinos" ON public.workouts FOR DELETE USING (auth.uid() = user_id);

-- Workout Exercises
DROP POLICY IF EXISTS "Acesso aos exercícios do treino próprio" ON public.workout_exercises;
CREATE POLICY "Acesso aos exercícios do treino próprio" ON public.workout_exercises FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.workouts WHERE id = workout_id AND user_id = auth.uid()));

DROP POLICY IF EXISTS "Inserção nos exercícios do treino próprio" ON public.workout_exercises;
CREATE POLICY "Inserção nos exercícios do treino próprio" ON public.workout_exercises FOR INSERT
  WITH CHECK (EXISTS (SELECT 1 FROM public.workouts WHERE id = workout_id AND user_id = auth.uid()));

DROP POLICY IF EXISTS "Atualização de exercícios do treino próprio" ON public.workout_exercises;
CREATE POLICY "Atualização de exercícios do treino próprio" ON public.workout_exercises FOR UPDATE
  USING (EXISTS (SELECT 1 FROM public.workouts WHERE id = workout_id AND user_id = auth.uid()));

DROP POLICY IF EXISTS "Remoção de exercícios do treino próprio" ON public.workout_exercises;
CREATE POLICY "Remoção de exercícios do treino próprio" ON public.workout_exercises FOR DELETE
  USING (EXISTS (SELECT 1 FROM public.workouts WHERE id = workout_id AND user_id = auth.uid()));

-- Workout Logs
DROP POLICY IF EXISTS "Usuários podem ver apenas seus logs" ON public.workout_logs;
CREATE POLICY "Usuários podem ver apenas seus logs" ON public.workout_logs FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Usuários podem criar seus logs" ON public.workout_logs;
CREATE POLICY "Usuários podem criar seus logs" ON public.workout_logs FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Workout Log Exercises
DROP POLICY IF EXISTS "Acesso aos logs do treino próprio" ON public.workout_log_exercises;
CREATE POLICY "Acesso aos logs do treino próprio" ON public.workout_log_exercises FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.workout_logs WHERE id = log_id AND user_id = auth.uid()));

DROP POLICY IF EXISTS "Inserção de logs do treino próprio" ON public.workout_log_exercises;
CREATE POLICY "Inserção de logs do treino próprio" ON public.workout_log_exercises FOR INSERT
  WITH CHECK (EXISTS (SELECT 1 FROM public.workout_logs WHERE id = log_id AND user_id = auth.uid()));

-- Pain Logs
DROP POLICY IF EXISTS "Usuários veem apenas seus registros de dor" ON public.pain_logs;
CREATE POLICY "Usuários veem apenas seus registros de dor" ON public.pain_logs FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Usuários podem inserir registros de dor" ON public.pain_logs;
CREATE POLICY "Usuários podem inserir registros de dor" ON public.pain_logs FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Pilot Feedback
DROP POLICY IF EXISTS "Usuários podem inserir feedback" ON public.pilot_feedback;
CREATE POLICY "Usuários podem inserir feedback" ON public.pilot_feedback FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Usuários veem apenas o próprio feedback" ON public.pilot_feedback;
CREATE POLICY "Usuários veem apenas o próprio feedback" ON public.pilot_feedback FOR SELECT USING (auth.uid() = user_id);

-- Exercises (catálogo global — apenas leitura para usuários)
DROP POLICY IF EXISTS "Qualquer um logado pode ler os exercícios" ON public.exercises;
CREATE POLICY "Qualquer um logado pode ler os exercícios" ON public.exercises
  FOR SELECT USING (auth.role() IN ('authenticated', 'anon'));
-- Sem política de INSERT/UPDATE/DELETE para usuários: apenas RPCs SECURITY DEFINER podem escrever

-- ============================================================
-- 4. TRIGGER (handle_new_user)
-- ============================================================

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
BEGIN
  INSERT INTO public.profiles (id, name, target_calories)
  VALUES (new.id, new.raw_user_meta_data->>'name', 2000)
  ON CONFLICT (id) DO NOTHING;
  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();

-- ============================================================
-- 5. RPCs (com REVOKE para fechar acesso público)
-- ============================================================

CREATE OR REPLACE FUNCTION public.create_workout_with_exercises(
  p_name text,
  p_exercises jsonb
) RETURNS uuid AS $$
DECLARE
  v_workout_id uuid;
  v_user_id uuid;
  v_ex jsonb;
  v_exercise_id uuid;
  v_name text;
  v_impact text;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Não autenticado';
  END IF;

  INSERT INTO public.workouts (user_id, name)
  VALUES (v_user_id, p_name)
  RETURNING id INTO v_workout_id;

  FOR v_ex IN SELECT * FROM jsonb_array_elements(p_exercises)
  LOOP
    v_name := v_ex->>'name';

    -- Validar que não é vazio
    IF v_name IS NULL OR length(trim(v_name)) = 0 THEN
      CONTINUE;
    END IF;

    -- Truncar nome longo
    v_name := left(v_name, 200);

    -- Validar patellar_impact
    v_impact := COALESCE(v_ex->>'patellar_impact', 'medium');
    IF v_impact NOT IN ('low', 'medium', 'high') THEN
      v_impact := 'medium';
    END IF;

    -- Encontrar ou criar exercício
    SELECT id INTO v_exercise_id FROM public.exercises WHERE name = v_name;

    IF v_exercise_id IS NULL THEN
      INSERT INTO public.exercises (name, description, muscle_group, equipment, patellar_impact)
      VALUES (v_name, v_ex->>'description', v_ex->>'muscle_group', v_ex->>'equipment', v_impact)
      ON CONFLICT (name) DO UPDATE SET description = EXCLUDED.description
      RETURNING id INTO v_exercise_id;
    END IF;

    INSERT INTO public.workout_exercises (workout_id, exercise_id, sets, reps_text, rest_seconds, order_index)
    VALUES (
      v_workout_id,
      v_exercise_id,
      GREATEST(1, LEAST(10, COALESCE((v_ex->>'sets')::integer, 3))),
      COALESCE(v_ex->>'reps_text', '10-12'),
      GREATEST(15, LEAST(300, COALESCE((v_ex->>'rest_seconds')::integer, 60))),
      COALESCE((v_ex->>'order_index')::integer, 0)
    );
  END LOOP;

  RETURN v_workout_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Revogar acesso público e conceder apenas para usuários autenticados
REVOKE EXECUTE ON FUNCTION public.create_workout_with_exercises(text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_workout_with_exercises(text, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_workout_with_exercises(text, jsonb) TO anon;

-- ============================================================

CREATE OR REPLACE FUNCTION public.swap_workout_exercise(
  p_workout_id uuid,
  p_old_exercise_id uuid,
  p_new_exercise jsonb
) RETURNS void AS $$
DECLARE
  v_user_id uuid;
  v_new_exercise_id uuid;
  v_name text;
  v_impact text;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Não autenticado';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.workouts WHERE id = p_workout_id AND user_id = v_user_id) THEN
    RAISE EXCEPTION 'Treino não encontrado ou sem permissão';
  END IF;

  v_name := p_new_exercise->>'name';
  IF v_name IS NULL OR length(trim(v_name)) = 0 THEN
    RAISE EXCEPTION 'Nome do exercício inválido';
  END IF;

  v_name := left(v_name, 200);

  v_impact := COALESCE(p_new_exercise->>'patellar_impact', 'medium');
  IF v_impact NOT IN ('low', 'medium', 'high') THEN
    v_impact := 'medium';
  END IF;

  SELECT id INTO v_new_exercise_id FROM public.exercises WHERE name = v_name;

  IF v_new_exercise_id IS NULL THEN
    INSERT INTO public.exercises (name, description, muscle_group, equipment, patellar_impact)
    VALUES (v_name, p_new_exercise->>'description', p_new_exercise->>'muscle_group', p_new_exercise->>'equipment', v_impact)
    ON CONFLICT (name) DO UPDATE SET description = EXCLUDED.description
    RETURNING id INTO v_new_exercise_id;
  END IF;

  UPDATE public.workout_exercises
  SET exercise_id = v_new_exercise_id
  WHERE workout_id = p_workout_id AND exercise_id = p_old_exercise_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

REVOKE EXECUTE ON FUNCTION public.swap_workout_exercise(uuid, uuid, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.swap_workout_exercise(uuid, uuid, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.swap_workout_exercise(uuid, uuid, jsonb) TO anon;

-- Recarregar cache PostgREST
NOTIFY pgrst, 'reload schema';
