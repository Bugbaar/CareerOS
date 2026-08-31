export class BaseScraper {
  constructor({ source, company, url, rateLimiter, limit }) {
    this.source = source;
    this.company = company;
    this.url = url;
    this.rateLimiter = rateLimiter;
    this.limit = limit;
  }

  async request(url, options = {}) {
    await this.rateLimiter.acquire(url);
    const response = await fetch(url, {
      ...options,
      headers: {
        "User-Agent": "CareerOS job-ingestion/0.1",
        Accept: "application/json,text/html;q=0.9",
      ...(options.headers || {})
      },
      signal: AbortSignal.timeout(30000)
    });

    if (!response.ok) throw new Error(`${this.source} returned HTTP ${response.status}`);
    return response;
  }

  normalize(raw) {
    throw new Error("Scraper must implement normalize(raw)");
  }

  async scrape() {
    throw new Error("Scraper must implement scrape()");
  }
}
