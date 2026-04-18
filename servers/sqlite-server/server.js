const express = require("express");
const { TOOL_NAMES } = require("../../shared/mcp-schema");
const { logEvent, getLogs } = require("./db");

const app = express();
const PORT = 4003;

app.use(express.json());

function createError(message, details = null) {
  return { message, details };
}

app.post("/tool", (req, res) => {
  const { tool, input } = req.body || {};

  if (!tool) {
    return res.json({ output: null, error: createError("Missing tool in request body") });
  }

  try {
    if (tool === "log_event" || tool === TOOL_NAMES.DB_LOG_EVENT) {
      const output = logEvent(input || {});
      return res.json({ output, error: null });
    }

    if (tool === "get_logs" || tool === TOOL_NAMES.DB_GET_LOGS) {
      const output = { logs: getLogs(input?.limit || 20) };
      return res.json({ output, error: null });
    }

    return res.json({ output: null, error: createError(`Unknown DB tool: ${tool}`) });
  } catch (error) {
    return res.json({
      output: null,
      error: createError(error.message || "SQLite server error", error.details || null)
    });
  }
});

app.listen(PORT, () => {
  console.log(`[sqlite-server] listening on port ${PORT}`);
});
