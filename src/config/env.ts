import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ quiet: true });

const optionalText = z
  .string()
  .trim()
  .optional()
  .transform((value) => value || undefined);

/** Accepts "example.com", "https://example.com/" and so on, and returns a clean origin. */
const toOrigin = (value: string): string => {
  const withProtocol = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  return withProtocol.replace(/\/+$/, '');
};

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  SERVER_URL: z.string().trim().min(1).default('http://localhost:5000').transform(toOrigin),
  CLIENT_URL: z
    .string()
    .trim()
    .min(1)
    .default('http://localhost:3000')
    .transform((value) =>
      value
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean)
        .map(toOrigin)
    ),
  DB_URI: z.string({ error: 'is required' }).trim().min(1, 'is required'),
  BETTER_AUTH_URL: z.string().trim().min(1).default('http://localhost:3000').transform(toOrigin),
  STRIPE_SECRET_KEY: optionalText,
  STRIPE_WEBHOOK_SECRET: optionalText,
  IMGBB_API_KEY: optionalText,
  GEMINI_API_KEY: optionalText,
  GEMINI_AI_MODEL: optionalText.transform((value) => value ?? 'gemini-3.5-flash-lite'),
  GEMINI_BACKUP_MODEL: optionalText.transform((value) => value ?? 'gemini-3.1-flash-lite'),
  GEMINI_EMBEDDING_MODEL: optionalText.transform((value) => value ?? 'gemini-embedding-2'),
  GROQ_API_KEY: optionalText,
  GROQ_AI_MODEL: optionalText.transform((value) => value ?? 'openai/gpt-oss-120b'),
  SEED_PASSWORD: optionalText,
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  // Only names and reasons are printed, never the values.
  const issues = parsed.error.issues.map((issue) => ` - ${issue.path.join('.')}: ${issue.message}`);
  throw new Error(`Invalid environment configuration:\n${issues.join('\n')}`);
}

const env = parsed.data;

export default env;
