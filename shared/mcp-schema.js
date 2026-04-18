const TOOL_NAMES = Object.freeze({
  GITHUB_GET_README: "github.get_readme",
  GITHUB_GET_LATEST_COMMIT: "github.get_latest_commit",
  GITHUB_GET_REPO_FILES: "github.get_repo_files",
  SLACK_SEND_MESSAGE: "slack.send_message",
  DB_LOG_EVENT: "db.log_event",
  DB_GET_LOGS: "db.get_logs"
});

const TOOL_ALLOWLIST = new Set([
  TOOL_NAMES.GITHUB_GET_README,
  TOOL_NAMES.SLACK_SEND_MESSAGE,
  TOOL_NAMES.DB_LOG_EVENT
]);

function splitToolName(tool) {
  if (typeof tool !== "string" || !tool.includes(".")) {
    return { namespace: null, action: null };
  }

  const [namespace, action] = tool.split(".");
  return { namespace, action };
}

function isAllowedTool(tool) {
  return TOOL_ALLOWLIST.has(tool);
}

function isKnownTool(tool) {
  return Object.values(TOOL_NAMES).includes(tool);
}

module.exports = {
  TOOL_NAMES,
  TOOL_ALLOWLIST,
  splitToolName,
  isAllowedTool,
  isKnownTool
};
