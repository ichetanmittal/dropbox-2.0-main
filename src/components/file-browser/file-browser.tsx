"use client";

import { useState } from "react";
import {
  Folder,
  File,
  FileText,
  FileSpreadsheet,
  Image,
  Film,
  Music,
  FileCode,
  ChevronRight,
  RefreshCw,
  ArrowLeft,
} from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DropboxFileEntry } from "@/types";

function getFileIcon(name: string, tag: string) {
  if (tag === "folder") return <Folder className="h-4 w-4 text-blue-400" />;

  const ext = name.split(".").pop()?.toLowerCase() || "";
  const iconMap: Record<string, React.ReactNode> = {
    xlsx: <FileSpreadsheet className="h-4 w-4 text-green-400" />,
    xls: <FileSpreadsheet className="h-4 w-4 text-green-400" />,
    csv: <FileSpreadsheet className="h-4 w-4 text-green-400" />,
    doc: <FileText className="h-4 w-4 text-blue-400" />,
    docx: <FileText className="h-4 w-4 text-blue-400" />,
    pdf: <FileText className="h-4 w-4 text-red-400" />,
    png: <Image className="h-4 w-4 text-purple-400" />,
    jpg: <Image className="h-4 w-4 text-purple-400" />,
    jpeg: <Image className="h-4 w-4 text-purple-400" />,
    gif: <Image className="h-4 w-4 text-purple-400" />,
    svg: <Image className="h-4 w-4 text-purple-400" />,
    mp4: <Film className="h-4 w-4 text-pink-400" />,
    mov: <Film className="h-4 w-4 text-pink-400" />,
    mp3: <Music className="h-4 w-4 text-yellow-400" />,
    wav: <Music className="h-4 w-4 text-yellow-400" />,
    js: <FileCode className="h-4 w-4 text-yellow-400" />,
    ts: <FileCode className="h-4 w-4 text-blue-400" />,
    py: <FileCode className="h-4 w-4 text-green-400" />,
    md: <FileText className="h-4 w-4 text-zinc-400" />,
    txt: <FileText className="h-4 w-4 text-zinc-400" />,
    json: <FileCode className="h-4 w-4 text-yellow-400" />,
  };

  return iconMap[ext] || <File className="h-4 w-4 text-zinc-400" />;
}

function formatSize(bytes?: number): string {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

interface FileBrowserProps {
  userId: string;
  onFileSelect: (file: DropboxFileEntry) => void;
}

export function FileBrowser({ userId, onFileSelect }: FileBrowserProps) {
  const [currentPath, setCurrentPath] = useState("");
  const [files, setFiles] = useState<DropboxFileEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  const [initialized, setInitialized] = useState(false);

  async function loadFiles(path: string) {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/files/list?path=${encodeURIComponent(path)}`, {
        headers: { "x-user-id": userId },
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error);
      setFiles(json.data);
      setCurrentPath(path);
      setInitialized(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load files");
    } finally {
      setLoading(false);
    }
  }

  // Load root on first render
  if (!initialized && !loading) {
    loadFiles("");
  }

  function handleClick(entry: DropboxFileEntry) {
    if (entry.tag === "folder") {
      loadFiles(entry.path_lower);
    } else {
      onFileSelect(entry);
    }
  }

  function goUp() {
    const parts = currentPath.split("/").filter(Boolean);
    parts.pop();
    loadFiles(parts.length ? "/" + parts.join("/") : "");
  }

  const breadcrumbs = currentPath.split("/").filter(Boolean);
  const filtered = files.filter((f) =>
    f.name.toLowerCase().includes(filter.toLowerCase())
  );

  // Sort: folders first, then files alphabetically
  const sorted = [...filtered].sort((a, b) => {
    if (a.tag === "folder" && b.tag !== "folder") return -1;
    if (a.tag !== "folder" && b.tag === "folder") return 1;
    return a.name.localeCompare(b.name);
  });

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="p-3 border-b border-zinc-800">
        <div className="flex items-center gap-2 mb-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={goUp}
            disabled={!currentPath}
            className="h-7 w-7"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>

          <div className="flex items-center gap-1 text-sm text-zinc-400 overflow-x-auto flex-1">
            <button
              onClick={() => loadFiles("")}
              className="hover:text-zinc-100 transition-colors cursor-pointer"
            >
              Dropbox
            </button>
            {breadcrumbs.map((crumb, i) => (
              <span key={i} className="flex items-center gap-1">
                <ChevronRight className="h-3 w-3" />
                <button
                  onClick={() =>
                    loadFiles("/" + breadcrumbs.slice(0, i + 1).join("/"))
                  }
                  className="hover:text-zinc-100 transition-colors cursor-pointer"
                >
                  {crumb}
                </button>
              </span>
            ))}
          </div>

          <Button
            variant="ghost"
            size="icon"
            onClick={() => loadFiles(currentPath)}
            className="h-7 w-7"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </Button>
        </div>

        <Input
          placeholder="Filter files..."
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="h-7 text-xs"
        />
      </div>

      {/* File list */}
      <ScrollArea className="flex-1">
        {error && (
          <div className="p-4 text-sm text-red-400">{error}</div>
        )}

        {loading && !files.length && (
          <div className="p-4 text-sm text-zinc-500">Loading files...</div>
        )}

        {!loading && !error && sorted.length === 0 && initialized && (
          <div className="p-4 text-sm text-zinc-500">This folder is empty</div>
        )}

        <div className="p-1">
          {sorted.map((entry) => (
            <button
              key={entry.id}
              onClick={() => handleClick(entry)}
              className="w-full flex items-center gap-3 px-3 py-2 rounded-md hover:bg-zinc-800/50 transition-colors text-left cursor-pointer"
            >
              {getFileIcon(entry.name, entry.tag)}
              <div className="flex-1 min-w-0">
                <p className="text-sm text-zinc-100 truncate">{entry.name}</p>
                {entry.tag === "file" && entry.server_modified && (
                  <p className="text-xs text-zinc-500">
                    {formatSize(entry.size)}
                    {entry.server_modified &&
                      ` · ${new Date(entry.server_modified).toLocaleDateString()}`}
                  </p>
                )}
              </div>
              {entry.tag === "folder" && (
                <ChevronRight className="h-4 w-4 text-zinc-600" />
              )}
            </button>
          ))}
        </div>
      </ScrollArea>
    </div>
  );
}
