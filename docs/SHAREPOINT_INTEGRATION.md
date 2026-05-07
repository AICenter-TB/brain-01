# SharePoint Integration — Architecture & Implementation Guide

> **Last updated:** May 2026  
> **Status:** Production  
> **API:** Microsoft Graph API v1.0  
> **Auth:** OAuth 2.0 Client Credentials (App-Only)

---

## Table of Contents

1. [Overview](#overview)
2. [Authentication](#authentication)
3. [Environment Variables](#environment-variables)
4. [Folder Hierarchy](#folder-hierarchy)
5. [Edge Functions](#edge-functions)
6. [Frontend Components](#frontend-components)
7. [Document Lifecycle](#document-lifecycle)
8. [Knowledge Chat with SharePoint](#knowledge-chat-with-sharepoint)
9. [Database Columns](#database-columns)
10. [Error Handling Strategy](#error-handling-strategy)
11. [File Size Limits](#file-size-limits)

---

## 1. Overview

The platform integrates with Microsoft SharePoint Online via the **Microsoft Graph API** to:

- **Automatically create project folder hierarchies** when a new project is created.
- **Sync approved documents** (agent-generated PDFs) to their corresponding SharePoint folders.
- **Browse, upload, download, and delete files** directly from the platform UI.
- **Read SharePoint documents for AI-powered knowledge chat** (RAG over SharePoint content).

All SharePoint operations are executed **server-side** via Supabase Edge Functions — the frontend never has direct access to SharePoint credentials.

---

## 2. Authentication

We use the **OAuth 2.0 Client Credentials** flow (app-only, no user interaction):

```
POST https://login.microsoftonline.com/{TENANT_ID}/oauth2/v2.0/token

grant_type=client_credentials
client_id={CLIENT_ID}
client_secret={CLIENT_SECRET}
scope=https://graph.microsoft.com/.default
```

This returns a Bearer token used for all Graph API calls. The token is obtained fresh on every Edge Function invocation (no caching).

### Azure AD App Registration Requirements

The registered app in Azure AD must have the following **Application permissions** (not Delegated):

| Permission | Purpose |
|---|---|
| `Sites.ReadWrite.All` | Read/write files and folders in SharePoint sites |
| `Files.ReadWrite.All` | Upload and manage files via OneDrive/SharePoint drives |

---

## 3. Environment Variables

| Variable | Required | Description |
|---|---|---|
| `SHAREPOINT_TENANT_ID` | ✅ | Azure AD Tenant ID |
| `SHAREPOINT_CLIENT_ID` | ✅ | Azure AD Application (Client) ID |
| `SHAREPOINT_CLIENT_SECRET` | ✅ | Azure AD Client Secret |
| `SHAREPOINT_SITE_URL` | ✅ | Full URL of the SharePoint site (e.g., `https://company.sharepoint.com/sites/MySite`) |
| `SHAREPOINT_LIBRARY_NAME` | ❌ | Force a specific Document Library by name. If omitted, the first drive is used. |

All variables are stored as **Supabase Edge Function secrets** and are never exposed to the frontend.

---

## 4. Folder Hierarchy

The system supports **two folder structures**, controlled by the `structureVersion` parameter:

### V2 (Current Default)

```
03. Projects/
  └── {Client Name | _Sem Cliente}/
        └── {Year}/
              └── {Project Name}/
                    ├── Documentos do Setup/
                    │     └── ficha-do-projeto.txt
                    ├── {Deliverable 1}/
                    │     ├── {Task 1}/
                    │     │     └── approved-doc.pdf
                    │     └── {Task 2}/
                    └── {Deliverable 2}/
```

### Legacy (Backward Compatible)

```
20. Brain/
  └── {Project Name - Client Name}/
        ├── Documentos do Setup/
        └── {Deliverable}/
              └── {Task}/
```

### Folder Name Rules

- Invalid characters (`< > : " / \ | ? *`) are replaced with `-`.
- Names are trimmed and limited to 200 characters.
- Client folder matching uses **normalized comparison** (case-insensitive, accent-insensitive) to avoid duplicates.

---

## 5. Edge Functions

### `sharepoint-api`

**Purpose:** General-purpose SharePoint file manager for the UI.

| Action | Parameters | Description |
|---|---|---|
| `test-connection` | — | Tests credentials and returns available drives |
| `list-drives` | — | Lists all document libraries |
| `list-items` | `driveId`, `folderId?` | Lists children of a folder |
| `search` | `driveId`, `query` | Searches files by name/content |
| `get-download-url` | `driveId`, `itemId` | Returns temporary download URL |
| `create-folder` | `driveId`, `folderName`, `parentId?` | Creates a new folder |
| `upload-file` | `driveId`, `fileName`, `fileContent` (base64), `parentId?` | Uploads a file (max 4 MB) |
| `delete-item` | `driveId`, `itemId` | Deletes a file or folder |

### `_shared/sharepointHelper.ts`

**Purpose:** Shared module used by multiple Edge Functions for consistent SharePoint operations.

**Key exports:**

| Function | Description |
|---|---|
| `getSharePointAccessToken()` | Obtains OAuth token |
| `getSharePointSiteId(token)` | Resolves site URL to Graph API site ID |
| `listSharePointDrives(token, siteId)` | Lists document libraries |
| `ensureProjectFolder(options)` | Creates/finds the full project folder hierarchy (V2 or Legacy) |
| `ensureDeliverableTaskFolder(driveId, projectFolderId, deliverable, task?)` | Creates/finds deliverable and task subfolders |
| `uploadFileToSharePoint(token, driveId, fileName, content, parentId)` | Uploads binary content |
| `deleteSharePointFolder(driveId, folderId)` | Deletes a folder |
| `findFolderByName(token, driveId, name, parentId?)` | Exact name search |
| `findClientFolder(token, driveId, parentId, clientName)` | Fuzzy client name search |
| `generateProjectSheetContent(project)` | Generates "Ficha do Projeto" text |

### `projects-api` (SharePoint-related actions)

**On project creation:**

1. Calls `ensureProjectFolder({ projectName, clientName, structureVersion: 'v2' })`.
2. Saves returned IDs (`sharepoint_folder_id`, `sharepoint_drive_id`, etc.) to the `projects` table.
3. Uploads a "Ficha do Projeto" (project sheet) text file to the Setup folder.
4. SharePoint errors are **non-critical** — project creation proceeds even if SharePoint fails.

**`sync_sharepoint` action:**

- Re-creates or verifies the full folder hierarchy (project → deliverables → tasks).
- Creates missing deliverable/task subfolders and updates their `sharepoint_folder_id`.
- Uploads the project sheet to the Setup folder.
- Skips re-creation if all folders already exist.

### `stage-requests-api` (Document Approval → SharePoint Sync)

When a document is **approved**:

1. Retrieves the project's `sharepoint_folder_id` and `sharepoint_drive_id`.
2. If missing, calls `ensureProjectFolder()` to create the hierarchy.
3. Ensures the deliverable/task subfolder exists via `ensureDeliverableTaskFolder()`.
4. Converts document content to PDF bytes.
5. Uploads the PDF to the target folder: `{Deliverable}/{Task}/{document-name}.pdf`.
6. SharePoint upload errors are **non-critical** — the approval itself is not rolled back.

### `generate-agent-pdf`

- After generating an agent PDF document, the pipeline can optionally sync it to SharePoint.
- Uses the same `sharepointHelper` functions for folder resolution and upload.

### `knowledge-sharepoint-chat`

- Provides a **RAG-powered chat** that reads documents directly from SharePoint.
- Browses folders, downloads file content, and builds context for AI conversations.
- Supports reading `catalogo.json` from project folders for structured metadata.
- See [Section 8](#knowledge-chat-with-sharepoint) for details.

---

## 6. Frontend Components

### `useSharePoint` Hook (`src/hooks/useSharePoint.ts`)

React hook that wraps all `sharepoint-api` Edge Function calls.

**State:**
- `isConnected`, `isLoading`, `error` — connection status
- `drives` — available document libraries
- `currentDriveId`, `currentFolderId` — navigation state
- `items` — current folder contents
- `searchQuery` — debounced search (500ms)

**Methods:**
- `testConnection()` — verifies credentials and loads drives
- `listItems(driveId, folderId?)` — navigates to folder
- `searchItems(query)` — searches within current drive
- `createFolder(name)` — creates folder in current location
- `uploadFile(file, driveIdOverride?)` — uploads file (max 4 MB, base64)
- `deleteItem(itemId)` — deletes with confirmation
- `getDownloadUrl(itemId)` — gets temporary download link
- `navigateToFolder(id)` / `changeDrive(id)` — navigation

### `SharePointFileManager` Component (`src/components/sharepoint/SharePointFileManager.tsx`)

Full-featured file manager UI:
- Drive (library) selector dropdown
- Breadcrumb navigation with folder history
- File/folder list with type-specific icons (PDF, Word, Excel, images, etc.)
- Inline folder creation
- File upload button
- Search bar with debounce
- Delete confirmation via AlertDialog (modal, not browser `confirm()`)
- Download via temporary URLs
- Connection status badge

### `DocumentEditModal` Component

- On document save, triggers `sync_sharepoint` action via `projects-api` to push the edited document to SharePoint.

---

## 7. Document Lifecycle

```
┌──────────────────┐
│  AI Agent runs    │
│  (generates doc)  │
└────────┬─────────┘
         │
         ▼
┌──────────────────┐
│  Document saved   │
│  to Supabase DB   │
│  (agent_documents)│
└────────┬─────────┘
         │
         ▼
┌──────────────────┐
│  Manual Approval  │
│  Required         │
│  (stage-requests) │
└────────┬─────────┘
         │ Approved
         ▼
┌──────────────────────────────────────┐
│  1. PDF generated from content       │
│  2. Uploaded to Supabase Storage     │
│  3. Synced to SharePoint folder:     │
│     {Project}/{Deliverable}/{Task}/  │
└──────────────────────────────────────┘
```

**Key principle:** SharePoint sync is always **non-blocking**. If SharePoint is unavailable, the document is still approved and saved in Supabase Storage. SharePoint sync can be retried later via the `sync_sharepoint` action.

---

## 8. Knowledge Chat with SharePoint

The `knowledge-sharepoint-chat` Edge Function enables AI-powered conversations grounded in SharePoint documents.

**Capabilities:**
- Browse SharePoint folder structure to find relevant documents
- Download and extract text content from files
- Load `catalogo.json` for structured project metadata
- Build context windows for GPT conversations
- Support multi-turn chat with history

**Flow:**
1. User opens Knowledge Chat for a project
2. Function resolves the project's SharePoint folder
3. Scans for available documents and metadata files
4. On user query, relevant document content is included as context
5. GPT generates a response grounded in the actual project documents

---

## 9. Database Columns

The following columns on the `projects` table store SharePoint synchronization state:

| Column | Type | Description |
|---|---|---|
| `sharepoint_folder_id` | `text` | Graph API item ID of the project folder |
| `sharepoint_drive_id` | `text` | Graph API drive ID (document library) |
| `sharepoint_setup_folder_id` | `text` | Item ID of "Documentos do Setup" subfolder |
| `sharepoint_client_folder_id` | `text` | Item ID of the client folder (V2 only) |
| `sharepoint_year_folder_id` | `text` | Item ID of the year folder (V2 only) |
| `sharepoint_structure_version` | `text` | `'legacy'` or `'v2'` |

The `project_deliverables` and `project_tasks` tables also have:

| Column | Type | Description |
|---|---|---|
| `sharepoint_folder_id` | `text` | Graph API item ID of the deliverable/task folder |

---

## 10. Error Handling Strategy

| Scenario | Behavior |
|---|---|
| Missing credentials | Edge Function returns 500 with descriptive error |
| Token acquisition fails | Error logged, operation fails gracefully |
| Folder creation fails | Warning logged; project creation continues |
| Document upload fails | Warning logged; approval is not rolled back |
| Site URL invalid/unreachable | Connection test fails; UI shows error badge |
| File > 4 MB upload attempt | Rejected client-side before API call |

**Design principle:** SharePoint is treated as a **secondary storage** — the primary data always lives in Supabase (database + Storage). SharePoint sync failures never block critical operations.

---

## 11. File Size Limits

| Operation | Limit | Reason |
|---|---|---|
| Simple upload (PUT) | 4 MB | Microsoft Graph API limit for simple uploads |
| Base64 in request body | ~3 MB effective | Base64 encoding adds ~33% overhead |

For files larger than 4 MB, an upload session (resumable upload) would need to be implemented via the Graph API's `createUploadSession` endpoint. This is not currently implemented.

---

## Architecture Diagram

```
┌─────────────────────────────────────────────────────────┐
│                      FRONTEND                           │
│                                                         │
│  ┌─────────────────┐  ┌──────────────────────────────┐  │
│  │ SharePointFile   │  │ DocumentEditModal            │  │
│  │ Manager          │  │ (sync on save)               │  │
│  │ (useSharePoint)  │  │                              │  │
│  └────────┬─────────┘  └──────────┬───────────────────┘  │
│           │                       │                      │
└───────────┼───────────────────────┼──────────────────────┘
            │                       │
            ▼                       ▼
┌───────────────────────────────────────────────────────────┐
│                 SUPABASE EDGE FUNCTIONS                   │
│                                                           │
│  ┌──────────────┐  ┌──────────────┐  ┌────────────────┐  │
│  │ sharepoint-  │  │ projects-api │  │ stage-requests │  │
│  │ api          │  │              │  │ -api           │  │
│  │ (file mgmt)  │  │ (folder      │  │ (doc approval  │  │
│  │              │  │  creation)   │  │  + sync)       │  │
│  └──────┬───────┘  └──────┬───────┘  └──────┬─────────┘  │
│         │                 │                  │            │
│         └────────┬────────┴──────────────────┘            │
│                  │                                        │
│         ┌────────▼────────┐  ┌─────────────────────────┐  │
│         │ _shared/        │  │ knowledge-sharepoint-   │  │
│         │ sharepointHelper│  │ chat (RAG over SP docs) │  │
│         └────────┬────────┘  └──────────┬──────────────┘  │
│                  │                      │                 │
└──────────────────┼──────────────────────┼─────────────────┘
                   │                      │
                   ▼                      ▼
        ┌──────────────────────────────────────┐
        │      MICROSOFT GRAPH API v1.0        │
        │                                      │
        │  OAuth 2.0 Client Credentials Flow   │
        │  Sites, Drives, Items endpoints      │
        └──────────────────┬───────────────────┘
                           │
                           ▼
        ┌──────────────────────────────────────┐
        │      SHAREPOINT ONLINE               │
        │                                      │
        │  03. Projects/                       │
        │    └── {Client}/{Year}/{Project}/    │
        │          ├── Documentos do Setup/    │
        │          └── {Deliverables}/{Tasks}/ │
        └──────────────────────────────────────┘
```

---

## Key Files Reference

| File | Purpose |
|---|---|
| `supabase/functions/sharepoint-api/index.ts` | General file management Edge Function |
| `supabase/functions/_shared/sharepointHelper.ts` | Shared SharePoint utilities (auth, folders, upload) |
| `supabase/functions/projects-api/index.ts` | Project creation with folder hierarchy setup |
| `supabase/functions/stage-requests-api/index.ts` | Document approval with PDF sync to SharePoint |
| `supabase/functions/knowledge-sharepoint-chat/index.ts` | RAG chat over SharePoint documents |
| `src/hooks/useSharePoint.ts` | React hook for SharePoint file operations |
| `src/components/sharepoint/SharePointFileManager.tsx` | File manager UI component |
| `src/components/DocumentEditModal.tsx` | Document editor with SharePoint sync trigger |
| `src/hooks/useAgentDocumentGenerator.ts` | Agent document generation pipeline |
