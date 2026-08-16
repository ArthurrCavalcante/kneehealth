import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../../shared/lib/supabase';
import { ArrowRight, Droplets, Star } from 'lucide-react';
import { BarChart, Bar, ResponsiveContainer, XAxis, YAxis, Tooltip } from 'recharts';

const Home: React.FC = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<any>(null);
  const [caloriesConsumed, setCaloriesConsumed] = useState(0);
  const [painHistory, setPainHistory] = useState<{ name: string; dor: number }[]>([]);

  // Feedback widget state
  const [feedbackSent, setFeedbackSent] = useState(false);
  const [feedbackRating, setFeedbackRating] = useState(0);
  const [feedbackComment, setFeedbackComment] = useState('');

  useEffect(() => {
    const fetchData = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      
      if (!user) {
        navigate('/onboarding');
        return;
      }

      // 1. Puxar perfil
      const { data: profileData } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single();
        
      if (!profileData) {
        navigate('/onboarding');
        return;
      }
      setProfile(profileData);

      // 2. Calcular calorias consumidas hoje
      const today = new Date();
      today.setHours(0,0,0,0);
      
      const { data: mealsData } = await supabase
        .from('meals')
        .select('calories')
        .eq('user_id', user.id)
        .gte('logged_at', today.toISOString());
        
      if (mealsData) {
        const total = mealsData.reduce((acc, curr) => acc + curr.calories, 0);
        setCaloriesConsumed(total);
      }
      
      // 3. Buscar histórico de dor dos últimos 7 dias
      const { data: painLogs } = await supabase
        .from('pain_logs')
        .select('pain_level, logged_at')
        .eq('user_id', user.id)
        .order('logged_at', { ascending: false })
        .limit(7);

      if (painLogs && painLogs.length > 0) {
        const days = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
        const history = painLogs
          .reverse()
          .map((log) => ({
            name: days[new Date(log.logged_at).getDay()],
            dor: log.pain_level,
          }));
        setPainHistory(history);
      } else {
        // fallback visual se não houver histórico
        setPainHistory([{ name: 'Hoje', dor: profileData?.pain_level_avg || 3 }]);
      }
      
      setLoading(false);
    };

    fetchData();
  }, [navigate]);

  const handleFeedback = async () => {
    if (!feedbackRating) {
      alert('Por favor, selecione uma nota de 1 a 5 estrelas.');
      return;
    }
    await supabase.from('pilot_feedback').insert({
      user_id: profile.id,
      rating: feedbackRating,
      comments: feedbackComment
    });
    setFeedbackSent(true);
  };

  if (loading || !profile) {
    return <div style={{ padding: '24px', textAlign: 'center' }}>Carregando...</div>;
  }

  const target = profile.target_calories || 2000;
  const remaining = target - caloriesConsumed;
  const progressPercent = Math.min(100, Math.max(0, (caloriesConsumed / target) * 100));
  
  // Data de hoje formatada
  const dateStr = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <div>
      <div style={{ marginBottom: '24px' }}>
        <h1 style={{ fontSize: '28px', fontWeight: 'bold' }}>Bom dia!</h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '14px', textTransform: 'capitalize' }}>
          {dateStr} · Dia 12 do seu programa
        </p>
      </div>
      
      {/* Triagem concluída */}
      <div className="card" style={{ display: 'flex', alignItems: 'center', padding: '16px 20px', gap: '16px', borderRadius: 'var(--radius-full)' }}>
        <div style={{ 
          width: '40px', height: '40px', borderRadius: '50%', 
          backgroundColor: 'var(--secondary-light)', color: 'var(--secondary-color)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold', fontSize: '18px'
        }}>
          3
        </div>
        <div style={{ flex: 1 }}>
          <h4 style={{ margin: 0, fontSize: '14px' }}>Triagem de hoje concluída</h4>
          <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)' }}>Dor {profile.pain_level_avg < 4 ? 'leve' : 'moderada'} · treino liberado com adaptações</p>
        </div>
        <ArrowRight size={20} color="var(--text-secondary)" />
      </div>

      {/* Meta de Déficit */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
          <h3 style={{ fontSize: '12px', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Meta de Déficit</h3>
          <span className="badge badge-success">📉 No ritmo</span>
        </div>
        
        <div style={{ display: 'flex', alignItems: 'baseline', gap: '4px' }}>
          <span style={{ fontSize: '36px', fontWeight: 'bold', letterSpacing: '-1px' }}>-{remaining}</span>
          <span style={{ color: 'var(--text-secondary)', fontWeight: '500' }}>kcal</span>
        </div>

        <div className="progress-container">
          <div className="progress-bar" style={{ width: `${progressPercent}%` }}></div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '8px' }}>
          <span>{caloriesConsumed} kcal consumidas</span>
          <span>Restam {remaining > 0 ? remaining : 0}</span>
        </div>

        {/* Caixa de aviso da IA / Integração Treino x Dieta */}
        <div className="notice-box">
          <Droplets size={20} style={{ flexShrink: 0, color: 'var(--primary-color)' }} />
          <p style={{ margin: 0, lineHeight: 1.4 }}>
            Treino de hoje é leve (baixo impacto), então sua meta foi suavizada em 120 kcal para preservar a recuperação da cartilagem.
          </p>
        </div>
      </div>

      {/* Dor no Joelho */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ fontSize: '16px' }}>Dor no joelho</h3>
          <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>últimos 7 dias</span>
        </div>
        <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '4px', marginBottom: '16px' }}>
          {profile.pain_level_avg < 5 ? 'Queda de 3 pontos desde segunda' : 'Estável em relação a segunda'}
        </p>
        
        <div style={{ height: '120px', width: '100%', marginTop: '16px' }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={painHistory}
              margin={{ top: 0, right: 0, left: -20, bottom: 0 }}
            >
              <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: 'var(--text-secondary)' }} />
              <YAxis hide domain={[0, 10]} />
              <Tooltip cursor={{ fill: 'transparent' }} />
              <Bar dataKey="dor" fill="var(--primary-color)" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
      
      {/* Disclaimer Clínico */}
      <div className="card" style={{ backgroundColor: '#fff3cd', border: '1px solid #ffe69c', marginTop: '16px' }}>
        <h3 style={{ fontSize: '14px', color: '#664d03', marginBottom: '8px' }}>⚠️ Aviso Clínico</h3>
        <p style={{ fontSize: '12px', color: '#664d03', lineHeight: 1.5, margin: 0 }}>
          O KneeHealth é uma ferramenta de apoio à reabilitação e <strong>não substitui a avaliação de um fisioterapeuta ou médico</strong>. 
          As restrições mecânicas aplicadas aos treinos baseiam-se em literatura ortopédica (ex: Powers et al., 2012). Interrompa o uso em caso de dor aguda.
        </p>
      </div>

      {/* Pesquisa de Validação */}
      <div className="card" style={{ marginTop: '16px' }}>
        <h3 style={{ fontSize: '14px', marginBottom: '8px', textAlign: 'center' }}>Pesquisa Acadêmica (Piloto)</h3>
        
        {feedbackSent ? (
          <div style={{ padding: '16px', backgroundColor: '#d1e7dd', color: '#0f5132', borderRadius: '8px', textAlign: 'center', fontSize: '13px' }}>
            Obrigado pelo seu feedback! Ele é crucial para a pesquisa clínica do KneeHealth.
          </div>
        ) : (
          <>
            <p style={{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '16px', lineHeight: 1.4, textAlign: 'center' }}>
              Ajude-nos a validar a acurácia dos treinos gerados pela nossa IA em relação aos padrões ortopédicos. Como você avalia a adaptação do treino de hoje para o seu nível de dor?
            </p>
            
            <div style={{ display: 'flex', justifyContent: 'center', gap: '8px', marginBottom: '16px' }}>
              {[1, 2, 3, 4, 5].map((star) => (
                <Star
                  key={star}
                  size={28}
                  fill={star <= feedbackRating ? '#ffc107' : 'none'}
                  color={star <= feedbackRating ? '#ffc107' : '#dee2e6'}
                  onClick={() => setFeedbackRating(star)}
                  style={{ cursor: 'pointer', transition: 'all 0.2s' }}
                />
              ))}
            </div>

            {feedbackRating > 0 && (
              <>
                <textarea 
                  placeholder="Deixe um comentário clínico (opcional)"
                  style={{ 
                    width: '100%', padding: '10px', fontSize: '13px', 
                    borderRadius: '8px', border: '1px solid #ddd',
                    marginBottom: '12px', resize: 'vertical', minHeight: '60px'
                  }}
                  value={feedbackComment}
                  onChange={(e) => setFeedbackComment(e.target.value)}
                />
                <button className="btn btn-primary" style={{ width: '100%', fontSize: '13px' }} onClick={handleFeedback}>
                  Enviar Avaliação
                </button>
              </>
            )}
          </>
        )}
      </div>
      
    </div>
  );
};

export default Home;
