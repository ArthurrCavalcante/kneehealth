import { describe, it, expect } from 'vitest';
import request from 'supertest';
import app from '../index.js';

describe('Integração de Rotas (API)', () => {
  it('GET /api/external-exercises deve buscar do catálogo e retornar 200', async () => {
    const res = await request(app).get('/api/external-exercises?search=squat');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('results');
    expect(Array.isArray(res.body.results)).toBe(true);
  });
  
  it('POST /api/generate-workout deve retornar JSON estruturado com status 200 (ou 500 se fallback)', async () => {
    // Guarda o valor atual
    const tempKey = process.env.GEMINI_API_KEY;
    
    // Testa com chave inválida/vazia para cair no Catch e garantir o Fallback de segurança (muito importante clinicamente)
    process.env.GEMINI_API_KEY = '';

    const res = await request(app)
      .post('/api/generate-workout')
      .send({ painLevel: 8, equipment: 'nenhum', duration: '30m' });

    // O catch no nosso app retorna 500 mas com um JSON válido de treino
    expect(res.status).toBe(500); 
    expect(res.body).toHaveProperty('workout_name');
    expect(res.body.workout_name).toContain('Fallback');
    expect(res.body).toHaveProperty('exercises');

    // Restaura
    process.env.GEMINI_API_KEY = tempKey;
  });
});
