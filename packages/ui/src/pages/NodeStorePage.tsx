import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useLayout } from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useInstalledNodes,
  useSearchNodes,
  useInstallNode,
  useUninstallNode,
  useUpdateNode,
  type NpmPackageInfo,
} from "@/store/nodes";
import { GitHubCache } from "@/lib/github-cache";
import { toast } from "sonner";
import { HiOutlineTrash, HiOutlineArrowPath, HiOutlineArrowDownTray, HiMagnifyingGlass, HiCheckCircle } from "react-icons/hi2";
import "./NodeStorePage.css";

interface NodeCardProps {
  node: NpmPackageInfo;
  onInstall?: (name: string) => void;
  onUninstall?: (name: string) => void;
  onUpdate?: (name: string) => void;
  isInstalling?: boolean;
  isUninstalling?: boolean;
  isUpdating?: boolean;
}

function NodeCardSkeleton() {
  return (
    <div className="node-card">
      <div className="node-card-header">
        <div className="node-info">
          <Skeleton className="h-[22px] w-[280px] mb-1" />
          <div className="node-meta">
            <Skeleton className="h-[18px] w-[60px]" />
            <Skeleton className="h-[18px] w-[100px]" />
          </div>
        </div>
        <div className="node-actions">
          <Skeleton className="h-8 w-[90px]" />
        </div>
      </div>
      <Skeleton className="h-[20px] w-full mb-3" />
      <Skeleton className="h-[20px] w-[80%] mb-3" />
      <div className="node-stats flex gap-4">
        <Skeleton className="h-[18px] w-[120px]" />
        <Skeleton className="h-[18px] w-[100px]" />
        <Skeleton className="h-[18px] w-[110px]" />
      </div>
    </div>
  );
}

function NodeCard({ node, onInstall, onUninstall, onUpdate, isInstalling, isUninstalling, isUpdating }: NodeCardProps) {
  // Load GitHub data on frontend
  const [githubStars, setGithubStars] = useState<number | undefined>(node.githubStars);
  const [lastCommitDate, setLastCommitDate] = useState<string | undefined>(node.lastCommitDate);

  useEffect(() => {
    if (!node.repositoryUrl) return;

    const controller = new AbortController();

    GitHubCache.getRepoInfo(node.repositoryUrl, controller.signal).then((info) => {
      if (info) {
        setGithubStars(info.stars);
        setLastCommitDate(info.lastCommitDate);
      }
    });

    return () => controller.abort();
  }, [node.repositoryUrl]);

  // Normalize version strings by removing semver prefixes (^, ~)
  const normalizeVersion = (version: string) => version.replace(/^[\^~]/, "");

  const normalizedInstalledVersion = normalizeVersion(node.version);
  const normalizedLatestVersion = normalizeVersion(node.latestVersion);

  const hasUpdate = node.isInstalled && normalizedInstalledVersion !== normalizedLatestVersion;
  const isUpToDate = node.isInstalled && normalizedInstalledVersion === normalizedLatestVersion;

  const formatDate = (dateStr?: string) => {
    if (!dateStr) return "—";
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffDays < 7) {
      return `${diffDays}d ago`;
    }
    if (diffDays < 30) {
      const weeks = Math.floor(diffDays / 7);
      return `${weeks}w ago`;
    }
    const months = Math.floor(diffDays / 30);
    return `${months}mo ago`;
  };

  const formatDownloads = (count?: number) => {
    if (!count) return "—";
    if (count >= 1000000) return `${(count / 1000000).toFixed(1)}M`;
    if (count >= 1000) return `${(count / 1000).toFixed(1)}K`;
    return count.toString();
  };

  // Replace "n8n" with "n8n compatible" in description
  const formattedDescription = node.description?.replace(/\bn8n\b/gi, "n8n compatible");

  return (
    <div className="node-card">
      <div className="node-card-header">
        <div className="node-info">
          <div className="node-name">
            <a href={node.npmUrl} target="_blank" rel="noopener noreferrer" className="node-link">
              {node.name}
            </a>
          </div>
          <div className="node-meta">
            <span className="node-version">
              v{node.isInstalled ? node.version : node.latestVersion}
              {hasUpdate && <span className="version-outdated"> → v{node.latestVersion}</span>}
              {isUpToDate && (
                <HiCheckCircle className="inline-block ml-1 w-4 h-4 text-green-500" title="Up to date" />
              )}
            </span>
            {node.author && <span className="node-author">by {node.author}</span>}
          </div>
        </div>

        <div className="node-actions">
          {node.isInstalled ? (
            <>
              {hasUpdate && (
                <Button
                  onClick={() => onUpdate?.(node.name)}
                  disabled={isUpdating}
                  variant="outline"
                  size="sm"
                >
                  <HiOutlineArrowPath className="w-4 h-4" />
                  <span>Update</span>
                </Button>
              )}
              <Button
                onClick={() => onUninstall?.(node.name)}
                disabled={isUninstalling}
                variant="ghost"
                size="sm"
              >
                <HiOutlineTrash className="w-4 h-4" />
                <span>Uninstall</span>
              </Button>
            </>
          ) : (
            <Button
              onClick={() => onInstall?.(node.name)}
              disabled={isInstalling}
              size="sm"
              className="install-button"
            >
              <HiOutlineArrowDownTray className="w-4 h-4" />
              <span>Install</span>
            </Button>
          )}
        </div>
      </div>

      {formattedDescription && (
        <div className="node-description">{formattedDescription}</div>
      )}

      <div className="node-stats">
        {node.weeklyDownloads !== undefined && (
          <div className="node-stat">
            <span className="stat-label">Downloads/week:</span>
            <span className="stat-value">{formatDownloads(node.weeklyDownloads)}</span>
          </div>
        )}
        {githubStars !== undefined && (
          <div className="node-stat">
            <span className="stat-label">GitHub stars:</span>
            <span className="stat-value">{githubStars}</span>
          </div>
        )}
        {lastCommitDate && (
          <div className="node-stat">
            <span className="stat-label">Last commit:</span>
            <span className="stat-value">{formatDate(lastCommitDate)}</span>
          </div>
        )}
        {node.repositoryUrl && (
          <div className="node-stat">
            <a href={node.repositoryUrl} target="_blank" rel="noopener noreferrer" className="repo-link">
              Repository →
            </a>
          </div>
        )}
      </div>
    </div>
  );
}

export function NodeStorePage() {
  const { setAppBarLeftContent, setAppBarRightContent } = useLayout();
  const { data: installedNodes = [], isLoading: isLoadingInstalled, error: installedError } = useInstalledNodes();
  const installNode = useInstallNode();
  const uninstallNode = useUninstallNode();
  const updateNode = useUpdateNode();

  const [searchParams, setSearchParams] = useSearchParams();
  const queryFromUrl = searchParams.get("q") || "";

  const [searchQuery, setSearchQuery] = useState(queryFromUrl);
  const [activeSearchQuery, setActiveSearchQuery] = useState(queryFromUrl);
  const [pageSize, setPageSize] = useState(50);
  const { data: searchResults = [], isLoading: isSearching, error: searchError } = useSearchNodes(activeSearchQuery, pageSize);

  useEffect(() => {
    setAppBarLeftContent(
      <div className="flex items-center gap-4">
        <h1
          style={{
            fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
            fontSize: "22px",
            fontWeight: 400,
            lineHeight: "28px",
            letterSpacing: "-0.26px",
            color: "var(--text-primary)",
          }}
        >
          Node Store
        </h1>
      </div>
    );

    return () => {
      setAppBarLeftContent(null);
      setAppBarRightContent(null);
    };
  }, [setAppBarLeftContent, setAppBarRightContent]);

  const handleSearch = () => {
    const query = searchQuery.trim();
    setActiveSearchQuery(query);
    setPageSize(50); // Reset page size on new search

    // Update URL with search query
    if (query) {
      setSearchParams({ q: query });
    } else {
      setSearchParams({});
    }
  };

  const handleLoadMore = () => {
    setPageSize(prev => prev + 50);
  };

  const handleInstall = async (packageName: string) => {
    try {
      await installNode.mutateAsync(packageName);
      toast.success(`Package ${packageName} installed successfully`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to install package");
    }
  };

  const handleUninstall = async (packageName: string) => {
    try {
      await uninstallNode.mutateAsync(packageName);
      toast.success(`Package ${packageName} uninstalled successfully`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to uninstall package");
    }
  };

  const handleUpdate = async (packageName: string) => {
    try {
      await updateNode.mutateAsync(packageName);
      toast.success(`Package ${packageName} updated successfully`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to update package");
    }
  };

  return (
    <div className="node-store-container flex flex-col items-start gap-6">
      {/* Installed Nodes */}
      <div className="w-full">
        <h2
          className="mb-6"
          style={{
            fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
            fontSize: "20px",
            fontWeight: 400,
            lineHeight: "25px",
            letterSpacing: "-0.45px",
            color: "var(--text-primary)",
          }}
        >
          Installed Nodes {!isLoadingInstalled && `(${installedNodes.length})`}
        </h2>
        <div className="flex flex-col items-start gap-4 w-full">
          {isLoadingInstalled ? (
            <>
              <NodeCardSkeleton />
              <NodeCardSkeleton />
              <NodeCardSkeleton />
            </>
          ) : installedError ? (
            <p className="text-red-500 text-sm">Error loading installed nodes: {installedError.message}</p>
          ) : installedNodes.length > 0 ? (
            installedNodes.map((node) => (
              <NodeCard
                key={node.name}
                node={node}
                onUninstall={handleUninstall}
                onUpdate={handleUpdate}
                isUninstalling={uninstallNode.isPending}
                isUpdating={updateNode.isPending}
              />
            ))
          ) : (
            <p className="text-[#8C8C8C] text-sm">No nodes installed yet</p>
          )}
        </div>
      </div>

      {/* Available Nodes */}
      <div className="w-full">
        <h2
          className="mb-6"
          style={{
            fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
            fontSize: "20px",
            fontWeight: 400,
            lineHeight: "25px",
            letterSpacing: "-0.45px",
            color: "var(--text-primary)",
          }}
        >
          Available Nodes
        </h2>

        {/* Search */}
        <div className="flex items-center gap-3 mb-6">
          <Input
            type="text"
            placeholder="Search npm packages (e.g. n8n-nodes-telegram)..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleSearch();
              }
            }}
            className="flex-1"
            style={{
              fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
              fontSize: "15px",
            }}
          />
          <Button onClick={handleSearch} disabled={isSearching}>
            <HiMagnifyingGlass className="w-4 h-4" />
            <span>Search</span>
          </Button>
        </div>

        {/* Search Results */}
        <div className="flex flex-col items-start gap-4 w-full">
          {isSearching ? (
            <>
              <p className="text-[#8C8C8C] text-sm mb-2">
                Searching npm registry... This may take a few moments.
              </p>
              <NodeCardSkeleton />
              <NodeCardSkeleton />
              <NodeCardSkeleton />
              <NodeCardSkeleton />
              <NodeCardSkeleton />
            </>
          ) : searchError ? (
            <p className="text-red-500 text-sm">Error: {searchError.message}</p>
          ) : searchResults.length > 0 ? (
            <>
              {searchResults
                .filter((node) => !installedNodes.some((installed) => installed.name === node.name))
                .map((node) => (
                  <NodeCard
                    key={node.name}
                    node={node}
                    onInstall={handleInstall}
                    isInstalling={installNode.isPending}
                  />
                ))}

              {/* Load More Button */}
              {searchResults.length >= pageSize && (
                <Button
                  onClick={handleLoadMore}
                  variant="outline"
                  className="w-full"
                  disabled={isSearching}
                >
                  Load More Packages
                </Button>
              )}
            </>
          ) : activeSearchQuery ? (
            <p className="text-[#8C8C8C] text-sm">No results found. Try a different search query.</p>
          ) : (
            <p className="text-[#8C8C8C] text-sm">Enter a search query to find available nodes</p>
          )}
        </div>
      </div>
    </div>
  );
}
