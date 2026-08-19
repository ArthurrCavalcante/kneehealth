import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../../shared/lib/supabase';

const Onboarding: React.FC = () => {
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [formData, setFormData] = useState({
    nome: '',
    idade: '',
    peso: '',
    altura: '',
    nivelAtividade: 'sedentario',
    nivelDor: 5,
    tempoLesao: 'menos_1_ano'
  });
  const [loading, setLoading] = useState(false);

  const handleNext = () => {
    if (step === 1 && !formData.nome) {
      alert("Por favor, preencha seu nome.");
      return;
    }
    if (step < 3) setStep(step + 1);
    else finishOnboarding();
  };

  const finishOnboarding = async () => {
    setLoading(true);
    try {
      // 0. Check if user is already logged in
      const { data: sessionData } = await supabase.auth.getSession();
      let user = sessionData?.session?.user;

      if (!user) {
        // 1. Criar um usuário anônimo (não exige e-mail e não esbarra no limite do plano Free)
        const { data: authData, error: authError } = await supabase.auth.signInAnonymously({
          options: {
            data: {
              full_name: formData.nome
            }
          }
        });

        if (authError) throw authError;
        user = authData.user as any;
      }

      // 2. Calcular TDEE com Harris-Benedict revisado (Mifflin-St Jeor)
      const peso = parseFloat(formData.peso) || 70;
      const altura = parseFloat(formData.altura) || 170;
      const idade = parseInt(formData.idade) || 30;

      // TMB (usando fórmula neutra sem distinção de sexo, padrão para app inclusivo)
      const tmb = (10 * peso) + (6.25 * altura) - (5 * idade) + 5;

      const fatoresAtividade: Record<string, number> = {
        sedentario: 1.2,
        leve: 1.375,
        moderado: 1.55,
        ativo: 1.725
      };
      const fatorAtividade = fatoresAtividade[formData.nivelAtividade] ?? 1.2;
      const tdee = Math.round(tmb * fatorAtividade);

      // Déficit seguro de 300 kcal (não compromete recuperação articular)
      const targetCalories = Math.max(1200, tdee - 300);

      // 3. Salvar perfil
      if (user) {
        const { error: profileError } = await supabase.from('profiles').upsert([
          {
            id: user.id,
            weight: peso,
            target_calories: targetCalories,
            pain_level_avg: formData.nivelDor
          }
        ]);
        if (profileError) throw profileError;
      }

      localStorage.setItem('onboardingComplete', 'true');
      navigate('/');
    } catch (err: any) {
      console.error('Erro no onboarding:', err);
      alert(`Erro ao salvar no banco:\n${err?.message || JSON.stringify(err)}\n\n(Tente recarregar a página e tentar de novo, ou verifique as configurações do Supabase)`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ padding: '20px', height: '100vh', display: 'flex', flexDirection: 'column', backgroundColor: 'var(--surface-color)' }}>
      <h1 style={{ marginBottom: '24px' }}>Bem-vindo ao KneeHealth</h1>
      
      {step === 1 && (
        <div className="card" style={{ flex: 1 }}>
          <h3>Sobre Você</h3>
          <p style={{ color: 'var(--text-secondary)', marginBottom: '16px' }}>Precisamos disso para personalizar seu plano.</p>
          
          <div style={{ marginBottom: '12px' }}>
            <label>Como podemos te chamar?</label>
            <input 
              type="text" 
              value={formData.nome}
              onChange={e => setFormData({...formData, nome: e.target.value})}
              placeholder="Seu nome"
              style={{ width: '100%', padding: '12px', marginTop: '4px', borderRadius: '8px', border: '1px solid var(--border-color)' }}
            />
          </div>
          <div style={{ marginBottom: '12px' }}>
            <label>Idade (anos)</label>
            <input 
              type="number" 
              value={formData.idade}
              onChange={e => setFormData({...formData, idade: e.target.value})}
              style={{ width: '100%', padding: '12px', marginTop: '4px', borderRadius: '8px', border: '1px solid var(--border-color)' }}
            />
          </div>
          <div style={{ marginBottom: '12px' }}>
            <label>Peso (kg)</label>
            <input 
              type="number" 
              value={formData.peso}
              onChange={e => setFormData({...formData, peso: e.target.value})}
              style={{ width: '100%', padding: '12px', marginTop: '4px', borderRadius: '8px', border: '1px solid var(--border-color)' }}
            />
          </div>
          <div style={{ marginBottom: '12px' }}>
            <label>Altura (cm)</label>
            <input 
              type="number" 
              value={formData.altura}
              onChange={e => setFormData({...formData, altura: e.target.value})}
              style={{ width: '100%', padding: '12px', marginTop: '4px', borderRadius: '8px', border: '1px solid var(--border-color)' }}
            />
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="card" style={{ flex: 1 }}>
          <h3>Seu Joelho</h3>
          <p style={{ color: 'var(--text-secondary)', marginBottom: '16px' }}>Para adaptarmos seu treino.</p>
          
          <div style={{ marginBottom: '24px' }}>
            <label>Nível de Dor Atual (0-10)</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginTop: '8px' }}>
              <span>0</span>
              <input 
                type="range" 
                min="0" max="10" 
                value={formData.nivelDor}
                onChange={e => setFormData({...formData, nivelDor: parseInt(e.target.value)})}
                style={{ flex: 1 }}
              />
              <span>10</span>
            </div>
            <div style={{ textAlign: 'center', fontWeight: 'bold', marginTop: '8px', color: 'var(--primary-color)' }}>
              {formData.nivelDor}
            </div>
          </div>

          <div style={{ marginBottom: '12px' }}>
            <label>Tempo de Lesão</label>
            <select 
              value={formData.tempoLesao}
              onChange={e => setFormData({...formData, tempoLesao: e.target.value})}
              style={{ width: '100%', padding: '12px', marginTop: '4px', borderRadius: '8px', border: '1px solid var(--border-color)' }}
            >
              <option value="recente">Aguda (Recentemente)</option>
              <option value="menos_1_ano">Menos de 1 ano</option>
              <option value="mais_1_ano">Mais de 1 ano (Crônica)</option>
            </select>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="card" style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center' }}>
          <h3>Tudo Pronto!</h3>
          <p style={{ textAlign: 'center', color: 'var(--text-secondary)', marginTop: '16px' }}>
            Baseado no seu perfil, criamos uma rotina de exercícios com segurança patelar e um plano calórico focado em emagrecimento leve.
          </p>
        </div>
      )}

      <button className="btn-primary" onClick={handleNext} disabled={loading} style={{ marginTop: 'auto', marginBottom: '20px' }}>
        {loading ? 'Criando perfil...' : (step < 3 ? 'Continuar' : 'Ir para o App')}
      </button>
    </div>
  );
};

export default Onboarding;
