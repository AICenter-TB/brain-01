import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': 'https://brain.thebakery.com',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface TokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
}

async function getAccessToken(): Promise<string> {
  const tenantId = Deno.env.get('SHAREPOINT_TENANT_ID');
  const clientId = Deno.env.get('SHAREPOINT_CLIENT_ID');
  const clientSecret = Deno.env.get('SHAREPOINT_CLIENT_SECRET');

  if (!tenantId || !clientId || !clientSecret) {
    throw new Error('SharePoint credentials not configured');
  }

  const tokenUrl = `https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/token`;

  const params = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: clientId,
    client_secret: clientSecret,
    scope: 'https://graph.microsoft.com/.default',
  });

  console.log('Requesting OAuth token from Microsoft...');

  const response = await fetch(tokenUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: params.toString(),
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error('Token request failed:', errorText);
    throw new Error(`Failed to get access token: ${response.status} - ${errorText}`);
  }

  const data: TokenResponse = await response.json();
  console.log('Successfully obtained access token');
  return data.access_token;
}

function getSiteIdFromUrl(siteUrl: string): { hostname: string; sitePath: string } {
  const url = new URL(siteUrl);
  const hostname = url.hostname;
  const pathParts = url.pathname.split('/').filter(Boolean);
  
  // Handle different SharePoint URL formats
  // /sites/MySite or /teams/MyTeam - these are actual sites
  // /Shared Documents, /Documents, etc - these are document libraries in root site
  let sitePath = '';
  
  if (pathParts.length >= 2 && (pathParts[0] === 'sites' || pathParts[0] === 'teams')) {
    // This is a subsite like /sites/MySite or /teams/MyTeam
    sitePath = `/${pathParts[0]}/${pathParts[1]}`;
  }
  // Otherwise, use the root site (no sitePath needed)
  
  console.log(`Parsed URL - hostname: ${hostname}, sitePath: ${sitePath || '(root site)'}`);
  
  return { hostname, sitePath };
}

async function getSiteId(accessToken: string, siteUrl: string): Promise<string> {
  const { hostname, sitePath } = getSiteIdFromUrl(siteUrl);
  
  const graphUrl = sitePath 
    ? `https://graph.microsoft.com/v1.0/sites/${hostname}:${sitePath}`
    : `https://graph.microsoft.com/v1.0/sites/${hostname}`;

  console.log(`Fetching site ID from: ${graphUrl}`);

  const response = await fetch(graphUrl, {
    headers: {
      'Authorization': `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error('Failed to get site ID:', errorText);
    throw new Error(`Failed to get site: ${response.status}`);
  }

  const data = await response.json();
  console.log('Site ID obtained:', data.id);
  return data.id;
}

async function listDrives(accessToken: string, siteId: string) {
  const url = `https://graph.microsoft.com/v1.0/sites/${siteId}/drives`;
  
  console.log('Listing drives for site...');
  
  const response = await fetch(url, {
    headers: {
      'Authorization': `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error('Failed to list drives:', errorText);
    throw new Error(`Failed to list drives: ${response.status}`);
  }

  const data = await response.json();
  return data.value;
}

async function listItems(accessToken: string, driveId: string, folderId?: string) {
  const url = folderId
    ? `https://graph.microsoft.com/v1.0/drives/${driveId}/items/${folderId}/children`
    : `https://graph.microsoft.com/v1.0/drives/${driveId}/root/children`;

  console.log(`Listing items from: ${url}`);

  const response = await fetch(url, {
    headers: {
      'Authorization': `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error('Failed to list items:', errorText);
    throw new Error(`Failed to list items: ${response.status}`);
  }

  const data = await response.json();
  return data.value;
}

async function searchItems(accessToken: string, driveId: string, query: string) {
  const url = `https://graph.microsoft.com/v1.0/drives/${driveId}/root/search(q='${encodeURIComponent(query)}')`;

  console.log(`Searching items with query: ${query}`);

  const response = await fetch(url, {
    headers: {
      'Authorization': `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error('Failed to search items:', errorText);
    throw new Error(`Failed to search items: ${response.status}`);
  }

  const data = await response.json();
  return data.value;
}

async function getDownloadUrl(accessToken: string, driveId: string, itemId: string) {
  const url = `https://graph.microsoft.com/v1.0/drives/${driveId}/items/${itemId}`;

  console.log(`Getting download URL for item: ${itemId}`);

  const response = await fetch(url, {
    headers: {
      'Authorization': `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error('Failed to get item:', errorText);
    throw new Error(`Failed to get item: ${response.status}`);
  }

  const data = await response.json();
  return data['@microsoft.graph.downloadUrl'] || null;
}

async function createFolder(accessToken: string, driveId: string, folderName: string, parentId?: string) {
  const url = parentId
    ? `https://graph.microsoft.com/v1.0/drives/${driveId}/items/${parentId}/children`
    : `https://graph.microsoft.com/v1.0/drives/${driveId}/root/children`;

  console.log(`Creating folder: ${folderName}`);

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
    console.error('Failed to create folder:', errorText);
    throw new Error(`Failed to create folder: ${response.status}`);
  }

  const data = await response.json();
  return data;
}

async function uploadFile(
  accessToken: string, 
  driveId: string, 
  fileName: string, 
  content: Uint8Array, 
  parentId?: string
) {
  const url = parentId
    ? `https://graph.microsoft.com/v1.0/drives/${driveId}/items/${parentId}:/${encodeURIComponent(fileName)}:/content`
    : `https://graph.microsoft.com/v1.0/drives/${driveId}/root:/${encodeURIComponent(fileName)}:/content`;

  console.log(`Uploading file: ${fileName}`);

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
    console.error('Failed to upload file:', errorText);
    throw new Error(`Failed to upload file: ${response.status}`);
  }

  const data = await response.json();
  return data;
}

async function deleteItem(accessToken: string, driveId: string, itemId: string) {
  const url = `https://graph.microsoft.com/v1.0/drives/${driveId}/items/${itemId}`;

  console.log(`Deleting item: ${itemId}`);

  const response = await fetch(url, {
    method: 'DELETE',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
    },
  });

  if (!response.ok && response.status !== 204) {
    const errorText = await response.text();
    console.error('Failed to delete item:', errorText);
    throw new Error(`Failed to delete item: ${response.status}`);
  }

  return { success: true };
}

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const siteUrl = Deno.env.get('SHAREPOINT_SITE_URL');
    if (!siteUrl) {
      throw new Error('SharePoint site URL not configured');
    }

    const { action, driveId, folderId, itemId, query, folderName, fileName, fileContent, parentId } = await req.json();

    console.log(`Processing action: ${action}`);

    const accessToken = await getAccessToken();

    let result;

    switch (action) {
      case 'test-connection':
        const siteId = await getSiteId(accessToken, siteUrl);
        const drives = await listDrives(accessToken, siteId);
        result = { 
          success: true, 
          siteId, 
          drives,
          message: 'Connection successful' 
        };
        break;

      case 'list-drives':
        const siteIdForDrives = await getSiteId(accessToken, siteUrl);
        result = await listDrives(accessToken, siteIdForDrives);
        break;

      case 'list-items':
        if (!driveId) throw new Error('driveId is required');
        result = await listItems(accessToken, driveId, folderId);
        break;

      case 'search':
        if (!driveId || !query) throw new Error('driveId and query are required');
        result = await searchItems(accessToken, driveId, query);
        break;

      case 'get-download-url':
        if (!driveId || !itemId) throw new Error('driveId and itemId are required');
        const downloadUrl = await getDownloadUrl(accessToken, driveId, itemId);
        result = { downloadUrl };
        break;

      case 'create-folder':
        if (!driveId || !folderName) throw new Error('driveId and folderName are required');
        result = await createFolder(accessToken, driveId, folderName, parentId);
        break;

      case 'upload-file':
        if (!driveId || !fileName || !fileContent) {
          throw new Error('driveId, fileName, and fileContent are required');
        }
        // fileContent should be base64 encoded
        const content = Uint8Array.from(atob(fileContent), c => c.charCodeAt(0));
        result = await uploadFile(accessToken, driveId, fileName, content, parentId);
        break;

      case 'delete-item':
        if (!driveId || !itemId) throw new Error('driveId and itemId are required');
        result = await deleteItem(accessToken, driveId, itemId);
        break;

      default:
        throw new Error(`Unknown action: ${action}`);
    }

    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('SharePoint API error:', error);
    return new Response(
      JSON.stringify({ 
        error: (error as Error)?.message,
        details: String(error)
      }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
});
