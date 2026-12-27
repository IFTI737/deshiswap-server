import { QueryFilter, Types } from 'mongoose';
import { searchRegex } from '../../utils/pagination';
import { Category } from '../category/category.model';
import { publicListingFilter } from '../listing/listing.filter';
import { IListing, Listing, ListingCondition } from '../listing/listing.model';
import { AiClient } from './ai.client';
import { TEXT_INDEX, VECTOR_INDEX } from './listing.index';

export interface ListingWish {
  /** What the visitor is looking for, in English. */
  query: string;
  category: string | null;
  conditions: ListingCondition[];
  minPrice: number | null;
  maxPrice: number | null;
  location: string | null;
  sort: 'best-match' | 'cheapest' | 'most-expensive' | 'newest';
}

export type FoundListing = Pick<
  IListing,
  '_id' | 'title' | 'description' | 'images' | 'price' | 'condition' | 'location' | 'isFeatured' | 'views' | 'createdAt'
> & { categoryId: { _id: Types.ObjectId; name: string; slug: string } | null };

const CANDIDATES = 20;
const MAX_RESULTS = 8;

const SORTS = {
  'best-match': { isFeatured: -1, views: -1, _id: -1 },
  cheapest: { price: 1, _id: -1 },
  'most-expensive': { price: -1, _id: -1 },
  newest: { createdAt: -1, _id: -1 },
} as const;

/** The exact part of a wish. The AI never decides this; MongoDB does. */
const buildFilters = async (wish: ListingWish) => {
  const category = wish.category ? await Category.findOne({ slug: wish.category, isActive: true }).select('_id').lean() : null;
  const indexed = {
    ...publicListingFilter(),
    ...(category ? { categoryId: category._id } : {}),
    ...(wish.conditions.length > 0 ? { condition: { $in: wish.conditions } } : {}),
    ...(wish.minPrice !== null || wish.maxPrice !== null
      ? {
          price: {
            ...(wish.minPrice !== null ? { $gte: wish.minPrice } : {}),
            ...(wish.maxPrice !== null ? { $lte: wish.maxPrice } : {}),
          },
        }
      : {}),
  };
  const all: QueryFilter<IListing> = {
    ...indexed,
    ...(wish.location ? { location: searchRegex(wish.location) } : {}),
    // A product that somebody is paying for right now is not available.
    $or: [{ reservedUntil: null }, { reservedUntil: { $lte: new Date() } }],
  };
  return { indexed, all };
};

/** Finds listings with a similar meaning, even when no word is the same. */
const searchByMeaning = async (vector: Promise<number[]>, indexed: object, all: object): Promise<Types.ObjectId[]> => {
  const queryVector = await vector;
  const rows = await Listing.collection
    .aggregate<{ _id: Types.ObjectId }>([
      { $vectorSearch: { index: VECTOR_INDEX, path: 'embedding', queryVector, filter: indexed, numCandidates: 200, limit: 60 } },
      { $match: all },
      { $limit: CANDIDATES },
      { $project: { _id: 1 } },
    ])
    .toArray();
  return rows.map(({ _id }) => _id);
};

/** Finds listings by their words. "fuzzy" also accepts small spelling mistakes, like "iphon". */
const searchByWords = async (query: string, all: object): Promise<Types.ObjectId[]> => {
  const fuzzy = { maxEdits: 1, prefixLength: 2 };
  const rows = await Listing.collection
    .aggregate<{ _id: Types.ObjectId }>([
      {
        $search: {
          index: TEXT_INDEX,
          compound: {
            should: [
              { text: { query, path: 'title', fuzzy, score: { boost: { value: 3 } } } },
              { text: { query, path: 'description', fuzzy } },
            ],
          },
        },
      },
      { $match: all },
      { $limit: CANDIDATES },
      { $project: { _id: 1 } },
    ])
    .toArray();
  return rows.map(({ _id }) => _id);
};

/** Used when a search index is missing, so the assistant keeps working. */
const searchByPlainWords = async (query: string, all: QueryFilter<IListing>): Promise<Types.ObjectId[]> => {
  const words = query.split(/\s+/).filter((word) => word.length > 2).slice(0, 8);
  if (words.length === 0) return [];
  const rows = await Listing.find({
    $and: [all, { $or: words.flatMap((word) => [{ title: searchRegex(word) }, { description: searchRegex(word) }]) }],
  })
    .select('_id')
    .limit(CANDIDATES)
    .lean();
  return rows.map(({ _id }) => _id);
};

/**
 * Reciprocal rank fusion: a listing gets points from each list, and more points
 * for a higher place. A listing that both searches like ends up on top.
 */
export const fuseRanks = (lists: Types.ObjectId[][]): Types.ObjectId[] => {
  const scores = new Map<string, number>();
  for (const list of lists) {
    list.forEach((id, index) => scores.set(id.toString(), (scores.get(id.toString()) ?? 0) + 1 / (60 + index + 1)));
  }
  return [...scores].sort((a, b) => b[1] - a[1]).map(([id]) => new Types.ObjectId(id));
};

const report = (name: string) => (error: unknown) => {
  console.error(`${name} is not available:`, error instanceof Error ? error.message.slice(0, 200) : error);
  return null;
};

const loadListings = async (filter: QueryFilter<IListing>, sort: ListingWish['sort']) =>
  Listing.find(filter)
    .select('title description images price condition location isFeatured views createdAt categoryId')
    .sort(SORTS[sort])
    .limit(MAX_RESULTS)
    .populate('categoryId', 'name slug')
    .lean<FoundListing[]>();

const searchOnce = async (wish: ListingWish, vector: Promise<number[]>): Promise<FoundListing[]> => {
  const { indexed, all } = await buildFilters(wish);
  if (!wish.query) return loadListings(all, wish.sort);

  const [meaning, words] = await Promise.all([
    searchByMeaning(vector, indexed, all).catch(report('Search by meaning')),
    searchByWords(wish.query, all).catch(report('Search by words')),
  ]);
  const ids = fuseRanks([meaning ?? [], words ?? (await searchByPlainWords(wish.query, all))]).slice(0, MAX_RESULTS);

  // Loaded again with the filter, so a listing that changed a moment ago cannot slip through.
  const listings = await loadListings({ $and: [all, { _id: { $in: ids } }] }, wish.sort);
  if (wish.sort !== 'best-match') return listings;
  const place = new Map(ids.map((id, index) => [id.toString(), index]));
  return listings.sort((a, b) => (place.get(a._id.toString()) ?? 0) - (place.get(b._id.toString()) ?? 0));
};

/**
 * "exact" follows every limit the visitor gave. "near" ignores the place, price and condition,
 * so for "iPhone in Khulna" the assistant can still mention an iPhone in Dhaka and say so.
 */
export const searchListings = async (wish: ListingWish): Promise<{ exact: FoundListing[]; near: FoundListing[] }> => {
  const vector = wish.query ? AiClient.embedQuery(wish.query) : Promise.resolve([]);
  // Handled inside searchOnce; this only stops Node from reporting the same error twice.
  vector.catch(() => undefined);

  const hasLimits = wish.location || wish.conditions.length > 0 || wish.minPrice !== null || wish.maxPrice !== null;
  const [exact, wider] = await Promise.all([
    searchOnce(wish, vector),
    wish.query && hasLimits
      ? searchOnce({ ...wish, location: null, conditions: [], minPrice: null, maxPrice: null }, vector)
      : Promise.resolve([]),
  ]);

  const exactIds = new Set(exact.map(({ _id }) => _id.toString()));
  return { exact, near: wider.filter(({ _id }) => !exactIds.has(_id.toString())).slice(0, 4) };
};
