"use client";

import { useState, useEffect, useRef } from "react";
import {
  Send,
  Bot,
  User,
  Loader2,
  Wrench,
  Plus,
  MessageSquare,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  toolsUsed?: { name: string; summary: string }[];
  createdAt: string;
}

interface ChatInterfaceProps {
  userId: string;
  onFileEdited?: () => void;
}

export function ChatInterface({ userId, onFileEdited }: ChatInterfaceProps) {
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Auto-create session on first load
  useEffect(() => {
    createSession();
  }, []);

  // Scroll to bottom on new messages
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  async function createSession() {
    try {
      const res = await fetch("/api/chat/sessions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": userId,
        },
        body: JSON.stringify({ title: "New Chat" }),
      });
      const json = await res.json();
      if (json.success) {
        setSessionId(json.data.id);
        setMessages([]);
      }
    } catch (err) {
      console.error("Failed to create session:", err);
    }
  }

  async function handleSend() {
    if (!input.trim() || !sessionId || sending) return;

    const userMessage = input.trim();
    setInput("");
    setSending(true);

    // Add user message immediately
    const userMsg: Message = {
      id: `user-${Date.now()}`,
      role: "user",
      content: userMessage,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);

    try {
      const res = await fetch("/api/chat/send", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": userId,
        },
        body: JSON.stringify({
          session_id: sessionId,
          message: userMessage,
        }),
      });

      const json = await res.json();

      if (json.success) {
        const aiMsg: Message = {
          id: `ai-${Date.now()}`,
          role: "assistant",
          content: json.data.message,
          toolsUsed: json.data.tools_used,
          createdAt: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, aiMsg]);

        // If any tool was edit_file or revert_file, notify parent
        const editTools = (json.data.tools_used || []).filter(
          (t: { name: string }) =>
            t.name === "edit_file" || t.name === "revert_file"
        );
        if (editTools.length > 0) {
          onFileEdited?.();
        }
      } else {
        const errMsg: Message = {
          id: `err-${Date.now()}`,
          role: "assistant",
          content: `Error: ${json.error}`,
          createdAt: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, errMsg]);
      }
    } catch (err) {
      const errMsg: Message = {
        id: `err-${Date.now()}`,
        role: "assistant",
        content: "Failed to get a response. Please try again.",
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, errMsg]);
    } finally {
      setSending(false);
      textareaRef.current?.focus();
    }
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="h-11 border-b border-zinc-800 flex items-center justify-between px-4 shrink-0">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-purple-400" />
          <span className="text-sm font-medium">AI Chat</span>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="h-7 text-xs"
          onClick={createSession}
        >
          <Plus className="h-3 w-3" />
          New
        </Button>
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto">
        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center p-6">
            <Bot className="h-10 w-10 text-zinc-700 mb-3" />
            <p className="text-zinc-400 text-sm">Ask me to edit your files</p>
            <p className="text-zinc-600 text-xs mt-1 max-w-[200px]">
              I can read, edit, and manage your Dropbox files. Every edit creates
              a version snapshot.
            </p>
            <div className="mt-4 space-y-1.5">
              {[
                "List my files",
                "Read the contents of /notes.txt",
                "Create a new file called /todo.txt",
              ].map((suggestion) => (
                <button
                  key={suggestion}
                  onClick={() => {
                    setInput(suggestion);
                    textareaRef.current?.focus();
                  }}
                  className="block w-full text-left text-xs text-zinc-500 hover:text-zinc-300 px-3 py-1.5 rounded bg-zinc-900 hover:bg-zinc-800 transition-colors cursor-pointer"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="p-3 space-y-3">
            {messages.map((msg) => (
              <div key={msg.id} className="flex gap-2">
                <div
                  className={`shrink-0 w-6 h-6 rounded-full flex items-center justify-center mt-0.5 ${
                    msg.role === "assistant"
                      ? "bg-purple-600/20 text-purple-400"
                      : "bg-blue-600/20 text-blue-400"
                  }`}
                >
                  {msg.role === "assistant" ? (
                    <Bot className="h-3.5 w-3.5" />
                  ) : (
                    <User className="h-3.5 w-3.5" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm text-zinc-200 whitespace-pre-wrap break-words">
                    {msg.content}
                  </div>

                  {/* Tool usage badges */}
                  {msg.toolsUsed && msg.toolsUsed.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-2">
                      {msg.toolsUsed.map((tool, i) => (
                        <Badge
                          key={i}
                          variant="secondary"
                          className="text-[10px] font-normal"
                        >
                          <Wrench className="h-2.5 w-2.5 mr-1" />
                          {tool.summary}
                        </Badge>
                      ))}
                    </div>
                  )}

                  <p className="text-[10px] text-zinc-700 mt-1">
                    {new Date(msg.createdAt).toLocaleTimeString()}
                  </p>
                </div>
              </div>
            ))}

            {/* Typing indicator */}
            {sending && (
              <div className="flex gap-2">
                <div className="shrink-0 w-6 h-6 rounded-full flex items-center justify-center bg-purple-600/20 text-purple-400">
                  <Bot className="h-3.5 w-3.5" />
                </div>
                <div className="flex items-center gap-1 text-xs text-zinc-500">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Thinking...
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Input */}
      <div className="border-t border-zinc-800 p-3">
        <div className="flex gap-2">
          <textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask me to edit your files..."
            rows={1}
            className="flex-1 resize-none bg-zinc-900 border border-zinc-800 rounded-md px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:ring-1 focus:ring-zinc-600"
            disabled={sending || !sessionId}
          />
          <Button
            size="icon"
            onClick={handleSend}
            disabled={!input.trim() || sending || !sessionId}
            className="shrink-0 bg-purple-600 hover:bg-purple-700 text-white"
          >
            {sending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
