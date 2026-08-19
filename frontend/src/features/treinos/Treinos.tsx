import React, { useState, useEffect, useRef } from 'react';
import { Play, CheckCircle, RefreshCcw, AlertTriangle, TrendingUp, Square, Minus, Plus, Sparkles, Trophy, Trash2, Edit3, PlusCircle } from 'lucide-react';
import { supabase } from '../../shared/lib/supabase';
import { getTodaysWorkout, saveGeneratedWorkout, saveWorkoutLog, getWeightHistory, removeExerciseFromWorkout, updateWorkoutExercise, addExerciseToWorkout, swapWorkoutExercise, type Workout } from '../../shared/lib/workout';
import { generateWorkout, swapExercise } from '../../shared/lib/ai';

interface ExerciseState {
  workout_exercise_id: string;
  exercise_id: string;
  name: string;
  notes: string;
  series: number;
  reps: string;
  completedSeries: number;
  weight: number;
  history: number[];
}

const Treinos: React.FC = () => {
  const [exercises, setExercises] = useState<ExerciseState[]>([]);
  const [workout, setWorkout] = useState<Workout | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [painLevel, setPainLevel] = useState(3);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  // Gerador de treino
  const [showGenerator, setShowGenerator] = useState(false);
  const [genEquipment, setGenEquipment] = useState('Halteres e elástico');
  const [genDuration, setGenDuration] = useState('30');

  // Timer
  const [activeTimer, setActiveTimer] = useState<string | null>(null);
  const [timeLeft, setTimeLeft] = useState<number>(0);
  const timerIntervalRef = useRef<number | null>(null);

  // Swap
  const [swappingId, setSwappingId] = useState<string | null>(null);

  // Edit & Add Modals
  const [editingEx, setEditingEx] = useState<ExerciseState | null>(null);
  const [editSets, setEditSets] = useState(3);
  const [editReps, setEditReps] = useState('10-12');

  const [showAddModal, setShowAddModal] = useState(false);
  const [addName, setAddName] = useState('');
  const [addSets, setAddSets] = useState(3);
  const [addReps, setAddReps] = useState('10-12');

  useEffect(() => {
    const init = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      setUserId(user.id);

      // Buscar dor atual do perfil
      const { data: profile } = await supabase
        .from('profiles')
        .select('pain_level_avg')
        .eq('id', user.id)
        .single();
      if (profile) setPainLevel(profile.pain_level_avg || 3);

      // Buscar treino do banco
      const todaysWorkout = await getTodaysWorkout(user.id);
      if (todaysWorkout) {
        setWorkout(todaysWorkout);
        await loadExercises(todaysWorkout, user.id);
      }
      setLoading(false);
    };
    init();

    return () => { if (timerIntervalRef.current) clearInterval(timerIntervalRef.current); };
  }, []);

  const loadExercises = async (w: Workout, uid: string) => {
    const states: ExerciseState[] = await Promise.all(
      w.workout_exercises.map(async (we) => {
        const history = await getWeightHistory(uid, we.exercise_id);
        return {
          workout_exercise_id: we.id,
          exercise_id: we.exercise_id,
          name: we.exercises.name,
          notes: we.exercises.description || '',
          series: we.sets,
          reps: we.reps_text,
          completedSeries: 0,
          weight: history.length > 0 ? history[history.length - 1] : 0,
          history,
        };
      })
    );
    setExercises(states);
  };

  const handleGenerate = async () => {
    if (!userId) return;
    setGenerating(true);
    try {
      const result = await generateWorkout(painLevel, genEquipment, genDuration);
      if (!result) throw new Error('Sem resposta da IA');

      const workoutId = await saveGeneratedWorkout(userId, result.workout_name, result.exercises);
      if (!workoutId) throw new Error('Erro ao salvar treino');

      // Recarregar da banco para pegar IDs corretos
      const fresh = await getTodaysWorkout(userId);
      if (fresh) {
        setWorkout(fresh);
        await loadExercises(fresh, userId);
      }
      setShowGenerator(false);
    } catch (err: any) {
      console.error('ERRO COMPLETO AO GERAR TREINO:', err);
      alert(`Erro: ${err.message || 'Falha ao conectar com o backend'}`);
    } finally {
      setGenerating(false);
    }
  };

  const handleCompleteSeries = (id: string) => {
    setExercises(exercises.map(ex => {
      if (ex.workout_exercise_id === id && ex.completedSeries < ex.series) {
        const next = { ...ex, completedSeries: ex.completedSeries + 1 };
        if (next.completedSeries < ex.series) startTimer(id, ex.series > 2 ? 90 : 60);
        return next;
      }
      return ex;
    }));
  };

  const handleUpdateWeight = (id: string, delta: number) => {
    setExercises(exercises.map(ex =>
      ex.workout_exercise_id === id ? { ...ex, weight: Math.max(0, ex.weight + delta) } : ex
    ));
  };

  const handleSetWeight = (id: string, val: string) => {
    const w = parseFloat(val);
    setExercises(exercises.map(ex =>
      ex.workout_exercise_id === id ? { ...ex, weight: isNaN(w) ? 0 : Math.max(0, w) } : ex
    ));
  };

  const handleSwap = async (id: string) => {
    const ex = exercises.find(e => e.workout_exercise_id === id);
    if (!ex || !workout) return;
    setSwappingId(id);
    try {
      // 1. Pedir à IA um substituto
      const data = await swapExercise(ex.name, painLevel);
      if (!data?.name) {
        alert('Não foi possível trocar. Backend está offline?');
        return;
      }

      // 2. Persistir no banco via RPC
      const ok = await swapWorkoutExercise(workout.id, ex.exercise_id, {
        name: data.name,
        patellar_impact: (data as any).patellar_impact || 'medium'
      });

      if (!ok) {
        alert('Erro ao salvar a troca no banco. Tente novamente.');
        return;
      }

      // 3. Atualizar estado local somente após confirmação do banco
      setExercises(exercises.map(e =>
        e.workout_exercise_id === id
          ? { ...e, name: data.name, notes: `✨ IA: ${data.notes || 'Substituído para mais segurança'}` }
          : e
      ));
    } finally {
      setSwappingId(null);
    }
  };

  const handleFinishWorkout = async () => {
    if (!userId || !workout) return;
    setSaving(true);
    try {
      const logs = exercises.map(ex => ({
        exercise_id: ex.exercise_id,
        weight_used: ex.weight,
        sets_completed: ex.completedSeries,
      }));
      const saved = await saveWorkoutLog(userId, workout.id, painLevel, logs);
      if (saved) {
        setDone(true);
      } else {
        alert('Erro ao salvar treino. Verifique sua conexão e tente novamente.');
      }
    } catch (err) {
      alert('Erro ao salvar treino.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteExercise = async (id: string) => {
    if (!confirm('Deseja remover este exercício?')) return;
    const ok = await removeExerciseFromWorkout(id);
    if (ok) {
      setExercises(exercises.filter(e => e.workout_exercise_id !== id));
    } else {
      alert('Erro ao remover');
    }
  };

  const handleSaveEdit = async () => {
    if (!editingEx) return;
    const ok = await updateWorkoutExercise(editingEx.workout_exercise_id, editSets, editReps);
    if (ok) {
      setExercises(exercises.map(e => e.workout_exercise_id === editingEx.workout_exercise_id ? { ...e, series: editSets, reps: editReps } : e));
      setEditingEx(null);
    } else {
      alert('Erro ao editar');
    }
  };

  const handleAddExercise = async () => {
    if (!userId || !workout || !addName.trim()) return;
    const ok = await addExerciseToWorkout(workout.id, addName, addSets, addReps, exercises.length);
    if (ok) {
      const fresh = await getTodaysWorkout(userId);
      if (fresh) {
        setWorkout(fresh);
        await loadExercises(fresh, userId);
      }
      setShowAddModal(false);
      setAddName('');
      setAddSets(3);
      setAddReps('10-12');
    } else {
      alert('Erro ao adicionar');
    }
  };

  // Timer logic
  const startTimer = (id: string, secs = 60) => {
    if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    setActiveTimer(id);
    setTimeLeft(secs);
    timerIntervalRef.current = window.setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) { clearInterval(timerIntervalRef.current!); setActiveTimer(null); return 0; }
        return prev - 1;
      });
    }, 1000);
  };

  const formatTime = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, '0')}`;

  const totalSeries = exercises.reduce((a, c) => a + c.series, 0);
  const completedSeries = exercises.reduce((a, c) => a + c.completedSeries, 0);
  const progressPercent = Math.round((completedSeries / (totalSeries || 1)) * 100);
  const allDone = totalSeries > 0 && completedSeries >= totalSeries;

  // --- ESTADOS DE TELA ---
  if (loading) {
    return <div style={{ padding: '24px', textAlign: 'center' }}>Carregando treino...</div>;
  }

  if (done) {
    return (
      <div style={{ padding: '32px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '16px' }}>
        <Trophy size={64} color="var(--primary-color)" />
        <h1 style={{ fontSize: '28px', fontWeight: '800' }}>Treino concluído!</h1>
        <p style={{ color: 'var(--text-secondary)' }}>Seus dados foram salvos. Continue amanhã!</p>
        <button
          onClick={() => { setDone(false); setExercises(exercises.map(e => ({ ...e, completedSeries: 0 }))); }}
          style={{ padding: '12px 32px', borderRadius: '24px', backgroundColor: 'var(--primary-color)', color: '#fff', border: 'none', fontWeight: 'bold', cursor: 'pointer' }}
        >
          Ver treino novamente
        </button>
      </div>
    );
  }

  if (!workout || exercises.length === 0) {
    return (
      <div style={{ paddingBottom: '100px' }}>
        <header style={{ marginBottom: '24px' }}>
          <h1 style={{ fontSize: '28px', fontWeight: '800', letterSpacing: '-0.5px' }}>Treino de Hoje</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '14px', marginTop: '6px' }}>Nenhum treino ativo encontrado</p>
        </header>

        {!showGenerator ? (
          <div className="card" style={{ textAlign: 'center', padding: '40px 24px' }}>
            <Sparkles size={48} color="var(--primary-color)" style={{ marginBottom: '16px' }} />
            <h2 style={{ fontSize: '20px', fontWeight: 'bold', marginBottom: '8px' }}>Gerar treino com IA</h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '14px', marginBottom: '24px', lineHeight: 1.5 }}>
              Nossa IA vai criar um treino adaptado ao seu nível de dor atual ({painLevel}/10) e aos seus equipamentos.
            </p>
            <button
              onClick={() => setShowGenerator(true)}
              style={{ padding: '14px 32px', borderRadius: '28px', backgroundColor: 'var(--primary-color)', color: '#fff', border: 'none', fontWeight: 'bold', fontSize: '16px', cursor: 'pointer' }}
            >
              Criar Treino
            </button>
          </div>
        ) : (
          <div className="card" style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <h2 style={{ fontSize: '18px', fontWeight: 'bold' }}>Configure seu treino</h2>
            <div>
              <label style={{ fontSize: '13px', fontWeight: '600', color: 'var(--text-secondary)' }}>Equipamentos disponíveis</label>
              <input
                value={genEquipment}
                onChange={e => setGenEquipment(e.target.value)}
                style={{ width: '100%', padding: '10px', marginTop: '6px', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '14px', boxSizing: 'border-box' }}
              />
            </div>
            <div>
              <label style={{ fontSize: '13px', fontWeight: '600', color: 'var(--text-secondary)' }}>Duração (minutos)</label>
              <input
                type="number"
                value={genDuration}
                onChange={e => setGenDuration(e.target.value)}
                style={{ width: '100%', padding: '10px', marginTop: '6px', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '14px', boxSizing: 'border-box' }}
              />
            </div>
            <div style={{ display: 'flex', gap: '12px' }}>
              <button
                onClick={() => setShowGenerator(false)}
                style={{ flex: 1, padding: '12px', borderRadius: '24px', border: '1px solid var(--border-color)', background: 'transparent', cursor: 'pointer', fontWeight: '600' }}
              >
                Cancelar
              </button>
              <button
                onClick={handleGenerate}
                disabled={generating}
                style={{ flex: 2, padding: '12px', borderRadius: '24px', backgroundColor: 'var(--primary-color)', color: '#fff', border: 'none', fontWeight: 'bold', cursor: generating ? 'wait' : 'pointer' }}
              >
                {generating ? '✨ Gerando...' : 'Gerar com IA'}
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div style={{ paddingBottom: '100px' }}>
      <header style={{ marginBottom: '24px' }}>
        <h1 style={{ fontSize: '28px', fontWeight: '800', letterSpacing: '-0.5px' }}>{workout.name}</h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '14px', marginTop: '6px' }}>Foco em fortalecimento e estabilidade</p>
      </header>

      {/* Progress Bar */}
      <div className="card" style={{ marginBottom: '20px', padding: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', fontSize: '14px', fontWeight: '600' }}>
          <span>Progresso</span>
          <span style={{ color: 'var(--primary-color)' }}>{progressPercent}%</span>
        </div>
        <div style={{ width: '100%', height: '8px', backgroundColor: 'var(--border-color)', borderRadius: '4px', overflow: 'hidden' }}>
          <div style={{ width: `${progressPercent}%`, height: '100%', backgroundColor: 'var(--primary-color)', transition: 'width 0.3s ease' }} />
        </div>
      </div>

      {/* Warning Card */}
      <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start', backgroundColor: 'var(--warning-soft)', padding: '16px', borderRadius: '16px', marginBottom: '24px' }}>
        <AlertTriangle size={20} color="var(--warning-color)" style={{ flexShrink: 0, marginTop: '2px' }} />
        <div>
          <p style={{ fontSize: '14px', fontWeight: 'bold', color: 'var(--warning-foreground)', margin: 0 }}>Atenção à amplitude</p>
          <p style={{ fontSize: '12px', color: 'var(--warning-foreground)', margin: '4px 0 0 0', opacity: 0.9 }}>
            Evite dobrar o joelho mais que 90 graus hoje. Se sentir dor aguda, pare e registre na Triagem.
          </p>
        </div>
      </div>

      {/* Exercises List */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {exercises.map((ex) => (
          <div key={ex.workout_exercise_id} className="card" style={{ padding: '20px', transition: 'all 0.3s' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
              <div style={{ flex: 1, paddingRight: '12px' }}>
                <h3 style={{ fontSize: '16px', fontWeight: 'bold', marginBottom: '4px', lineHeight: '1.2', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  {ex.name}
                  <button onClick={() => { setEditingEx(ex); setEditSets(ex.series); setEditReps(ex.reps); }} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)' }}><Edit3 size={14} /></button>
                  <button onClick={() => handleDeleteExercise(ex.workout_exercise_id)} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--warning-color)' }}><Trash2 size={14} /></button>
                </h3>
                <p style={{ fontSize: '14px', color: 'var(--text-secondary)' }}>{ex.series} séries • {ex.reps}</p>
              </div>
              <button
                onClick={() => activeTimer === ex.workout_exercise_id ? (clearInterval(timerIntervalRef.current!), setActiveTimer(null)) : startTimer(ex.workout_exercise_id)}
                style={{ backgroundColor: activeTimer === ex.workout_exercise_id ? 'var(--primary-color)' : 'var(--secondary-light)', width: '40px', height: '40px', borderRadius: '12px', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, transition: 'all 0.2s' }}
              >
                {activeTimer === ex.workout_exercise_id ? <Square size={16} color="#fff" /> : <Play size={20} color="var(--secondary-color)" style={{ marginLeft: '2px' }} />}
              </button>
            </div>

            {/* Timer */}
            {activeTimer === ex.workout_exercise_id && (
              <div style={{ backgroundColor: 'var(--primary-color)', color: '#fff', borderRadius: '12px', padding: '16px', marginBottom: '16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <button onClick={() => setTimeLeft(t => Math.max(0, t - 10))} style={{ background: 'rgba(255,255,255,0.2)', border: 'none', borderRadius: '50%', width: '36px', height: '36px', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                  <Minus size={18} />
                </button>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: '12px', opacity: 0.8, marginBottom: '2px' }}>Descanso</div>
                  <div style={{ fontSize: '32px', fontWeight: '800', fontVariantNumeric: 'tabular-nums' }}>{formatTime(timeLeft)}</div>
                </div>
                <button onClick={() => setTimeLeft(t => t + 10)} style={{ background: 'rgba(255,255,255,0.2)', border: 'none', borderRadius: '50%', width: '36px', height: '36px', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                  <Plus size={18} />
                </button>
              </div>
            )}

            {ex.notes && (
              <p style={{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '16px', fontStyle: 'italic' }}>💡 {ex.notes}</p>
            )}

            {/* Weight */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', backgroundColor: 'var(--surface-color)', padding: '12px', borderRadius: '12px', marginBottom: '16px', border: '1px solid var(--border-color)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <TrendingUp size={16} color="var(--secondary-color)" />
                <span style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)' }}>Carga (kg)</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <button onClick={() => handleUpdateWeight(ex.workout_exercise_id, -1)} style={{ border: 'none', background: 'var(--secondary-light)', color: 'var(--secondary-color)', width: '28px', height: '28px', borderRadius: '8px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>-</button>
                <input
                  type="number"
                  value={ex.weight === 0 ? '' : ex.weight}
                  onChange={(e) => handleSetWeight(ex.workout_exercise_id, e.target.value)}
                  placeholder="0"
                  style={{ fontSize: '16px', fontWeight: 'bold', width: '40px', textAlign: 'center', border: 'none', background: 'transparent', outline: 'none' }}
                />
                <button onClick={() => handleUpdateWeight(ex.workout_exercise_id, 1)} style={{ border: 'none', background: 'var(--secondary-light)', color: 'var(--secondary-color)', width: '28px', height: '28px', borderRadius: '8px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>+</button>
              </div>
            </div>

            {/* Weight history mini-chart */}
            {ex.history.length > 0 && (
              <div style={{ display: 'flex', gap: '4px', marginBottom: '16px', alignItems: 'flex-end', height: '24px', opacity: 0.6 }}>
                <span style={{ fontSize: '10px', color: 'var(--text-secondary)', marginRight: '4px' }}>Evolução:</span>
                {ex.history.map((h, i) => (
                  <div key={i} title={`${h}kg`} style={{ width: '12px', height: `${Math.max(4, (h / Math.max(...ex.history, 1)) * 24)}px`, backgroundColor: i === ex.history.length - 1 ? 'var(--primary-color)' : 'var(--text-secondary)', borderRadius: '2px 2px 0 0' }} />
                ))}
              </div>
            )}

            {/* Series progress dots */}
            <div style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
              {Array.from({ length: ex.series }).map((_, idx) => (
                <div key={idx} style={{ flex: 1, height: '4px', borderRadius: '2px', backgroundColor: idx < ex.completedSeries ? 'var(--primary-color)' : 'var(--border-color)', transition: 'background-color 0.3s' }} />
              ))}
            </div>

            {/* Action buttons */}
            <div style={{ display: 'flex', gap: '12px' }}>
              <button
                onClick={() => handleSwap(ex.workout_exercise_id)}
                disabled={swappingId === ex.workout_exercise_id}
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', flex: 1, height: '44px', borderRadius: '22px', border: '1px solid var(--border-color)', backgroundColor: 'transparent', color: 'var(--text-secondary)', fontSize: '14px', fontWeight: '600', cursor: swappingId === ex.workout_exercise_id ? 'wait' : 'pointer' }}
              >
                <RefreshCcw size={16} />
                {swappingId === ex.workout_exercise_id ? 'Buscando...' : 'Trocar'}
              </button>
              <button
                onClick={() => handleCompleteSeries(ex.workout_exercise_id)}
                disabled={ex.completedSeries >= ex.series}
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', flex: 2, height: '44px', borderRadius: '22px', border: 'none', backgroundColor: ex.completedSeries >= ex.series ? 'var(--secondary-light)' : 'var(--primary-color)', color: ex.completedSeries >= ex.series ? 'var(--secondary-color)' : '#fff', fontSize: '14px', fontWeight: 'bold', cursor: ex.completedSeries >= ex.series ? 'default' : 'pointer', transition: 'all 0.2s' }}
              >
                {ex.completedSeries >= ex.series ? <><CheckCircle size={18} /> Concluído</> : 'Completar Série'}
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Botão Add */}
      <button
        onClick={() => setShowAddModal(true)}
        style={{ width: '100%', padding: '16px', borderRadius: '16px', border: '2px dashed var(--border-color)', backgroundColor: 'transparent', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', cursor: 'pointer', fontWeight: 'bold', marginTop: '16px' }}
      >
        <PlusCircle size={20} />
        Adicionar Exercício
      </button>

      {/* Finish workout button */}
      {allDone && (
        <button
          onClick={handleFinishWorkout}
          disabled={saving}
          style={{ width: '100%', height: '56px', borderRadius: '28px', backgroundColor: '#22c55e', color: '#fff', fontSize: '16px', fontWeight: 'bold', border: 'none', cursor: 'pointer', marginTop: '24px', boxShadow: '0 8px 24px rgba(34,197,94,0.3)' }}
        >
          {saving ? 'Salvando...' : '🏆 Concluir Treino'}
        </button>
      )}

      {/* Modais */}
      {editingEx && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: '24px' }}>
          <div className="card" style={{ width: '100%', maxWidth: '400px', padding: '24px' }}>
            <h3 style={{ marginBottom: '16px', fontSize: '18px', fontWeight: 'bold' }}>Editar {editingEx.name}</h3>
            <div style={{ marginBottom: '12px' }}>
              <label style={{ fontSize: '14px', fontWeight: '600' }}>Séries</label>
              <input type="number" value={editSets} onChange={e => setEditSets(Number(e.target.value))} style={{ width: '100%', padding: '10px', marginTop: '6px', borderRadius: '8px', border: '1px solid var(--border-color)' }} />
            </div>
            <div style={{ marginBottom: '24px' }}>
              <label style={{ fontSize: '14px', fontWeight: '600' }}>Repetições</label>
              <input value={editReps} onChange={e => setEditReps(e.target.value)} style={{ width: '100%', padding: '10px', marginTop: '6px', borderRadius: '8px', border: '1px solid var(--border-color)' }} />
            </div>
            <div style={{ display: 'flex', gap: '12px' }}>
              <button onClick={() => setEditingEx(null)} style={{ flex: 1, padding: '12px', borderRadius: '24px', border: '1px solid var(--border-color)', background: 'transparent' }}>Cancelar</button>
              <button onClick={handleSaveEdit} style={{ flex: 1, padding: '12px', borderRadius: '24px', background: 'var(--primary-color)', color: '#fff', border: 'none' }}>Salvar</button>
            </div>
          </div>
        </div>
      )}

      {showAddModal && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: '24px' }}>
          <div className="card" style={{ width: '100%', maxWidth: '400px', padding: '24px' }}>
            <h3 style={{ marginBottom: '16px', fontSize: '18px', fontWeight: 'bold' }}>Novo Exercício</h3>
            <div style={{ marginBottom: '12px' }}>
              <label style={{ fontSize: '14px', fontWeight: '600' }}>Nome do exercício</label>
              <input value={addName} onChange={e => setAddName(e.target.value)} style={{ width: '100%', padding: '10px', marginTop: '6px', borderRadius: '8px', border: '1px solid var(--border-color)' }} placeholder="Ex: Cadeira Extensora" />
            </div>
            <div style={{ marginBottom: '12px' }}>
              <label style={{ fontSize: '14px', fontWeight: '600' }}>Séries</label>
              <input type="number" value={addSets} onChange={e => setAddSets(Number(e.target.value))} style={{ width: '100%', padding: '10px', marginTop: '6px', borderRadius: '8px', border: '1px solid var(--border-color)' }} />
            </div>
            <div style={{ marginBottom: '24px' }}>
              <label style={{ fontSize: '14px', fontWeight: '600' }}>Repetições</label>
              <input value={addReps} onChange={e => setAddReps(e.target.value)} style={{ width: '100%', padding: '10px', marginTop: '6px', borderRadius: '8px', border: '1px solid var(--border-color)' }} />
            </div>
            <div style={{ display: 'flex', gap: '12px' }}>
              <button onClick={() => setShowAddModal(false)} style={{ flex: 1, padding: '12px', borderRadius: '24px', border: '1px solid var(--border-color)', background: 'transparent' }}>Cancelar</button>
              <button onClick={handleAddExercise} disabled={!addName} style={{ flex: 1, padding: '12px', borderRadius: '24px', background: 'var(--primary-color)', color: '#fff', border: 'none', opacity: addName ? 1 : 0.5 }}>Adicionar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Treinos;
