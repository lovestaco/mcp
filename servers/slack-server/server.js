const express = require("express");
const dotenv = require("dotenv");
const { TOOL_NAMES } = require("../../shared/mcp-schema");

dotenv.config();

const app = express();
const PORT = 4002;

app.use(express.json());

function createError(message, details = null) {
  return { message, details };
}

async function handleSendMessage(input = {}) {
  const webhookUrl = process.env.SLACK_WEBHOOK_URL;
  if (!webhookUrl || webhookUrl === "REPLACE_ME") {
    throw createError("SLACK_WEBHOOK_URL is not configured");
  }

  if (!input.text) {
    throw createError("send_message requires input.text");
  }

  const payload = {
    text: input.text
  };

  if (input.username) payload.username = input.username;
  if (input.icon_url) payload.icon_url = input.icon_url;

  const response = await fetch(webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });

  const responseText = await response.text();
  return {
    success: response.ok,
    status: response.status,
    response: responseText
  };
}

app.post("/tool", async (req, res) => {
  const { tool, input } = req.body || {};

  if (!tool) {
    return res.json({ output: null, error: createError("Missing tool in request body") });
  }

  try {
    if (tool !== "send_message" && tool !== TOOL_NAMES.SLACK_SEND_MESSAGE) {
      throw createError(`Unknown Slack tool: ${tool}`);
    }

    const output = await handleSendMessage(input || {});
    return res.json({ output, error: null });
  } catch (error) {
    return res.json({
      output: null,
      error: createError(error.message || "Slack server error", error.details || null)
    });
  }
});

app.listen(PORT, () => {
  console.log(`[slack-server] listening on port ${PORT}`);
});
