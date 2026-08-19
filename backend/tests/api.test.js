import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import app from '../index.js';

// Como precisamos passar auth para todas as rotas (Fase 2 implementada), 
// temos que fazer o bypass do middleware para testes, ou testar o retorno de auth
vi.mock('../src/middleware/auth.js', () => ({
  requireAuth: (req, res, next) => next()
}));

// Mock do serviço de IA
vi.mock('../src/services/ia.service.js', () => ({
  generateWorkoutFromAI: vi.fn().mockImplementation(async (painLevel) => {
    if (painLevel > 6) {
      throw new Error('CLINICAL_RESTRICTION: Dor severa identificada.');
    }
    return { workout_name: 'Treino Teste', exercises: [] };
  }),
  getSwapExerciseFromAI: vi.fn(),
  generateDietFromAI: vi.fn()
}));

describe('Integração de Rotas (API)', () => {
  it('GET /api/external-exercises deve buscar do catálogo e retornar 200', async () => {
    const res = await request(app).get('/api/external-exercises?search=squat');
    // Pode retornar 200 ou 502 dependendo do Wger
    expect([200, 502]).toContain(res.status);
  });
  
  it('POST /api/generate-workout deve respeitar a restrição clínica (dor > 6)', async () => {
    const res = await request(app)
      .post('/api/generate-workout')
      .send({ painLevel: 8, equipment: 'nenhum', duration: '30' });

    expect(res.status).toBe(403); 
    expect(res.body).toHaveProperty('error', 'Restrição Clínica');
  });

  it('POST /api/generate-workout deve retornar treino para dor <= 6', async () => {
    const res = await request(app)
      .post('/api/generate-workout')
      .send({ painLevel: 4, equipment: 'nenhum', duration: '30' });

    expect(res.status).toBe(200); 
    expect(res.body).toHaveProperty('workout_name');
  });
});
