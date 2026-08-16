-- Ativação da extensão UUID
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ==========================================
-- 1. TABELAS BASE (Auth & Perfil)
-- ==========================================

-- Tabela Profiles (criada no signup via Trigger)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  name text,
  pain_level_avg integer DEFAULT 0,
  target_calories integer DEFAULT 2000,
  diet_plan jsonb DEFAULT '[]'::jsonb,
  created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Tabela de Refeições
CREATE TABLE IF NOT EXISTS public.meals (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  name text,
  description text,
  calories integer NOT NULL,
  protein_g numeric DEFAULT 0,
  carbs_g numeric DEFAULT 0,
  fat_g numeric DEFAULT 0,
  logged_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- ==========================================
-- 2. TABELAS DO DOMÍNIO (Treinos)
-- ==========================================

-- Catálogo Global de Exercícios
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

-- Histórico de Dor Diário
CREATE TABLE IF NOT EXISTS public.pain_logs (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  pain_level integer NOT NULL,
  locations text[] DEFAULT '{}',
  weight numeric,
  logged_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- ==========================================
-- 3. PESQUISA E VALIDAÇÃO (Widget Piloto)
-- ==========================================
CREATE TABLE IF NOT EXISTS public.pilot_feedback (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  rating integer NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comments text,
  created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- ==========================================
-- 4. POLÍTICAS DE SEGURANÇA (RLS)
-- ==========================================

-- Ativar RLS em todas as tabelas contendo dados de usuários
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workout_exercises ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workout_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workout_log_exercises ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pain_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pilot_feedback ENABLE ROW LEVEL SECURITY;
-- A tabela exercises é pública para leitura, mas vamos blindá-ta
ALTER TABLE public.exercises ENABLE ROW LEVEL SECURITY;

-- Políticas de Profiles
CREATE POLICY "Usuários podem ver seu próprio perfil" ON public.profiles FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Usuários podem atualizar seu próprio perfil" ON public.profiles FOR UPDATE USING (auth.uid() = id);

-- Políticas de Meals
CREATE POLICY "Usuários podem ver suas refeições" ON public.meals FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Usuários podem inserir refeições" ON public.meals FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Usuários podem deletar refeições" ON public.meals FOR DELETE USING (auth.uid() = user_id);

-- Políticas de Treinos (Workouts)
CREATE POLICY "Usuários podem ver apenas seus treinos" ON public.workouts FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Usuários podem criar seus treinos" ON public.workouts FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Usuários podem deletar seus treinos" ON public.workouts FOR DELETE USING (auth.uid() = user_id);

-- Políticas de Workout Exercises
-- Para ver os exercícios do treino, precisa ser dono do treino
CREATE POLICY "Acesso aos exercícios do treino próprio" ON public.workout_exercises FOR SELECT 
  USING (EXISTS (SELECT 1 FROM public.workouts WHERE id = workout_id AND user_id = auth.uid()));
CREATE POLICY "Inserção nos exercícios do treino próprio" ON public.workout_exercises FOR INSERT 
  WITH CHECK (EXISTS (SELECT 1 FROM public.workouts WHERE id = workout_id AND user_id = auth.uid()));
CREATE POLICY "Atualização de exercícios do treino próprio" ON public.workout_exercises FOR UPDATE
  USING (EXISTS (SELECT 1 FROM public.workouts WHERE id = workout_id AND user_id = auth.uid()));
CREATE POLICY "Remoção de exercícios do treino próprio" ON public.workout_exercises FOR DELETE
  USING (EXISTS (SELECT 1 FROM public.workouts WHERE id = workout_id AND user_id = auth.uid()));

-- Políticas de Logs
CREATE POLICY "Usuários podem ver apenas seus logs" ON public.workout_logs FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Usuários podem criar seus logs" ON public.workout_logs FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Políticas de Log Exercises
CREATE POLICY "Acesso aos logs do treino próprio" ON public.workout_log_exercises FOR SELECT 
  USING (EXISTS (SELECT 1 FROM public.workout_logs WHERE id = log_id AND user_id = auth.uid()));
CREATE POLICY "Inserção de logs do treino próprio" ON public.workout_log_exercises FOR INSERT 
  WITH CHECK (EXISTS (SELECT 1 FROM public.workout_logs WHERE id = log_id AND user_id = auth.uid()));

-- Políticas de Dor (Pain Logs)
CREATE POLICY "Usuários veem apenas seus registros de dor" ON public.pain_logs FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Usuários podem inserir registros de dor" ON public.pain_logs FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Políticas de Feedback Piloto
CREATE POLICY "Usuários podem inserir feedback" ON public.pilot_feedback FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Usuários veem apenas o próprio feedback" ON public.pilot_feedback FOR SELECT USING (auth.uid() = user_id);

-- Políticas de Exercícios
CREATE POLICY "Qualquer um logado pode ler os exercícios" ON public.exercises FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "Usuários autenticados podem cadastrar exercícios" ON public.exercises FOR INSERT WITH CHECK (auth.role() = 'authenticated');

-- ==========================================
-- 5. TRIGGERS
-- ==========================================

-- Trigger para criar perfil automaticamente no SignUp (Supabase Auth)
CREATE OR REPLACE FUNCTION public.handle_new_user() 
RETURNS trigger AS $$
BEGIN
  INSERT INTO public.profiles (id, name, target_calories)
  VALUES (new.id, new.raw_user_meta_data->>'name', 2000);
  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();

-- Recarregar cache da API do Supabase
NOTIFY pgrst, 'reload schema';
