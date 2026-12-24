import { Response } from 'express';
import { z } from 'zod';

/** Spread into a list endpoint's query schema. */
export const paginationShape = {
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
};

export interface PageQuery {
  page: number;
  limit: number;
}

export interface Pagination extends PageQuery {
  total: number;
  totalPages: number;
}

export const skipFor = ({ page, limit }: PageQuery): number => (page - 1) * limit;

export const buildPagination = ({ page, limit }: PageQuery, total: number): Pagination => ({
  page,
  limit,
  total,
  totalPages: Math.ceil(total / limit),
});

/** Case-insensitive literal match; user input is never treated as a pattern. */
export const searchRegex = (value: string): RegExp =>
  new RegExp(value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');

/** The envelope every paginated endpoint returns. */
export const sendPaginated = <T>(
  res: Response,
  message: string,
  result: { data: T[]; pagination: Pagination; summary?: unknown }
): void => {
  res.status(200).json({ success: true, message, ...result });
};
