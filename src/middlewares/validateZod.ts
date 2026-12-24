import { ZodType } from 'zod';
import { InputValidator } from './validateRequest';

/** Lets validateRequest use a Zod schema. */
export const zodValidator = <T>(schema: ZodType<T>): InputValidator<T> => {
  return (input) => {
    const result = schema.safeParse(input ?? {});

    if (!result.success) {
      return {
        success: false,
        details: result.error.issues.map((issue) => ({
          field: issue.path.length > 0 ? issue.path.join('.') : 'body',
          message: issue.message,
        })),
      };
    }

    return { success: true, data: result.data };
  };
};
