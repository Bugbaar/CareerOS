import { env } from "../../config/env.js";
import { AmazonScraper } from "./scrapers/amazonScraper.js";

const adapterDefinitions = [
  { Adapter: AmazonScraper, options: { company: "Amazon", url: env.amazonUrl, limit: 50 } }
];

export function createSourceRegistry(rateLimiter) {
  return adapterDefinitions.map(({ Adapter, options }) => new Adapter({ ...options, rateLimiter }));
}
