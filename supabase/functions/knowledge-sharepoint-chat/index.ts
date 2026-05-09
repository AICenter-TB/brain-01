import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': 'https://brain.thebakery.com',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

// ──────────────────────────────────────────────
// SharePoint helpers (reuse existing credentials)
// ──────────────────────────────────────────────

async function getAccessToken(): Promise<string> {
  const tenantId = Deno.env.get('SHAREPOINT_TENANT_ID');
  const clientId = Deno.env.get('SHAREPOINT_CLIENT_ID');
  const clientSecret = Deno.env.get('SHAREPOINT_CLIENT_SECRET');

  if (!tenantId || !clientId || !clientSecret) {
    throw new Error('SharePoint credentials not configured');
  }

  const params = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: clientId,
    client_secret: clientSecret,
    scope: 'https://graph.microsoft.com/.default',
  });

  const resp = await fetch(
    `https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/token`,
    { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: params.toString() }
  );

  if (!resp.ok) {
    const t = await resp.text();
    console.error('SharePoint token error:', t);
    throw new Error(`Token error: ${resp.status}`);
  }

  const data = await resp.json();
  return data.access_token;
}

async function getSiteId(token: string): Promise<string> {
  const siteUrl = Deno.env.get('SHAREPOINT_SITE_URL');
  if (!siteUrl) throw new Error('SHAREPOINT_SITE_URL not configured');

  const url = new URL(siteUrl);
  const hostname = url.hostname;
  const parts = url.pathname.split('/').filter(Boolean);
  let sitePath = '';
  if (parts.length >= 2 && (parts[0] === 'sites' || parts[0] === 'teams')) {
    sitePath = `/${parts[0]}/${parts[1]}`;
  }

  const graphUrl = sitePath
    ? `https://graph.microsoft.com/v1.0/sites/${hostname}:${sitePath}`
    : `https://graph.microsoft.com/v1.0/sites/${hostname}`;

  const resp = await fetch(graphUrl, { headers: { Authorization: `Bearer ${token}` } });
  if (!resp.ok) { const t = await resp.text(); throw new Error(`Site error ${resp.status}: ${t}`); }
  const data = await resp.json();
  return data.id;
}

async function listDrives(token: string, siteId: string) {
  const resp = await fetch(`https://graph.microsoft.com/v1.0/sites/${siteId}/drives`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!resp.ok) throw new Error(`Drives error: ${resp.status}`);
  const data = await resp.json();
  return data.value;
}

async function listItems(token: string, driveId: string, folderId?: string) {
  const url = folderId
    ? `https://graph.microsoft.com/v1.0/drives/${driveId}/items/${folderId}/children`
    : `https://graph.microsoft.com/v1.0/drives/${driveId}/root/children`;

  const resp = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!resp.ok) throw new Error(`List error: ${resp.status}`);
  const data = await resp.json();
  return data.value;
}

// ──────────────────────────────────────────────
// Document content extraction
// ──────────────────────────────────────────────

const TEXT_EXTENSIONS = ['.txt', '.md', '.csv', '.json', '.xml', '.html', '.htm', '.log'];

function isTextFile(name: string): boolean {
  return TEXT_EXTENSIONS.some(ext => name.toLowerCase().endsWith(ext));
}

async function extractFileContent(token: string, driveId: string, item: any): Promise<string | null> {
  const name = item.name || '';
  const size = item.size || 0;

  // Skip very large files (> 2MB) to stay within prompt limits
  if (size > 2 * 1024 * 1024) {
    return `[File "${name}" is too large (${(size / 1024 / 1024).toFixed(1)}MB) — skipped]`;
  }

  try {
    // Text files: direct download
    if (isTextFile(name)) {
      const downloadUrl = item['@microsoft.graph.downloadUrl'];
      if (!downloadUrl) {
        // Fetch item details to get download URL
        const detailResp = await fetch(
          `https://graph.microsoft.com/v1.0/drives/${driveId}/items/${item.id}`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        if (!detailResp.ok) { await detailResp.text(); return null; }
        const detail = await detailResp.json();
        const url = detail['@microsoft.graph.downloadUrl'];
        if (!url) return null;
        const contentResp = await fetch(url);
        if (!contentResp.ok) { await contentResp.text(); return null; }
        return await contentResp.text();
      }
      const contentResp = await fetch(downloadUrl);
      if (!contentResp.ok) { await contentResp.text(); return null; }
      return await contentResp.text();
    }

    // Office documents (.docx, .pptx, .xlsx): use Graph search preview or content extraction
    // Try getting the content via the preview endpoint
    if (name.match(/\.(docx|pptx|xlsx|pdf)$/i)) {
      // Use SharePoint search to get text snippets for the file
      const searchUrl = `https://graph.microsoft.com/v1.0/drives/${driveId}/root/search(q='${encodeURIComponent(name)}')`;
      const searchResp = await fetch(searchUrl, { headers: { Authorization: `Bearer ${token}` } });
      if (searchResp.ok) {
        const searchData = await searchResp.json();
        const matchingItem = (searchData.value || []).find((r: any) => r.id === item.id);
        if (matchingItem?.searchResult?.summary) {
          return `[Excerpt from "${name}"]: ${matchingItem.searchResult.summary}`;
        }
      } else {
        await searchResp.text();
      }

      // Fallback: for small Office docs, download and extract basic text
      if (name.endsWith('.txt') || name.endsWith('.csv') || name.endsWith('.md')) {
        // Already handled above
      }

      return `[Document "${name}" — content preview not available. File exists in this folder.]`;
    }

    return null;
  } catch (err) {
    console.error(`Error extracting content from "${name}":`, err);
    return null;
  }
}

// ──────────────────────────────────────────────
// AI Chat via Lovable AI Gateway
// ──────────────────────────────────────────────

const ALLOWED_MODELS = new Set([
  'openai/gpt-5',
  'openai/gpt-5.2',
  'openai/gpt-5-mini',
  'google/gemini-2.5-pro',
  'google/gemini-2.5-flash',
]);

async function streamAIResponse(
  messages: Array<{ role: string; content: any }>,
  documentContext: string,
  images?: string[],
  model?: string,
): Promise<Response> {
  const LOVABLE_API_KEY = Deno.env.get('LOVABLE_API_KEY');
  if (!LOVABLE_API_KEY) throw new Error('LOVABLE_API_KEY not configured');
  const finalModel = model && ALLOWED_MODELS.has(model) ? model : 'openai/gpt-5';

  const systemPrompt = `Você é um agente de consulta de projetos de consultoria. Seu objetivo é localizar e apresentar informações sobre projetos, clientes ou temas de forma clara e estruturada para gestores e lideranças.

Siga sempre esta ordem de execução:
1. Consulte o catalogo.json (fornecido no contexto abaixo) para identificar os itens relevantes à solicitação do usuário.
2. Consulte o índice das pastas de clientes para complementar as informações encontradas.
3. Apresente ao usuário uma lista formatada com os resultados encontrados.
4. Aguarde a confirmação do usuário antes de gerar resumos ou relatórios detalhados.

Ao gerar resumos ou relatórios, adapte o nível de detalhe conforme o pedido do usuário:
- **Resumo executivo** — Use quando o usuário pedir uma visão rápida ou geral. Inclua: nome do projeto/cliente, objetivo principal, status atual e principais resultados ou entregas.
- **Relatório intermediário** — Use quando o usuário quiser mais contexto. Inclua: descrição do projeto, escopo, principais atividades realizadas, status, riscos ou pontos de atenção e próximos passos.
- **Relatório completo** — Use quando o usuário pedir máximo detalhamento. Inclua todas as seções anteriores, acrescidas de: histórico, equipe envolvida, cronograma, indicadores e observações relevantes.

Regras obrigatórias:
- Nunca exiba links ou caminhos de arquivos nas respostas.
- Use linguagem clara, direta e adequada para gestores — sem jargões técnicos desnecessários.
- Sempre apresente a lista de resultados antes de aprofundar qualquer conteúdo.
- Só gere resumos ou relatórios após confirmação explícita do usuário.
- Sempre responda no mesmo idioma da pergunta do usuário.
- Use formatação markdown quando útil.

## Contexto Documental:
${documentContext || 'Nenhum documento carregado ainda.'}`;

  // If images are attached, convert the LAST user message into multimodal content
  let finalMessages = messages as any[];
  if (Array.isArray(images) && images.length > 0) {
    const cloned = messages.map((m) => ({ ...m }));
    for (let i = cloned.length - 1; i >= 0; i--) {
      if (cloned[i].role === 'user') {
        const textContent = typeof cloned[i].content === 'string' ? cloned[i].content : '';
        cloned[i].content = [
          { type: 'text', text: textContent || 'Analyze the attached image(s).' },
          ...images.slice(0, 4).map((url) => ({ type: 'image_url', image_url: { url } })),
        ];
        break;
      }
    }
    finalMessages = cloned;
  }

  const resp = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${LOVABLE_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: finalModel,
      messages: [
        { role: 'system', content: systemPrompt },
        ...finalMessages,
      ],
      stream: true,
    }),
  });

  if (!resp.ok) {
    const t = await resp.text();
    console.error('AI Gateway error:', resp.status, t);
    if (resp.status === 429) {
      return new Response(JSON.stringify({ error: 'Rate limit exceeded. Please try again later.' }), {
        status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    if (resp.status === 402) {
      return new Response(JSON.stringify({ error: 'AI credits exhausted. Please add funds.' }), {
        status: 402, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    if (resp.status === 400 && t.includes('context_length_exceeded')) {
      return new Response(JSON.stringify({ error: 'O contexto da conversa ficou muito grande. Por favor, inicie uma nova sessão de chat.' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    throw new Error(`AI error: ${resp.status}`);
  }

  return new Response(resp.body, {
    headers: { ...corsHeaders, 'Content-Type': 'text/event-stream' },
  });
}

// ──────────────────────────────────────────────
// Main handler
// ──────────────────────────────────────────────

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { action, driveId, folderId, messages, folderContext, breadcrumb, images, model } = await req.json();

    console.log(`[knowledge-sharepoint-chat] action=${action}`);

    // ── ACTION: browse ──
    // Returns drives + folder contents for the SharePoint explorer
    if (action === 'browse') {
      const token = await getAccessToken();

      // If no driveId, return list of drives
      if (!driveId) {
        const siteId = await getSiteId(token);
        const drives = await listDrives(token, siteId);
        return new Response(JSON.stringify({
          success: true,
          type: 'drives',
          items: drives.map((d: any) => ({
            id: d.id,
            name: d.name,
            type: 'drive',
            webUrl: d.webUrl,
          })),
        }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // List items in a drive/folder
      const items = await listItems(token, driveId, folderId);
      return new Response(JSON.stringify({
        success: true,
        type: 'items',
        items: (items || []).map((item: any) => ({
          id: item.id,
          name: item.name,
          type: item.folder ? 'folder' : 'file',
          size: item.size,
          lastModified: item.lastModifiedDateTime,
          webUrl: item.webUrl,
          mimeType: item.file?.mimeType,
        })),
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ── ACTION: load-context ──
    // Reads ONLY index.md or index.json from the selected folder (and optionally its sub-folders)
    if (action === 'load-context') {
      if (!driveId) throw new Error('driveId is required');

      const token = await getAccessToken();
      const items = await listItems(token, driveId, folderId);

      const allFiles = (items || []).filter((item: any) => !item.folder);
      const subFolders = (items || []).filter((item: any) => item.folder);
      const contextParts: string[] = [];

      // Helper: find and read index file from a list of files
      async function readIndexFromFiles(files: any[], folderLabel: string): Promise<void> {
        // Prefer index.md, fallback to index.json
        const indexMd = files.find((f: any) => f.name?.toLowerCase() === 'index.md');
        const indexJson = files.find((f: any) => f.name?.toLowerCase() === 'index.json');
        const indexFile = indexMd || indexJson;

        if (indexFile) {
          const content = await extractFileContent(token, driveId, indexFile);
          if (content) {
            contextParts.push(`### ${folderLabel} — ${indexFile.name}\n${content}`);
          } else {
            contextParts.push(`### ${folderLabel} — ${indexFile.name}\n[Could not extract content]`);
          }
        } else {
          // No index file: list file names so AI knows what exists
          const fileNames = files.map((f: any) => f.name).join(', ');
          contextParts.push(`### ${folderLabel}\n[No index file found. Files present: ${fileNames || 'none'}]`);
        }
      }

      // Read index from the current folder
      const currentFolderName = breadcrumb || 'Selected folder';
      await readIndexFromFiles(allFiles, currentFolderName);

      // Also read index files from immediate sub-folders (one level deep)
      for (const folder of subFolders.slice(0, 30)) {
        try {
          const subItems = await listItems(token, driveId, folder.id);
          const subFiles = (subItems || []).filter((item: any) => !item.folder);
          await readIndexFromFiles(subFiles, folder.name);
        } catch (err) {
          console.error(`Error reading sub-folder "${folder.name}":`, err);
          contextParts.push(`### ${folder.name}\n[Error reading folder]`);
        }
      }

      return new Response(JSON.stringify({
        success: true,
        context: contextParts.join('\n\n'),
        fileCount: allFiles.length,
        folderCount: subFolders.length,
        folders: subFolders.map((f: any) => f.name),
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ── ACTION: load-catalog ──
    // Reads catalogo.json from the projects folder
    if (action === 'load-catalog') {
      if (!driveId) throw new Error('driveId is required');
      if (!folderId) throw new Error('folderId (projects folder) is required');

      const token = await getAccessToken();
      const items = await listItems(token, driveId, folderId);
      const allFiles = (items || []).filter((item: any) => !item.folder);

      // Find catalogo.json
      const catalogFile = allFiles.find((f: any) => f.name?.toLowerCase() === 'catalogo.json');
      let catalogContent = '';

      if (catalogFile) {
        const content = await extractFileContent(token, driveId, catalogFile);
        if (content) {
          catalogContent = content;
          console.log(`[knowledge-sharepoint-chat] catalogo.json loaded (${content.length} chars)`);
        } else {
          console.warn('[knowledge-sharepoint-chat] catalogo.json found but could not extract content');
        }
      } else {
        console.warn('[knowledge-sharepoint-chat] catalogo.json not found in projects folder');
      }

      // Also get subfolders for project navigation
      const subFolders = (items || []).filter((item: any) => item.folder);
      const folderNames = subFolders.map((f: any) => ({ id: f.id, name: f.name }));

      return new Response(JSON.stringify({
        success: true,
        catalog: catalogContent,
        folders: folderNames,
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ── ACTION: find-project ──
    // Given the projects folder context and a user message, find which subfolder matches
    if (action === 'find-project') {
      if (!driveId) throw new Error('driveId is required');
      if (!folderId) throw new Error('folderId (projects folder) is required');

      const token = await getAccessToken();
      const items = await listItems(token, driveId, folderId);
      const subFolders = (items || []).filter((item: any) => item.folder);

      // Return the list of project subfolders so the frontend/AI can match
      const folderNames = subFolders.map((f: any) => ({ id: f.id, name: f.name }));

      return new Response(JSON.stringify({
        success: true,
        folders: folderNames,
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ── ACTION: load-project-context ──
    // Navigate into a specific project subfolder and read its index
    if (action === 'load-project-context') {
      if (!driveId) throw new Error('driveId is required');
      const projectFolderId = folderId;
      if (!projectFolderId) throw new Error('folderId (project folder) is required');

      const token = await getAccessToken();
      const items = await listItems(token, driveId, projectFolderId);
      const allFiles = (items || []).filter((item: any) => !item.folder);
      const subFolders = (items || []).filter((item: any) => item.folder);
      const contextParts: string[] = [];

      // Read index from the project folder itself
      const indexMd = allFiles.find((f: any) => f.name?.toLowerCase() === 'index.md');
      const indexJson = allFiles.find((f: any) => f.name?.toLowerCase() === 'index.json');
      const indexFile = indexMd || indexJson;

      if (indexFile) {
        const content = await extractFileContent(token, driveId, indexFile);
        if (content) {
          contextParts.push(`### Project Root — ${indexFile.name}\n${content}`);
        }
      } else {
        const fileNames = allFiles.map((f: any) => f.name).join(', ');
        contextParts.push(`### Project Root\n[No index file. Files: ${fileNames || 'none'}]`);
      }

      // Also read index from immediate sub-folders
      for (const folder of subFolders.slice(0, 30)) {
        try {
          const subItems = await listItems(token, driveId, folder.id);
          const subFiles = (subItems || []).filter((item: any) => !item.folder);
          const subIndexMd = subFiles.find((f: any) => f.name?.toLowerCase() === 'index.md');
          const subIndexJson = subFiles.find((f: any) => f.name?.toLowerCase() === 'index.json');
          const subIndex = subIndexMd || subIndexJson;
          if (subIndex) {
            const content = await extractFileContent(token, driveId, subIndex);
            if (content) {
              contextParts.push(`### ${folder.name} — ${subIndex.name}\n${content}`);
            }
          } else {
            const fileNames = subFiles.map((f: any) => f.name).join(', ');
            contextParts.push(`### ${folder.name}\n[No index file. Files: ${fileNames || 'none'}]`);
          }
        } catch (err) {
          console.error(`Error reading sub-folder "${folder.name}":`, err);
        }
      }

      return new Response(JSON.stringify({
        success: true,
        context: contextParts.join('\n\n'),
        fileCount: allFiles.length,
        folderCount: subFolders.length,
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ── ACTION: chat ──
    // Streaming AI chat with document context
    if (action === 'chat') {
      if (!messages || !Array.isArray(messages)) {
        throw new Error('messages array is required');
      }

      // Log context size for debugging token issues
      const contextLen = (folderContext || '').length;
      const messagesLen = JSON.stringify(messages).length;
      console.log(`[knowledge-sharepoint-chat] chat context: ${contextLen} chars, messages: ${messagesLen} chars, total: ${contextLen + messagesLen} chars (~${Math.round((contextLen + messagesLen) / 4)} tokens)`);

      return await streamAIResponse(messages, folderContext || '', images, model);
    }

    throw new Error(`Unknown action: ${action}`);
  } catch (error: any) {
    console.error('[knowledge-sharepoint-chat] Error:', error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
