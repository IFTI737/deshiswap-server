import { createHash } from 'node:crypto';
import env from '../../config/env';
import { Category } from '../category/category.model';
import { IListing, Listing } from '../listing/listing.model';
import { AiClient, EMBEDDING_SIZE } from './ai.client';

export const VECTOR_INDEX = 'listing_vector';
export const TEXT_INDEX = 'listing_text';

type IndexedListing = Pick<IListing, '_id' | 'title' | 'description' | 'categoryId'>;

const hashOf = (text: string) => createHash('sha256').update(`${env.GEMINI_EMBEDDING_MODEL}|${text}`).digest('hex');

/** Saves the meaning of each listing. A listing whose text did not change costs nothing. */
const updateEmbeddings = async (listings: IndexedListing[]): Promise<number> => {
  const categories = new Map((await Category.find().select('name').lean()).map(({ _id, name }) => [_id.toString(), name]));
  let updated = 0;

  for (const { _id, title, description, categoryId } of listings) {
    const text = `Category: ${categories.get(categoryId.toString()) ?? 'Other'}. ${description}`;
    const embeddingHash = hashOf(`${title}|${text}`);
    if (await Listing.exists({ _id, embeddingHash })) continue;

    const embedding = await AiClient.embedDocument(title, text);
    await Listing.updateOne({ _id }, { $set: { embedding, embeddingHash } }, { timestamps: false });
    updated += 1;
  }
  return updated;
};

/** Called when an admin approves a listing. Approving must work even when the AI service does not. */
const refresh = async (listings: IndexedListing[]): Promise<void> => {
  if (!AiClient.canEmbed) return;
  try {
    await updateEmbeddings(listings);
  } catch (error) {
    console.error('Could not index a listing for the assistant:', error instanceof Error ? error.message.slice(0, 200) : error);
  }
};

/** Creates the two MongoDB search indexes when they are missing. */
const createSearchIndexes = async (): Promise<string[]> => {
  const existing = new Set((await Listing.collection.listSearchIndexes().toArray()).map(({ name }) => name));
  const indexes = [
    {
      name: VECTOR_INDEX,
      type: 'vectorSearch',
      definition: {
        fields: [
          { type: 'vector', path: 'embedding', numDimensions: EMBEDDING_SIZE, similarity: 'cosine' },
          ...['status', 'isDeleted', 'isHidden', 'categoryId', 'condition', 'price'].map((path) => ({ type: 'filter', path })),
        ],
      },
    },
    {
      name: TEXT_INDEX,
      type: 'search',
      definition: {
        mappings: { dynamic: false, fields: { title: { type: 'string' }, description: { type: 'string' } } },
      },
    },
  ].filter(({ name }) => !existing.has(name));

  if (indexes.length > 0) await Listing.collection.createSearchIndexes(indexes);
  return indexes.map(({ name }) => name);
};

export const ListingIndex = { refresh, updateEmbeddings, createSearchIndexes };
