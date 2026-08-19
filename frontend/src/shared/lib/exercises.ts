import { CLINICAL_PAIN_THRESHOLD } from './clinicalPolicy';

export interface Exercise {
  id: string;
  name: string;
  type: 'strength' | 'cardio' | 'mobility';
  chain: 'closed' | 'open' | 'na'; // cadeia fechada / aberta
  patellarImpact: 'low' | 'medium' | 'high'; // impacto na articulação patelofemoral
  maxFlexionDegrees: number;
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
  // Fonte única: CLINICAL_PAIN_THRESHOLD (de clinicalPolicy.ts)
  // Dor severa (> threshold): apenas isométricos/cardio de baixo impacto
  // Dor moderada (3 - threshold): cadeia fechada controlada
  // Dor leve (< 3): progressão cuidadosa

  if (painLevel > CLINICAL_PAIN_THRESHOLD) {
    return EXERCISE_DATABASE.filter(e => e.patellarImpact === 'low' && (e.id === 'e1' || e.id === 'e6'));
  }

  if (painLevel > 2) {
    return EXERCISE_DATABASE.filter(e => e.patellarImpact === 'low');
  }

  // Dor < 2: permite impacto médio com cautela
  return EXERCISE_DATABASE.filter(e => e.patellarImpact !== 'high');
};
