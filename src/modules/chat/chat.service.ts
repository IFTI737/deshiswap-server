import { z } from 'zod';
import { Category } from '../category/category.model';
import { LISTING_CONDITIONS } from '../listing/listing.model';
import { AiClient } from './ai.client';
import { hasUnknownNumbers } from './chat.guard';
import { recommendPrompt, understandPrompt } from './chat.prompts';
import { ChatMessageInput, ChatTurn } from './chat.validation';
import { FoundListing, searchListings } from './listing.search';

/** Vercel stops the function after 30 seconds. */
const TIME_LIMIT_MS = 25_000;
const MAX_PICKS = 4;

const recommendSchema = z.object({ reply: z.string(), picks: z.array(z.number()), suggestions: z.array(z.string()) });

const understandSchema = (slugs: string[]) =>
  z.object({
    language: z.enum(['English', 'Bangla', 'Banglish']),
    needsListings: z.boolean(),
    reply: z.string(),
    search: z.object({
      query: z.string(),
      category: z.enum(['any', ...slugs]),
      conditions: z.array(z.enum(LISTING_CONDITIONS)),
      minPrice: z.number(),
      maxPrice: z.number(),
      location: z.string(),
      sort: z.enum(['best-match', 'cheapest', 'most-expensive', 'newest']),
    }),
    suggestions: z.array(z.string()),
  });

const cleanSuggestions = (suggestions: string[]) =>
  [...new Set(suggestions.map((text) => text.trim()).filter((text) => text && text.length <= 80))].slice(0, 3);

/** Used when the AI wrote a number that is not in our data. Every fact here comes from the database. */
const safeReply = (listings: FoundListing[]) =>
  listings.length > 0
    ? `I found ${listings.length === 1 ? 'one listing' : `${listings.length} listings`} that may fit. Please open the cards below for the exact price and details.`
    : 'I could not find a matching product right now. Try another price, place or product name.';

/**
 * RAG in three steps:
 *   1. understand: the AI turns the message into a search (or answers from the FAQ)
 *   2. retrieve:   MongoDB finds real, available listings
 *   3. generate:   the AI recommends from those listings only, and the server checks the answer
 */
const answer = async ({ message, history }: ChatMessageInput) => {
  const deadline = Date.now() + TIME_LIMIT_MS;
  const turns: ChatTurn[] = [...history, { role: 'user', text: message }];
  const categories = await Category.find({ isActive: true }).select('name slug description').lean();

  const plan = await AiClient.generateJson({
    instruction: understandPrompt(categories),
    turns,
    schema: understandSchema(categories.map(({ slug }) => slug)),
    deadline,
  });
  const userTexts = turns.filter(({ role }) => role === 'user').map(({ text }) => text);

  if (!plan.needsListings && plan.reply.trim()) {
    const isSafe = !hasUnknownNumbers(plan.reply, [], userTexts);
    return {
      reply: isSafe ? plan.reply.trim() : 'I am not sure about that. Please check the listing or the terms page for the exact details.',
      listings: [],
      suggestions: cleanSuggestions(plan.suggestions),
    };
  }

  const { search } = plan;
  const { exact, near } = await searchListings({
    query: search.query.trim().slice(0, 200),
    category: search.category === 'any' ? null : search.category,
    conditions: [...new Set(search.conditions)],
    minPrice: search.minPrice > 0 ? search.minPrice : null,
    maxPrice: search.maxPrice > 0 ? search.maxPrice : null,
    location: search.location.trim().slice(0, 60) || null,
    sort: search.sort,
  });

  const listings = [...exact, ...near];
  const result = await AiClient.generateJson({
    instruction: recommendPrompt(exact, near, plan.language),
    turns,
    schema: recommendSchema,
    deadline,
  });

  // The AI returns only numbers. The cards themselves come straight from the database.
  const picks = [...new Set(result.picks)].flatMap((number) => listings[number - 1] ?? []).slice(0, MAX_PICKS);
  const reply = result.reply.trim();
  const isSafe = reply && !hasUnknownNumbers(reply, listings, userTexts);

  return { reply: isSafe ? reply : safeReply(picks), listings: picks, suggestions: cleanSuggestions(result.suggestions) };
};

export const ChatService = { answer };
