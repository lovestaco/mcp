const express = require("express");
const { TOOL_NAMES, splitToolName, isAllowedTool } = require("../shared/mcp-schema");

const app = express();
const PORT = 3000;

const ROUTE_MAP = {
  github: "http://localhost:4001/tool",
  slack: "http://localhost:4002/tool",
  db: "http://localhost:4003/tool"
};

app.use(express.json());

function createError(message, details = null) {
  return { message, details };
}

async function callToolServer(url, tool, input) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ tool, input })
  });

  const payload = await response.json();
  return payload;
}

async function logToDb(tool, input, outputOrError) {
  try {
    await callToolServer(ROUTE_MAP.db, TOOL_NAMES.DB_LOG_EVENT, {
      tool,
      input,
      output: outputOrError
    });
  } catch (error) {
    console.error("[gateway] failed to log to DB:", error.message);
  }
}

app.post("/mcp", async (req, res) => {
  const { tool, input } = req.body || {};

  if (!tool) {
    return res.json({ output: null, error: createError("Missing tool in request body") });
  }

  if (!isAllowedTool(tool)) {
    const blocked = { output: null, error: createError(`Tool not allowlisted: ${tool}`) };
    await logToDb(tool, input || {}, blocked);
    return res.json(blocked);
  }

  const { namespace, action } = splitToolName(tool);
  const targetUrl = ROUTE_MAP[namespace];

  if (!targetUrl) {
    const blocked = { output: null, error: createError(`No route for namespace: ${namespace}`) };
    await logToDb(tool, input || {}, blocked);
    return res.json(blocked);
  }

  try {
    const serverResponse = await callToolServer(targetUrl, action, input || {});

    if (
      tool === TOOL_NAMES.GITHUB_GET_README &&
      !serverResponse.error &&
      typeof serverResponse?.output?.content === "string" &&
      serverResponse.output.content.length > 5000
    ) {
      const blocked = {
        output: null,
        error: createError("Guardrail blocked response: README content exceeded 5000 characters")
      };
      await logToDb(tool, input || {}, blocked);
      return res.json(blocked);
    }

    await logToDb(tool, input || {}, serverResponse);
    return res.json(serverResponse);
  } catch (error) {
    const failure = {
      output: null,
      error: createError("Gateway failed to route tool call", { message: error.message })
    };
    await logToDb(tool, input || {}, failure);
    return res.json(failure);
  }
});

app.listen(PORT, () => {
  console.log(`[gateway] listening on port ${PORT}`);
});
