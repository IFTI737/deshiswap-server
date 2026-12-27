/**
 * Prepares the database for the AI assistant: saves the meaning (embedding) of every
 * live listing and creates the two MongoDB search indexes. Safe to run again.
 *
 *   npm run ai-setup
 */

import { connectDB, disconnectDB } from '../config/db';
import { AiClient } from '../modules/chat/ai.client';
import { ListingIndex, TEXT_INDEX, VECTOR_INDEX } from '../modules/chat/listing.index';
import { publicListingFilter } from '../modules/listing/listing.filter';
import { Listing } from '../modules/listing/listing.model';

const wait = (seconds: number) => new Promise((resolve) => setTimeout(resolve, seconds * 1000));

const waitForIndexes = async () => {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const indexes = (await Listing.collection.listSearchIndexes().toArray()) as { name: string; queryable?: boolean }[];
    const ready = indexes.filter(({ name, queryable }) => [TEXT_INDEX, VECTOR_INDEX].includes(name) && queryable);
    if (ready.length === 2) return true;
    await wait(3);
  }
  return false;
};

const main = async () => {
  if (!AiClient.canEmbed) throw new Error('Set GEMINI_API_KEY in .env first');
  await connectDB();

  const listings = await Listing.find(publicListingFilter()).select('title description categoryId').lean();
  console.log(`Reading ${listings.length} live listings...`);
  console.log(`Embeddings updated: ${await ListingIndex.updateEmbeddings(listings)}`);

  const created = await ListingIndex.createSearchIndexes();
  console.log(created.length > 0 ? `Search indexes created: ${created.join(', ')}` : 'Search indexes were already there');
  console.log('Waiting until MongoDB has built the indexes...');
  console.log((await waitForIndexes()) ? 'Done. The assistant is ready.' : 'MongoDB is still building. Check Atlas Search in a few minutes.');
};

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(disconnectDB);
