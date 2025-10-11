import { useEffect, useState, useRef } from "react";
import { useHotkeys } from "react-hotkeys-hook";
import { useLayout } from "@/components/Layout";
import {
  executions,
  selectedExecution,
  isLoading,
  fetchExecutions,
  fetchExecutionDetails,
  selectExecution,
  stopExecution,
  deleteExecution,
  formatDuration,
  formatDate,
  type ExecutionWithDetails,
} from "@/store/executions";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import "./ExecutionsPage.css";

export function ExecutionsPage() {
  const { setAppBarLeftContent, setAppBarRightContent } = useLayout();
  const [executionDetails, setExecutionDetails] = useState<ExecutionWithDetails | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const logContainerRef = useRef<HTMLDivElement>(null);
  const [stopDialogOpen, setStopDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [stopDetailDialogOpen, setStopDetailDialogOpen] = useState(false);
  const [pendingExecutionId, setPendingExecutionId] = useState<string | null>(null);

  useEffect(() => {
    setAppBarLeftContent(
      <div className="flex items-center gap-4">
        <h1
          className="text-black dark:text-white"
          style={{
            fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
            fontSize: "22px",
            fontWeight: 400,
            lineHeight: "28px",
            letterSpacing: "-0.26px",
          }}
        >
          Executions
        </h1>
      </div>,
    );

    // Fetch executions on mount
    fetchExecutions();

    // Auto-refresh every 5 seconds
    const interval = setInterval(() => {
      fetchExecutions();
    }, 5000);

    return () => {
      clearInterval(interval);
      setAppBarLeftContent(null);
      setAppBarRightContent(null);
    };
  }, [setAppBarLeftContent, setAppBarRightContent]);

  // Load execution details when selected and subscribe to SSE updates
  useEffect(() => {
    if (selectedExecution.value) {
      setLoadingDetails(true);
      fetchExecutionDetails(selectedExecution.value).then((details) => {
        setExecutionDetails(details);
        setLoadingDetails(false);
      });

      // Subscribe to SSE for real-time chunk updates
      const eventSource = new EventSource(`http://localhost:7576/sse/execution/${selectedExecution.value}`);
      let skipHistoricalChunks = true;

      // After 1 second, stop skipping chunks (historical chunks should have loaded by then)
      const historicalTimeout = setTimeout(() => {
        skipHistoricalChunks = false;
      }, 1000);

      eventSource.addEventListener("chunk", (event) => {
        const chunk = JSON.parse(event.data);

        setExecutionDetails((prev) => {
          if (!prev) return prev;

          // Skip historical chunks if we already have them from initial load
          const existingChunkIndex = prev.chunks?.findIndex(
            (c: any) =>
              c.type === chunk.type &&
              c.metadata?.timestamp === chunk.metadata?.timestamp &&
              c.metadata?.nodeName === chunk.metadata?.nodeName,
          );

          if (existingChunkIndex !== -1 && skipHistoricalChunks) {
            return prev;
          }

          // Update status if it's a final chunk
          let newStatus = prev.status;
          if (chunk.type === "end" && chunk.metadata?.nodeName) {
            // Check if this is the last node - if so, mark as completed
            newStatus = "completed";
          } else if (chunk.type === "error") {
            newStatus = "error";
          }

          return {
            ...prev,
            status: newStatus,
            end_time: newStatus !== "running" ? Date.now() : prev.end_time,
            chunks: [...(prev.chunks || []), chunk],
          };
        });

        // Also update the execution in the list
        if (chunk.type === "end" || chunk.type === "error") {
          fetchExecutions();
        }

        // Auto-scroll to bottom
        setTimeout(() => {
          if (logContainerRef.current) {
            logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
          }
        }, 50);
      });

      eventSource.onerror = () => {
        eventSource.close();
        clearTimeout(historicalTimeout);
      };

      return () => {
        eventSource.close();
        clearTimeout(historicalTimeout);
      };
    } else {
      setExecutionDetails(null);
    }
  }, [selectedExecution.value]);

  const getStatusColor = (status: string): { bg: string; text: string; label: string } => {
    switch (status) {
      case "running":
        return { bg: "#08F", text: "#FFF", label: "Running" };
      case "completed":
        return { bg: "#34C759", text: "#FFF", label: "Completed" };
      case "error":
        return { bg: "#FF3B30", text: "#FFF", label: "Error" };
      case "paused":
        return { bg: "#FF9500", text: "#FFF", label: "Paused" };
      default:
        return { bg: "#8E8E93", text: "#FFF", label: status };
    }
  };

  const handleStopExecution = (e: React.MouseEvent, executionId: string) => {
    e.stopPropagation();
    setPendingExecutionId(executionId);
    setStopDialogOpen(true);
  };

  const confirmStopExecution = async () => {
    if (pendingExecutionId) {
      await stopExecution(pendingExecutionId);
      setPendingExecutionId(null);
      setStopDialogOpen(false);
    }
  };

  const handleDeleteExecution = (e: React.MouseEvent, executionId: string) => {
    e.stopPropagation();
    setPendingExecutionId(executionId);
    setDeleteDialogOpen(true);
  };

  const confirmDeleteExecution = async () => {
    if (pendingExecutionId) {
      const deleted = await deleteExecution(pendingExecutionId);
      if (deleted && selectedExecution.value === pendingExecutionId) {
        selectExecution(null);
      }
      setPendingExecutionId(null);
      setDeleteDialogOpen(false);
    }
  };

  const handleStopDetailExecution = () => {
    setStopDetailDialogOpen(true);
  };

  const confirmStopDetailExecution = async () => {
    if (executionDetails) {
      const stopped = await stopExecution(executionDetails.id);
      if (stopped) {
        selectExecution(null);
      }
      setStopDetailDialogOpen(false);
    }
  };

  // Confirm delete in dialog: Cmd+Backspace
  useHotkeys(
    "mod+backspace",
    (e) => {
      e.preventDefault();
      if (deleteDialogOpen) {
        confirmDeleteExecution();
      }
    },
    { enableOnFormTags: true },
    [deleteDialogOpen, pendingExecutionId],
  );

  const renderExecutionRow = (execution: (typeof executions.value)[0]) => {
    const statusColors = getStatusColor(execution.status);
    const isSelected = selectedExecution.value === execution.id;
    const isRunning = execution.status === "running";
    const isError = execution.status === "error";

    return (
      <div
        key={execution.id}
        className={`flex items-center gap-4 w-full transition-colors ${
          isSelected ? "bg-[rgba(0,136,255,0.1)]" : "hover:bg-[rgba(0,0,0,0.03)]"
        }`}
        style={{
          padding: "12px 16px",
          borderRadius: "8px",
        }}
      >
        <button
          type="button"
          onClick={() => selectExecution(execution.id)}
          className="flex items-center gap-4 flex-1 border-none cursor-pointer bg-transparent"
          style={{ padding: 0 }}
        >
          {/* Status Badge */}
          <div
            className="flex items-center justify-center shrink-0"
            style={{
              width: "90px",
              height: "24px",
              borderRadius: "12px",
              background: statusColors.bg,
            }}
          >
            <span
              style={{
                fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
                fontSize: "13px",
                fontWeight: 500,
                lineHeight: "18px",
                color: statusColors.text,
              }}
            >
              {statusColors.label}
            </span>
          </div>

          {/* Workflow Name */}
          {execution.workflow_id ? (
            <a
              href={`/flows/${execution.workflow_id}`}
              onClick={(e) => e.stopPropagation()}
              className="w-[150px] text-left text-[#08F] truncate no-underline hover:underline"
              style={{
                fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
                fontSize: "13px",
                fontWeight: 400,
                lineHeight: "20px",
                letterSpacing: "-0.08px",
              }}
            >
              {execution.workflow_name || execution.workflow_id}
            </a>
          ) : (
            <div
              className="w-[150px] text-left text-[#8C8C8C] truncate"
              style={{
                fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
                fontSize: "13px",
                fontWeight: 400,
                lineHeight: "20px",
                letterSpacing: "-0.08px",
              }}
            >
              —
            </div>
          )}

          {/* Duration */}
          <div
            className="w-[80px] text-left text-[#8C8C8C]"
            style={{
              fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
              fontSize: "15px",
              fontWeight: 400,
              lineHeight: "20px",
              letterSpacing: "-0.24px",
            }}
          >
            {formatDuration(execution.start_time, execution.end_time)}
          </div>

          {/* Started */}
          <div
            className="text-left text-[#8C8C8C] flex-1"
            style={{
              fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
              fontSize: "15px",
              fontWeight: 400,
              lineHeight: "20px",
              letterSpacing: "-0.24px",
            }}
          >
            {formatDate(execution.start_time)}
          </div>
        </button>

        {/* View Button (for completed and error executions) */}
        {(execution.status === "completed" || execution.status === "error") && (
          <a
            href={`/executions/${execution.id}`}
            onClick={(e) => e.stopPropagation()}
            className="text-[#08F] hover:text-[#0066CC] text-sm px-2 py-1 no-underline hover:underline"
            style={{
              fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
              fontSize: "13px",
              fontWeight: 400,
            }}
          >
            View
          </a>
        )}

        {/* Stop Button (only for running executions) */}
        {isRunning && (
          <button
            type="button"
            onClick={(e) => handleStopExecution(e, execution.id)}
            className="execution-stop-button"
            title="Stop execution"
          >
            ■
          </button>
        )}

        {/* Delete Button (only for error executions) */}
        {isError && (
          <button
            type="button"
            onClick={(e) => handleDeleteExecution(e, execution.id)}
            className="execution-delete-button"
            title="Delete execution"
          >
            ✕
          </button>
        )}
      </div>
    );
  };

  // Merge consecutive item chunks of the same node
  const mergeChunks = (chunks: any[]) => {
    if (!chunks || chunks.length === 0) return [];

    const merged: any[] = [];
    let current: any = null;

    for (const chunk of chunks) {
      if (chunk.type === "item") {
        if (current && current.type === "item" && current.metadata?.nodeName === chunk.metadata?.nodeName) {
          // Merge content with previous item chunk
          if (chunk.content) {
            if (typeof chunk.content === "string" && typeof current.content === "string") {
              current.content += chunk.content;
            } else if (typeof chunk.content === "object" && typeof current.content === "object") {
              current.content = { ...current.content, ...chunk.content };
            } else {
              current.content = chunk.content;
            }
          }
        } else {
          // Start new merged item chunk
          if (current) {
            merged.push(current);
          }
          current = { ...chunk };
        }
      } else {
        // Non-item types (begin, end, error) - add separately
        if (current) {
          merged.push(current);
          current = null;
        }
        merged.push(chunk);
      }
    }

    if (current) {
      merged.push(current);
    }

    return merged;
  };

  const renderDetailsPanel = () => {
    if (!selectedExecution.value) {
      return (
        <div
          className="flex items-center justify-center h-full text-[#8C8C8C]"
          style={{
            fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
            fontSize: "15px",
            fontWeight: 400,
          }}
        >
          Select an execution to view details
        </div>
      );
    }

    if (loadingDetails) {
      return (
        <div
          className="flex items-center justify-center h-full text-[#8C8C8C]"
          style={{
            fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
            fontSize: "15px",
            fontWeight: 400,
          }}
        >
          Loading...
        </div>
      );
    }

    if (!executionDetails) {
      return null;
    }

    const statusColors = getStatusColor(executionDetails.status);

    return (
      <div className="flex flex-col h-full overflow-hidden">
        {/* Header */}
        <div
          className="flex items-center justify-between shrink-0"
          style={{
            padding: "16px 20px",
            borderBottom: "1px solid #E5E5E5",
          }}
        >
          <div className="flex items-center justify-between w-full mr-4">
            <div className="flex items-center gap-3">
              <div
                className="flex items-center justify-center"
                style={{
                  width: "80px",
                  height: "22px",
                  borderRadius: "11px",
                  background: statusColors.bg,
                }}
              >
                <span
                  style={{
                    fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
                    fontSize: "12px",
                    fontWeight: 500,
                    color: statusColors.text,
                  }}
                >
                  {statusColors.label}
                </span>
              </div>
              <span
                className="text-black dark:text-white"
                style={{
                  fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
                  fontSize: "17px",
                  fontWeight: 500,
                  lineHeight: "22px",
                }}
              >
                {formatDuration(executionDetails.start_time, executionDetails.end_time)}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {executionDetails.status === "running" && (
                <button
                  type="button"
                  onClick={handleStopDetailExecution}
                  className="bg-[#FF3B30] text-white border-none cursor-pointer hover:bg-[#FF0000] transition-colors"
                  style={{
                    fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
                    fontSize: "13px",
                    fontWeight: 500,
                    padding: "6px 12px",
                    borderRadius: "6px",
                  }}
                >
                  Stop
                </button>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => selectExecution(null)}
            className="text-[#8C8C8C] bg-transparent border-none cursor-pointer text-xl"
            style={{
              fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
            }}
          >
            ✕
          </button>
        </div>

        {/* Execution Info */}
        <div
          className="shrink-0"
          style={{
            padding: "16px 20px",
            borderBottom: "1px solid #E5E5E5",
          }}
        >
          <div className="flex flex-col gap-2">
            <div className="flex justify-between">
              <span
                className="text-[#8C8C8C]"
                style={{
                  fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
                  fontSize: "13px",
                  fontWeight: 400,
                }}
              >
                Started
              </span>
              <span
                className="text-black dark:text-white"
                style={{
                  fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
                  fontSize: "13px",
                  fontWeight: 400,
                }}
              >
                {new Date(executionDetails.start_time).toLocaleString()}
              </span>
            </div>
            {executionDetails.end_time && (
              <div className="flex justify-between">
                <span
                  className="text-[#8C8C8C]"
                  style={{
                    fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
                    fontSize: "13px",
                    fontWeight: 400,
                  }}
                >
                  Ended
                </span>
                <span
                  className="text-black dark:text-white"
                  style={{
                    fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
                    fontSize: "13px",
                    fontWeight: 400,
                  }}
                >
                  {new Date(executionDetails.end_time).toLocaleString()}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Chunks Log */}
        <div ref={logContainerRef} className="flex-1 overflow-y-auto" style={{ padding: "16px 20px" }}>
          <h3
            className="text-black dark:text-white mb-3"
            style={{
              fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
              fontSize: "15px",
              fontWeight: 600,
              lineHeight: "20px",
            }}
          >
            Execution Log
          </h3>

          {!executionDetails.chunks || executionDetails.chunks.length === 0 ? (
            <div
              className="text-[#8C8C8C]"
              style={{
                fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
                fontSize: "13px",
                fontWeight: 400,
              }}
            >
              No chunks recorded
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {mergeChunks(executionDetails.chunks).map((chunk: any, idx: number) => (
                <div
                  key={idx}
                  className="flex flex-col gap-1"
                  style={{
                    padding: "8px 12px",
                    borderRadius: "6px",
                    background: chunk.type === "error" ? "rgba(255, 59, 48, 0.1)" : "rgba(0, 0, 0, 0.03)",
                  }}
                >
                  <div className="flex items-center gap-2">
                    {chunk.type !== "item" && (
                      <span
                        className={chunk.type === "error" ? "text-[#FF3B30]" : "text-[#08F]"}
                        style={{
                          fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
                          fontSize: "11px",
                          fontWeight: 600,
                          textTransform: "uppercase",
                        }}
                      >
                        {chunk.type}
                      </span>
                    )}
                    <span
                      className="text-[#8C8C8C]"
                      style={{
                        fontFamily: "SF Mono, Monaco, monospace",
                        fontSize: "11px",
                        fontWeight: 400,
                      }}
                    >
                      {chunk.metadata?.nodeName || "Unknown"}
                    </span>
                  </div>
                  {chunk.content && (
                    <pre
                      className="text-black dark:text-white m-0"
                      style={{
                        fontFamily: "SF Mono, Monaco, monospace",
                        fontSize: "12px",
                        fontWeight: 400,
                        lineHeight: "16px",
                        whiteSpace: "pre-wrap",
                        wordBreak: "break-word",
                      }}
                    >
                      {typeof chunk.content === "string" ? chunk.content : JSON.stringify(chunk.content, null, 2)}
                    </pre>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Stop Execution Dialog */}
      <AlertDialog open={stopDialogOpen} onOpenChange={setStopDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Stop Execution</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to stop this execution? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmStopExecution}>Stop</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Execution Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Execution</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this execution? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDeleteExecution}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Stop Detail Execution Dialog */}
      <AlertDialog open={stopDetailDialogOpen} onOpenChange={setStopDetailDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Stop Execution</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to stop this execution? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmStopDetailExecution}>Stop</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Main Container with Scroll */}
      <div className="executions-container flex gap-6 overflow-auto">
        {/* Left Panel - Executions List */}
        <div
          className="flex flex-col items-start gap-2 flex-shrink-0"
          style={{
            width: selectedExecution.value ? "550px" : "900px",
            transition: "width 0.2s ease",
          }}
        >
          {/* Column Headers */}
          <div
            className="flex items-center gap-4 w-full"
            style={{
              padding: "8px 16px",
            }}
          >
            <div
              className="w-[90px] text-[#8C8C8C]"
              style={{
                fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
                fontSize: "13px",
                fontWeight: 500,
                lineHeight: "18px",
                letterSpacing: "-0.08px",
              }}
            >
              STATUS
            </div>
            <div
              className="w-[150px] text-[#8C8C8C]"
              style={{
                fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
                fontSize: "13px",
                fontWeight: 500,
                lineHeight: "18px",
                letterSpacing: "-0.08px",
              }}
            >
              WORKFLOW
            </div>
            <div
              className="w-[80px] text-[#8C8C8C]"
              style={{
                fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
                fontSize: "13px",
                fontWeight: 500,
                lineHeight: "18px",
                letterSpacing: "-0.08px",
              }}
            >
              DURATION
            </div>
            <div
              className="text-[#8C8C8C] flex-1"
              style={{
                fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
                fontSize: "13px",
                fontWeight: 500,
                lineHeight: "18px",
                letterSpacing: "-0.08px",
              }}
            >
              STARTED
            </div>
          </div>

          {/* Execution Rows */}
          {isLoading.value && executions.value.length === 0 ? (
            <div
              className="text-[#8C8C8C] w-full text-center"
              style={{
                padding: "40px 0",
                fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
                fontSize: "15px",
                fontWeight: 400,
                lineHeight: "20px",
              }}
            >
              Loading executions...
            </div>
          ) : executions.value.length === 0 ? (
            <div
              className="text-[#8C8C8C] w-full text-center"
              style={{
                padding: "40px 0",
                fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
                fontSize: "15px",
                fontWeight: 400,
                lineHeight: "20px",
              }}
            >
              No executions yet
            </div>
          ) : (
            <div className="flex flex-col gap-1 w-full">
              {executions.value.map((execution) => renderExecutionRow(execution))}
            </div>
          )}
        </div>

        {/* Right Panel - Execution Details */}
        {selectedExecution.value && (
          <div
            className="bg-white flex-shrink-0"
            style={{
              width: "450px",
              height: "fit-content",
              maxHeight: "calc(100vh - 112px)", // AppBar + padding
              borderRadius: "12px",
              border: "1px solid #E5E5E5",
              overflow: "hidden",
            }}
          >
            {renderDetailsPanel()}
          </div>
        )}
      </div>
    </>
  );
}
