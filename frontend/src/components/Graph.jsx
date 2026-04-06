import { useCallback, useEffect, useRef, useState } from "react";
import ReactFlow, {
  Background,
  Controls,
  MiniMap,
  Panel,
  useNodesState,
  useEdgesState,
  MarkerType,
} from "reactflow";
import "reactflow/dist/style.css";

/* ─── Custom Node Component ─── */
function CustomNode({ data, selected }) {
  const [expanded, setExpanded] = useState(false);
  const isHighlighted = data.highlighted;

  return (
    <div
      className={`
        rounded-lg border shadow-lg transition-all duration-200 cursor-pointer
        min-w-[200px] max-w-[240px]
        ${
          isHighlighted
            ? "ring-2 ring-yellow-400 shadow-yellow-400/20 scale-105"
            : selected
            ? "ring-2 ring-indigo-400 shadow-indigo-400/20"
            : "hover:shadow-xl"
        }
      `}
      style={{
        background: `linear-gradient(135deg, ${data.color}15, ${data.color}08)`,
        borderColor: isHighlighted ? "#facc15" : `${data.color}40`,
      }}
      onClick={() => setExpanded(!expanded)}
    >
      {/* Header */}
      <div
        className="px-3 py-2 rounded-t-lg border-b flex items-center gap-2"
        style={{
          background: `${data.color}20`,
          borderColor: `${data.color}30`,
        }}
      >
        <span className="text-sm">{data.icon}</span>
        <span
          className="text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: data.color }}
        >
          {data.entityType}
        </span>
      </div>

      {/* Body */}
      <div className="px-3 py-2">
        <p className="text-xs font-medium text-gray-200 truncate">
          {data.label}
        </p>

        {/* Expanded Metadata */}
        {expanded && data.metadata && (
          <div className="mt-2 pt-2 border-t border-gray-700/50 space-y-1">
            {Object.entries(data.metadata).map(([key, value]) => (
              <div key={key} className="flex justify-between gap-2">
                <span className="text-[10px] text-gray-500 capitalize">
                  {key}:
                </span>
                <span className="text-[10px] text-gray-300 truncate text-right max-w-[120px]">
                  {String(value)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

const nodeTypes = { custom: CustomNode };

/* ─── SAP O2C Entity Types ─── */
const ENTITY_TYPES = [
  { type: "Customer", color: "#6366f1", icon: "🏢" },
  { type: "Address", color: "#8b5cf6", icon: "📍" },
  { type: "Product", color: "#f59e0b", icon: "📦" },
  { type: "SalesOrder", color: "#3b82f6", icon: "🛒" },
  { type: "Delivery", color: "#10b981", icon: "🚚" },
  { type: "BillingDoc", color: "#ef4444", icon: "🧾" },
  { type: "Payment", color: "#06b6d4", icon: "💰" },
];

/* ─── Filter Buttons ─── */
function FilterBar({ activeFilters, onToggle, nodeCounts }) {
  return (
    <div className="flex flex-nowrap md:flex-wrap gap-1.5 p-3 bg-gray-900/60 border-b border-gray-800 overflow-x-auto app-scrollbar shrink-0">
      <span className="text-[10px] text-gray-500 uppercase tracking-wider self-center mr-1 shrink-0">
        Filter:
      </span>
      {ENTITY_TYPES.map(({ type, color, icon }) => {
        const active = activeFilters.includes(type);
        const count = nodeCounts[type] || 0;
        return (
          <button
            key={type}
            onClick={() => onToggle(type)}
            className={`
              shrink-0 px-2 py-1 rounded text-[10px] font-medium border transition-all
              ${active ? "opacity-100" : "opacity-40 hover:opacity-70"}
            `}
            style={{
              borderColor: active ? color : "#374151",
              background: active ? `${color}20` : "transparent",
              color: active ? color : "#9ca3af",
            }}
          >
            {icon} {type} ({count})
          </button>
        );
      })}
    </div>
  );
}

/* ─── Main Graph Component ─── */
export default function Graph({
  graphData,
  loading,
  error,
  highlightIds = [],
  onRefresh,
}) {
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [activeFilters, setActiveFilters] = useState(
    ENTITY_TYPES.map((e) => e.type)
  );
  const [nodeCounts, setNodeCounts] = useState({});
  const [zoomPct, setZoomPct] = useState(100);
  const rfInst = useRef(null);
  const viewportInitialized = useRef(false);

  useEffect(() => {
    viewportInitialized.current = false;
  }, [graphData]);

  useEffect(() => {
    const inst = rfInst.current;
    if (!inst || !graphData || nodes.length === 0) return;
    if (viewportInitialized.current) return;
    viewportInitialized.current = true;
    requestAnimationFrame(() => {
      const n = nodes.length;
      if (n > 70) {
        inst.setViewport({ x: 60, y: 40, zoom: 0.55 });
      } else if (n > 25) {
        inst.setViewport({ x: 40, y: 30, zoom: 0.75 });
      } else {
        inst.fitView({ padding: 0.15, maxZoom: 1.15, minZoom: 0.08 });
      }
      setZoomPct(Math.round(inst.getZoom() * 100));
    });
  }, [graphData, nodes.length]);

  useEffect(() => {
    if (!graphData) return;

    // Count nodes per type
    const counts = {};
    for (const n of graphData.nodes) {
      counts[n.data.entityType] = (counts[n.data.entityType] || 0) + 1;
    }
    setNodeCounts(counts);

    const filteredNodes = graphData.nodes
      .filter((n) => activeFilters.includes(n.data.entityType))
      .map((n) => ({
        ...n,
        data: {
          ...n.data,
          highlighted: highlightIds.includes(n.id),
        },
      }));

    const nodeIds = new Set(filteredNodes.map((n) => n.id));
    const filteredEdges = graphData.edges
      .filter((e) => nodeIds.has(e.source) && nodeIds.has(e.target))
      .map((e) => ({
        ...e,
        markerEnd: { type: MarkerType.ArrowClosed, color: "#64748b" },
      }));

    setNodes(filteredNodes);
    setEdges(filteredEdges);
  }, [graphData, activeFilters, highlightIds]);

  const toggleFilter = useCallback((type) => {
    setActiveFilters((prev) =>
      prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type]
    );
  }, []);

  if (loading) {
    return (
      <div className="h-full flex items-center justify-center bg-gray-950">
        <div className="text-center">
          <div className="w-10 h-10 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-sm text-gray-400">Loading graph data...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="h-full flex items-center justify-center bg-gray-950">
        <div className="text-center p-6">
          <p className="text-red-400 text-sm mb-3">{error}</p>
          <button
            onClick={onRefresh}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-sm rounded-lg transition-colors"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const bounds = graphData?.bounds;
  const canvasW = bounds?.width ?? 3200;
  const canvasH = bounds?.height ?? 2400;

  return (
    <div className="h-full min-h-0 flex flex-col bg-gray-950">
      <FilterBar
        activeFilters={activeFilters}
        onToggle={toggleFilter}
        nodeCounts={nodeCounts}
      />

      {/* Middle: scrollable graph region (scrollbars when panel is smaller than canvas min size) */}
      <div
        className="flex-1 min-h-0 overflow-x-auto overflow-y-auto app-scrollbar border-t border-b border-gray-700/80 bg-gray-900/50 shadow-inner"
        style={{ scrollbarGutter: "stable both-edges" }}
        role="region"
        aria-label="Graph canvas — use scrollbars to move around the graph"
      >
        <div className="h-full min-h-[520px] w-full min-w-[720px] box-border p-1">
          <div
            className="rounded-md border border-gray-800 bg-gray-950 overflow-hidden shrink-0"
            style={{
              width: canvasW,
              height: canvasH,
              minWidth: canvasW,
              minHeight: canvasH,
            }}
          >
            <ReactFlow
              className="bg-gray-950"
              style={{ width: canvasW, height: canvasH }}
              nodes={nodes}
              edges={edges}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              nodeTypes={nodeTypes}
              onInit={(inst) => {
                rfInst.current = inst;
              }}
              onMoveEnd={(_, vp) => setZoomPct(Math.round(vp.zoom * 100))}
              fitView={false}
              minZoom={0.05}
              maxZoom={2}
              defaultEdgeOptions={{
                type: "smoothstep",
                animated: true,
              }}
              proOptions={{ hideAttribution: true }}
            >
              <Background color="#1e293b" gap={20} size={1} />
              <Panel
                position="top-right"
                className="flex items-center gap-1 rounded-lg border border-gray-700 bg-gray-900/95 p-1 shadow-lg backdrop-blur-sm"
              >
                <button
                  type="button"
                  className="rounded px-2 py-1 text-xs font-medium text-gray-200 hover:bg-gray-700"
                  onClick={() => rfInst.current?.zoomOut()}
                  aria-label="Zoom out"
                >
                  −
                </button>
                <span className="min-w-[3rem] text-center text-[11px] tabular-nums text-gray-400">
                  {zoomPct}%
                </span>
                <button
                  type="button"
                  className="rounded px-2 py-1 text-xs font-medium text-gray-200 hover:bg-gray-700"
                  onClick={() => rfInst.current?.zoomIn()}
                  aria-label="Zoom in"
                >
                  +
                </button>
                <button
                  type="button"
                  className="ml-1 rounded border border-gray-600 px-2 py-1 text-[11px] font-medium text-indigo-300 hover:bg-gray-800"
                  onClick={() => {
                    const inst = rfInst.current;
                    if (!inst) return;
                    inst.fitView({
                      padding: 0.12,
                      maxZoom: 1,
                      minZoom: 0.08,
                    });
                    requestAnimationFrame(() =>
                      setZoomPct(Math.round(inst.getZoom() * 100))
                    );
                  }}
                >
                  Fit
                </button>
              </Panel>
              <Controls
                className="!bg-gray-800 !border-gray-700 !rounded-lg !shadow-xl"
                showInteractive={false}
              />
              <MiniMap
                nodeColor={(n) => n.data?.color || "#6366f1"}
                maskColor="rgba(3, 7, 18, 0.85)"
                className="!bg-gray-900 !border-gray-700 !rounded-lg"
              />
            </ReactFlow>
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className="flex-shrink-0 px-3 py-2 bg-gray-900/60 border-t border-gray-800 flex items-center gap-3 flex-nowrap overflow-x-auto app-scrollbar">
        <span className="text-[10px] text-gray-500 uppercase tracking-wider">
          Flow:
        </span>
        <span className="text-[10px] text-gray-400">
          Customer → Sales Order → Delivery → Billing Doc → Payment
        </span>
        {highlightIds.length > 0 && (
          <span className="flex items-center gap-1 ml-2 pl-2 border-l border-gray-700">
            <span className="w-2 h-2 rounded-full bg-yellow-400" />
            <span className="text-[10px] text-yellow-400">
              Highlighted ({highlightIds.length})
            </span>
          </span>
        )}
      </div>
    </div>
  );
}
