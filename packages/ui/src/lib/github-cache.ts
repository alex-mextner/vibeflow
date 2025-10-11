/**
 * GitHub API client with localStorage caching
 */

interface CachedData<T> {
  data: T;
  cachedAt: number;
}

interface GitHubRepoInfo {
  stars: number;
  lastCommitDate: string;
  url: string;
}

export class GitHubCache {
  private static CACHE_PREFIX = "gh_cache_";
  private static CACHE_TTL = 60 * 60 * 1000; // 1 hour
  private static rateLimitExhausted = false;

  // Batching queue to avoid overwhelming GitHub API
  private static requestQueue: Array<{
    repoUrl: string;
    resolve: (value: GitHubRepoInfo | null) => void;
    reject: (error: any) => void;
    signal?: AbortSignal;
  }> = [];
  private static processingBatch = false;
  private static batchDelay = 100; // 100ms delay between batches

  /**
   * Parse GitHub URL to extract owner/repo
   */
  private static parseGitHubUrl(repoUrl?: string): { owner: string; repo: string } | null {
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
   * Get from cache
   */
  private static getFromCache<T>(key: string): T | null {
    try {
      const cached = localStorage.getItem(this.CACHE_PREFIX + key);
      if (!cached) return null;

      const { data, cachedAt }: CachedData<T> = JSON.parse(cached);
      const now = Date.now();

      if (now - cachedAt > this.CACHE_TTL) {
        // Expired
        localStorage.removeItem(this.CACHE_PREFIX + key);
        return null;
      }

      return data;
    } catch {
      return null;
    }
  }

  /**
   * Save to cache
   */
  private static saveToCache<T>(key: string, data: T): void {
    try {
      const cached: CachedData<T> = {
        data,
        cachedAt: Date.now(),
      };
      localStorage.setItem(this.CACHE_PREFIX + key, JSON.stringify(cached));
    } catch (error) {
      // Ignore localStorage errors (quota exceeded, etc)
      console.warn("Failed to cache GitHub data:", error);
    }
  }

  /**
   * Process a single repo fetch
   */
  private static async fetchRepoInfo(
    repoUrl: string,
    signal?: AbortSignal
  ): Promise<GitHubRepoInfo | null> {
    const parsed = this.parseGitHubUrl(repoUrl);
    if (!parsed) return null;

    try {
      // Prepare headers with auth token if available
      const headers: Record<string, string> = {
        Accept: "application/vnd.github.v3+json",
      };
      const token = import.meta.env.VITE_GITHUB_TOKEN;
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      // Fetch from GitHub API
      const repoResponse = await fetch(
        `https://api.github.com/repos/${parsed.owner}/${parsed.repo}`,
        { signal, headers }
      );

      if (!repoResponse.ok) {
        if (repoResponse.status === 403) {
          // Check if it's rate limit
          const remaining = repoResponse.headers.get("x-ratelimit-remaining");
          if (remaining === "0") {
            console.warn("⚠️  GitHub API rate limit exhausted");
            this.rateLimitExhausted = true;
          }
        }
        return null;
      }

      const repoData = await repoResponse.json();

      // Fetch latest commit
      const commitsResponse = await fetch(
        `https://api.github.com/repos/${parsed.owner}/${parsed.repo}/commits?per_page=1`,
        { signal, headers }
      );

      let lastCommitDate = new Date().toISOString();
      if (commitsResponse.ok) {
        const commits = await commitsResponse.json();
        lastCommitDate = commits[0]?.commit?.committer?.date || lastCommitDate;
      }

      const result: GitHubRepoInfo = {
        stars: repoData.stargazers_count,
        lastCommitDate,
        url: repoData.html_url,
      };

      return result;
    } catch (error: any) {
      // Don't log AbortError
      if (error.name !== "AbortError") {
        console.warn(`Failed to fetch GitHub info for ${repoUrl}:`, error);
      }
      return null;
    }
  }

  /**
   * Process batch of requests
   */
  private static async processBatch(): Promise<void> {
    if (this.processingBatch || this.requestQueue.length === 0) {
      return;
    }

    this.processingBatch = true;

    while (this.requestQueue.length > 0) {
      // Take first 3 requests (avoid overwhelming GitHub)
      const batch = this.requestQueue.splice(0, 3);

      // Process batch sequentially with delay
      for (let i = 0; i < batch.length; i++) {
        const item = batch[i];

        if (this.rateLimitExhausted) {
          item.resolve(null);
          continue;
        }

        if (item.signal?.aborted) {
          item.reject(new Error("AbortError"));
          continue;
        }

        try {
          const result = await this.fetchRepoInfo(item.repoUrl, item.signal);

          // Cache the result if successful
          if (result) {
            const parsed = this.parseGitHubUrl(item.repoUrl);
            if (parsed) {
              this.saveToCache(`${parsed.owner}/${parsed.repo}`, result);
            }
          }

          item.resolve(result);
        } catch (error) {
          item.reject(error);
        }

        // Small delay between requests to avoid rate limiting
        // Skip delay after last item in batch
        if (i < batch.length - 1) {
          await new Promise((resolve) => setTimeout(resolve, this.batchDelay));
        }
      }

      // Delay between batches if more items in queue
      if (this.requestQueue.length > 0) {
        await new Promise((resolve) => setTimeout(resolve, this.batchDelay));
      }
    }

    this.processingBatch = false;
  }

  /**
   * Fetch GitHub repo info with caching and batching
   */
  static async getRepoInfo(repoUrl?: string, signal?: AbortSignal): Promise<GitHubRepoInfo | null> {
    // If rate limit exhausted, don't even try
    if (this.rateLimitExhausted) {
      return null;
    }

    const parsed = this.parseGitHubUrl(repoUrl);
    if (!parsed) return null;

    const cacheKey = `${parsed.owner}/${parsed.repo}`;

    // Check cache first
    const cached = this.getFromCache<GitHubRepoInfo>(cacheKey);
    if (cached) {
      return cached;
    }

    // Add to queue and process
    return new Promise((resolve, reject) => {
      this.requestQueue.push({
        repoUrl: repoUrl!,
        resolve,
        reject,
        signal,
      });

      // Start processing batch if not already processing
      this.processBatch();
    });
  }

  /**
   * Reset rate limit flag (for testing)
   */
  static resetRateLimit(): void {
    this.rateLimitExhausted = false;
  }

  /**
   * Clear all cached GitHub data
   */
  static clearCache(): void {
    try {
      const keys: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key?.startsWith(this.CACHE_PREFIX)) {
          keys.push(key);
        }
      }
      keys.forEach((key) => localStorage.removeItem(key));
    } catch (error) {
      console.warn("Failed to clear GitHub cache:", error);
    }
  }
}
