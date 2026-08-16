import { describe, it, expect } from 'vitest';
import { generateSafeWorkout, EXERCISE_DATABASE } from '../exercises';

describe('Lógica Clínica: generateSafeWorkout', () => {
  it('Deve restringir severamente (apenas baixo impacto e específicos) quando dor > 5', () => {
    const exercises = generateSafeWorkout(7); // Dor alta
    
    // Tem que ter ao menos 1 (pra não ficar vazio), mas todos têm que ser low impact
    expect(exercises.length).toBeGreaterThan(0);
    exercises.forEach(ex => {
      expect(ex.patellarImpact).toBe('low');
      // No código atual a regra dor > 5 restringe a e1 (Wall Sit) ou e6 (Bicicleta)
      expect(['e1', 'e6']).toContain(ex.id);
    });
  });

  it('Deve liberar cadeias fechadas de baixo impacto quando dor média (3-5)', () => {
    const exercises = generateSafeWorkout(4); // Dor média
    
    expect(exercises.length).toBeGreaterThan(0);
    exercises.forEach(ex => {
      // Não pode haver exercícios de impacto alto nem médio
      expect(ex.patellarImpact).toBe('low');
    });
  });

  it('Deve liberar exercícios de impacto médio (e bloquear alto) quando dor baixa (< 3)', () => {
    const exercises = generateSafeWorkout(1); // Dor baixa
    
    expect(exercises.length).toBeGreaterThan(0);
    
    // Verifica se algum de médio impacto foi incluído na lista devolvida
    const hasMediumImpact = exercises.some(ex => ex.patellarImpact === 'medium');
    expect(hasMediumImpact).toBe(true);
    
    // NENHUM pode ser alto impacto
    exercises.forEach(ex => {
      expect(ex.patellarImpact).not.toBe('high');
    });
  });
});
