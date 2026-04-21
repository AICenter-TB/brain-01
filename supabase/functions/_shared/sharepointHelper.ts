/**
 * SHAREPOINT HELPER - Módulo compartilhado para operações no SharePoint
 *
 * Suporta DUAS estruturas de pastas:
 *
 *   LEGACY (estrutura antiga, mantida por retrocompatibilidade):
 *     20. Brain/
 *       └── [Nome do Projeto - Cliente]/
 *             ├── Documentos do Setup/
 *             └── [Deliverables]/...
 *
 *   V2 (nova estrutura padrão):
 *     03. Projects/
 *       └── [Cliente | _Sem Cliente]/
 *             └── [Ano de criação]/
 *                   └── [Nome do Projeto]/
 *                         ├── Documentos do Setup/
 *                         └── [Deliverables]/...
 *
 * A escolha entre legacy/v2 é controlada pelo parâmetro `structureVersion`
 * (default = 'v2').
 *
 * Variáveis de ambiente:
 *   - SHAREPOINT_TENANT_ID, SHAREPOINT_CLIENT_ID, SHAREPOINT_CLIENT_SECRET (obrigatórios)
 *   - SHAREPOINT_SITE_URL (obrigatório)
 *   - SHAREPOINT_LIBRARY_NAME (opcional — força uma biblioteca específica, ex: "Documents")
 */

interface TokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
}

const ROOT_FOLDER_LEGACY = '20. Brain';
const ROOT_FOLDER_V2 = '03. Projects';
const NO_CLIENT_FOLDER_NAME = '_Sem Cliente';

/**
 * Sanitiza um nome para uso como nome de pasta no SharePoint.
 * Remove caracteres inválidos e limita o tamanho.
 */
function sanitizeFolderName(name: string, maxLength = 200): string {
  return name
    .replace(/[<>:"/\\|?*]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .substring(0, maxLength);
}

/**
 * Normaliza um nome para COMPARAÇÃO (não para criação).
 * - lowercase
 * - remove acentos / diacríticos
 * - colapsa espaços
 * Usado para encontrar pastas de cliente já existentes mesmo com variações.
 */
function normalizeName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Obtém um access token OAuth 2.0 para a Microsoft Graph API
 */
export async function getSharePointAccessToken(): Promise<string> {
  const tenantId = Deno.env.get('SHAREPOINT_TENANT_ID');
  const clientId = Deno.env.get('SHAREPOINT_CLIENT_ID');
  const clientSecret = Deno.env.get('SHAREPOINT_CLIENT_SECRET');

  if (!tenantId || !clientId || !clientSecret) {
    throw new Error('SharePoint credentials not configured (TENANT_ID, CLIENT_ID, CLIENT_SECRET)');
  }

  const tokenUrl = `https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/token`;
  const params = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: clientId,
    client_secret: clientSecret,
    scope: 'https://graph.microsoft.com/.default',
  });

  const response = await fetch(tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString(),
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error('SharePoint token request failed:', errorText);
    throw new Error(`Failed to get SharePoint access token: ${response.status}`);
  }

  const data: TokenResponse = await response.json();
  return data.access_token;
}

/**
 * Obtém o Site ID do SharePoint a partir da URL configurada
 */
export async function getSharePointSiteId(accessToken: string): Promise<string> {
  const siteUrl = Deno.env.get('SHAREPOINT_SITE_URL');
  if (!siteUrl) throw new Error('SHAREPOINT_SITE_URL not configured');

  const url = new URL(siteUrl);
  const hostname = url.hostname;
  const pathParts = url.pathname.split('/').filter(Boolean);

  let sitePath = '';
  if (pathParts.length >= 2 && (pathParts[0] === 'sites' || pathParts[0] === 'teams')) {
    sitePath = `/${pathParts[0]}/${pathParts[1]}`;
  }

  const graphUrl = sitePath
    ? `https://graph.microsoft.com/v1.0/sites/${hostname}:${sitePath}`
    : `https://graph.microsoft.com/v1.0/sites/${hostname}`;

  const response = await fetch(graphUrl, {
    headers: { 'Authorization': `Bearer ${accessToken}` },
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error('Failed to get SharePoint site ID:', errorText);
    throw new Error(`Failed to get SharePoint site: ${response.status}`);
  }

  const data = await response.json();
  return data.id;
}

/**
 * Lista os drives (bibliotecas de documentos) de um site
 */
export async function listSharePointDrives(accessToken: string, siteId: string) {
  const url = `https://graph.microsoft.com/v1.0/sites/${siteId}/drives`;
  const response = await fetch(url, {
    headers: { 'Authorization': `Bearer ${accessToken}` },
  });
  if (!response.ok) throw new Error(`Failed to list drives: ${response.status}`);
  const data = await response.json();
  return data.value;
}

/**
 * Resolve qual drive (biblioteca) usar.
 * Se SHAREPOINT_LIBRARY_NAME estiver definido, procura por nome (case-insensitive).
 * Caso contrário, usa o primeiro drive retornado.
 */
function pickDrive(drives: any[]): { id: string; name: string } {
  if (!drives || drives.length === 0) {
    throw new Error('No document libraries found on SharePoint site');
  }

  const preferredName = Deno.env.get('SHAREPOINT_LIBRARY_NAME');
  if (preferredName) {
    const target = normalizeName(preferredName);
    const found = drives.find((d: any) => normalizeName(d.name || '') === target);
    if (found) {
      console.log(`SharePoint: Using configured library "${found.name}" (${found.id})`);
      return { id: found.id, name: found.name };
    }
    console.warn(
      `SharePoint: SHAREPOINT_LIBRARY_NAME="${preferredName}" not found. Falling back to first drive "${drives[0].name}".`,
    );
  }

  console.log(`SharePoint: Using drive "${drives[0].name}" (${drives[0].id})`);
  return { id: drives[0].id, name: drives[0].name };
}

/**
 * Lista TODOS os filhos de uma pasta (com paginação simples).
 */
async function listChildren(
  accessToken: string,
  driveId: string,
  parentId?: string,
): Promise<any[]> {
  const baseUrl = parentId
    ? `https://graph.microsoft.com/v1.0/drives/${driveId}/items/${parentId}/children`
    : `https://graph.microsoft.com/v1.0/drives/${driveId}/root/children`;

  const all: any[] = [];
  let url: string | undefined = `${baseUrl}?$top=200`;

  while (url) {
    const response: Response = await fetch(url, {
      headers: { 'Authorization': `Bearer ${accessToken}` },
    });
    if (!response.ok) {
      console.error('Failed to list children:', await response.text());
      return all;
    }
    const data = await response.json();
    if (Array.isArray(data.value)) all.push(...data.value);
    url = data['@odata.nextLink'];
  }

  return all;
}

/**
 * Busca uma pasta pelo nome (busca exata) dentro de um drive/pasta pai.
 * Retorna o item encontrado ou null se não existir.
 */
export async function findFolderByName(
  accessToken: string,
  driveId: string,
  folderName: string,
  parentId?: string,
): Promise<any | null> {
  const items = await listChildren(accessToken, driveId, parentId);
  return items.find((item: any) => item.folder && item.name === folderName) || null;
}

/**
 * Busca uma pasta de CLIENTE com tolerância a variações de nome
 * (case-insensitive, sem acentos, espaços normalizados).
 */
export async function findClientFolder(
  accessToken: string,
  driveId: string,
  parentId: string,
  clientName: string,
): Promise<any | null> {
  const target = normalizeName(clientName);
  const items = await listChildren(accessToken, driveId, parentId);
  return items.find((item: any) => item.folder && normalizeName(item.name || '') === target) || null;
}

/**
 * Cria uma pasta dentro de um drive/pasta pai
 */
export async function createSharePointFolder(
  accessToken: string,
  driveId: string,
  folderName: string,
  parentId?: string,
): Promise<any> {
  const url = parentId
    ? `https://graph.microsoft.com/v1.0/drives/${driveId}/items/${parentId}/children`
    : `https://graph.microsoft.com/v1.0/drives/${driveId}/root/children`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: folderName,
      folder: {},
      '@microsoft.graph.conflictBehavior': 'rename',
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error('Failed to create SharePoint folder:', errorText);
    throw new Error(`Failed to create folder "${folderName}": ${response.status}`);
  }

  return await response.json();
}

/**
 * Upload de arquivo para o SharePoint
 */
export async function uploadFileToSharePoint(
  accessToken: string,
  driveId: string,
  fileName: string,
  content: Uint8Array,
  parentId: string,
): Promise<any> {
  const url = `https://graph.microsoft.com/v1.0/drives/${driveId}/items/${parentId}:/${encodeURIComponent(fileName)}:/content`;

  const response = await fetch(url, {
    method: 'PUT',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/octet-stream',
    },
    body: content,
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error('Failed to upload file to SharePoint:', errorText);
    throw new Error(`Failed to upload file "${fileName}": ${response.status}`);
  }

  return await response.json();
}

/**
 * Encontra ou cria uma pasta dentro de outra pasta (busca exata pelo nome sanitizado).
 */
async function ensureSubfolder(
  accessToken: string,
  driveId: string,
  folderName: string,
  parentId: string,
): Promise<string> {
  const safeName = sanitizeFolderName(folderName);
  let folder = await findFolderByName(accessToken, driveId, safeName, parentId);
  if (!folder) {
    console.log(`SharePoint: Creating subfolder "${safeName}"...`);
    folder = await createSharePointFolder(accessToken, driveId, safeName, parentId);
  }
  return folder.id;
}

/**
 * Encontra ou cria uma pasta raiz (top-level) com nome exato.
 */
async function ensureRootFolder(
  accessToken: string,
  driveId: string,
  folderName: string,
): Promise<string> {
  let folder = await findFolderByName(accessToken, driveId, folderName);
  if (!folder) {
    console.log(`SharePoint: Creating root folder "${folderName}"...`);
    folder = await createSharePointFolder(accessToken, driveId, folderName);
  }
  return folder.id;
}

export interface EnsureProjectFolderResult {
  driveId: string;
  /** ID da pasta raiz (20. Brain ou 03. Projects). */
  rootFolderId: string;
  /** Apenas legacy: ID de "20. Brain". Em v2 = rootFolderId. @deprecated use rootFolderId */
  brainFolderId: string;
  /** ID da pasta do cliente (apenas v2). null em legacy. */
  clientFolderId: string | null;
  /** ID da pasta do ano (apenas v2). null em legacy. */
  yearFolderId: string | null;
  /** ID da pasta do projeto. */
  projectFolderId: string;
  /** ID da subpasta "Documentos do Setup" dentro da pasta do projeto. */
  setupFolderId: string;
  /** Versão da estrutura usada. */
  structureVersion: 'legacy' | 'v2';
}

export interface EnsureProjectFolderOptions {
  /** Nome do projeto. */
  projectName: string;
  /** Nome do cliente (opcional). Em v2, vira "_Sem Cliente" se ausente. */
  clientName?: string | null;
  /** Versão da estrutura: 'legacy' (20. Brain) ou 'v2' (03. Projects). Default: 'v2'. */
  structureVersion?: 'legacy' | 'v2';
  /** Ano usado para a pasta de ano em v2. Default: ano corrente. */
  year?: number;
}

/**
 * Encontra ou cria a hierarquia de pastas do projeto no SharePoint.
 *
 * Aceita DUAS assinaturas (retrocompatível):
 *   1) ensureProjectFolder(projectName, clientName?)  → comportamento padrão (v2)
 *   2) ensureProjectFolder({ projectName, clientName, structureVersion, year })
 */
export async function ensureProjectFolder(
  optionsOrName: string | EnsureProjectFolderOptions,
  legacyClientName?: string,
): Promise<EnsureProjectFolderResult> {
  // Normaliza argumentos
  const opts: EnsureProjectFolderOptions = typeof optionsOrName === 'string'
    ? { projectName: optionsOrName, clientName: legacyClientName }
    : optionsOrName;

  const projectName = opts.projectName;
  const clientName = opts.clientName?.trim() || '';
  const structureVersion = opts.structureVersion ?? 'v2';
  const year = opts.year ?? new Date().getUTCFullYear();

  const accessToken = await getSharePointAccessToken();
  const siteId = await getSharePointSiteId(accessToken);
  const drives = await listSharePointDrives(accessToken, siteId);
  const drive = pickDrive(drives);
  const driveId = drive.id;

  if (structureVersion === 'legacy') {
    // ===== Estrutura LEGACY: 20. Brain / [Projeto - Cliente] / Documentos do Setup =====
    const rootFolderId = await ensureRootFolder(accessToken, driveId, ROOT_FOLDER_LEGACY);
    console.log(`SharePoint[legacy]: Root "${ROOT_FOLDER_LEGACY}" → ${rootFolderId}`);

    const projectFolderName = clientName
      ? sanitizeFolderName(`${projectName} - ${clientName}`)
      : sanitizeFolderName(projectName);

    const projectFolderId = await ensureSubfolder(accessToken, driveId, projectFolderName, rootFolderId);
    console.log(`SharePoint[legacy]: Project folder "${projectFolderName}" → ${projectFolderId}`);

    const setupFolderId = await ensureSubfolder(accessToken, driveId, 'Documentos do Setup', projectFolderId);
    console.log(`SharePoint[legacy]: Setup folder → ${setupFolderId}`);

    return {
      driveId,
      rootFolderId,
      brainFolderId: rootFolderId,
      clientFolderId: null,
      yearFolderId: null,
      projectFolderId,
      setupFolderId,
      structureVersion: 'legacy',
    };
  }

  // ===== Estrutura V2: 03. Projects / [Cliente] / [Ano] / [Projeto] / Documentos do Setup =====
  const rootFolderId = await ensureRootFolder(accessToken, driveId, ROOT_FOLDER_V2);
  console.log(`SharePoint[v2]: Root "${ROOT_FOLDER_V2}" → ${rootFolderId}`);

  // Cliente: busca tolerante; se ausente, usa "_Sem Cliente"
  const effectiveClientName = clientName || NO_CLIENT_FOLDER_NAME;
  let clientFolder = await findClientFolder(accessToken, driveId, rootFolderId, effectiveClientName);
  if (!clientFolder) {
    const safeClient = sanitizeFolderName(effectiveClientName);
    console.log(`SharePoint[v2]: Creating client folder "${safeClient}"...`);
    clientFolder = await createSharePointFolder(accessToken, driveId, safeClient, rootFolderId);
  }
  const clientFolderId = clientFolder.id;
  console.log(`SharePoint[v2]: Client folder → ${clientFolderId} (${clientFolder.name})`);

  // Ano
  const yearFolderId = await ensureSubfolder(accessToken, driveId, String(year), clientFolderId);
  console.log(`SharePoint[v2]: Year folder "${year}" → ${yearFolderId}`);

  // Projeto (sem o sufixo " - Cliente", pois cliente já é uma pasta)
  const projectFolderId = await ensureSubfolder(accessToken, driveId, sanitizeFolderName(projectName), yearFolderId);
  console.log(`SharePoint[v2]: Project folder "${projectName}" → ${projectFolderId}`);

  // Setup
  const setupFolderId = await ensureSubfolder(accessToken, driveId, 'Documentos do Setup', projectFolderId);
  console.log(`SharePoint[v2]: Setup folder → ${setupFolderId}`);

  return {
    driveId,
    rootFolderId,
    brainFolderId: rootFolderId, // alias para retrocompat
    clientFolderId,
    yearFolderId,
    projectFolderId,
    setupFolderId,
    structureVersion: 'v2',
  };
}

/**
 * Encontra ou cria a hierarquia de pastas para um deliverable e task dentro da pasta do projeto.
 * Estrutura: [Pasta do Projeto] / [Deliverable Name] / [Task Name]
 */
export async function ensureDeliverableTaskFolder(
  driveId: string,
  projectFolderId: string,
  deliverableName: string,
  taskName?: string,
): Promise<{
  deliverableFolderId: string;
  taskFolderId: string | null;
}> {
  const accessToken = await getSharePointAccessToken();

  const deliverableFolderId = await ensureSubfolder(
    accessToken,
    driveId,
    deliverableName,
    projectFolderId,
  );
  console.log(`SharePoint: Deliverable folder "${deliverableName}" → ${deliverableFolderId}`);

  let taskFolderId: string | null = null;
  if (taskName) {
    taskFolderId = await ensureSubfolder(accessToken, driveId, taskName, deliverableFolderId);
    console.log(`SharePoint: Task folder "${taskName}" → ${taskFolderId}`);
  }

  return { deliverableFolderId, taskFolderId };
}

/**
 * Deleta uma pasta do SharePoint pelo ID.
 */
export async function deleteSharePointFolder(
  driveId: string,
  folderId: string,
): Promise<void> {
  const accessToken = await getSharePointAccessToken();
  const url = `https://graph.microsoft.com/v1.0/drives/${driveId}/items/${folderId}`;

  const response = await fetch(url, {
    method: 'DELETE',
    headers: { 'Authorization': `Bearer ${accessToken}` },
  });

  if (!response.ok && response.status !== 404) {
    const errorText = await response.text();
    console.error('Failed to delete SharePoint folder:', errorText);
    throw new Error(`Failed to delete folder: ${response.status}`);
  }

  console.log(`SharePoint: Folder ${folderId} deleted successfully`);
}

/**
 * Gera o conteúdo da "Ficha do Projeto" como texto formatado.
 */
export function generateProjectSheetContent(project: {
  nome: string;
  cliente?: string | null;
  descricao?: string | null;
  status?: string;
  tipo_projeto?: string | null;
  deliverables?: Array<{
    name: string;
    tasks?: Array<{ name: string; status?: string }>;
  }>;
  team_members?: Array<{ nome?: string; email?: string; cargo?: string | null; papel?: string | null }>;
  objectives?: Array<{ objetivo: string }>;
  priorities?: Array<{ prioridade: string }>;
}): string {
  const lines: string[] = [];
  lines.push(`FICHA DO PROJETO`);
  lines.push(`================`);
  lines.push(``);
  lines.push(`Nome: ${project.nome}`);
  if (project.cliente) lines.push(`Cliente: ${project.cliente}`);
  if (project.tipo_projeto) lines.push(`Tipo: ${project.tipo_projeto}`);
  if (project.status) lines.push(`Status: ${project.status}`);
  lines.push(``);

  if (project.descricao) {
    lines.push(`Descrição:`);
    lines.push(project.descricao);
    lines.push(``);
  }

  if (project.objectives && project.objectives.length > 0) {
    lines.push(`Objetivos:`);
    project.objectives.forEach((o, i) => lines.push(`  ${i + 1}. ${o.objetivo}`));
    lines.push(``);
  }

  if (project.priorities && project.priorities.length > 0) {
    lines.push(`Prioridades:`);
    project.priorities.forEach((p, i) => lines.push(`  ${i + 1}. ${p.prioridade}`));
    lines.push(``);
  }

  if (project.team_members && project.team_members.length > 0) {
    lines.push(`Equipe:`);
    project.team_members.forEach(m => {
      const role = m.papel ? ` (${m.papel})` : '';
      const cargo = m.cargo ? ` - ${m.cargo}` : '';
      lines.push(`  • ${m.nome || m.email}${cargo}${role}`);
    });
    lines.push(``);
  }

  if (project.deliverables && project.deliverables.length > 0) {
    lines.push(`Estrutura (Deliverables & Tasks):`);
    project.deliverables.forEach((d, di) => {
      lines.push(`  ${di + 1}. ${d.name}`);
      if (d.tasks && d.tasks.length > 0) {
        d.tasks.forEach((t, ti) => {
          const status = t.status ? ` [${t.status}]` : '';
          lines.push(`     ${di + 1}.${ti + 1} ${t.name}${status}`);
        });
      }
    });
    lines.push(``);
  }

  lines.push(`Gerado em: ${new Date().toISOString()}`);
  return lines.join('\n');
}
