/**
 * NPM Registry and GitHub integration for node package discovery
 */

import { Octokit } from "octokit";

export interface NpmPackageSearchResult {
  package: {
    name: string;
    version: string;
    description?: string;
    author?: {
      name: string;
      email?: string;
    };
    links?: {
      npm?: string;
      homepage?: string;
      repository?: string;
    };
  };
  score: {
    final: number;
    detail: {
      quality: number;
      popularity: number;
      maintenance: number;
    };
  };
}

export interface GitHubRepoInfo {
  stars: number;
  lastCommitDate: string;
  url: string;
}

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

  constructor() {
    // Initialize Octokit (works without token for public repos, but with rate limits)
    // Can add GITHUB_TOKEN env var for higher rate limits
    this.octokit = new Octokit({
      auth: process.env.GITHUB_TOKEN,
    });
  }

  /**
   * Search for n8n node packages on npm
   */
  async searchPackages(query: string, size = 20): Promise<NpmPackageSearchResult[]> {
    const searchQuery = query || "n8n-nodes";
    const url = `https://registry.npmjs.org/-/v1/search?text=${encodeURIComponent(searchQuery)}&size=${size}`;

    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Failed to search npm registry: ${response.statusText}`);
    }

    const data = await response.json();
    return data.objects || [];
  }

  /**
   * Get detailed package information from npm registry
   */
  async getPackageInfo(packageName: string): Promise<any> {
    const url = `https://registry.npmjs.org/${encodeURIComponent(packageName)}`;

    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Failed to get package info: ${response.statusText}`);
    }

    return response.json();
  }

  /**
   * Get weekly download stats from npm
   */
  async getDownloadStats(packageName: string): Promise<number> {
    try {
      const url = `https://api.npmjs.org/downloads/point/last-week/${encodeURIComponent(packageName)}`;
      const response = await fetch(url);

      if (!response.ok) {
        return 0;
      }

      const data = await response.json();
      return data.downloads || 0;
    } catch (error) {
      console.warn(`Failed to get download stats for ${packageName}:`, error);
      return 0;
    }
  }

  /**
   * Extract GitHub repo info from repository URL
   */
  private parseGitHubUrl(repoUrl?: string): { owner: string; repo: string } | null {
    if (!repoUrl) return null;

    // Handle various GitHub URL formats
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
   * Get GitHub repository information (stars, last commit)
   */
  async getGitHubInfo(repoUrl?: string): Promise<GitHubRepoInfo | null> {
    const parsed = this.parseGitHubUrl(repoUrl);
    if (!parsed) return null;

    try {
      // Get repo info for stars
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
    } catch (error) {
      console.warn(`Failed to get GitHub info for ${repoUrl}:`, error);
      return null;
    }
  }

  /**
   * Get enriched package information (npm + GitHub)
   */
  async getEnrichedPackageInfo(
    packageName: string,
    installedVersion?: string
  ): Promise<NpmPackageInfo> {
    // Get package info from npm
    const pkgInfo = await this.getPackageInfo(packageName);
    const latestVersion = pkgInfo["dist-tags"]?.latest || "";

    // Get repository URL
    let repoUrl: string | undefined;
    if (typeof pkgInfo.repository === "string") {
      repoUrl = pkgInfo.repository;
    } else if (pkgInfo.repository?.url) {
      repoUrl = pkgInfo.repository.url;
    }

    // Get GitHub info if repository is on GitHub
    const githubInfo = await this.getGitHubInfo(repoUrl);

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
      repositoryUrl: githubInfo?.url || repoUrl,
      weeklyDownloads,
      githubStars: githubInfo?.stars,
      lastCommitDate: githubInfo?.lastCommitDate,
      isInstalled: !!installedVersion,
    };
  }

  /**
   * Search for n8n packages with enriched information
   */
  async searchN8nPackages(query?: string, size = 20): Promise<NpmPackageInfo[]> {
    const searchQuery = query || "keywords:n8n-community-node-package";
    const results = await this.searchPackages(searchQuery, size);

    // Return all results from search (already filtered by npm search)
    const n8nPackages: NpmPackageInfo[] = [];

    for (const result of results) {
      try {
        const enriched = await this.getEnrichedPackageInfo(result.package.name);
        n8nPackages.push(enriched);
      } catch (error) {
        console.warn(`Failed to enrich package ${result.package.name}:`, error);
      }
    }

    return n8nPackages;
  }
}
