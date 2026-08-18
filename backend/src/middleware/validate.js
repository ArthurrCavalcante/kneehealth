import { z } from 'zod';

export const validateRequest = (schema) => {
  return (req, res, next) => {
    try {
      schema.parse(req.body);
      next();
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({
          error: 'Dados inválidos',
          details: error.errors.map(err => ({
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
  equipment: z.string().min(1),
  duration: z.string().min(1),
  focus: z.string().optional()
});

export const swapExerciseSchema = z.object({
  currentExercise: z.string().min(1),
  painLevel: z.number().min(0).max(10)
});

export const generateDietSchema = z.object({
  targetCalories: z.number().min(1000).max(5000)
});
