/**
 * SHAREPOINT HELPER - Módulo compartilhado para operações no SharePoint
 * 
 * Utiliza OAuth 2.0 com Client Credentials para acessar a Microsoft Graph API.
 * Usado por: projects-api (criar pasta), stage-requests-api (upload de doc aprovado),
 *            generate-agent-pdf (upload de PDF gerado)
 * 
 * Estrutura de pastas:
 *   20. Brain/
 *     └── [Nome do Projeto - Cliente]/
 *           ├── Documentos do Setup/
 *           ├── Ficha do Projeto.pdf
 *           ├── [Deliverable 1]/
 *           │     ├── [Task 1]/
 *           │     └── [Task 2]/
 *           └── [Deliverable 2]/
 *                 └── [Task 1]/
 */

interface TokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
}

/**
 * Sanitiza um nome para uso como nome de pasta no SharePoint.
 * Remove caracteres inválidos e limita o tamanho.
 */
function sanitizeFolderName(name: string, maxLength = 200): string {
  return name
    .replace(/[<>:"/\\|?*]/g, '-')  // Remover caracteres inválidos
    .replace(/\s+/g, ' ')            // Normalizar espaços
    .trim()
    .substring(0, maxLength);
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
  if (!siteUrl) {
    throw new Error('SHAREPOINT_SITE_URL not configured');
  }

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

  if (!response.ok) {
    throw new Error(`Failed to list drives: ${response.status}`);
  }

  const data = await response.json();
  return data.value;
}

/**
 * Busca uma pasta pelo nome dentro de um drive/pasta pai
 * Retorna o item encontrado ou null se não existir
 */
export async function findFolderByName(
  accessToken: string,
  driveId: string,
  folderName: string,
  parentId?: string
): Promise<any | null> {
  const baseUrl = parentId
    ? `https://graph.microsoft.com/v1.0/drives/${driveId}/items/${parentId}/children`
    : `https://graph.microsoft.com/v1.0/drives/${driveId}/root/children`;

  // Filtrar por nome e tipo pasta
  const url = `${baseUrl}?$filter=name eq '${folderName.replace(/'/g, "''")}'`;

  const response = await fetch(url, {
    headers: { 'Authorization': `Bearer ${accessToken}` },
  });

  if (!response.ok) {
    // Se falhar com filtro, tentar listagem completa e filtrar manualmente
    const fallbackUrl = parentId
      ? `https://graph.microsoft.com/v1.0/drives/${driveId}/items/${parentId}/children`
      : `https://graph.microsoft.com/v1.0/drives/${driveId}/root/children`;

    const fallbackResponse = await fetch(fallbackUrl, {
      headers: { 'Authorization': `Bearer ${accessToken}` },
    });

    if (!fallbackResponse.ok) return null;

    const fallbackData = await fallbackResponse.json();
    const items = fallbackData.value || [];
    return items.find((item: any) => item.name === folderName && item.folder) || null;
  }

  const data = await response.json();
  const items = data.value || [];
  return items.find((item: any) => item.folder) || null;
}

/**
 * Cria uma pasta dentro de um drive/pasta pai
 * Retorna os dados da pasta criada
 */
export async function createSharePointFolder(
  accessToken: string,
  driveId: string,
  folderName: string,
  parentId?: string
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
  parentId: string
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
 * Encontra ou cria uma pasta dentro de outra pasta.
 * Retorna o ID da pasta encontrada/criada.
 */
async function ensureSubfolder(
  accessToken: string,
  driveId: string,
  folderName: string,
  parentId: string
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
 * Encontra ou cria a pasta "20. Brain" no primeiro drive do site,
 * e depois encontra ou cria uma subpasta com o nome do projeto (incluindo cliente).
 * Também cria a subpasta "Documentos do Setup" automaticamente.
 * 
 * Retorna { driveId, brainFolderId, projectFolderId, setupFolderId }
 */
export async function ensureProjectFolder(
  projectName: string,
  clientName?: string
): Promise<{
  driveId: string;
  brainFolderId: string;
  projectFolderId: string;
  setupFolderId: string;
}> {
  const accessToken = await getSharePointAccessToken();
  const siteId = await getSharePointSiteId(accessToken);
  const drives = await listSharePointDrives(accessToken, siteId);

  if (!drives || drives.length === 0) {
    throw new Error('No document libraries found on SharePoint site');
  }

  // Usar o primeiro drive (biblioteca de documentos principal)
  const driveId = drives[0].id;
  console.log(`SharePoint: Using drive "${drives[0].name}" (${driveId})`);

  // 1. Encontrar ou criar a pasta "20. Brain"
  let brainFolder = await findFolderByName(accessToken, driveId, '20. Brain');
  if (!brainFolder) {
    console.log('SharePoint: Creating "20. Brain" folder...');
    brainFolder = await createSharePointFolder(accessToken, driveId, '20. Brain');
  }
  console.log(`SharePoint: "20. Brain" folder ID: ${brainFolder.id}`);

  // 2. Encontrar ou criar a pasta do projeto dentro de "20. Brain"
  // Nome da pasta inclui o cliente se disponível: "Nome do Projeto - Cliente"
  const projectFolderName = clientName
    ? sanitizeFolderName(`${projectName} - ${clientName}`)
    : sanitizeFolderName(projectName);

  let projectFolder = await findFolderByName(accessToken, driveId, projectFolderName, brainFolder.id);
  if (!projectFolder) {
    console.log(`SharePoint: Creating project folder "${projectFolderName}"...`);
    projectFolder = await createSharePointFolder(accessToken, driveId, projectFolderName, brainFolder.id);
  }
  console.log(`SharePoint: Project folder ID: ${projectFolder.id}`);

  // 3. Criar a subpasta "Documentos do Setup" automaticamente
  const setupFolderId = await ensureSubfolder(accessToken, driveId, 'Documentos do Setup', projectFolder.id);
  console.log(`SharePoint: Setup folder ID: ${setupFolderId}`);

  return {
    driveId,
    brainFolderId: brainFolder.id,
    projectFolderId: projectFolder.id,
    setupFolderId,
  };
}

/**
 * Encontra ou cria a hierarquia de pastas para um deliverable e task dentro da pasta do projeto.
 * 
 * Estrutura: [Pasta do Projeto] / [Deliverable Name] / [Task Name]
 * 
 * Retorna { deliverableFolderId, taskFolderId }
 */
export async function ensureDeliverableTaskFolder(
  driveId: string,
  projectFolderId: string,
  deliverableName: string,
  taskName?: string
): Promise<{
  deliverableFolderId: string;
  taskFolderId: string | null;
}> {
  const accessToken = await getSharePointAccessToken();

  // 1. Encontrar ou criar a pasta do deliverable
  const deliverableFolderId = await ensureSubfolder(
    accessToken,
    driveId,
    deliverableName,
    projectFolderId
  );
  console.log(`SharePoint: Deliverable folder "${deliverableName}" ID: ${deliverableFolderId}`);

  // 2. Se taskName fornecido, encontrar ou criar a pasta da task
  let taskFolderId: string | null = null;
  if (taskName) {
    taskFolderId = await ensureSubfolder(
      accessToken,
      driveId,
      taskName,
      deliverableFolderId
    );
    console.log(`SharePoint: Task folder "${taskName}" ID: ${taskFolderId}`);
  }

  return {
    deliverableFolderId,
    taskFolderId,
  };
}
