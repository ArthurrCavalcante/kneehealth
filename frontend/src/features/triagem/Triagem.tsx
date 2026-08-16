import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../../shared/lib/supabase';
import { HeartPulse } from 'lucide-react';

const painLevels = [
  { max: 2, label: 'Tranquilo', note: 'Treino completo liberado.', src: '/assets/mascot-calm.png', bgClass: 'bg-accent text-accent-foreground' },
  { max: 4, label: 'Leve incômodo', note: 'Vamos reduzir a amplitude.', src: '/assets/mascot-mild.png', bgClass: 'bg-accent text-accent-foreground' },
  { max: 6, label: 'Moderado', note: 'Trocaremos exercícios de impacto.', src: '/assets/mascot-moderate.png', bgClass: 'bg-warning-soft text-warning-foreground' },
  { max: 10, label: 'Intenso', note: 'Hoje focamos em mobilidade e descanso.', src: '/assets/mascot-intense.png', bgClass: 'bg-warning-soft text-warning-foreground' },
];

const painLocations = [
  'Frente da patela',
  'Ao subir escada',
  'Ao agachar',
  'Depois de sentar'
];

const Triagem: React.FC = () => {
  const navigate = useNavigate();
  const [painLevel, setPainLevel] = useState(3);
  const [weight, setWeight] = useState('78.4');
  const [selectedLocations, setSelectedLocations] = useState<string[]>(['Ao agachar']);
  const [loading, setLoading] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) {
        setUserId(data.user.id);
        // Load current profile weight if available
        supabase.from('profiles').select('weight').eq('id', data.user.id).single().then(res => {
          if (res.data && res.data.weight) {
            setWeight(res.data.weight.toString());
          }
        });
      }
    });
  }, []);

  const currentLevelInfo = painLevels.find(l => painLevel <= l.max) || painLevels[painLevels.length - 1];

  const toggleLocation = (loc: string) => {
    if (selectedLocations.includes(loc)) {
      setSelectedLocations(selectedLocations.filter(l => l !== loc));
    } else {
      setSelectedLocations([...selectedLocations, loc]);
    }
  };

  const handleSave = async () => {
    if (!userId) return;
    setLoading(true);

    try {
      const weightVal = parseFloat(weight.replace(',', '.'));

      // 1. Inserir no histórico de dor (pain_logs)
      await supabase.from('pain_logs').insert({
        user_id: userId,
        pain_level: painLevel,
        locations: selectedLocations,
        weight: weightVal,
      });

      // 2. Calcular a média dos últimos 7 registros
      const { data: recentLogs } = await supabase
        .from('pain_logs')
        .select('pain_level')
        .eq('user_id', userId)
        .order('logged_at', { ascending: false })
        .limit(7);

      const avg = recentLogs && recentLogs.length > 0
        ? Math.round(recentLogs.reduce((a, r) => a + r.pain_level, 0) / recentLogs.length)
        : painLevel;

      // 3. Atualizar o perfil com a média e peso atual
      await supabase
        .from('profiles')
        .update({ pain_level_avg: avg, weight: weightVal })
        .eq('id', userId);

      // 4. Navegar para treinos
      navigate('/treinos');
    } catch (err) {
      console.error(err);
      alert('Erro ao salvar triagem');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ paddingBottom: '80px' }}>
      <header style={{ marginBottom: '24px' }}>
        <h1 style={{ fontSize: '28px', fontWeight: '800', letterSpacing: '-0.5px' }}>Como você está hoje?</h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '14px', marginTop: '6px' }}>Leva menos de 30 segundos</p>
      </header>

      {/* Como está a dor? */}
      <div className="card" style={{ textAlign: 'center', marginBottom: '20px' }}>
        <p style={{ fontSize: '14px', fontWeight: '600', color: 'var(--text-secondary)' }}>Como está a dor no seu joelho hoje?</p>
        
        <div style={{ 
          margin: '16px auto', width: '192px', height: '192px', borderRadius: '50%',
          backgroundColor: 'rgba(235, 235, 240, 0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center'
        }}>
          <img 
            src={currentLevelInfo.src} 
            alt={currentLevelInfo.label} 
            style={{ width: '160px', height: '160px', objectFit: 'contain', transition: 'transform 0.3s ease-out' }} 
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'center', gap: '4px', marginTop: '8px' }}>
          <span style={{ fontSize: '48px', fontWeight: '800', letterSpacing: '-1px' }}>{painLevel}</span>
          <span style={{ fontSize: '18px', fontWeight: '600', color: 'var(--text-secondary)' }}>/10</span>
        </div>
        <p style={{ marginTop: '8px', fontSize: '14px', fontWeight: 'bold', color: 'var(--primary-color)' }}>{currentLevelInfo.label}</p>

        <div style={{ margin: '32px 4px 12px' }}>
          <input 
            type="range" 
            min="0" max="10" step="1" 
            value={painLevel} 
            onChange={(e) => setPainLevel(parseInt(e.target.value))}
            style={{ width: '100%', accentColor: 'var(--primary-color)' }}
          />
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: 'var(--text-secondary)', marginTop: '12px' }}>
            <span>Sem dor</span>
            <span>Dor forte</span>
          </div>
        </div>

        <p style={{ 
          marginTop: '24px', padding: '12px 16px', borderRadius: '16px', fontSize: '12px', lineHeight: '1.5',
          backgroundColor: painLevel >= 5 ? 'var(--warning-color)' : 'var(--secondary-light)',
          color: painLevel >= 5 ? '#fff' : 'var(--secondary-color)'
        }}>
          {currentLevelInfo.note}
        </p>
      </div>

      {/* Quando sentiu a dor? */}
      <div className="card" style={{ marginBottom: '20px' }}>
        <p style={{ fontSize: '14px', fontWeight: '600', color: 'var(--text-secondary)' }}>Quando você sentiu dor?</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '16px' }}>
          {painLocations.map(loc => {
            const isSelected = selectedLocations.includes(loc);
            return (
              <button 
                key={loc}
                onClick={() => toggleLocation(loc)}
                style={{
                  borderRadius: '9999px', padding: '10px 16px', fontSize: '12px', fontWeight: '600',
                  border: 'none', cursor: 'pointer', transition: 'all 0.2s',
                  backgroundColor: isSelected ? 'var(--primary-color)' : 'var(--border-color)',
                  color: isSelected ? '#fff' : 'var(--text-secondary)'
                }}
              >
                {loc}
              </button>
            );
          })}
        </div>
      </div>

      {/* Peso */}
      <div className="card" style={{ marginBottom: '20px' }}>
        <label htmlFor="peso" style={{ fontSize: '14px', fontWeight: '600', color: 'var(--text-secondary)' }}>Peso de hoje</label>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: '8px', marginTop: '12px' }}>
          <input 
            id="peso"
            type="text"
            inputMode="decimal"
            value={weight}
            onChange={(e) => setWeight(e.target.value)}
            style={{
              width: '100%', border: 'none', borderBottom: '1px solid var(--border-color)', 
              background: 'transparent', paddingBottom: '8px', fontSize: '36px', fontWeight: '800', 
              letterSpacing: '-1px', outline: 'none'
            }}
          />
          <span style={{ paddingBottom: '12px', fontSize: '18px', fontWeight: '600', color: 'var(--text-secondary)' }}>kg</span>
        </div>
        <p style={{ marginTop: '12px', fontSize: '12px', color: 'var(--text-secondary)', lineHeight: '1.5' }}>
          Cada 1 kg a menos alivia cerca de 4 kg de carga no joelho ao subir escadas.
        </p>
      </div>

      <button 
        onClick={handleSave}
        disabled={loading}
        style={{
          width: '100%', height: '56px', borderRadius: '28px', backgroundColor: 'var(--primary-color)',
          color: '#fff', fontSize: '16px', fontWeight: 'bold', border: 'none', cursor: 'pointer',
          boxShadow: '0 8px 16px rgba(0,0,0,0.1)', transition: 'transform 0.1s'
        }}
      >
        {loading ? 'Salvando...' : 'Registrar e ver meu treino'}
      </button>

      <p style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', marginTop: '16px', fontSize: '12px', color: 'var(--text-secondary)', textAlign: 'center' }}>
        <HeartPulse size={14} color="var(--secondary-color)" />
        Seus dados ficam só com você. Não substitui avaliação médica.
      </p>
    </div>
  );
};

export default Triagem;
