"use client";

import { useState, useEffect } from "react";
import {
  Clock,
  Bot,
  User,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  FileEdit,
  FilePlus,
  Undo2,
  Loader2,
  CheckCircle2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Version } from "@/types";

interface VersionTimelineProps {
  filePath: string;
  userId: string;
  onRevert?: () => void;
}

export function VersionTimeline({
  filePath,
  userId,
  onRevert,
}: VersionTimelineProps) {
  const [versions, setVersions] = useState<Version[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [revertingId, setRevertingId] = useState<string | null>(null);

  useEffect(() => {
    loadVersions();
  }, [filePath]);

  async function loadVersions() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/versions?path=${encodeURIComponent(filePath)}`,
        { headers: { "x-user-id": userId } }
      );
      const json = await res.json();
      if (!json.success) throw new Error(json.error);
      setVersions(json.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load versions");
    } finally {
      setLoading(false);
    }
  }

  async function handleRevert(versionId: string) {
    setRevertingId(versionId);
    try {
      const res = await fetch("/api/versions/revert", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": userId,
        },
        body: JSON.stringify({ version_id: versionId }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error);
      await loadVersions();
      onRevert?.();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Revert failed");
    } finally {
      setRevertingId(null);
    }
  }

  function getActionIcon(actionType: string) {
    switch (actionType) {
      case "create":
        return <FilePlus className="h-3.5 w-3.5" />;
      case "revert":
        return <Undo2 className="h-3.5 w-3.5" />;
      default:
        return <FileEdit className="h-3.5 w-3.5" />;
    }
  }

  function getActionColor(actionType: string) {
    switch (actionType) {
      case "create":
        return "success";
      case "revert":
        return "warning";
      case "ai_edit":
        return "info";
      default:
        return "secondary";
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="h-5 w-5 animate-spin text-zinc-500" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 text-sm text-red-400">{error}</div>
    );
  }

  if (versions.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-center p-6">
        <Clock className="h-10 w-10 text-zinc-700 mb-3" />
        <p className="text-zinc-400 text-sm">No version history yet</p>
        <p className="text-zinc-600 text-xs mt-1">
          Versions will appear here when AI or you edit this file
        </p>
      </div>
    );
  }

  return (
    <ScrollArea className="h-full">
      <div className="p-4 space-y-1">
        <h3 className="text-xs font-medium text-zinc-500 uppercase tracking-wider mb-3">
          Version History
        </h3>

        {versions.map((version, index) => {
          const isExpanded = expandedId === version.id;
          const isFirst = index === 0;
          const isReverting = revertingId === version.id;

          return (
            <div key={version.id} className="relative">
              {/* Timeline line */}
              {index < versions.length - 1 && (
                <div className="absolute left-[15px] top-8 bottom-0 w-px bg-zinc-800" />
              )}

              <div
                className={`relative flex gap-3 p-2 rounded-lg transition-colors cursor-pointer ${
                  isFirst
                    ? "bg-zinc-800/50 border border-zinc-700/50"
                    : "hover:bg-zinc-800/30"
                }`}
                onClick={() => setExpandedId(isExpanded ? null : version.id)}
              >
                {/* Timeline dot */}
                <div
                  className={`shrink-0 w-8 h-8 rounded-full flex items-center justify-center ${
                    version.actor === "ai_agent"
                      ? "bg-purple-600/20 text-purple-400"
                      : "bg-blue-600/20 text-blue-400"
                  }`}
                >
                  {version.actor === "ai_agent" ? (
                    <Bot className="h-4 w-4" />
                  ) : (
                    <User className="h-4 w-4" />
                  )}
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <Badge
                      variant={getActionColor(version.action_type) as "success" | "warning" | "info" | "secondary"}
                      className="text-[10px]"
                    >
                      {getActionIcon(version.action_type)}
                      <span className="ml-1">{version.action_type.replace("_", " ")}</span>
                    </Badge>
                    {isFirst && (
                      <Badge variant="outline" className="text-[10px]">
                        current
                      </Badge>
                    )}
                    <span className="text-[10px] text-zinc-600 ml-auto">
                      v{version.version_number}
                    </span>
                  </div>

                  <p className="text-sm text-zinc-300 mt-1 truncate">
                    {version.change_summary || "No description"}
                  </p>

                  <p className="text-[11px] text-zinc-600 mt-0.5">
                    {new Date(version.created_at).toLocaleString()}
                  </p>

                  {/* Expanded details */}
                  {isExpanded && (
                    <div className="mt-3 space-y-2 text-xs">
                      {version.ai_reasoning && (
                        <div className="p-2 rounded bg-zinc-900 border border-zinc-800">
                          <p className="text-zinc-500 mb-1">AI Reasoning:</p>
                          <p className="text-zinc-300">{version.ai_reasoning}</p>
                        </div>
                      )}

                      <div className="flex items-center gap-2">
                        <span className="text-zinc-500">
                          {version.approval_state === "approved" ? (
                            <span className="flex items-center gap-1 text-green-400">
                              <CheckCircle2 className="h-3 w-3" /> Approved
                            </span>
                          ) : (
                            <span className="text-amber-400">Pending approval</span>
                          )}
                        </span>

                        {version.snapshot_storage_key && !isFirst && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-6 text-[11px] ml-auto"
                            disabled={isReverting}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRevert(version.id);
                            }}
                          >
                            {isReverting ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <RotateCcw className="h-3 w-3" />
                            )}
                            Revert to this
                          </Button>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Expand indicator */}
                <div className="shrink-0 text-zinc-600">
                  {isExpanded ? (
                    <ChevronUp className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </ScrollArea>
  );
}
