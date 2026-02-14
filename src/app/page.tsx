"use client";

import { useState, useEffect } from "react";
import {
  Cloud,
  LogOut,
  HardDrive,
  Bot,
  Clock,
  Shield,
  Search,
  Loader2,
  Download,
  Eye,
  FileText,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { FileBrowser } from "@/components/file-browser/file-browser";
import { VersionTimeline } from "@/components/timeline/version-timeline";
import { ChatInterface } from "@/components/chat/chat-interface";
import { DropboxFileEntry } from "@/types";

export default function Home() {
  const [userId, setUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<DropboxFileEntry | null>(null);
  const [timelineKey, setTimelineKey] = useState(0); // increment to force timeline refresh
  const [rightPanel, setRightPanel] = useState<"timeline" | "chat">("chat");

  // Check URL params for user_id after OAuth redirect
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const uid = params.get("user_id");
    const error = params.get("error");

    if (uid) {
      setUserId(uid);
      localStorage.setItem("dropbox2_user_id", uid);
      // Clean URL
      window.history.replaceState({}, "", "/");
    } else if (error) {
      console.error("Auth error:", error);
      window.history.replaceState({}, "", "/");
    } else {
      // Check localStorage for existing session
      const stored = localStorage.getItem("dropbox2_user_id");
      if (stored) setUserId(stored);
    }
  }, []);

  async function handleConnect() {
    setLoading(true);
    try {
      const res = await fetch("/api/auth/dropbox");
      const json = await res.json();
      if (json.success) {
        localStorage.setItem("dropbox2_oauth_state", json.data.state);
        window.location.href = json.data.url;
      }
    } catch (err) {
      console.error("Failed to start auth:", err);
      setLoading(false);
    }
  }

  async function handleLogout() {
    if (!userId) return;
    await fetch("/api/auth/logout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user_id: userId }),
    });
    localStorage.removeItem("dropbox2_user_id");
    setUserId(null);
    setSelectedFile(null);
  }

  // ========================
  // LOGGED OUT — Landing Page
  // ========================
  if (!userId) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-8">
        <div className="max-w-lg w-full text-center space-y-8">
          {/* Logo */}
          <div className="flex items-center justify-center gap-3">
            <div className="p-3 rounded-xl bg-blue-600/20 border border-blue-500/30">
              <HardDrive className="h-8 w-8 text-blue-400" />
            </div>
            <div>
              <h1 className="text-3xl font-bold tracking-tight">Dropbox 2.0</h1>
              <p className="text-sm text-zinc-400">AI-Native File Management</p>
            </div>
          </div>

          {/* Tagline */}
          <p className="text-zinc-400 text-lg leading-relaxed">
            Let AI agents edit your files with full version control.
            <br />
            <span className="text-zinc-300">
              Always know what changed, why, and revert anytime.
            </span>
          </p>

          {/* Features */}
          <div className="grid grid-cols-2 gap-3 text-left">
            <div className="p-3 rounded-lg bg-zinc-900 border border-zinc-800">
              <Bot className="h-5 w-5 text-purple-400 mb-2" />
              <p className="text-sm font-medium">AI File Editing</p>
              <p className="text-xs text-zinc-500">
                Chat with AI to edit spreadsheets, docs, and more
              </p>
            </div>
            <div className="p-3 rounded-lg bg-zinc-900 border border-zinc-800">
              <Clock className="h-5 w-5 text-amber-400 mb-2" />
              <p className="text-sm font-medium">Time Travel</p>
              <p className="text-xs text-zinc-500">
                Revert any file to any point in time
              </p>
            </div>
            <div className="p-3 rounded-lg bg-zinc-900 border border-zinc-800">
              <Shield className="h-5 w-5 text-green-400 mb-2" />
              <p className="text-sm font-medium">Auto Snapshots</p>
              <p className="text-xs text-zinc-500">
                Every edit is safely versioned before it happens
              </p>
            </div>
            <div className="p-3 rounded-lg bg-zinc-900 border border-zinc-800">
              <Search className="h-5 w-5 text-blue-400 mb-2" />
              <p className="text-sm font-medium">Smart Search</p>
              <p className="text-xs text-zinc-500">
                Search by what changed and why
              </p>
            </div>
          </div>

          {/* Connect Button */}
          <div className="space-y-3">
            <Button
              onClick={handleConnect}
              disabled={loading}
              className="w-full h-12 text-base bg-blue-600 hover:bg-blue-700 text-white"
            >
              {loading ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <Cloud className="h-5 w-5" />
              )}
              {loading ? "Connecting..." : "Connect with Dropbox"}
            </Button>

            <p className="text-xs text-zinc-600">
              We&apos;ll ask for permission to read and write your Dropbox files.
              <br />
              Every edit creates a snapshot first — your files are always safe.
            </p>
          </div>
        </div>
      </div>
    );
  }

  // ========================
  // LOGGED IN — Dashboard
  // ========================
  return (
    <div className="h-screen flex flex-col">
      {/* Top bar */}
      <header className="h-12 border-b border-zinc-800 flex items-center justify-between px-4 shrink-0">
        <div className="flex items-center gap-2">
          <HardDrive className="h-5 w-5 text-blue-400" />
          <span className="font-semibold text-sm">Dropbox 2.0</span>
          <Badge variant="info" className="text-[10px]">
            Phase 3
          </Badge>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant="success" className="text-[10px]">
            Connected
          </Badge>
          <Button variant="ghost" size="sm" onClick={handleLogout}>
            <LogOut className="h-3.5 w-3.5" />
            Logout
          </Button>
        </div>
      </header>

      {/* Main content */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left: File Browser */}
        <div className="w-80 border-r border-zinc-800 shrink-0">
          <FileBrowser
            userId={userId}
            onFileSelect={(file) => setSelectedFile(file)}
          />
        </div>

        {/* Center: File preview */}
        <div className="flex-1 flex flex-col overflow-hidden">
          {selectedFile ? (
            <>
              {/* File header bar */}
              <div className="h-11 border-b border-zinc-800 flex items-center justify-between px-4 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <FileText className="h-4 w-4 text-zinc-400 shrink-0" />
                  <span className="text-sm font-medium truncate">
                    {selectedFile.name}
                  </span>
                  <span className="text-xs text-zinc-500 shrink-0">
                    {selectedFile.size
                      ? `${(selectedFile.size / 1024).toFixed(1)} KB`
                      : ""}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="text-[10px]">
                    <Eye className="h-3 w-3 mr-1" />
                    Preview
                  </Badge>
                  <a
                    href={`/api/files/raw?user_id=${userId}&path=${encodeURIComponent(selectedFile.path_lower)}`}
                    download={selectedFile.name}
                    className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-200 transition-colors"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download
                  </a>
                </div>
              </div>

              {/* File preview area */}
              <FilePreview
                path={selectedFile.path_lower}
                name={selectedFile.name}
                userId={userId}
              />
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center">
              <div className="text-center space-y-3">
                <Cloud className="h-16 w-16 text-zinc-800 mx-auto" />
                <p className="text-zinc-500">Select a file to get started</p>
                <p className="text-xs text-zinc-600">
                  Browse your Dropbox files on the left
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Right: Timeline / Chat panel */}
        <div className="w-96 border-l border-zinc-800 shrink-0 flex flex-col">
          {/* Panel tabs */}
          <div className="h-11 border-b border-zinc-800 flex items-center gap-1 px-2 shrink-0">
            <button
              onClick={() => setRightPanel("chat")}
              className={`px-3 py-1.5 rounded text-xs font-medium transition-colors cursor-pointer ${
                rightPanel === "chat"
                  ? "bg-purple-600/20 text-purple-400"
                  : "text-zinc-500 hover:text-zinc-300"
              }`}
            >
              <Bot className="h-3.5 w-3.5 inline mr-1" />
              AI Chat
            </button>
            <button
              onClick={() => setRightPanel("timeline")}
              className={`px-3 py-1.5 rounded text-xs font-medium transition-colors cursor-pointer ${
                rightPanel === "timeline"
                  ? "bg-blue-600/20 text-blue-400"
                  : "text-zinc-500 hover:text-zinc-300"
              }`}
            >
              <Clock className="h-3.5 w-3.5 inline mr-1" />
              Timeline
            </button>
          </div>

          {/* Panel content */}
          <div className="flex-1 overflow-hidden">
            {rightPanel === "chat" ? (
              <ChatInterface
                userId={userId}
                onFileEdited={() => {
                  // Refresh timeline and file preview
                  setTimelineKey((k) => k + 1);
                  if (selectedFile) {
                    const file = selectedFile;
                    setSelectedFile(null);
                    setTimeout(() => setSelectedFile(file), 100);
                  }
                }}
              />
            ) : selectedFile ? (
              <VersionTimeline
                key={`${selectedFile.path_lower}-${timelineKey}`}
                filePath={selectedFile.path_lower}
                userId={userId}
                onRevert={() => {
                  setTimelineKey((k) => k + 1);
                  const file = selectedFile;
                  setSelectedFile(null);
                  setTimeout(() => setSelectedFile(file), 100);
                }}
              />
            ) : (
              <div className="flex flex-col items-center justify-center h-full text-center p-6">
                <Clock className="h-10 w-10 text-zinc-700 mb-3" />
                <p className="text-zinc-400 text-sm">Select a file to see its history</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ========================
// File Preview Component
// ========================
function FilePreview({
  path,
  name,
  userId,
}: {
  path: string;
  name: string;
  userId: string;
}) {
  const ext = name.split(".").pop()?.toLowerCase() || "";
  const rawUrl = `/api/files/raw?user_id=${encodeURIComponent(userId)}&path=${encodeURIComponent(path)}`;

  const pdfExts = ["pdf"];
  const imageExts = ["png", "jpg", "jpeg", "gif", "svg", "webp"];
  const textExts = [
    "txt", "md", "csv", "json", "xml", "html", "css",
    "js", "ts", "py", "rb", "java", "c", "cpp", "h",
    "yml", "yaml", "toml", "ini", "log", "sh",
  ];
  const videoExts = ["mp4", "mov", "webm"];
  const audioExts = ["mp3", "wav", "ogg"];

  if (pdfExts.includes(ext)) {
    return (
      <div className="flex-1">
        <iframe
          src={rawUrl}
          className="w-full h-full border-0"
          title={name}
        />
      </div>
    );
  }

  if (imageExts.includes(ext)) {
    return (
      <div className="flex-1 flex items-center justify-center p-8 overflow-auto bg-zinc-900/50">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={rawUrl}
          alt={name}
          className="max-w-full max-h-full object-contain rounded-lg"
        />
      </div>
    );
  }

  if (textExts.includes(ext)) {
    return <TextPreview url={rawUrl} />;
  }

  if (videoExts.includes(ext)) {
    return (
      <div className="flex-1 flex items-center justify-center p-8 bg-zinc-900/50">
        <video controls className="max-w-full max-h-full rounded-lg">
          <source src={rawUrl} />
        </video>
      </div>
    );
  }

  if (audioExts.includes(ext)) {
    return (
      <div className="flex-1 flex items-center justify-center p-8">
        <audio controls>
          <source src={rawUrl} />
        </audio>
      </div>
    );
  }

  // Unsupported file type
  return (
    <div className="flex-1 flex items-center justify-center">
      <div className="text-center space-y-4">
        <HardDrive className="h-16 w-16 text-zinc-700 mx-auto" />
        <p className="text-zinc-400">Preview not available for .{ext} files</p>
        <a
          href={rawUrl}
          download={name}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-zinc-800 text-sm text-zinc-200 hover:bg-zinc-700 transition-colors"
        >
          <Download className="h-4 w-4" />
          Download File
        </a>
      </div>
    </div>
  );
}

// Text file preview with fetched content
function TextPreview({ url }: { url: string }) {
  const [content, setContent] = useState<string | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    setContent(null);
    setError(false);
    fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error("Failed");
        return res.text();
      })
      .then(setContent)
      .catch(() => setError(true));
  }, [url]);

  if (error) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <p className="text-red-400 text-sm">Failed to load file content</p>
      </div>
    );
  }

  if (content === null) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-zinc-500" />
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-auto bg-zinc-900/50">
      <pre className="p-4 text-sm text-zinc-300 font-mono whitespace-pre-wrap break-words">
        {content}
      </pre>
    </div>
  );
}
