/**
 * VECTORIZE-UPLOADED-DOCUMENT
 *
 * Robust extraction pipeline for uploaded documents:
 * 1. Plain text / JSON / MD: read directly.
 * 2. PDF / DOCX / PPTX / images: send the binary file to OpenAI Responses API
 *    with gpt-4o so it performs native text extraction + OCR on scanned pages.
 *    This avoids depending on Deno-incompatible PDF parsers.
 * 3. The full extracted text is saved on `project_uploaded_documents.content`
 *    AND split into ~1200-char chunks stored in `project_document_chunks`,
 *    each with its own 1536-dim embedding for accurate RAG retrieval.
 */

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-opaque-token, x-csrf-token',
};

// ---------- Helpers ----------

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(
      null,
      Array.from(bytes.subarray(i, i + chunk))
    );
  }
  return btoa(binary);
}

function chunkText(text: string, maxLen = 1200, overlap = 150): string[] {
  const clean = text.replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim();
  if (clean.length <= maxLen) return [clean];

  const chunks: string[] = [];
  // Split by paragraphs first to avoid breaking sentences mid-way.
  const paragraphs = clean.split(/\n\n+/);
  let current = '';
  for (const p of paragraphs) {
    if ((current + '\n\n' + p).length > maxLen) {
      if (current) chunks.push(current.trim());
      // If a single paragraph is too large, hard-split it.
      if (p.length > maxLen) {
        for (let i = 0; i < p.length; i += maxLen - overlap) {
          chunks.push(p.slice(i, i + maxLen).trim());
        }
        current = '';
      } else {
        current = p;
      }
    } else {
      current = current ? current + '\n\n' + p : p;
    }
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks.filter(c => c.length > 20);
}

async function extractTextWithOpenAI(
  fileBytes: Uint8Array,
  fileName: string,
  fileType: string,
  openaiKey: string
): Promise<string> {
  // Use OpenAI Files API + Responses API. gpt-4o handles PDFs (text + OCR),
  // images, and most office formats reliably.
  console.log(`Uploading file to OpenAI for extraction: ${fileName} (${fileType})`);

  const formData = new FormData();
  const blob = new Blob([fileBytes], { type: fileType || 'application/octet-stream' });
  formData.append('file', blob, fileName);
  formData.append('purpose', 'user_data');

  const uploadRes = await fetch('https://api.openai.com/v1/files', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${openaiKey}` },
    body: formData,
  });

  if (!uploadRes.ok) {
    const err = await uploadRes.text();
    throw new Error(`OpenAI file upload failed: ${uploadRes.status} ${err.slice(0, 200)}`);
  }

  const uploaded = await uploadRes.json();
  const fileId = uploaded.id as string;
  console.log(`File uploaded to OpenAI: ${fileId}`);

  try {
    // Ask the model to return ONLY the verbatim text content.
    const respRes = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${openaiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-4o',
        input: [
          {
            role: 'user',
            content: [
              {
                type: 'input_text',
                text:
                  'Extract the FULL textual content of the attached document, ' +
                  'verbatim and in reading order. Preserve headings, lists and ' +
                  'tables (as plain text or markdown tables). If the document ' +
                  'is scanned or image-based, perform OCR on every page. ' +
                  'Do NOT summarize, do NOT add commentary, do NOT add ' +
                  'introductions like "Here is the text". Return ONLY the ' +
                  'extracted content.',
              },
              { type: 'input_file', file_id: fileId },
            ],
          },
        ],
        max_output_tokens: 16000,
      }),
    });

    if (!respRes.ok) {
      const err = await respRes.text();
      throw new Error(`OpenAI extraction failed: ${respRes.status} ${err.slice(0, 200)}`);
    }

    const data = await respRes.json();
    // Responses API: prefer output_text shorthand; fall back to walking output
    let extracted: string = data.output_text || '';
    if (!extracted && Array.isArray(data.output)) {
      for (const item of data.output) {
        if (item.type === 'message' && Array.isArray(item.content)) {
          for (const c of item.content) {
            if (c.type === 'output_text' && c.text) extracted += c.text + '\n';
          }
        }
      }
    }
    extracted = (extracted || '').trim();
    console.log(`Extracted ${extracted.length} characters via OpenAI`);
    return extracted;
  } finally {
    // Best-effort cleanup of the uploaded file.
    fetch(`https://api.openai.com/v1/files/${fileId}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${openaiKey}` },
    }).catch(() => {});
  }
}

async function embed(text: string, openaiKey: string): Promise<number[]> {
  const res = await fetch('https://api.openai.com/v1/embeddings', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${openaiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'text-embedding-3-small',
      input: text.slice(0, 8000),
    }),
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Embedding failed: ${res.status} ${err.slice(0, 150)}`);
  }
  const data = await res.json();
  return data.data[0].embedding as number[];
}

// ---------- Main handler ----------

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const openaiKey = Deno.env.get('OPENAI_API_KEY')!;
  const supabase = createClient(supabaseUrl, supabaseKey);

  let documentId: string | null = null;

  try {
    const body = await req.json();
    documentId = body.document_id as string;
    if (!documentId) throw new Error('document_id is required');

    console.log('Vectorizing document:', documentId);

    const { data: doc, error: docError } = await supabase
      .from('project_uploaded_documents')
      .select('*')
      .eq('id', documentId)
      .single();

    if (docError || !doc) throw new Error('Document not found');

    await supabase
      .from('project_uploaded_documents')
      .update({ extraction_status: 'processing', extraction_error: null })
      .eq('id', documentId);

    // Download from storage
    const { data: fileData, error: dlError } = await supabase.storage
      .from('agent-documents')
      .download(doc.file_path);
    if (dlError || !fileData) throw new Error(`Storage download failed: ${dlError?.message}`);

    const arrayBuf = await fileData.arrayBuffer();
    const bytes = new Uint8Array(arrayBuf);
    const fileType = (doc.file_type || '').toLowerCase();
    const lowerName = (doc.title || '').toLowerCase();

    // Decide extraction strategy
    let extracted = '';
    const isPlainText =
      fileType.includes('text/') ||
      fileType.includes('json') ||
      lowerName.endsWith('.txt') ||
      lowerName.endsWith('.md') ||
      lowerName.endsWith('.json') ||
      lowerName.endsWith('.csv');

    if (isPlainText) {
      extracted = new TextDecoder().decode(bytes).trim();
      console.log(`Plain text extraction: ${extracted.length} chars`);
    }

    // If empty or binary doc, send to OpenAI for robust extraction (PDF/DOCX/PPTX/images, scanned PDFs included)
    if (!extracted || extracted.length < 50) {
      try {
        extracted = await extractTextWithOpenAI(bytes, doc.title || 'document', doc.file_type || 'application/octet-stream', openaiKey);
      } catch (err) {
        console.error('OpenAI extraction error:', (err as Error).message);
      }
    }

    if (!extracted || extracted.length < 20) {
      await supabase
        .from('project_uploaded_documents')
        .update({
          extraction_status: 'failed',
          extraction_error: 'Could not extract readable text from this document.',
        })
        .eq('id', documentId);
      return new Response(
        JSON.stringify({ success: false, error: 'No extractable text' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
      );
    }

    // Chunk + embed
    const chunks = chunkText(extracted, 1200, 150);
    console.log(`Generated ${chunks.length} chunks for document ${documentId}`);

    // Clear previous chunks for idempotency
    await supabase.from('project_document_chunks').delete().eq('document_id', documentId);

    // Whole-document embedding (for backwards compatibility)
    const wholeEmbedding = await embed(extracted.slice(0, 8000), openaiKey);

    // Insert chunks (sequentially to be gentle on rate limits)
    const chunkRows: any[] = [];
    for (let i = 0; i < chunks.length; i++) {
      const emb = await embed(chunks[i], openaiKey);
      chunkRows.push({
        document_id: documentId,
        project_id: doc.project_id,
        chunk_index: i,
        content: chunks[i],
        embedding: emb,
        token_count: Math.ceil(chunks[i].length / 4),
        metadata: { title: doc.title, file_type: doc.file_type },
      });
    }

    if (chunkRows.length > 0) {
      // Insert in batches of 20 to avoid payload limits
      for (let i = 0; i < chunkRows.length; i += 20) {
        const batch = chunkRows.slice(i, i + 20);
        const { error: insErr } = await supabase
          .from('project_document_chunks')
          .insert(batch);
        if (insErr) console.error('Chunk insert error:', insErr.message);
      }
    }

    await supabase
      .from('project_uploaded_documents')
      .update({
        content: extracted,
        embedding: wholeEmbedding,
        extraction_status: 'completed',
        extraction_error: null,
        updated_at: new Date().toISOString(),
        metadata: {
          ...(doc.metadata || {}),
          chunk_count: chunkRows.length,
          char_count: extracted.length,
          extracted_at: new Date().toISOString(),
        },
      })
      .eq('id', documentId);

    console.log(`Document ${documentId} vectorized: ${chunkRows.length} chunks, ${extracted.length} chars`);

    return new Response(
      JSON.stringify({
        success: true,
        document_id: documentId,
        chunks: chunkRows.length,
        characters: extracted.length,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
    );
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Unknown error';
    console.error('vectorize-uploaded-document error:', msg);
    if (documentId) {
      await supabase
        .from('project_uploaded_documents')
        .update({ extraction_status: 'failed', extraction_error: msg })
        .eq('id', documentId);
    }
    return new Response(
      JSON.stringify({ success: false, error: msg }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
    );
  }
});
