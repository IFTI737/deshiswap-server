import type { GoogleGenAI } from '@google/genai' with { 'resolution-mode': 'import' };
import { z, ZodType } from 'zod';
import env from '../../config/env';
import { ERROR_CODES } from '../../constants/errorCodes';
import { AppError } from '../../utils/AppError';
import { ChatTurn } from './chat.validation';

export const EMBEDDING_SIZE = 768;
/** A visitor should not wait long for a model that does not answer. */
const TIMEOUT_MS = 9_000;
/** After an error, a model is skipped for this long. */
const REST_MS = 60_000;

interface GenerateInput<T> {
  instruction: string;
  turns: ChatTurn[];
  schema: ZodType<T>;
  /** Time (in ms) after which no new model is tried, because Vercel stops the function after 30 seconds. */
  deadline: number;
}

interface AiModel {
  name: string;
  isReady: boolean;
  generate: (input: { instruction: string; turns: ChatTurn[]; jsonSchema: unknown; timeout: number }) => Promise<string>;
}

let client: Promise<GoogleGenAI> | null = null;
const getGemini = () =>
  (client ??= import('@google/genai').then(({ GoogleGenAI }) => new GoogleGenAI({ apiKey: env.GEMINI_API_KEY })));

const gemini = (model: string): AiModel => ({
  name: model,
  isReady: Boolean(env.GEMINI_API_KEY),
  generate: async ({ instruction, turns, jsonSchema, timeout }) => {
    const ai = await getGemini();
    const interaction = await ai.interactions.create(
      {
        model,
        system_instruction: instruction,
        input: turns.map(({ role, text }) => ({
          type: role === 'user' ? ('user_input' as const) : ('model_output' as const),
          content: [{ type: 'text' as const, text }],
        })),
        response_format: { type: 'text', mime_type: 'application/json', schema: jsonSchema },
        generation_config: { temperature: 0.2, thinking_level: 'minimal', max_output_tokens: 1200 },
        // Google does not need to keep the conversation.
        store: false,
      },
      { timeout, maxRetries: 0 }
    );
    return interaction.output_text ?? '';
  },
});

const groq = (model: string): AiModel => ({
  name: model,
  isReady: Boolean(env.GROQ_API_KEY),
  generate: async ({ instruction, turns, jsonSchema, timeout }) => {
    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.GROQ_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages: [{ role: 'system', content: instruction }, ...turns.map(({ role, text }) => ({ role, content: text }))],
        response_format: { type: 'json_schema', json_schema: { name: 'answer', strict: true, schema: jsonSchema } },
        temperature: 0.2,
      }),
      signal: AbortSignal.timeout(timeout),
    });
    if (!response.ok) throw new Error(`Groq answered with status ${response.status}`);
    const body = (await response.json()) as { choices?: { message?: { content?: string } }[] };
    return body.choices?.[0]?.message?.content ?? '';
  },
});

/** Tried from top to bottom. */
const MODELS: AiModel[] = [gemini(env.GEMINI_AI_MODEL), gemini(env.GEMINI_BACKUP_MODEL), groq(env.GROQ_AI_MODEL)];
const restingUntil = new Map<string, number>();

/** Asks the first model that works for JSON, and checks the JSON before using it. */
const generateJson = async <T>({ instruction, turns, schema, deadline }: GenerateInput<T>): Promise<T> => {
  const { $schema: _unused, ...jsonSchema } = z.toJSONSchema(schema) as Record<string, unknown>;
  const ready = MODELS.filter((model) => model.isReady);
  const rested = ready.filter((model) => (restingUntil.get(model.name) ?? 0) < Date.now());

  for (const model of rested.length > 0 ? rested : ready) {
    const timeout = Math.min(TIMEOUT_MS, deadline - Date.now());
    if (timeout < 1_000) break;
    try {
      return schema.parse(JSON.parse(await model.generate({ instruction, turns, jsonSchema, timeout })));
    } catch (error) {
      restingUntil.set(model.name, Date.now() + REST_MS);
      console.error(`AI model ${model.name} failed:`, error instanceof Error ? error.message.slice(0, 200) : 'unknown error');
    }
  }
  throw new AppError(503, 'The assistant is busy right now. Please try again in a minute.', ERROR_CODES.AI_UNAVAILABLE);
};

const embedOne = async (text: string): Promise<number[]> => {
  const ai = await getGemini();
  const { embeddings } = await ai.models.embedContent({
    model: env.GEMINI_EMBEDDING_MODEL,
    contents: text,
    config: { outputDimensionality: EMBEDDING_SIZE, httpOptions: { timeout: TIMEOUT_MS } },
  });
  const values = embeddings?.[0]?.values;
  if (values?.length !== EMBEDDING_SIZE) throw new Error('The embedding has the wrong size');
  return values;
};

/** The two prefixes tell the embedding model which text is a question and which is a document. */
export const AiClient = {
  generateJson,
  embedQuery: (text: string) => embedOne(`task: search result | query: ${text}`),
  embedDocument: (title: string, text: string) => embedOne(`title: ${title} | text: ${text}`),
  canEmbed: Boolean(env.GEMINI_API_KEY),
};
