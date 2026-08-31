import { BaseScraper } from "./baseScraper.js";

export class AmazonScraper extends BaseScraper {
  constructor(options) {
    super({ ...options, source: "Amazon" });
  }

  async scrape() {
    const jobs = [];
    const pageSize = 100;
    let offset = 0;

    while (true) {
      const url = new URL(this.url);
      url.searchParams.set("offset", offset);
      url.searchParams.set("result_limit", pageSize);
      url.searchParams.set("sort", "recent");
      url.searchParams.set("country[]", "IND");

      const response = await this.request(url.toString());
      const data = await response.json();
      const page = data.jobs || [];
      if (!page.length) break;

      jobs.push(...page.map((job) => this.normalize(job)).filter(Boolean));
      if (jobs.length >= (this.limit || Infinity) || offset + pageSize >= (data.hits || page.length)) break;
      offset += pageSize;
    }

    return jobs.slice(0, this.limit || jobs.length);
  }

  normalize(raw) {
    const externalId = String(raw.id_icims || raw.id || raw.job_id || "");
    if (!externalId || !raw.title) return null;
    const path = raw.job_path || `/en/jobs/${externalId}`;
    return {
      externalId,
      title: raw.title,
      company: this.company,
      location: [raw.city, raw.state, raw.country].filter(Boolean).join(", ") || "Unspecified",
      type: /intern|trainee/i.test(`${raw.title} ${raw.schedule_type_id || ""}`) ? "internship" : "job",
      tags: [raw.business_category, raw.category].filter(Boolean),
      url: new URL(path, "https://www.amazon.jobs").toString(),
      postedAt: raw.postedDate || raw.posted_date || null,
      source: this.source,
      description: raw.description || null
    };
  }
}
