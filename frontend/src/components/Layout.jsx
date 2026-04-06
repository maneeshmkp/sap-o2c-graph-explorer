import { useState } from "react";

export default function Layout({ children, graphPanel, chatPanel }) {
  const [splitPos, setSplitPos] = useState(55);
  const [dragging, setDragging] = useState(false);

  function handleMouseDown(e) {
    e.preventDefault();
    setDragging(true);

    const handleMouseMove = (moveEvent) => {
      const pct = (moveEvent.clientX / window.innerWidth) * 100;
      setSplitPos(Math.min(80, Math.max(30, pct)));
    };

    const handleMouseUp = () => {
      setDragging(false);
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
  }

  return (
    <div className="h-screen flex flex-col bg-gray-950 overflow-hidden min-h-0">
      {/* Header */}
      <header className="flex-shrink-0 border-b border-gray-800 bg-gray-900/80 backdrop-blur-sm px-6 py-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-lg flex items-center justify-center text-sm font-bold">
              G
            </div>
            <div>
              <h1 className="text-lg font-semibold text-white tracking-tight">
                Graph Data Explorer
              </h1>
              <p className="text-xs text-gray-400">
                Data Modeling & LLM Query System
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="px-2 py-1 text-[10px] font-medium bg-emerald-500/10 text-emerald-400 rounded border border-emerald-500/20">
              CONNECTED
            </span>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 flex overflow-hidden relative min-h-0">
        {/* Graph Panel */}
        <div
          className="h-full min-h-0 overflow-hidden flex flex-col"
          style={{ width: `${splitPos}%` }}
        >
          {graphPanel}
        </div>

        {/* Resize Handle */}
        <div
          className={`w-1 cursor-col-resize flex-shrink-0 relative group transition-colors ${
            dragging ? "bg-indigo-500" : "bg-gray-800 hover:bg-indigo-500/50"
          }`}
          onMouseDown={handleMouseDown}
        >
          <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 left-1/2 w-4 h-8 flex items-center justify-center">
            <div className="w-0.5 h-6 bg-gray-600 group-hover:bg-indigo-400 rounded-full transition-colors" />
          </div>
        </div>

        {/* Chat Panel */}
        <div
          className="h-full min-h-0 overflow-hidden flex flex-col"
          style={{ width: `${100 - splitPos}%` }}
        >
          {chatPanel}
        </div>
      </div>
    </div>
  );
}
