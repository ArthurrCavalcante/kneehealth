import '../config/env.js';
import { z } from 'zod';

export const validateRequest = (schema) => {
  return (req, res, next) => {
    try {
      schema.parse(req.body);
      next();
    } catch (error) {
      if (error instanceof z.ZodError) {
        // Zod 4 usa error.issues, Zod 3 usa error.errors — suportamos ambos
        const issues = error.issues || error.errors || [];
        return res.status(400).json({
          error: 'Dados inválidos',
          details: issues.map(err => ({
            field: err.path.join('.'),
            message: err.message
          }))
        });
      }
      return res.status(500).json({ error: 'Erro de validação interno' });
    }
  };
};

// Esquemas de validação
export const generateWorkoutSchema = z.object({
  painLevel: z.number().min(0).max(10),
  equipment: z.string().min(1).max(200),
  duration: z.string().min(1).max(20),
  focus: z.string().max(200).optional()
});

export const swapExerciseSchema = z.object({
  currentExercise: z.string().min(1).max(200),
  painLevel: z.number().min(0).max(10)
});

export const generateDietSchema = z.object({
  targetCalories: z.number().min(1000).max(5000)
});

export const analyzeMealSchema = z.object({
  description: z.string().min(2).max(500)
});
