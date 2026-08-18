import { useQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';

export const useDashboardData = () => {
  return useQuery({
    queryKey: ['dashboardData'],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Não autenticado');

      // Puxar perfil
      const { data: profileData, error: profileError } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single();
        
      if (profileError || !profileData) throw new Error('Perfil não encontrado');

      // Calcular calorias
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      const { data: mealsData } = await supabase
        .from('meals')
        .select('calories')
        .eq('user_id', user.id)
        .gte('logged_at', today.toISOString());
        
      const caloriesConsumed = mealsData ? mealsData.reduce((acc, curr) => acc + curr.calories, 0) : 0;
      
      // Histórico de dor
      const { data: painLogs } = await supabase
        .from('pain_logs')
        .select('pain_level, logged_at')
        .eq('user_id', user.id)
        .order('logged_at', { ascending: false })
        .limit(7);

      let painHistory: { name: string; dor: number }[] = [];
      if (painLogs && painLogs.length > 0) {
        const days = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
        painHistory = painLogs
          .reverse()
          .map((log) => ({
            name: days[new Date(log.logged_at).getDay()],
            dor: log.pain_level,
          }));
      } else {
        painHistory = [{ name: 'Hoje', dor: profileData?.pain_level_avg || 3 }];
      }

      return {
        user,
        profile: profileData,
        caloriesConsumed,
        painHistory,
      };
    },
    staleTime: 1000 * 60 * 5, // 5 minutos de cache
  });
};
