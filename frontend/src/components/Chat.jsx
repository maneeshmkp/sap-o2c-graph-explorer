import { useState, useRef, useEffect } from "react";
import { sendQuery, clearConversation } from "../api";

const EXAMPLE_QUERIES = [
  "Which products have the highest billing documents?",
  "Trace the full flow of sales order 740506",
  "Identify incomplete flows where delivery or billing is missing",
  "Show all cancelled billing documents",
  "Which customers have the most orders?",
  "List top 10 products by total billed amount",
  "Show deliveries where goods movement is not complete",
];

function MessageBubble({ message }) {
  const isUser = message.role === "user";
  const isBlocked = message.blocked;

  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
      <div
        className={`
          max-w-[90%] rounded-xl px-4 py-3 text-sm leading-relaxed
          ${
            isUser
              ? "bg-indigo-600 text-white rounded-br-sm"
              : isBlocked
              ? "bg-amber-900/30 border border-amber-700/30 text-amber-200 rounded-bl-sm"
              : "bg-gray-800 text-gray-200 border border-gray-700/50 rounded-bl-sm"
          }
        `}
      >
        <div className="whitespace-pre-wrap break-words">
          {message.content.split(/(\*\*[^*]+\*\*)/).map((part, i) => {
            if (part.startsWith("**") && part.endsWith("**")) {
              return (
                <span key={i} className="font-semibold text-indigo-300">
                  {part.slice(2, -2)}
                </span>
              );
            }
            return part;
          })}
        </div>

        {message.sql && (
          <details className="mt-2 pt-2 border-t border-gray-700/50">
            <summary className="text-[10px] text-gray-500 cursor-pointer hover:text-gray-400">
              View SQL Query
            </summary>
            <pre className="mt-1 p-2 bg-gray-900 rounded text-[10px] text-green-400 overflow-x-auto app-scrollbar max-h-48 overflow-y-auto">
              {message.sql}
            </pre>
          </details>
        )}

        {message.resultCount !== undefined && (
          <p className="mt-1 text-[10px] text-gray-500">
            {message.resultCount} row{message.resultCount !== 1 ? "s" : ""}{" "}
            returned
          </p>
        )}
      </div>
    </div>
  );
}

function LoadingDots() {
  return (
    <div className="flex justify-start">
      <div className="bg-gray-800 border border-gray-700/50 rounded-xl rounded-bl-sm px-4 py-3">
        <div className="flex gap-1">
          <div className="w-2 h-2 bg-indigo-400 rounded-full animate-bounce [animation-delay:0ms]" />
          <div className="w-2 h-2 bg-indigo-400 rounded-full animate-bounce [animation-delay:150ms]" />
          <div className="w-2 h-2 bg-indigo-400 rounded-full animate-bounce [animation-delay:300ms]" />
        </div>
      </div>
    </div>
  );
}

export default function Chat({ onHighlight }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  async function handleSubmit(e) {
    e?.preventDefault();
    const query = input.trim();
    if (!query || loading) return;

    setInput("");
    setMessages((prev) => [...prev, { role: "user", content: query }]);
    setLoading(true);

    try {
      const result = await sendQuery(query);

      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: result.response,
          sql: result.sql,
          resultCount: result.resultCount,
          blocked: result.blocked,
        },
      ]);

      if (result.highlightIds?.length > 0) {
        onHighlight(result.highlightIds);
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: `Error: ${err.message}. Please check that the backend is running and an LLM API key is configured in backend/.env (Groq, Gemini, OpenRouter, HuggingFace, or Cohere).`,
        },
      ]);
    } finally {
      setLoading(false);
      inputRef.current?.focus();
    }
  }

  async function handleClear() {
    await clearConversation().catch(() => {});
    setMessages([]);
    onHighlight([]);
  }

  function handleExampleClick(query) {
    setInput(query);
    inputRef.current?.focus();
  }

  return (
    <div className="h-full min-h-0 flex flex-col bg-gray-950">
      {/* Chat Header */}
      <div className="flex-shrink-0 px-4 py-3 border-b border-gray-800 bg-gray-900/60 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-white">
            SAP O2C Assistant
          </h2>
          <p className="text-[10px] text-gray-500">
            Ask questions about Order-to-Cash data
          </p>
        </div>
        {messages.length > 0 && (
          <button
            onClick={handleClear}
            className="px-2 py-1 text-[10px] text-gray-400 hover:text-white bg-gray-800 hover:bg-gray-700 rounded border border-gray-700 transition-colors"
          >
            Clear Chat
          </button>
        )}
      </div>

      {/* Messages Area — min-h-0 required for flex child scrolling */}
      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-4 space-y-4 app-scrollbar">
        {messages.length === 0 ? (
          <div className="min-h-full flex flex-col items-center justify-center text-center px-4 py-4">
            <div className="w-12 h-12 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-2xl flex items-center justify-center text-xl mb-4">
              💬
            </div>
            <h3 className="text-base font-semibold text-white mb-1">
              SAP Order-to-Cash Explorer
            </h3>
            <p className="text-xs text-gray-500 mb-6 max-w-[280px]">
              Query sales orders, deliveries, billing documents, payments,
              customers, and products using natural language.
            </p>

            <div className="w-full max-h-[min(50vh,320px)] overflow-y-auto app-scrollbar space-y-2 pr-1">
              <p className="text-[10px] text-gray-600 uppercase tracking-wider sticky top-0 bg-gray-950 pb-2">
                Try these examples
              </p>
              {EXAMPLE_QUERIES.map((q, i) => (
                <button
                  key={i}
                  onClick={() => handleExampleClick(q)}
                  className="w-full text-left px-3 py-2 text-xs text-gray-400 bg-gray-900 hover:bg-gray-800 border border-gray-800 hover:border-gray-700 rounded-lg transition-colors"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            {messages.map((msg, i) => (
              <MessageBubble key={i} message={msg} />
            ))}
            {loading && <LoadingDots />}
          </>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input Area */}
      <form
        onSubmit={handleSubmit}
        className="flex-shrink-0 p-3 border-t border-gray-800 bg-gray-900/60"
      >
        <div className="flex gap-2">
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about sales orders, billing, payments..."
            disabled={loading}
            className="flex-1 px-4 py-2.5 bg-gray-800 border border-gray-700 rounded-lg text-sm text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent disabled:opacity-50 transition-all"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:bg-gray-700 disabled:text-gray-500 text-white text-sm font-medium rounded-lg transition-colors flex items-center gap-2"
          >
            {loading ? (
              <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <svg
                className="w-4 h-4"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={2}
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M6 12L3.269 3.126A59.768 59.768 0 0121.485 12 59.77 59.77 0 013.27 20.876L5.999 12zm0 0h7.5"
                />
              </svg>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
