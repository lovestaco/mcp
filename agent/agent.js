const dotenv = require("dotenv");
const { TOOL_NAMES } = require("../shared/mcp-schema");

dotenv.config();

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_URL =
  "https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent";
const GATEWAY_URL = "http://localhost:3000/mcp";

function parseRepoInput(rawRepoInput) {
  const defaultTarget = {
    owner: "lovestaco",
    repo: "ragfolio",
    repoUrl: "https://github.com/lovestaco/ragfolio"
  };

  if (!rawRepoInput) return defaultTarget;

  const trimmed = rawRepoInput.trim().replace(/\.git$/, "");
  const urlMatch = trimmed.match(/github\.com\/([^/]+)\/([^/]+)/i);
  if (urlMatch) {
    return {
      owner: urlMatch[1],
      repo: urlMatch[2],
      repoUrl: `https://github.com/${urlMatch[1]}/${urlMatch[2]}`
    };
  }

  const shortMatch = trimmed.match(/^([^/]+)\/([^/]+)$/);
  if (shortMatch) {
    return {
      owner: shortMatch[1],
      repo: shortMatch[2],
      repoUrl: `https://github.com/${shortMatch[1]}/${shortMatch[2]}`
    };
  }

  return defaultTarget;
}

function cleanJsonBlock(text) {
  if (!text) return "";
  return text.replace(/```json|```/gi, "").trim();
}

function extractTextFromGeminiResponse(payload) {
  const text =
    payload?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("\n") || "";
  return text.trim();
}

async function callGemini(prompt) {
  if (!GEMINI_API_KEY || GEMINI_API_KEY === "REPLACE_ME") {
    throw new Error("GEMINI_API_KEY is not configured");
  }

  const response = await fetch(GEMINI_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-goog-api-key": GEMINI_API_KEY
    },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }]
    })
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Gemini call failed: ${response.status} ${errorText}`);
  }

  return response.json();
}

async function callGateway(tool, input) {
  const response = await fetch(GATEWAY_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ tool, input })
  });
  return response.json();
}

function parseToolSelection(modelText) {
  const cleaned = cleanJsonBlock(modelText);
  const fallback = { tool: TOOL_NAMES.GITHUB_GET_README, input: {} };

  try {
    const parsed = JSON.parse(cleaned);
    if (typeof parsed.tool !== "string") return fallback;
    if (!parsed.tool.startsWith("github.") && !parsed.tool.startsWith("slack.")) return fallback;
    return {
      tool: parsed.tool,
      input: typeof parsed.input === "object" && parsed.input !== null ? parsed.input : {}
    };
  } catch (_error) {
    return fallback;
  }
}

async function run() {
  const targetRepoArg = process.argv[2];
  const objectiveArg = process.argv.slice(3).join(" ").trim();
  const targetRepo = parseRepoInput(targetRepoArg);
  const objective = objectiveArg || "Summarize the project highlights for a dev audience.";

  console.log("[agent] starting one-loop run");
  console.log(`[agent] target repo: ${targetRepo.repoUrl}`);
  console.log(`[agent] objective: ${objective}`);

  const plannerPrompt = [
    "You are an AI agent. You can use tools:",
    "- github.get_readme",
    "- slack.send_message",
    `Target GitHub repository URL: ${targetRepo.repoUrl}`,
    `User objective: ${objective}`,
    'Return ONLY JSON: {"tool":"...","input":{...}}',
    'If using github.get_readme, include {"repoUrl":"..."} in input.',
    "Prefer github.get_readme first if unsure."
  ].join("\n");

  const plannerResponse = await callGemini(plannerPrompt);
  const plannerText = extractTextFromGeminiResponse(plannerResponse);
  const firstCall = parseToolSelection(plannerText);
  if (firstCall.tool === TOOL_NAMES.GITHUB_GET_README) {
    firstCall.input = {
      ...firstCall.input,
      repoUrl: targetRepo.repoUrl,
      owner: targetRepo.owner,
      repo: targetRepo.repo
    };
  }

  console.log(`[agent] chosen tool: ${firstCall.tool}`);
  const toolResult = await callGateway(firstCall.tool, firstCall.input);

  if (toolResult.error) {
    console.error("[agent] first tool call failed:", toolResult.error);
    return;
  }

  const readmeContent =
    typeof toolResult?.output?.content === "string"
      ? toolResult.output.content
      : JSON.stringify(toolResult.output);

  const summaryPrompt = [
    `Analyze this repository README based on objective: ${objective}`,
    "Return a practical result in 2-3 short sentences.",
    "Then output one concise Slack message text suitable for a dev team.",
    'Return ONLY JSON: {"summary":"...","slack_text":"..."}',
    "",
    readmeContent.slice(0, 8000)
  ].join("\n");

  const summaryResponse = await callGemini(summaryPrompt);
  const summaryText = extractTextFromGeminiResponse(summaryResponse);

  let parsedSummary;
  try {
    parsedSummary = JSON.parse(cleanJsonBlock(summaryText));
  } catch (_error) {
    parsedSummary = {
      summary: "Repository README fetched successfully.",
      slack_text: "MCP agent fetched the README and completed the demo flow."
    };
  }

  console.log("[agent] summary:", parsedSummary.summary);

  const slackResult = await callGateway(TOOL_NAMES.SLACK_SEND_MESSAGE, {
    text: parsedSummary.slack_text,
    username: "mcp-demo-agent"
  });

  if (slackResult.error) {
    console.error("[agent] slack send failed:", slackResult.error);
    return;
  }

  console.log("[agent] demo loop complete");
}

run().catch((error) => {
  console.error("[agent] fatal error:", error.message);
});
