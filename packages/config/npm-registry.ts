/**
 * NPM Registry and GitHub integration with SQLite caching
 */

import { Octokit } from "octokit";
import { Database } from "bun:sqlite";

export interface NpmPackageInfo {
  name: string;
  version: string;
  latestVersion: string;
  description?: string;
  author?: string;
  npmUrl: string;
  repositoryUrl?: string;
  weeklyDownloads?: number;
  githubStars?: number;
  lastCommitDate?: string;
  isInstalled: boolean;
}

export class NpmRegistryClient {
  private octokit: Octokit;
  private db: Database;
  private githubRateLimitExhausted = false;

  constructor(dbPath: string) {
    // Initialize Octokit without retries
    this.octokit = new Octokit({
      auth: process.env.GITHUB_TOKEN,
      retry: {
        enabled: false, // Disable automatic retries
      },
      request: {
        timeout: 5000, // 5 second timeout
      },
    });

    // Initialize SQLite cache
    this.db = new Database(dbPath);
    this.initCache();
  }

  private initCache() {
    // Create cache table for npm packages
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS npm_package_cache (
        name TEXT PRIMARY KEY,
        data TEXT NOT NULL,
        cached_at INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_cached_at ON npm_package_cache(cached_at);
    `);
  }

  /**
   * Get cached package or fetch fresh data
   */
  private getCachedOrFetch<T>(
    key: string,
    fetcher: () => Promise<T>,
    ttlMinutes = 60
  ): Promise<T> {
    const cached = this.db
      .query("SELECT data, cached_at FROM npm_package_cache WHERE name = ?")
      .get(key) as { data: string; cached_at: number } | null;

    const now = Date.now();
    const ttl = ttlMinutes * 60 * 1000;

    if (cached && now - cached.cached_at < ttl) {
      return Promise.resolve(JSON.parse(cached.data));
    }

    return fetcher().then((data) => {
      this.db
        .query("INSERT OR REPLACE INTO npm_package_cache (name, data, cached_at) VALUES (?, ?, ?)")
        .run(key, JSON.stringify(data), now);
      return data;
    });
  }

  /**
   * Search for packages on npm
   */
  async searchPackages(query: string, size = 50): Promise<any[]> {
    const cacheKey = `search:${query}:${size}`;

    return this.getCachedOrFetch(
      cacheKey,
      async () => {
        const url = `https://registry.npmjs.org/-/v1/search?text=${encodeURIComponent(query)}&size=${size}`;
        const response = await fetch(url);

        if (!response.ok) {
          throw new Error(`npm search failed: ${response.statusText}`);
        }

        const data = await response.json();
        return data.objects || [];
      },
      30 // Cache search results for 30 minutes
    );
  }

  /**
   * Get package info from npm
   */
  async getPackageInfo(packageName: string): Promise<any> {
    const cacheKey = `pkg:${packageName}`;

    return this.getCachedOrFetch(cacheKey, async () => {
      const url = `https://registry.npmjs.org/${encodeURIComponent(packageName)}`;
      const response = await fetch(url);

      if (!response.ok) {
        throw new Error(`npm package info failed: ${response.statusText}`);
      }

      return response.json();
    });
  }

  /**
   * Get download stats from npm
   */
  async getDownloadStats(packageName: string): Promise<number> {
    try {
      const cacheKey = `downloads:${packageName}`;

      return await this.getCachedOrFetch(
        cacheKey,
        async () => {
          const url = `https://api.npmjs.org/downloads/point/last-week/${encodeURIComponent(packageName)}`;
          const response = await fetch(url);

          if (!response.ok) {
            return 0;
          }

          const data = await response.json();
          return data.downloads || 0;
        },
        60 // Cache downloads for 1 hour
      );
    } catch (error) {
      console.warn(`Failed to get download stats for ${packageName}:`, error);
      return 0;
    }
  }

  /**
   * Parse GitHub URL
   */
  private parseGitHubUrl(repoUrl?: string): { owner: string; repo: string } | null {
    if (!repoUrl) return null;

    const patterns = [
      /github\.com[:/]([^/]+)\/([^/\.]+)/i,
      /github:([^/]+)\/([^/\.]+)/i,
    ];

    for (const pattern of patterns) {
      const match = repoUrl.match(pattern);
      if (match) {
        return {
          owner: match[1],
          repo: match[2].replace(/\.git$/, ""),
        };
      }
    }

    return null;
  }

  /**
   * Get GitHub info with error handling and rate limit tracking
   */
  async getGitHubInfo(repoUrl?: string): Promise<{ stars: number; lastCommitDate: string; url: string } | null> {
    // If rate limit is exhausted, don't even try
    if (this.githubRateLimitExhausted) {
      return null;
    }

    const parsed = this.parseGitHubUrl(repoUrl);
    if (!parsed) return null;

    const cacheKey = `github:${parsed.owner}/${parsed.repo}`;

    try {
      return await this.getCachedOrFetch(
        cacheKey,
        async () => {
          try {
            // Get repo info
            const repoData = await this.octokit.rest.repos.get({
              owner: parsed.owner,
              repo: parsed.repo,
            });

            // Get latest commit
            const commits = await this.octokit.rest.repos.listCommits({
              owner: parsed.owner,
              repo: parsed.repo,
              per_page: 1,
            });

            const lastCommitDate = commits.data[0]?.commit?.committer?.date || new Date().toISOString();

            return {
              stars: repoData.data.stargazers_count,
              lastCommitDate,
              url: repoData.data.html_url,
            };
          } catch (error: any) {
            // Check for rate limit exhaustion - check both message and response
            const isRateLimit =
              error.status === 403 &&
              (error.message?.toLowerCase().includes("quota") ||
               error.message?.toLowerCase().includes("rate limit") ||
               error.response?.headers?.["x-ratelimit-remaining"] === "0");

            if (isRateLimit) {
              console.warn("⚠️  GitHub API rate limit exhausted. Aborting request.");
              this.githubRateLimitExhausted = true;
              // Throw special error to abort immediately
              const rateLimitError = new Error("RATE_LIMIT_EXHAUSTED");
              (rateLimitError as any).isRateLimit = true;
              throw rateLimitError;
            }

            // Return null for 404 or other 403 errors
            if (error.status === 404 || error.status === 403) {
              return null;
            }

            throw error;
          }
        },
        60 // Cache GitHub data for 1 hour
      );
    } catch (error) {
      return null;
    }
  }

  /**
   * Get enriched package info
   */
  async getEnrichedPackageInfo(
    packageName: string,
    installedVersion?: string
  ): Promise<NpmPackageInfo> {
    const pkgInfo = await this.getPackageInfo(packageName);
    const latestVersion = pkgInfo["dist-tags"]?.latest || "";

    // Get repository URL (but don't fetch GitHub data - frontend will do it)
    let repoUrl: string | undefined;
    if (typeof pkgInfo.repository === "string") {
      repoUrl = pkgInfo.repository;
    } else if (pkgInfo.repository?.url) {
      repoUrl = pkgInfo.repository.url;
    }

    // Clean up repository URL: remove git+ prefix
    if (repoUrl) {
      repoUrl = repoUrl.replace(/^git\+/, "");
    }

    // Get download stats
    const weeklyDownloads = await this.getDownloadStats(packageName);

    // Extract author
    let author: string | undefined;
    if (typeof pkgInfo.author === "string") {
      author = pkgInfo.author;
    } else if (pkgInfo.author?.name) {
      author = pkgInfo.author.name;
    }

    return {
      name: packageName,
      version: installedVersion || latestVersion,
      latestVersion,
      description: pkgInfo.description,
      author,
      npmUrl: `https://www.npmjs.com/package/${packageName}`,
      repositoryUrl: repoUrl,
      weeklyDownloads,
      githubStars: undefined, // Will be filled by frontend
      lastCommitDate: undefined, // Will be filled by frontend
      isInstalled: !!installedVersion,
    };
  }

  /**
   * Process packages in batches to avoid overwhelming GitHub API
   */
  private async processBatch<T, R>(
    items: T[],
    batchSize: number,
    processor: (item: T) => Promise<R>
  ): Promise<R[]> {
    const results: R[] = [];

    for (let i = 0; i < items.length; i += batchSize) {
      // Check before starting batch
      if (this.githubRateLimitExhausted) {
        console.warn("⚠️  Skipping remaining packages due to GitHub rate limit");
        break;
      }

      const batch = items.slice(i, i + batchSize);

      // Process batch with individual error handling
      for (const item of batch) {
        if (this.githubRateLimitExhausted) {
          break;
        }

        try {
          const result = await processor(item);
          results.push(result);
        } catch (error: any) {
          // If rate limit error, abort immediately
          if (error.isRateLimit) {
            console.warn("⚠️  Rate limit hit, aborting batch processing");
            return results; // Return what we have so far
          }
          console.warn("Error processing item in batch:", error);
        }
      }
    }

    return results;
  }

  /**
   * Search for n8n packages with batched processing
   */
  async searchN8nPackages(query: string, size = 50): Promise<NpmPackageInfo[]> {
    const results = await this.searchPackages(query, size);
    const packages: NpmPackageInfo[] = [];

    // Process packages in batches of 5 to avoid rate limits
    const enriched = await this.processBatch(
      results,
      5,
      async (result) => {
        try {
          return await this.getEnrichedPackageInfo(result.package.name);
        } catch (error) {
          console.warn(`Failed to enrich package ${result.package.name}:`, error);
          return null;
        }
      }
    );

    // Filter out nulls
    for (const pkg of enriched) {
      if (pkg) {
        packages.push(pkg);
      }
    }

    return packages;
  }

  /**
   * Clear old cache entries (older than 7 days)
   */
  clearOldCache() {
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    this.db.query("DELETE FROM npm_package_cache WHERE cached_at < ?").run(sevenDaysAgo);
  }
}
