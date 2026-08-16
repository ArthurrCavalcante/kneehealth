export interface Exercise {
  id: string;
  name: string;
  type: 'strength' | 'cardio' | 'mobility';
  chain: 'closed' | 'open' | 'na'; // cadeia fechada / aberta
  patellarImpact: 'low' | 'medium' | 'high'; // impacto na articulação patelofemoral
  maxFlexionDegrees: number; // ex: 90 para não descer muito, 45 para algo seguro, 180 para livre
}

export const EXERCISE_DATABASE: Exercise[] = [
  {
    id: 'e1',
    name: 'Agachamento Isométrico na Parede (Wall Sit)',
    type: 'strength',
    chain: 'closed',
    patellarImpact: 'low',
    maxFlexionDegrees: 60
  },
  {
    id: 'e2',
    name: 'Step-up baixo',
    type: 'strength',
    chain: 'closed',
    patellarImpact: 'low',
    maxFlexionDegrees: 45
  },
  {
    id: 'e3',
    name: 'Elevação Pélvica',
    type: 'strength',
    chain: 'closed',
    patellarImpact: 'low',
    maxFlexionDegrees: 180
  },
  {
    id: 'e4',
    name: 'Cadeira Extensora (Arco Final 30°-0°)',
    type: 'strength',
    chain: 'open',
    patellarImpact: 'medium',
    maxFlexionDegrees: 30
  },
  {
    id: 'e5',
    name: 'Cadeira Extensora (Completa)',
    type: 'strength',
    chain: 'open',
    patellarImpact: 'high',
    maxFlexionDegrees: 90
  },
  {
    id: 'e6',
    name: 'Bicicleta Ergométrica (Banco Alto)',
    type: 'cardio',
    chain: 'closed',
    patellarImpact: 'low',
    maxFlexionDegrees: 70
  }
];

export const generateSafeWorkout = (painLevel: number): Exercise[] => {
  // Regra baseada na dor reportada.
  // Se dor alta (> 5), apenas isometricos e cardio de baixo impacto.
  // Se dor média (3-5), adicionar mobilidade e cadeia fechada controlada.
  // Se dor baixa (< 3), permite progressão cuidadosa.
  
  if (painLevel > 5) {
    return EXERCISE_DATABASE.filter(e => e.patellarImpact === 'low' && (e.id === 'e1' || e.id === 'e6'));
  }
  
  if (painLevel > 2) {
    return EXERCISE_DATABASE.filter(e => e.patellarImpact === 'low');
  }

  // Pain < 2, allows medium impact cautiously
  return EXERCISE_DATABASE.filter(e => e.patellarImpact !== 'high');
};
