import React, { useState, useEffect, useRef } from 'react';
import { Send, Sparkles, Check } from 'lucide-react';
import { supabase } from '../../shared/lib/supabase';
import CircularProgress from '../../shared/components/CircularProgress';
import { generateDiet, analyzeMeal, type MealPlan } from '../../shared/lib/ai';

const Dieta: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'diary' | 'plan'>('diary');
  const [inputText, setInputText] = useState('');
  const [logs, setLogs] = useState<{ id: string, description: string, calories: number }[]>([]);
  const [saving, setSaving] = useState(false);
  const [maxCalories, setMaxCalories] = useState(1900);
  const [consumedCalories, setConsumedCalories] = useState(0);
  const [macros, setMacros] = useState({ protein: 0, carbs: 0, fat: 0 });
  const [dietPlan, setDietPlan] = useState<MealPlan[]>([]);
  
  const [chatMessages, setChatMessages] = useState<{ role: 'bot' | 'user', text: string }[]>([
    { role: 'bot', text: 'Bom dia! Me conta o que você comeu.' }
  ]);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetchUserData();
  }, []);

  const fetchUserData = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: profile } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single();

      if (profile) {
        setMaxCalories(profile.target_calories || 2000);
        if (profile.diet_plan && profile.diet_plan.length > 0) {
          setDietPlan(profile.diet_plan);
        }
      }

      // Buscar refeições de hoje
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      const { data: todayMeals } = await supabase
        .from('meals')
        .select('*')
        .eq('user_id', user.id)
        .gte('logged_at', today.toISOString())
        .order('logged_at', { ascending: false });

      if (todayMeals) {
        setLogs(todayMeals);
        
        let cals = 0;
        let prots = 0;
        let c = 0;
        let f = 0;
        todayMeals.forEach(meal => {
          cals += meal.calories || 0;
          prots += meal.protein_g || 0;
          c += meal.carbs_g || 0;
          f += meal.fat_g || 0;
        });
        
        setConsumedCalories(cals);
        setMacros({ protein: prots, carbs: c, fat: f });
      }
    } catch (error) {
      console.error('Erro ao buscar dados:', error);
    }
  };

  const handleSendMessage = async () => {
    if (!inputText.trim()) return;
    const userText = inputText;
    setInputText('');
    setSaving(true);

    // Add user message
    setChatMessages(prev => [...prev, { role: 'user', text: userText }]);

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const user = sessionData?.session?.user;
      if (!user) throw new Error("Usuário não autenticado");

      // Analisar refeição com IA real (substitui Math.random())
      setChatMessages(prev => [...prev, { role: 'bot', text: '⏳ Analisando sua refeição...' }]);
      const analysis = await analyzeMeal(userText);

      if (!analysis) {
        setChatMessages(prev => [...prev, { role: 'bot', text: 'Não consegui analisar. Descreva melhor a refeição (ex: "arroz e feijão com frango grelhado").' }]);
        setSaving(false);
        return;
      }

      const { data } = await supabase
        .from('meals')
        .insert([{
          user_id: user.id,
          name: analysis.name,
          description: userText,
          calories: analysis.calories,
          protein_g: analysis.protein_g,
          carbs_g: analysis.carbs_g,
          fat_g: analysis.fat_g
        }])
        .select()
        .single();

      if (data) {
        setLogs([data, ...logs]);
        setConsumedCalories(c => c + analysis.calories);
        setMacros(m => ({
          protein: m.protein + analysis.protein_g,
          carbs: m.carbs + analysis.carbs_g,
          fat: m.fat + analysis.fat_g
        }));
      }

      const confidenceNote = analysis.confidence === 'baixa'
        ? ' (estimativa com baixa confiança — tente descrever com mais detalhes)'
        : analysis.confidence === 'média'
        ? ' (estimativa por IA)'
        : '';

      // Remove "analisando" e adiciona resposta final
      setChatMessages(prev => [
        ...prev.filter(m => m.text !== '⏳ Analisando sua refeição...'),
        {
          role: 'bot',
          text: `✅ ${analysis.name}: ~${analysis.calories} kcal · ${analysis.protein_g.toFixed(0)}g proteína · ${analysis.carbs_g.toFixed(0)}g carbs · ${analysis.fat_g.toFixed(0)}g gordura${confidenceNote}`
        }
      ]);
      setSaving(false);

    } catch (err) {
      console.error("Erro ao salvar refeição:", err);
      setChatMessages(prev => prev.filter(m => m.text !== '⏳ Analisando sua refeição...'));
      setChatMessages(prev => [...prev, { role: 'bot', text: 'Desculpe, não consegui registrar isso. Tente novamente!' }]);
      setSaving(false);
    }
  };

  const handleGenerateDiet = async () => {
    setSaving(true);
    const plan = await generateDiet(maxCalories);
    if (plan) {
      const { data: sessionData } = await supabase.auth.getSession();
      const user = sessionData?.session?.user;
      if (user) {
        await supabase.from('profiles').update({ diet_plan: plan }).eq('id', user.id);
        setDietPlan(plan);
      }
    } else {
      alert("Erro ao gerar plano. Tente novamente.");
    }
    setSaving(false);
  };

  const handleConsumePlanMeal = async (meal: MealPlan) => {
    setSaving(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const user = sessionData?.session?.user;
      if (!user) throw new Error("Usuário não autenticado");

      const { data } = await supabase
        .from('meals')
        .insert([{
          user_id: user.id,
          name: meal.name,
          description: meal.name + ' (' + meal.description + ')',
          calories: meal.calories,
          protein_g: meal.protein_g,
          carbs_g: meal.carbs_g,
          fat_g: meal.fat_g
        }])
        .select()
        .single();

      if (data) {
        setLogs([data, ...logs]);
        setConsumedCalories(c => c + meal.calories);
        setMacros(m => ({ protein: m.protein + meal.protein_g, carbs: m.carbs + meal.carbs_g, fat: m.fat + meal.fat_g }));
        
        // Feed back to the chat for a good UX
        setChatMessages(prev => [...prev, { role: 'bot', text: `Excelente! Lancei o seu ${meal.name} no diário (${meal.calories} kcal).` }]);
        setActiveTab('diary'); // Volta pro diário pra ele ver o progresso
      }
    } catch(e) {
      console.error(e);
      alert('Erro ao lançar refeição.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ paddingBottom: '100px' }}>
      <header style={{ marginBottom: '24px' }}>
        <h1 style={{ fontSize: '28px', fontWeight: '800', letterSpacing: '-0.5px' }}>Sua alimentação</h1>
        <div style={{ display: 'flex', gap: '8px', marginTop: '16px' }}>
          <button 
            onClick={() => setActiveTab('diary')} 
            style={{ flex: 1, padding: '12px', borderRadius: '24px', border: 'none', background: activeTab === 'diary' ? 'var(--primary-color)' : 'var(--secondary-light)', color: activeTab === 'diary' ? '#fff' : 'var(--secondary-color)', fontWeight: 'bold', cursor: 'pointer', transition: 'all 0.2s' }}
          >
            Diário de Hoje
          </button>
          <button 
            onClick={() => setActiveTab('plan')} 
            style={{ flex: 1, padding: '12px', borderRadius: '24px', border: 'none', background: activeTab === 'plan' ? 'var(--primary-color)' : 'var(--secondary-light)', color: activeTab === 'plan' ? '#fff' : 'var(--secondary-color)', fontWeight: 'bold', cursor: 'pointer', transition: 'all 0.2s' }}
          >
            Meu Plano Fixo
          </button>
        </div>
      </header>
      
      {activeTab === 'diary' && (
        <>
          {/* Dashboard Macros */}
          <div className="card" style={{ padding: '24px', marginBottom: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '32px' }}>
              <h3 style={{ fontSize: '16px', fontWeight: 'bold' }}>Hoje</h3>
              <span style={{ fontSize: '14px', color: 'var(--text-secondary)' }}>meta {maxCalories} kcal</span>
            </div>
            
            {/* Calorias (Main) */}
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '40px' }}>
              <CircularProgress 
                percentage={(consumedCalories / maxCalories) * 100} 
                color="var(--primary-color)" 
                size={160} 
                strokeWidth={14}
                label={<span><strong>{consumedCalories}</strong> kcal</span>}
                sublabel="Calorias"
              />
            </div>

            {/* Outros Macros */}
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0 8px' }}>
              {[
                { name: 'Proteínas', value: Math.round(macros.protein), max: Math.round((maxCalories*0.3)/4), color: '#74A587' },
                { name: 'Carbos', value: Math.round(macros.carbs), max: Math.round((maxCalories*0.4)/4), color: '#4A72B2' },
                { name: 'Gorduras', value: Math.round(macros.fat), max: Math.round((maxCalories*0.3)/9), color: '#E59B54' },
              ].map(macro => (
                <CircularProgress 
                  key={macro.name}
                  percentage={(macro.value / macro.max) * 100} 
                  color={macro.color} 
                  size={80} 
                  strokeWidth={8}
                  label={<span><strong>{macro.value}</strong>g</span>}
                  sublabel={macro.name}
                />
              ))}
            </div>
          </div>

          {/* Input Area */}
          <div className="card" style={{ padding: '12px 16px', display: 'flex', gap: '12px', alignItems: 'center', marginBottom: '24px' }}>
            <input 
              type="text" 
              value={inputText}
              onChange={e => setInputText(e.target.value)}
              disabled={saving}
              placeholder="O que você comeu solto?"
              style={{ flex: 1, border: 'none', outline: 'none', background: 'transparent', fontSize: '14px' }}
              onKeyPress={e => e.key === 'Enter' && handleSendMessage()}
            />
            <button 
              onClick={handleSendMessage}
              disabled={saving || !inputText.trim()}
              style={{ 
                width: '40px', height: '40px', borderRadius: '50%', border: 'none', 
                backgroundColor: inputText.trim() ? 'var(--primary-color)' : 'var(--border-color)', 
                color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center',
                cursor: inputText.trim() ? 'pointer' : 'default', transition: 'background-color 0.2s'
              }}
            >
              <Send size={18} style={{ marginLeft: '2px' }} />
            </button>
          </div>

          {/* Chat History */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginBottom: '32px' }}>
            {chatMessages.map((msg, idx) => (
              <div key={idx} style={{ 
                display: 'flex', 
                justifyContent: msg.role === 'user' ? 'flex-end' : 'flex-start'
              }}>
                <div style={{ 
                  maxWidth: '85%', padding: '16px', borderRadius: '20px',
                  backgroundColor: msg.role === 'user' ? 'var(--primary-color)' : '#fff',
                  color: msg.role === 'user' ? '#fff' : 'var(--text-primary)',
                  boxShadow: msg.role === 'user' ? 'none' : '0 4px 12px rgba(0,0,0,0.03)',
                  border: msg.role === 'user' ? 'none' : '1px solid var(--border-color)',
                  borderBottomRightRadius: msg.role === 'user' ? '4px' : '20px',
                  borderBottomLeftRadius: msg.role === 'bot' ? '4px' : '20px',
                  position: 'relative'
                }}>
                  {msg.role === 'bot' && (
                    <Sparkles size={16} color="var(--secondary-color)" style={{ position: 'absolute', top: '16px', left: '16px' }} />
                  )}
                  <p style={{ margin: 0, fontSize: '14px', lineHeight: '1.5', paddingLeft: msg.role === 'bot' ? '28px' : '0' }}>
                    {msg.text}
                  </p>
                </div>
              </div>
            ))}
            {saving && (
              <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
                <div style={{ padding: '16px', borderRadius: '20px', backgroundColor: '#fff', border: '1px solid var(--border-color)' }}>
                  <div style={{ display: 'flex', gap: '4px', alignItems: 'center', paddingLeft: '8px' }}>
                    <div style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: 'var(--text-secondary)', animation: 'pulse 1.5s infinite' }} />
                    <div style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: 'var(--text-secondary)', animation: 'pulse 1.5s infinite 0.2s' }} />
                    <div style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: 'var(--text-secondary)', animation: 'pulse 1.5s infinite 0.4s' }} />
                  </div>
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Lista de Refeições */}
          <div className="card" style={{ padding: '0' }}>
            {logs.length > 0 ? logs.map((log, idx) => (
              <div key={log.id} style={{ 
                padding: '16px 20px', 
                borderBottom: idx < logs.length - 1 ? '1px solid var(--border-color)' : 'none',
                display: 'flex', justifyContent: 'space-between', alignItems: 'center'
              }}>
                <div>
                  <h4 style={{ fontSize: '14px', fontWeight: 'bold', margin: '0 0 4px 0' }}>Refeição {logs.length - idx}</h4>
                  <p style={{ fontSize: '12px', color: 'var(--text-secondary)', margin: 0 }}>{log.description}</p>
                </div>
                <span style={{ fontSize: '14px', fontWeight: 'bold', color: 'var(--text-secondary)' }}>{log.calories} kcal</span>
              </div>
            )) : (
              <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-secondary)' }}>
                <p style={{ fontSize: '14px' }}>Nenhuma refeição registrada hoje.</p>
              </div>
            )}
          </div>
        </>
      )}

      {activeTab === 'plan' && (
        <div>
          {dietPlan.length === 0 ? (
            <div style={{ textAlign: 'center', marginTop: '48px' }}>
              <div style={{ width: '80px', height: '80px', borderRadius: '50%', backgroundColor: 'var(--secondary-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 24px auto' }}>
                <Sparkles size={32} color="var(--secondary-color)" />
              </div>
              <h2 style={{ fontSize: '20px', fontWeight: 'bold', marginBottom: '12px' }}>Crie seu Cardápio Fixo</h2>
              <p style={{ color: 'var(--text-secondary)', fontSize: '14px', marginBottom: '32px', lineHeight: '1.5' }}>
                Podemos usar IA para gerar um cardápio completo, dividido por refeições, focado no seu objetivo de {maxCalories} kcal diárias.
              </p>
              <button
                onClick={handleGenerateDiet}
                disabled={saving}
                style={{ width: '100%', padding: '16px', borderRadius: '28px', backgroundColor: 'var(--primary-color)', color: '#fff', fontSize: '16px', fontWeight: 'bold', border: 'none', cursor: 'pointer', boxShadow: '0 8px 24px rgba(37,99,235,0.3)' }}
              >
                {saving ? 'Gerando Plano com IA...' : 'Gerar Plano Alimentar'}
              </button>
            </div>
          ) : (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
                <h2 style={{ fontSize: '18px', fontWeight: 'bold' }}>Plano de {maxCalories} kcal</h2>
                <button onClick={handleGenerateDiet} disabled={saving} style={{ background: 'transparent', border: 'none', color: 'var(--primary-color)', fontWeight: 'bold', cursor: 'pointer', fontSize: '14px' }}>
                  {saving ? 'Gerando...' : 'Regerar'}
                </button>
              </div>

              {dietPlan.map((meal) => (
                <div key={meal.id} className="card" style={{ padding: '20px', marginBottom: '16px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
                    <h3 style={{ fontSize: '16px', fontWeight: 'bold', margin: 0 }}>{meal.name}</h3>
                    <span style={{ fontSize: '14px', fontWeight: 'bold', color: 'var(--text-secondary)' }}>{meal.calories} kcal</span>
                  </div>
                  <p style={{ fontSize: '14px', color: 'var(--text-secondary)', lineHeight: '1.5', marginBottom: '16px' }}>
                    {meal.description}
                  </p>
                  
                  <div style={{ display: 'flex', gap: '12px', marginBottom: '24px' }}>
                    <div style={{ flex: 1, backgroundColor: '#f8fafc', padding: '8px', borderRadius: '8px', textAlign: 'center' }}>
                      <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Prot</div>
                      <div style={{ fontSize: '14px', fontWeight: 'bold', color: '#74A587' }}>{meal.protein_g}g</div>
                    </div>
                    <div style={{ flex: 1, backgroundColor: '#f8fafc', padding: '8px', borderRadius: '8px', textAlign: 'center' }}>
                      <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Carb</div>
                      <div style={{ fontSize: '14px', fontWeight: 'bold', color: '#4A72B2' }}>{meal.carbs_g}g</div>
                    </div>
                    <div style={{ flex: 1, backgroundColor: '#f8fafc', padding: '8px', borderRadius: '8px', textAlign: 'center' }}>
                      <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Gord</div>
                      <div style={{ fontSize: '14px', fontWeight: 'bold', color: '#E59B54' }}>{meal.fat_g}g</div>
                    </div>
                  </div>

                  <button 
                    onClick={() => handleConsumePlanMeal(meal)}
                    disabled={saving}
                    style={{ width: '100%', padding: '12px', borderRadius: '16px', border: '1px solid var(--primary-color)', backgroundColor: 'transparent', color: 'var(--primary-color)', fontWeight: 'bold', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', cursor: 'pointer', transition: 'all 0.2s' }}
                  >
                    <Check size={18} />
                    Comi isso hoje
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      
    </div>
  );
};

export default Dieta;
