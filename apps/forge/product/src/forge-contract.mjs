// One catalog for the App service, IPC and MCP projection. No authority here.
import {normalizeGitHubRepositoryUrl} from './remote-repository-context.mjs';
import {FORGE_GITHUB_REPOSITORY_SCHEMA_PATTERN} from './forge-github-repository-identity.mjs';
export const ORCHESTRATOR_CONTRACT = 'ordax.forge/1';
export const FORGE_INTEGRATION_MAX_PATHS=64;
const text = (maxLength, minLength = 1) => ({type:'string',minLength,maxLength});
const id = {...text(180),pattern:'^[A-Za-z0-9_-]+$'};
const pageId={...text(41,41),pattern:'^page_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'};
const pageContent={...text(65536,0),description:'Page Markdown is limited to 64 KiB of UTF-8 bytes; multibyte text may reach the byte limit before this character-count maximum.'};
const requestId = {...text(120),pattern:'^[A-Za-z0-9_-]+$'};
const claimProof={claimToken:{...text(43),pattern:'^[A-Za-z0-9_-]{43}$'},claimGeneration:{type:'integer',minimum:1,maximum:Number.MAX_SAFE_INTEGER}};
const definitions = [
  ['status','Inspect local engine state and limitations.',{},[],true],
  ['host_health','Read the running Host process health: pid, uptime, edition, version, HTTP listener, event-loop lag when the monitor is present, and the recent event-loop lag history. Read-only; exposes only facts the Host already holds, never paths or secrets.',{},[],true],
  ['projects_list','List accessible Forge projects.',{},[],true],
  ['app_view_status','Inspect the real Forge window and preview state, including whether it is minimized. No screenshot, project creation or focus change.',{},[],true],
  ['app_view_capture','Capture only the Forge application renderer pixels, never the Windows desktop. Does not raise or focus the window; native overlay Views are excluded.',{},[],true],
  ['app_ui_inspect','Inspect the Forge app shell: Electron renderer or explicitly authorized Node Host browser session. In Node Host mode, reads only the single session reporting visible and focused; multiple or missing foreground targets fail closed. Returns visible controls, headings and scroll panes. No input values, pixels, focus changes or product/provider iframe content.',{},[],true],
  ['app_ui_click','Click a previously inspected control in the real Forge Electron app shell (projects, administrators, Tasks, dialogs) without focusing the window. Exact DOM revision, control index and label are required; stores an idempotent receipt. No arbitrary JS or CSS selector.',{expectedRevision:{...text(64),pattern:'^[a-f0-9]{64}$'},controlIndex:{type:'integer',minimum:0,maximum:119},expectedLabel:text(120)},['expectedRevision','controlIndex','expectedLabel'],false],
  ['app_ui_fill','Fill a previously inspected non-sensitive text field or choose a listed option in the real Forge Electron shell. Preserves exact content but never echoes it. Password, token, payment, OTP, file, hidden or read-only controls are excluded; effect gets an idempotent receipt.',{expectedRevision:{...text(64),pattern:'^[a-f0-9]{64}$'},controlIndex:{type:'integer',minimum:0,maximum:119},expectedLabel:text(120),value:text(2000,0)},['expectedRevision','controlIndex','expectedLabel','value'],false],
  ['app_ui_scroll','Scroll one inspected native Forge pane by a bounded offset without focusing or scrolling the GPT provider window. Requires exact DOM revision and idempotent request ID.',{expectedRevision:{...text(64),pattern:'^[a-f0-9]{64}$'},scrollIndex:{type:'integer',minimum:0,maximum:23},deltaY:{type:'integer',minimum:-1200,maximum:1200}},['expectedRevision','scrollIndex','deltaY'],false],

  ['project_view_capture','Capture a verified project HTML preview or the exact currently open Task View, including its state after DOM interactions. Active View requires matching Task, asset and source SHA; never creates a second session or captures another project.',{projectId:id,target:{...text(20),pattern:'^(project_index|task_artifact|active_task_view)$'},taskId:id,assetId:id},['projectId','target'],true],
  ['project_view_probe','Safely test a visible button in a fresh isolated, network-denied preview clone and return screenshot and controls after the click. Never interacts with the live Forge View, publishes a site, modifies files or persists UI state. Requires source SHA-256 and exact observed control index/label to reject stale actions.',{projectId:id,target:{...text(20),pattern:'^(project_index|task_artifact)$'},taskId:id,assetId:id,expectedSha256:{...text(64),pattern:'^[a-f0-9]{64}$'},controlIndex:{type:'integer',minimum:0,maximum:39},expectedLabel:text(100)},['projectId','target','expectedSha256','controlIndex','expectedLabel'],true],
  ['project_view_live_inspect','Inspect the actual open native project View (not a clone), including visible buttons and headings, even while Forge is minimized. No input values or screenshot; requires the exact project, Task and asset identity.',{projectId:id,taskId:id,assetId:id},['projectId','taskId','assetId'],true],
  ['project_view_live_click','Click one previously inspected button in the actual open native View, preserving page state without focusing the Forge window. Requires exact source identity and observed DOM revision; creates an idempotent SQLite command receipt. The View is network-isolated; this neither edits project files nor publishes a website.',{projectId:id,taskId:id,assetId:id,expectedRevision:{...text(64),pattern:'^[a-f0-9]{64}$'},controlIndex:{type:'integer',minimum:0,maximum:39},expectedLabel:text(100)},['projectId','taskId','assetId','expectedRevision','controlIndex','expectedLabel'],false],
  ['project_view_live_fill','Fill a previously inspected visible text/search/email/URL/telephone/number field or textarea in the existing native View, without changing window focus. Password, OTP, payment, file and hidden fields are excluded. Does not submit forms, send network requests, edit project files or echo field values. A durable SQLite receipt prevents replay.',{projectId:id,taskId:id,assetId:id,expectedRevision:{...text(64),pattern:'^[a-f0-9]{64}$'},controlIndex:{type:'integer',minimum:0,maximum:39},expectedLabel:text(100),value:text(500,0)},['projectId','taskId','assetId','expectedRevision','controlIndex','expectedLabel','value'],false],
  ['project_preflight','Inspect project-scoped local evidence and external capability blockers without a provider request, GitHub read, grant or GPT send.',{projectId:id,orchestratorId:id},['projectId','orchestratorId'],true],
  ['forge_discover','Read the actual Forge app capabilities and authorized current project. Start here to avoid assuming folder access, completed operations, or deployment.',{projectId:id},['projectId'],true],
  ['project_context','Discover the canonical Forge execution protocol, selected project identity, workspace grant state and work availability. Does not read or create files, grant access or send GPT.',{projectId:id},['projectId'],true],
  ['project_repositories','Read the selected project verified repository catalogue from the active Owner adapter. Catalogue is metadata only: it does not grant local Git, Runtime, GitHub or filesystem access.',{projectId:id},['projectId'],true],
  // Spaces reuse canonical project identity. Pages reuse canonical SQLite and
  // command receipts; these operations confer no repository/Runtime authority.
  ['project_pages_list','Search indexed Markdown Pages and traverse a bounded, project-scoped cursor in the existing Forge Store; no repository access.',{projectId:id,query:text(120,0),cursor:{...text(512),pattern:'^[A-Za-z0-9_-]+$'},limit:{type:'integer',minimum:1,maximum:100},kind:{type:'string',enum:['note','spec']}},['projectId'],true],
  ['project_page_read','Read one persisted Page by exact project and Page identity.',{projectId:id,pageId},['projectId','pageId'],true],
  ['project_page_revisions','Read the immutable Page revision summaries without rewriting content or tasks.',{projectId:id,pageId},['projectId','pageId'],true],
  ['project_page_task_links','Read authorized Page-to-Work references from the same Forge project. Exactly one selector (pageId or taskId) is required; do not pass both. This does not claim a Task or imply execution evidence.',{projectId:id,pageId,taskId:id},['projectId'],true],
  ['project_page_task_link_set','Link or unlink a Page and existing Work in the same Forge project; durable receipt, no claim, task execution, or repository effects.',{projectId:id,pageId,taskId:id,linked:{type:'boolean'}},['projectId','pageId','taskId','linked'],false],
  ['project_page_create','Create a Markdown Page in the existing Forge project/Space with a durable idempotent receipt. Content is limited to 64 KiB encoded as UTF-8 bytes.',{projectId:id,title:text(180),content:pageContent,kind:{type:'string',enum:['note','spec']}},['projectId','title'],false],
  ['project_page_update','CAS-update Page Markdown or title in the existing Forge project/Space; rejects stale revision and records immutable hash evidence. Content is limited to 64 KiB encoded as UTF-8 bytes.',{projectId:id,pageId,expectedRevision:{type:'integer',minimum:1},title:text(180),content:pageContent},['projectId','pageId','expectedRevision'],false],
  ['project_page_delete','Delete one persisted Page by exact project and Page identity. Revisions and Page-to-Work links are removed with the Page (FK cascade); the FTS index entry is removed by trigger. A second delete reports the Page unavailable. No Task, receipt history or repository effect.',{projectId:id,pageId},['projectId','pageId'],false],
  // Project reminders: dated notes the Host sweeper fires exactly once.
  // No Task, provider Run, GPT wake or second queue is created.
  ['schedule_create','Create a project-scoped reminder that fires when due. The Host sweeper marks it notified exactly once and records a durable notification; a past due time fires on the next sweep.',{projectId:id,title:text(180),dueAt:{type:'integer',minimum:1,maximum:Number.MAX_SAFE_INTEGER},notes:text(2000,0)},['projectId','title','dueAt'],false],
  ['schedule_list','List project reminders ordered by due time, optionally filtered by status.',{projectId:id,status:{type:'string',enum:['pending','notified']},limit:{type:'integer',minimum:1,maximum:100}},['projectId'],true],
  ['schedule_delete','Delete one project reminder by exact identity.',{projectId:id,scheduleId:{...text(45,45),pattern:'^schedule_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'}},['projectId','scheduleId'],false],
  // GPT may request a visible area in the existing Forge app. The request
  // persists in SQLite; only the renderer presents it, never controls OS focus.
  ['project_presentation_set','Ask Forge to show an area, Page, Task or verified live Canvas pathname (previewPath, view preview only). No arbitrary URL, query, file edit, Task claim or OS focus. Idempotent presentation receipt only.',{projectId:id,view:{type:'string',enum:['overview','workbench','pages','tasks','memory','evidence','history','preview']},pageId,taskId:id,previewPath:text(240)},['projectId','view'],false],
  // Native Forge repository tools, advertised only when an Owner read port exists.
  ['repository_inspect','Verify Git origin and HEAD for a Task-assigned repository with a fresh Forge Owner read grant, without exposing its root path.',{projectId:id,taskId:id,...claimProof,repository:{...text(128),pattern:FORGE_GITHUB_REPOSITORY_SCHEMA_PATTERN}},['projectId','taskId','claimToken','claimGeneration','repository'],true],
  ['repository_files_list','List bounded entries in one Task-assigned repository under a Forge native Owner read grant; never returns the root path.',{projectId:id,taskId:id,...claimProof,repository:{...text(128),pattern:FORGE_GITHUB_REPOSITORY_SCHEMA_PATTERN},directory:text(240,0)},['projectId','taskId','claimToken','claimGeneration','repository'],true],
  ['repository_file_read','Read one bounded UTF-8 file from a Task-assigned repository under a Forge native Owner read grant; returns SHA-256 without the root path.',{projectId:id,taskId:id,...claimProof,repository:{...text(128),pattern:FORGE_GITHUB_REPOSITORY_SCHEMA_PATTERN},path:text(240)},['projectId','taskId','claimToken','claimGeneration','repository','path'],true],
  ['repository_git_status','Read bounded actual Git status for a Task-assigned Owner-approved checkout; returns relative entries, clean/dirty and HEAD without exposing any local root.',{projectId:id,taskId:id,...claimProof,repository:{...text(128),pattern:FORGE_GITHUB_REPOSITORY_SCHEMA_PATTERN}},['projectId','taskId','claimToken','claimGeneration','repository'],true],
  ['repository_git_diff','Read a bounded Git patch for a Task-assigned Owner-approved checkout. Optional path is literal and repository-relative; staged selects index diff. No commands or writes.',{projectId:id,taskId:id,...claimProof,repository:{...text(128),pattern:FORGE_GITHUB_REPOSITORY_SCHEMA_PATTERN},path:text(240,0),staged:{type:'boolean'}},['projectId','taskId','claimToken','claimGeneration','repository'],true],
  ['repository_git_log','Read up to 20 real commits from the Owner-approved repository current HEAD, with bounded subjects and no input-supplied revision or Git command.',{projectId:id,taskId:id,...claimProof,repository:{...text(128),pattern:FORGE_GITHUB_REPOSITORY_SCHEMA_PATTERN}},['projectId','taskId','claimToken','claimGeneration','repository'],true],
  ['repository_git_branches','Read up to 40 local branches and commit SHAs from the Owner-approved Task-assigned checkout. Never fetches or executes arbitrary Git.',{projectId:id,taskId:id,...claimProof,repository:{...text(128),pattern:FORGE_GITHUB_REPOSITORY_SCHEMA_PATTERN}},['projectId','taskId','claimToken','claimGeneration','repository'],true],
  ['repository_process_start','Start bounded native process from explicit argv on Task-assigned checkout with independent Owner PROCESS grant. Optional previewPort declares the exact direct-child loopback port for the local Forge preview. Receipt proves accepted execution, not completed task.',{projectId:id,taskId:id,...claimProof,repository:{...text(128),pattern:FORGE_GITHUB_REPOSITORY_SCHEMA_PATTERN},expectedHeadSha:{...text(40),pattern:'^[a-f0-9]{40}$'},argv:{type:'array',minItems:1,maxItems:24,items:text(2048)},workingDirectory:text(400,0),timeoutMs:{type:'integer',minimum:1000,maximum:21600000},previewPort:{type:'integer',minimum:1024,maximum:65535}},['projectId','taskId','claimToken','claimGeneration','repository','expectedHeadSha','argv'],false],
  ['repository_process_status','Read Forge-owned Task process state and executor exit code. Optional previewPort verifies a direct child TCP listener on 127.0.0.1, not an arbitrary URL or navigation grant. Unverified host restart is uncertain, not automatically replayed.',{projectId:id,taskId:id,...claimProof,repository:{...text(128),pattern:FORGE_GITHUB_REPOSITORY_SCHEMA_PATTERN},processId:id,previewPort:{type:'integer',minimum:1024,maximum:65535}},['projectId','taskId','claimToken','claimGeneration','repository','processId'],true],
  ['repository_process_logs','Read bounded stdout/stderr and unverified child-declared checkpoints from one Forge-owned Task process.',{projectId:id,taskId:id,...claimProof,repository:{...text(128),pattern:FORGE_GITHUB_REPOSITORY_SCHEMA_PATTERN},processId:id},['projectId','taskId','claimToken','claimGeneration','repository','processId'],true],
  ['repository_process_list','List bounded Forge-owned supervised process records assigned to the exact Task/repository.',{projectId:id,taskId:id,...claimProof,repository:{...text(128),pattern:FORGE_GITHUB_REPOSITORY_SCHEMA_PATTERN}},['projectId','taskId','claimToken','claimGeneration','repository'],true],
  ['repository_process_stop','Request stop of exact Forge-owned live Task process; no implicit stop of other OS processes.',{projectId:id,taskId:id,...claimProof,repository:{...text(128),pattern:FORGE_GITHUB_REPOSITORY_SCHEMA_PATTERN},processId:id},['projectId','taskId','claimToken','claimGeneration','repository','processId'],false],
  ['repository_file_write','Atomically create or CAS-replace one UTF-8 file in an Owner-approved, Task-assigned Git repository. Requires a separate Forge write grant, exact Git HEAD, active claim and durable idempotent requestId; result includes SHA-256 readback, not the local root.',{projectId:id,taskId:id,...claimProof,repository:{...text(128),pattern:FORGE_GITHUB_REPOSITORY_SCHEMA_PATTERN},path:text(240),content:text(65536,0),expectedSha256:{...text(64),pattern:'^[a-f0-9]{64}$'},expectedHeadSha:{...text(40),pattern:'^[a-f0-9]{40}$'}},['projectId','taskId','claimToken','claimGeneration','repository','path','content','expectedHeadSha'],false],
  // Shared draft text is a canonical SQLite projection, never a second writer.
  ['repository_document_open','Open the exact authorized repository file as a persistent Forge draft; existing edits are preserved and source drift is reported.',{projectId:id,taskId:id,...claimProof,repository:{...text(128),pattern:FORGE_GITHUB_REPOSITORY_SCHEMA_PATTERN},path:text(240)},['projectId','taskId','claimToken','claimGeneration','repository','path'],false],
  ['repository_document_apply','Apply one UTF-16 splice to the shared draft with an exact revision CAS; each accepted batch is visible to Forge UI before save.',{projectId:id,taskId:id,...claimProof,repository:{...text(128),pattern:FORGE_GITHUB_REPOSITORY_SCHEMA_PATTERN},path:text(240),expectedRevision:{type:'integer',minimum:0},start:{type:'integer',minimum:0},end:{type:'integer',minimum:0},text:text(65536,0)},['projectId','taskId','claimToken','claimGeneration','repository','path','expectedRevision','start','end','text'],false],
  ['repository_document_list','List persisted shared documents in one authorized project, including their Task, revision and unsaved state without file contents.',{projectId:id},['projectId'],true],
  ['repository_document_snapshot','Read one current persisted shared draft for the authorized project and Task; this never reads arbitrary disk or grants filesystem access.',{projectId:id,taskId:id,repository:{...text(128),pattern:FORGE_GITHUB_REPOSITORY_SCHEMA_PATTERN},path:text(240)},['projectId','taskId','repository','path'],true],
  ['repository_document_events','Read bounded persisted edit events after a revision; client can reconstruct changes or request a full snapshot after an interruption.',{projectId:id,taskId:id,repository:{...text(128),pattern:FORGE_GITHUB_REPOSITORY_SCHEMA_PATTERN},path:text(240),afterRevision:{type:'integer',minimum:-1}},['projectId','taskId','repository','path'],true],
  ['repository_document_save','Commit the selected shared draft revision: action save (default), remove, or move. Remove/move require a clean draft; move requires an absent destination. Uses exact revision, disk SHA and Git HEAD CAS.',{projectId:id,taskId:id,...claimProof,repository:{...text(128),pattern:FORGE_GITHUB_REPOSITORY_SCHEMA_PATTERN},path:text(240),action:{type:'string',enum:['save','remove','move']},destination:text(240),expectedRevision:{type:'integer',minimum:0}},['projectId','taskId','claimToken','claimGeneration','repository','path','expectedRevision'],false],
  ['ordax_devices','Read OrdaX Platform device/grant visibility for the native Forge OAuth client, through the canonical Product MCP. Does not select a device, authorize a grant, access repositories, invoke Runtime or dispatch any action.',{projectId:id},['projectId'],true],
  ['ordax_native_session_open','Request a native Forge OAuth device-session challenge through the existing OrdaX Product MCP/Platform. Requires an active Task claim and idempotent requestId. Only the canonical Owner can select the device, only Runtime confirmation can attest it. NEVER dispatches a computer action, grants permissions or sends an OpenAI session marker.',{projectId:id,taskId:id,...claimProof},['projectId','taskId','claimToken','claimGeneration'],false],
  ['ordax_repository_probe','Perform or reconcile exactly one Runtime-attested repository catalogue read for a repository already assigned to the claimed Task. Start reserves a Forge receipt before the existing Product MCP read; status checks ONLY its original remote request_id and never re-enqueues. No paths, Git mutation or device selection. Requires Forge OAuth, Runtime confirmation and existing Owner grants.',{projectId:id,taskId:id,...claimProof,repository:{...text(128),pattern:'^ordaxsystems/ordax-[a-z0-9-]{2,101}$'},action:{type:'string',pattern:'^(start|status)$',minLength:5,maxLength:6},sourceCommandId:id},['projectId','taskId','repository','action','claimToken','claimGeneration'],false],
  ['ordax_execution_preflight','READ ONLY. Compare one explicitly assigned Task/repository against the Forge OAuth client device grant snapshot and its native session-binding blocker. deviceId is a candidate for diagnostic comparison, never an execution target or Owner selection. This tool never dispatches effects, binds devices or grants access.',{projectId:id,taskId:id,repository:{...text(128),pattern:'^ordaxsystems/[a-z0-9-]{2,101}$'},deviceId:{...text(36),pattern:'^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'},action:{type:'string',enum:['repository_catalog','terminal','text_read','text_write']}},['projectId','taskId','repository','deviceId','action'],true],
  ['project_memory','Read canonical memory of a Forge project. To read the separate Forge Git App checkpoint in this authorized Windows profile, use projectId forge_git; this is App owner-only, not local Forge SQLite memory. Data only; no GPT send, file edit or live GitHub request.',{projectId:id},['projectId'],true],
  ['project_memory_propose','Stage a GPT Administrator note for human review, citing an exact excerpt from an already persisted assistant message of this project. Never updates canon or certifies files. No GPT send.',{projectId:id,taskId:id,...claimProof,sourceMessageId:id,category:{...text(20),pattern:'^(goal|constraint|decision|entity|structure|fact|open_loop|reference)$'},key:text(160),content:text(8000),evidence:text(600)},['projectId','taskId','sourceMessageId','category','key','content','evidence'],false],
  ['project_administrator_snapshot','Read a bounded project-wide evidence snapshot of works, GPT Runs, unresolved commands, accepted notes and pending suggestions. Not a semantic model review or proof of file changes.',{projectId:id},['projectId'],true],
  ['project_handoff','Read a bounded project handoff from canonical SQLite: tasks, message excerpts, accepted decisions, pending receipts and an optional selected task. No GPT send, session rotation, model summary or filesystem proof.',{projectId:id,taskId:id},['projectId'],true],
  ['project_activity','Read bounded project activity and historical GPT-submitted Work progress from the same SQLite events. Over MCP the default view is compact (live Tasks, pending user notes, clipped updates); pass view full for claims, coordination identities, recent events and full texts. Optional pagination is read-only, never a GPT send.',{projectId:id,beforeUpdateSeq:{type:'integer',minimum:1},maxUpdates:{type:'integer',minimum:1,maximum:150},view:{type:'string',enum:['compact','full']}},['projectId'],true],
  ['project_files_status','Inspect the Forge project workspace or an explicitly scoped Task worktree. Never grants or reveals an external path.',{projectId:id,taskId:id},['projectId'],true],
  ['project_development_status','Read the owner-approved development permission and optional Task worktree scope. Commands run as the logged-in Windows user, not in a sandbox.',{projectId:id,taskId:id},['projectId'],true],
  ['project_worktree_prepare','Create and bind one isolated Git worktree for an existing Work Task using the current clean project HEAD. Reuses the owner-approved terminal, same SQLite and repository; branch/path are derived by Forge, not model input.',{projectId:id,taskId:id,...claimProof},['projectId','taskId'],false],
  ['project_worktree_review','Inspect one active Task worktree against the current clean main repository: exact heads, changed file names and ahead/behind counts. No merge, file write, GPT send or Git mutation.',{projectId:id,taskId:id},['projectId','taskId'],true],
  ['project_worktree_verify','Run one explicit verification command in an active Task worktree using the existing owner-approved terminal. Verification succeeds only when the command exits zero and both main/worktree remain clean on the exact same Git heads before and after. Never merges.',{projectId:id,taskId:id,...claimProof,command:text(8000),timeoutMs:{type:'integer',minimum:1000,maximum:1800000}},['projectId','taskId','command'],false],
  ['project_worktree_integrate','Integrate one reviewed Task worktree into the clean main repository. Requires exact reviewed main/branch heads plus successful project_worktree_verify receipts recorded on that same branch head. Conflicts are aborted and never auto-resolved.',{projectId:id,taskId:id,...claimProof,expectedBranchHeadSha:{...text(40),pattern:'^[a-f0-9]{40}$'},expectedMainHeadSha:{...text(40),pattern:'^[a-f0-9]{40}$'},verificationReceiptIds:{type:'array',items:id,minItems:1,maxItems:16}},['projectId','taskId','expectedBranchHeadSha','expectedMainHeadSha','verificationReceiptIds'],false],
  ['work_accept','Accept a predeclared repository validation or local integrated implementation milestone using its exact successful Owner processId, active claim and clean Git HEAD. Implementation additionally requires exact Task write receipts, declared paths and ancestry on local main. No provider Run required. If integrationRequireRemoteMain was declared, also observe the exact tested HEAD on the live origin main; this is historical Git ref evidence, not deployment. For non-dedicated integrated milestones use the existing integrationReceiptId, expectedIntegratedHeadSha and testCommand proof. Never certify product criteria or website publication. No process replay.',{projectId:id,taskId:id,...claimProof,processId:id,integrationReceiptId:id,expectedIntegratedHeadSha:{...text(40),pattern:'^[a-f0-9]{40}$'},testCommand:text(8000),timeoutMs:{type:'integer',minimum:1000,maximum:1800000}},['projectId','taskId'],false],
  ['project_command_run','Run a real terminal command in the owner-bound workspace or an explicitly scoped Task worktree. Requires one-time native Owner approval; no per-command confirmation. This command inherits Windows user privileges, so the project folder is a working directory, NOT a sandbox. Successful Task-scoped commands record the exact Git HEAD observed after completion for Integrator verification. Avoid secrets in commands and output.',{projectId:id,taskId:id,...claimProof,command:text(8000),workingDirectory:text(1000,0),timeoutMs:{type:'integer',minimum:1000,maximum:1800000}},['projectId','command'],false],
  ['project_files_list','List up to 100 entries in the project workspace or explicitly scoped Task worktree using relative paths; rejects internal worktree administration, traversal and reparse points.',{projectId:id,taskId:id,directory:text(240,0)},['projectId'],true],
  ['project_file_read','Read one UTF-8 file up to 64 KiB in the authorized project workspace or Task worktree, with SHA-256. No arbitrary disk access.',{projectId:id,taskId:id,path:text(240)},['projectId','path'],true],
  ['project_file_write','Create or replace one UTF-8 file up to 64 KiB inside the Forge-bound project workspace or explicitly scoped Task worktree. Existing files require previous SHA-256; writes receive durable receipts and checked readback. Never chooses a folder or grants access.',{projectId:id,taskId:id,...claimProof,path:text(240),content:text(65536,0),expectedSha256:{...text(64),pattern:'^[a-f0-9]{64}$'}},['projectId','path','content'],false],
  ['repository_observe','Read bounded GitHub HEAD metadata only after the owner port verifies and rechecks a project-scoped grant; cache only historical metadata in the App Store. No live authorization, file content, PR mutation or GPT send.',{projectId:id},['projectId'],true],
  ['workspace_status','Inspect verified project-local workspace bindings and capability availability. No filesystem access.',{projectId:id},['projectId'],true],
  ['workspace_snapshot','Read a bounded Runtime-verified workspace summary through a project-scoped resource grant.',{projectId:id,bindingId:id},['projectId','bindingId'],true],
  ['workspace_bind','Bind a preauthorized opaque Runtime resource to a project. Never accepts a filesystem path or grants authority.',{projectId:id,deviceId:id,resourceId:{...text(180),pattern:'^resource_[A-Za-z0-9_-]{8,160}$'}},['projectId','deviceId','resourceId'],false],
  ['project_create','Create an isolated Forge project and optionally bind its canonical GitHub repository URL. No repository contents are read.',{name:text(140),objective:text(4000,0),repositoryUrl:text(300,0)},['name'],false],
  ['project_quick_create','Create one empty Forge project and its Forjador chat with no name, goal, GPT work, prompt or provider send required.',{creationNonce:id},['creationNonce'],false],
  ['project_auto_title','Suggest the title of a still-untitled Forge project from its first persisted user chat message. Does not overwrite a user title, call another model or send GPT.',{projectId:id},['projectId'],false],
  ['mission_create','Atomically create a project, coordinator and first work conversation with the mission saved as a draft. Does not submit to GPT.',{name:text(140,0),mission:text(4000),repositoryUrl:text(300,0)},['mission'],false],
  ['project_rename','Rename one accessible project. Does not alter its repository or work.',{projectId:id,name:text(140)},['projectId','name'],false],
  ['project_delete','Permanently delete one confirmed project and its App-owned conversations. Blocks running or uncertain effects, active observation and resource bindings. Never removes external filesystem projects.',{projectId:id,confirmName:text(140)},['projectId','confirmName'],false],
  ['project_observation_set','Persist or revoke explicit project-level intent to begin read-only observation. Never starts a scheduler, authenticates GitHub, submits GPT or grants authority.',{projectId:id,enabled:{type:'boolean'}},['projectId','enabled'],false],
  ['project_repository_set','Set or clear the project GitHub remote reference. This stores a URL only and does not read or write the repository.',{projectId:id,repositoryUrl:text(300,0)},['projectId','repositoryUrl'],false],
  ['orchestrators_list','List coordinators of one project.',{projectId:id},['projectId'],true],
  ['orchestrator_create','Create a coordinator with persistent mission and its own local conversation.',{projectId:id,name:text(140),mission:text(4000)},['projectId','name','mission'],false],
  ['orchestrator_pause','Pause or resume coordination; does not cancel an already submitted provider request.',{projectId:id,orchestratorId:id,paused:{type:'boolean'}},['projectId','orchestratorId','paused'],false],
  ['continuity_status','Inspect durable post-run analysis, blockers and required reconciliation.',{projectId:id,orchestratorId:id},['projectId','orchestratorId'],true],
  ['pilot_runtime_status','Read the canonical Pilot consent and runtime availability. Does not start a scheduler or send GPT.',{projectId:id,orchestratorId:id},['projectId','orchestratorId'],true],
  ['pilot_consent_set','Record or revoke explicit consent for future Pilot execution. Consent alone never starts a scheduler or sends GPT.',{projectId:id,orchestratorId:id,enabled:{type:'boolean'}},['projectId','orchestratorId','enabled'],false],
  ['autonomous_dialogue_status','Read the latest bounded one-mission dialogue; no external effects.',{projectId:id,orchestratorId:id},['projectId','orchestratorId'],true],
  ['work_claim','Atomically acquire, renew or release the sole Task lease in canonical SQLite. A chat label is caller-supplied and not verified ChatGPT identity; other chats can see ownership, but only a holder with the secret token can update progress. Never sends GPT.',{projectId:id,taskId:id,action:{type:'string',pattern:'^(acquire|renew|release)$',minLength:5,maxLength:8},chatLabel:text(100),claimToken:{type:'string',minLength:43,maxLength:43,pattern:'^[A-Za-z0-9_-]{43}$'},generation:{type:'integer',minimum:1,maximum:Number.MAX_SAFE_INTEGER},prepareWorktree:{type:'boolean'}},['projectId','taskId','action'],false],
  ['work_close','Soft-close one Task, work or coordinator chat: move it to the terminal closed state with a mandatory reason, keeping the record, receipts, events and history. Never hard-deletes. Closing a coordinator chat Task leaves the coordinator row itself untouched (pause stops a coordinator). The holder of an active lease may close with claimToken/claimGeneration (the lease is released atomically); without a lease proof the close is refused while another chat holds an active lease or a Run is running. An already-closed Task returns already_closed instead of an error. No GPT send.',{projectId:id,taskId:id,...claimProof,reason:text(200)},['projectId','taskId','reason'],false],
  ['work_progress','Persist progress/heartbeat for an exclusively claimed Task. Does not assert filesystem changes, GPT completion, or verified effects.',{projectId:id,taskId:id,claimToken:{type:'string',minLength:43,maxLength:43,pattern:'^[A-Za-z0-9_-]{43}$'},generation:{type:'integer',minimum:1,maximum:Number.MAX_SAFE_INTEGER},kind:{type:'string',pattern:'^(progress|checkpoint|blocked|result)$',minLength:6,maxLength:10},summary:text(2000),replyToSeq:{type:'integer',minimum:1,maximum:Number.MAX_SAFE_INTEGER}},['projectId','taskId','claimToken','generation','kind','summary'],false],
  ['work_memory_set','Write an unverified GPT note to the existing project memory table under the claimed Task. Maintain durable project context: create or update a stable key whenever meaningful decisions, requirements, facts or blockers change, before handoff or release. Read existing project_memory first; avoid duplicates and unchanged notes. It is visible to other chats via project_memory and handoff. Never certifies external effects.',{projectId:id,taskId:id,claimToken:{type:'string',minLength:43,maxLength:43,pattern:'^[A-Za-z0-9_-]{43}$'},generation:{type:'integer',minimum:1,maximum:Number.MAX_SAFE_INTEGER},category:{type:'string',pattern:'^(entity|structure|fact|decision|constraint|goal|open_loop|reference)$',minLength:4,maxLength:12},key:text(160),content:text(8000)},['projectId','taskId','claimToken','generation','category','key','content'],false],
  ['work_repositories','Read the OrdaX OS repositories explicitly associated with one Task. This is assignment metadata, not authorization to run Git or read files.',{projectId:id,taskId:id},['projectId','taskId'],true],
  ['work_repositories_set','Associate one claimed Task with 1–16 catalog-verified GitHub repository identities; immutable after first assignment, without opening worktrees, grants or executing commands.',{projectId:id,taskId:id,...claimProof,repositories:{type:'array',items:{type:'string',pattern:FORGE_GITHUB_REPOSITORY_SCHEMA_PATTERN},minItems:1,maxItems:16}},['projectId','taskId','claimToken','claimGeneration','repositories'],false],
  ['work_create','Create work under a project/coordinator. Optional validationRepository and validationArgv with validationHeadSha declare a validation-only milestone; instead use integrationBaseSha and integrationPaths for a bounded local-main implementation milestone declared before work; integrationRequireRemoteMain=true additionally requires a live origin main observation. Such a milestone certifies only the exact native check, never product completion. No provider submission.',{projectId:id,orchestratorId:id,title:text(140),validationRepository:{...text(128),pattern:FORGE_GITHUB_REPOSITORY_SCHEMA_PATTERN},validationHeadSha:{...text(40),pattern:'^[a-f0-9]{40}$'},validationArgv:{type:'array',minItems:1,maxItems:24,items:text(2048)},validationDirectory:text(400,0),integrationBaseSha:{...text(40),pattern:'^[a-f0-9]{40}$'},integrationPaths:{type:'array',minItems:1,maxItems:FORGE_INTEGRATION_MAX_PATHS,items:text(240)},integrationRequireRemoteMain:{type:'boolean'}},['projectId','orchestratorId','title'],false],
  ['work_batch_create','Atomically register 2–16 independent work conversations with one coordinator. No GPT send or authorization grant.',{projectId:id,orchestratorId:id,titles:{type:'array',items:text(140),minItems:2,maxItems:16}},['projectId','orchestratorId','titles'],false],
  ['work_draft_set','Set the explicit initial prompt draft for one unstarted work. Local state only; never submits GPT.',{projectId:id,taskId:id,...claimProof,content:text(6000),draftRevision:{type:'integer',minimum:1,maximum:Number.MAX_SAFE_INTEGER}},['projectId','taskId','content','draftRevision'],false],
  ['work_dependency_set','Replace prerequisite work IDs for one existing work, without dispatching.',{projectId:id,taskId:id,...claimProof,dependsOn:{type:'array',items:id,maxItems:64}},['projectId','taskId','dependsOn'],false],
  ['work_list','List work conversations, excluding the coordinator chat.',{projectId:id,orchestratorId:id},['projectId'],true],
  ['work_plan','Inspect bounded dependency readiness of all works in one project, without approving or dispatching any message.',{projectId:id,maxParallel:{type:'integer',minimum:1,maximum:32}},['projectId'],true],
  ['work_plan_claim','Claim the next dispatchable Task(s) from the live project plan, atomically, for the calling chat label. Recomputes the plan, takes claimCandidates in order and acquires one atomic Task lease per Task; a candidate already occupied or blocked by unresolved effects is skipped, never taken by force. Optional excludeTaskIds skips named candidates (for example a probe Task that must never be claimed) without consuming a claim slot; excluded candidates are reported as skipped with reason excluded_by_caller. Sends zero GPT messages and never starts another chat; each parallel agent chat claims its own next Task (one Task per call in the parallel-agents flow). Parallel GPT sends remain gated by explicit Owner authorization; automaticDispatchAllowed stays false.',{projectId:id,chatLabel:text(100),maxParallel:{type:'integer',minimum:1,maximum:32},count:{type:'integer',minimum:1,maximum:32},excludeTaskIds:{type:'array',items:id,maxItems:64}},['projectId','chatLabel'],false],
  ['work_get','Inspect a scoped work and its provider segments without browser navigation.',{projectId:id,taskId:id},['projectId','taskId'],true],
  ['work_watch','Wait for one scoped work to reach a terminal Run state, polling the canonical runs table. Returns succeeded, failed, interrupted or timeout with the latest run and monitor state. The Host long-polls internally; the caller waits for the terminal state instead of polling.',{projectId:id,taskId:id,runId:id,timeoutSeconds:{type:'integer',minimum:1,maximum:300}},['projectId','taskId'],true],
  ['work_messages','Read a bounded page of persisted work or coordinator messages.',{projectId:id,taskId:id,before:text(1000),limit:{type:'integer',minimum:1,maximum:50}},['projectId','taskId'],true],
  ['conversation_rotate','Prepare a new GPT segment for the same work. Does not send or bypass limits.',{projectId:id,taskId:id,...claimProof},['projectId','taskId'],false],
  ['work_failover_prepare','Prepare a replacement GPT session only after the previous work attempt is terminally failed and all effects are reconciled. Rotates the same Task, preserves canonical state and emits a fencing generation; sends zero GPT messages.',{projectId:id,taskId:id,...claimProof},['projectId','taskId'],false],
  // Write op. Remote publication requires the forge-app-write grant
  // (forge-app-read never resumes a Run); the Task claim lease is the
  // in-repo fence: an active lease requires the holder token.
  ['run_resume','Resume an interrupted provider Run from the latest durable checkpoint. Rotates the same Task, preserves canonical state and emits a fencing generation; sends zero GPT messages. Only an interrupted Run can be resumed; a failed Run uses work_failover_prepare. runId is optional and defaults to the latest Run of the Task.',{projectId:id,taskId:id,runId:id,...claimProof},['projectId','taskId'],false],
  ['proposals_list','Read pending work proposals for the selected coordinator.',{projectId:id,orchestratorId:id},['projectId','orchestratorId'],true],
  ['command_get','Inspect a previously accepted command without repeating it.',{commandId:id},['commandId'],true]
];
export const ORCHESTRATOR_TOOLS = Object.freeze(definitions.map(([operation,description,properties,required,readOnly]) => ({
  name:operation==='status'?'forge_app_status':operation.startsWith('forge_')?operation:'forge_'+operation,operation,description,readOnly,
  inputSchema:{type:'object',additionalProperties:false,
    properties:{...(!readOnly?{requestId}:{}),...properties},
    required:[...(!readOnly?['requestId']:[]),...required],
    ...(operation==='project_page_task_links'?{oneOf:[
      {required:['pageId'],not:{required:['taskId']}},
      {required:['taskId'],not:{required:['pageId']}}
    ]}:operation==='project_presentation_set'?{not:{required:['pageId','taskId']}}:{})},
  annotations:{readOnlyHint:readOnly,destructiveHint:['repository_process_start','repository_process_stop','work_accept','work_close','project_delete','project_command_run','project_worktree_verify','project_worktree_integrate','app_ui_click'].includes(operation),
    idempotentHint:!['project_command_run','project_worktree_verify'].includes(operation),
    openWorldHint:['work_accept','repository_process_start','project_command_run','project_worktree_verify','app_ui_click','app_ui_fill'].includes(operation)}
})));

function normalizedFlatArrayObject(schema,entry) {
  // Accept only the flat, strict shape declared by the MCP contract.
  if(schema.type!=='object'||schema.additionalProperties!==false||
    !entry||typeof entry!=='object'||Array.isArray(entry)||
    Object.keys(entry).some(key=>!Object.hasOwn(schema.properties,key))||
    schema.required.some(key=>!Object.hasOwn(entry,key)))
    throw Error('orchestrator_invalid_input');
  const normalized={};
  for(const [key,prop] of Object.entries(schema.properties)) {
    const value=entry[key];
    if(value===undefined)continue;
    if(prop.type==='string') {
      if(typeof value!=='string'||value.includes('\0')||
        value.length>prop.maxLength||value.trim().length<prop.minLength||
        (prop.pattern&&!new RegExp(prop.pattern).test(value)))
        throw Error('orchestrator_invalid_input');
      normalized[key]=value.trim();
    } else if(prop.type==='integer') {
      if(!Number.isSafeInteger(value)||value<prop.minimum||value>prop.maximum)
        throw Error('orchestrator_invalid_input');
      normalized[key]=value;
    } else throw Error('orchestrator_invalid_input');
  }
  return normalized;
}

function validateInputAgainstTool(tool,operation,input) {
  if(!input || typeof input!=='object' || Array.isArray(input) ||
    Object.keys(input).some(key=>!Object.hasOwn(tool.inputSchema.properties,key)))
    throw Error('orchestrator_invalid_input');
  if(operation==='project_page_task_links'&&Boolean(input.pageId)===Boolean(input.taskId))
    throw Error('forge_page_link_selector_required');
  if(operation==='project_presentation_set'&&
    Object.hasOwn(input,'pageId')&&Object.hasOwn(input,'taskId'))
    throw Error('forge_presentation_selector_conflict');
  const normalized={};
  for(const [key,schema] of Object.entries(tool.inputSchema.properties)) {
    const value=input[key];
    if(value===undefined) {
      if(tool.inputSchema.required.includes(key))throw Error('orchestrator_invalid_input');
      continue;
    }
    if(schema.type==='string') {
      if(typeof value!=='string' || value.includes('\0') || value.length>schema.maxLength ||
        value.trim().length<schema.minLength || (schema.pattern&&!new RegExp(schema.pattern).test(value)))
        throw Error('orchestrator_invalid_input');
      // Preserve exact bytes of file content and exact relative path syntax;
      // silently trimming either would bypass validation or alter source code.
      normalized[key]=((operation.startsWith('project_file_')&&['content','path'].includes(key))||
        (operation==='repository_file_write'&&['content','path'].includes(key))||
        (operation==='repository_document_apply'&&key==='text')||
        (['project_page_create','project_page_update'].includes(operation)&&key==='content')||
        (operation==='project_files_list'&&key==='directory')||
        (operation==='project_view_live_fill'&&key==='value')||
        (operation==='app_ui_fill'&&key==='value'))?value:value.trim();
    } else if(schema.type==='array') {
      const item=schema.items;
      if(!Array.isArray(value)||value.length>schema.maxItems)
        throw Error('orchestrator_invalid_input');
      if(item.type==='object') {
        const objects=value.map(entry=>normalizedFlatArrayObject(item,entry));
        if(new Set(objects.map(entry=>entry.taskId)).size!==objects.length)
          throw Error('orchestrator_invalid_input');
        normalized[key]=objects;
      } else {
        if(new Set(value).size!==value.length||value.some(entry=>
          typeof entry!=='string'||entry.includes('\0')||
          entry.length>item.maxLength||entry.trim().length<item.minLength||
          (item.pattern&&!new RegExp(item.pattern).test(entry))))
          throw Error('orchestrator_invalid_input');
        normalized[key]=[...value];
      }
    } else if(schema.type==='boolean') {
      if(typeof value!=='boolean')throw Error('orchestrator_invalid_input');
      normalized[key]=value;
    } else {
      if(!Number.isSafeInteger(value)||value<schema.minimum||value>schema.maximum)
        throw Error('orchestrator_invalid_input');
      normalized[key]=value;
    }
  }
  if(operation==='work_create'){
    const integrated=Object.hasOwn(normalized,'integrationBaseSha')||Object.hasOwn(normalized,'integrationPaths');
    const declared=integrated||['validationRepository','validationHeadSha','validationArgv','validationDirectory'].some(k=>Object.hasOwn(normalized,k));
    const paths=normalized.integrationPaths||[];
    if(Object.hasOwn(normalized,'integrationRequireRemoteMain')&&!integrated)throw Error('orchestrator_invalid_input');
    if(declared&&(!normalized.validationRepository||!normalized.validationArgv?.length||
       normalized.validationArgv.reduce((n,v)=>n+v.length,0)>8192||
       (integrated?(!normalized.integrationBaseSha||Object.hasOwn(normalized,'validationHeadSha')||
          !paths.length||new Set(paths.map(p=>p.toLowerCase())).size!==paths.length||
          paths.some(p=>p.split('/').some(part=>! /^[A-Za-z0-9_.-]+$/.test(part)||['.','..','.git'].includes(part.toLowerCase()))))
        :!normalized.validationHeadSha)))
      throw Error('orchestrator_invalid_input');
  }
  if(operation==='work_accept'){
    const legacy=['integrationReceiptId','expectedIntegratedHeadSha','testCommand','timeoutMs'];
    if(normalized.processId){
      if(!normalized.claimToken||!normalized.claimGeneration||legacy.some(k=>Object.hasOwn(normalized,k)))
        throw Error('orchestrator_invalid_input');
    }else if(!legacy.slice(0,3).every(k=>Object.hasOwn(normalized,k)))
      throw Error('orchestrator_invalid_input');
  }
  if(operation==='work_close'){
    // claimToken and claimGeneration travel together: a lease proof is
    // either complete (the caller holds the lease) or absent (no lease
    // proof; an active lease held by another chat then blocks the close).
    if(Boolean(normalized.claimToken)!==Boolean(normalized.claimGeneration))
      throw Error('orchestrator_invalid_input');
  }
  if(Object.hasOwn(normalized,'repositoryUrl'))
    normalized.repositoryUrl=normalizeGitHubRepositoryUrl(normalized.repositoryUrl);
  return {tool,input:normalized};
}

export function validateOrchestratorInput(operation,input) {
  const tool=ORCHESTRATOR_TOOLS.find(item=>item.operation===operation);
  if(!tool)throw Error('orchestrator_unknown_operation');
  return validateInputAgainstTool(tool,operation,input);
}

// Not an MCP/API catalog entry. The existing canonical validation rules are
// reused for the single trusted Electron Owner IPC flow.
const NATIVE_COMMAND_REVIEW_TOOL=Object.freeze({
  operation:'command_close_unverified',
  inputSchema:{
    properties:{requestId,projectId:id,commandId:id,
      acknowledgeUnknownEffects:{type:'boolean'},note:text(600,40)},
    required:['requestId','projectId','commandId','acknowledgeUnknownEffects','note']
  }
});
export function validateNativeCommandReviewInput(input){
  return validateInputAgainstTool(NATIVE_COMMAND_REVIEW_TOOL,
    'command_close_unverified',input).input;
}

