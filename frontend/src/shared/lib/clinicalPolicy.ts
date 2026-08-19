/**
 * Política clínica centralizada do KneeHealth.
 *
 * FONTE ÚNICA DE VERDADE para todos os limites relacionados à dor.
 * Não duplicar esses valores em outros arquivos.
 */

/** Limiar acima do qual a atividade física é contraindicada sem avaliação médica. */
export const CLINICAL_PAIN_THRESHOLD = 6;

/** Retorna true se o nível de dor é considerado severo (contraindicação). */
export const isPainSevere = (level: number): boolean => level > CLINICAL_PAIN_THRESHOLD;

/** Retorna true se a dor é moderada (requer adaptações significativas). */
export const isPainModerate = (level: number): boolean => level > 2 && level <= CLINICAL_PAIN_THRESHOLD;

/** Retorna true se a dor é leve (permite progressão cuidadosa). */
export const isPainMild = (level: number): boolean => level <= 2;

/** Descrição textual do nível de risco para exibição na UI. */
export const getPainRiskLabel = (level: number): string => {
  if (isPainSevere(level)) return 'Severa — Consulte um médico';
  if (isPainModerate(level)) return 'Moderada — Apenas exercícios adaptados';
  return 'Leve — Progressão cuidadosa permitida';
};
