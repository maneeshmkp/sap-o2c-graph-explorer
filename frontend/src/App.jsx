import { useState, useEffect, useCallback } from "react";
import Layout from "./components/Layout";
import Graph from "./components/Graph";
import Chat from "./components/Chat";
import { fetchGraph } from "./api";

export default function App() {
  const [graphData, setGraphData] = useState(null);
  const [graphLoading, setGraphLoading] = useState(true);
  const [graphError, setGraphError] = useState(null);
  const [highlightIds, setHighlightIds] = useState([]);

  const loadGraph = useCallback(async () => {
    setGraphLoading(true);
    setGraphError(null);
    try {
      const data = await fetchGraph();
      setGraphData(data);
    } catch (err) {
      setGraphError(err.message || "Failed to load graph data");
    } finally {
      setGraphLoading(false);
    }
  }, []);

  useEffect(() => {
    loadGraph();
  }, [loadGraph]);

  const handleHighlight = useCallback((ids) => {
    setHighlightIds(ids);
  }, []);

  return (
    <Layout
      graphPanel={
        <Graph
          graphData={graphData}
          loading={graphLoading}
          error={graphError}
          highlightIds={highlightIds}
          onRefresh={loadGraph}
        />
      }
      chatPanel={<Chat onHighlight={handleHighlight} />}
    />
  );
}
