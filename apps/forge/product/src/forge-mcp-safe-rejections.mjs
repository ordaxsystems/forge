// Rejections proven to happen before an effect in the shared MCP adapter.
// The remote gateway uses the same source of truth before forwarding a reason.
export const SAFE_NO_EFFECT_WORKFLOW_REJECTION_CODES=Object.freeze([
  'orchestrator_invalid_input','orchestrator_project_unavailable',
  'forge_page_title_invalid',
  'forge_page_content_invalid','forge_page_cursor_invalid','forge_page_query_invalid',
  'forge_page_revision_conflict','forge_page_no_change',
  'forge_page_unavailable',
  'forge_presentation_selector_conflict','forge_work_claim_not_owned'
]);
