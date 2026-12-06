import "dotenv/config";
export const COLLECTION = process.env.ANIME_COLLECTION || "anime_catalog";
export const MODEL = process.env.ANSWER_MODEL || "gpt-4o-mini";
export const CATALOG_PATH = new URL("../../data/processed/anime.json", import.meta.url);
export const CACHE_DIR = new URL("../../data/cache/", import.meta.url);
