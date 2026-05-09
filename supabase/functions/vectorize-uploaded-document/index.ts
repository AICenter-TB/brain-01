/**
 * VECTORIZE-UPLOADED-DOCUMENT
 *
 * Keyless document ingestion for RAG.
 * - Validates the opaque session through the shared entity handler.
 * - Supports both project_uploaded_documents and centralized project_files.
 * - Extracts native PDF text first, then falls back to OpenAI OCR/vision.
 * - Stores full text and chunk embeddings in project_document_chunks.
 * - Uses EdgeRuntime.waitUntil() for background embedding in batches
 *   to prevent timeouts on large documents (200+ pages).
 */

import { extractText } from "https://esm.sh/unpdf@0.12.1";
import {
  createEntityHandler,
  validateRequiredFields,
  isValidUUID,
  type RequestContext,
} from '../_shared/baseHandler.ts';
import {
  createErrorResponse,
  createSuccessResponse,
  secureLog,
} from '../_shared/security.ts';

const BUCKET_NAME = 'agent-documents';
const DUMMY_PROJECT_ID = '00000000-0000-0000-0000-000000000000';
const EMBEDDING_BATCH_SIZE = 40;
// PDFs larger than 2 MB skip native extraction (too CPU-heavy for Edge Runtime)
const NATIVE_PDF_MAX_BYTES = 2 * 1024 * 1024;

type UploadedDocument = {
  id: string;
  project_id: string;
  user_id?: string | null;
  title: string;
  file_path: string;
  file_type: string | null;
  file_size: number | null;
  content: string | null;
  metadata: Record<string, unknown> | null;
};

type ProjectFile = {
  id: string;
  project_id: string;
  file_name: string;
  file_path: string;
  file_type: string | null;
  file_size: number | null;
  description: string | null;
};

function isPlainText(fileType: string, fileName: string): boolean {
  const lowerName = fileName.toLowerCase();
  return (
    fileType.startsWith('text/') ||
    fileType.includes('json') ||
    fileType.includes('csv') ||
    lowerName.endsWith('.txt') ||
    lowerName.endsWith('.md') ||
    lowerName.endsWith('.json') ||
    lowerName.endsWith('.csv')
  );
}

function isPdf(fileType: string, fileName: string): boolean {
  return fileType.includes('pdf') || fileName.toLowerCase().endsWith('.pdf');
}

function normalizeExtractedText(text: unknown): string {
  const str = typeof text === 'string' ? text : (text ? String(text) : '');
  return str
    .replace(/\r/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{4,}/g, '\n\n\n')
    .trim();
}

function chunkText(text: string, maxLen = 1200, overlap = 150): string[] {
  const clean = normalizeExtractedText(text);
  if (!clean) return [];
  if (clean.length <= maxLen) return [clean];

  const chunks: string[] = [];
  const paragraphs = clean.split(/\n\n+/);
  let current = '';

  for (const paragraph of paragraphs) {
    const candidate = current ? `${current}\n\n${paragraph}` : paragraph;
    if (candidate.length <= maxLen) {
      current = candidate;
      continue;
    }

    if (current.trim()) chunks.push(current.trim());

    if (paragraph.length > maxLen) {
      const step = Math.max(1, maxLen - overlap);
      for (let i = 0; i < paragraph.length; i += step) {
        const part = paragraph.slice(i, i + maxLen).trim();
        if (part.length > 20) chunks.push(part);
      }
      current = '';
    } else {
      current = paragraph;
    }
  }

  if (current.trim()) chunks.push(current.trim());
  return chunks.filter((chunk) => chunk.length > 20);
}

async function extractPdfNatively(fileBytes: Uint8Array): Promise<{ text: string; pageCount: number | null }> {
  try {
    const result = await extractText(fileBytes, { mergePages: false } as any) as any;
    const pages = Array.isArray(result?.pages) ? result.pages : [];
    const pageTexts = pages
      .map((page: any) => {
        if (typeof page === 'string') return page;
        if (page?.text && typeof page.text === 'string') return page.text;
        // Some PDF libs return arrays of strings per page
        if (Array.isArray(page)) return page.filter((s: any) => typeof s === 'string').join(' ');
        return '';
      })
      .filter((t: string) => t.length > 0);

    let rawText: unknown = '';
    if (pageTexts.length > 0) {
      rawText = pageTexts.join('\n\n--- Page Break ---\n\n');
    } else if (result?.text != null) {
      // result.text could be string, array, or object — normalizeExtractedText handles it
      rawText = typeof result.text === 'string' ? result.text
        : Array.isArray(result.text) ? result.text.join('\n') : '';
    }

    return {
      text: normalizeExtractedText(rawText),
      pageCount: typeof result?.totalPages === 'number'
        ? result.totalPages
        : (pageTexts.length > 0 ? pageTexts.length : null),
    };
  } catch (error) {
    secureLog('vectorize-uploaded-document: native PDF extraction failed', { error: (error as Error).message });
    return { text: '', pageCount: null };
  }
}

async function extractTextWithOpenAI(
  fileBytes: Uint8Array,
  fileName: string,
  fileType: string,
  openaiKey: string,
): Promise<string> {
  secureLog('vectorize-uploaded-document: OpenAI extraction fallback', { fileName, fileType });

  const formData = new FormData();
  const blob = new Blob([fileBytes], { type: fileType || 'application/octet-stream' });
  formData.append('file', blob, fileName);
  formData.append('purpose', 'user_data');

  const uploadRes = await fetch('https://api.openai.com/v1/files', {
    method: 'POST',
    headers: { Authorization: `Bearer ${openaiKey}` },
    body: formData,
  });

  if (!uploadRes.ok) {
    const err = await uploadRes.text();
    throw new Error(`OpenAI file upload failed: ${uploadRes.status} ${err.slice(0, 200)}`);
  }

  const uploaded = await uploadRes.json();
  const fileId = uploaded.id as string;

  try {
    const respRes = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${openaiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-5.5',
        input: [
          {
            role: 'user',
            content: [
              {
                type: 'input_text',
                text:
                  'Extract the FULL textual content of the attached document in reading order. ' +
                  'Preserve headings, lists and tables as plain text or markdown tables. ' +
                  'Analyze ALL pages including scanned/image-based pages: perform OCR on every readable page. ' +
                  'For pages with charts, diagrams, graphs or images, describe their content in detail. ' +
                  'Do not summarize and do not add commentary. Return only extracted content.',
              },
              { type: 'input_file', file_id: fileId },
            ],
          },
        ],
        max_output_tokens: 32000,
      }),
    });

    if (!respRes.ok) {
      const err = await respRes.text();
      throw new Error(`OpenAI extraction failed: ${respRes.status} ${err.slice(0, 200)}`);
    }

    const data = await respRes.json();
    let extracted = data.output_text || '';
    if (!extracted && Array.isArray(data.output)) {
      for (const item of data.output) {
        if (item.type === 'message' && Array.isArray(item.content)) {
          for (const content of item.content) {
            if (content.type === 'output_text' && content.text) extracted += `${content.text}\n`;
          }
        }
      }
    }

    return normalizeExtractedText(extracted);
  } finally {
    fetch(`https://api.openai.com/v1/files/${fileId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${openaiKey}` },
    }).catch(() => undefined);
  }
}

// Vision-only pass for PDFs that already have native text extracted.
// Asks the model to describe ONLY visual content (charts, diagrams, screenshots,
// images, infographics) page by page, ignoring already-readable body text.
// Returns empty string on failure (best-effort augmentation).
const VISION_PDF_MAX_BYTES = 4 * 1024 * 1024; // skip vision pass for PDFs > 4MB
async function extractPdfImagesWithOpenAI(
  fileBytes: Uint8Array,
  fileName: string,
  openaiKey: string,
): Promise<string> {
  if (fileBytes.length > VISION_PDF_MAX_BYTES) {
    secureLog('vectorize-uploaded-document: skipping vision pass (pdf too large)', { size: fileBytes.length });
    return '';
  }

  try {
    const formData = new FormData();
    const blob = new Blob([fileBytes], { type: 'application/pdf' });
    formData.append('file', blob, fileName);
    formData.append('purpose', 'user_data');

    const uploadRes = await fetch('https://api.openai.com/v1/files', {
      method: 'POST',
      headers: { Authorization: `Bearer ${openaiKey}` },
      body: formData,
    });

    if (!uploadRes.ok) {
      secureLog('vectorize-uploaded-document: vision upload failed', { status: uploadRes.status });
      return '';
    }
    const uploaded = await uploadRes.json();
    const fileId = uploaded.id as string;

    try {
      const respRes = await fetch('https://api.openai.com/v1/responses', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${openaiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'gpt-5.5',
          input: [
            {
              role: 'user',
              content: [
                {
                  type: 'input_text',
                  text:
                    'This PDF already had its body text extracted. Now focus EXCLUSIVELY on the VISUAL content of every page: ' +
                    'images, screenshots, charts, graphs, diagrams, infographics, tables shown as images, and any text rendered as part of an image (perform OCR on it). ' +
                    'For each page that contains visuals, output:\n' +
                    'Page N — <type of visual>: <detailed description including all numbers, axes, legends, labels, captions, and any text visible in the image>.\n' +
                    'If a page has no meaningful visuals, skip it. Do NOT repeat the body text. Do NOT summarize. Return only the visual descriptions.',
                },
                { type: 'input_file', file_id: fileId },
              ],
            },
          ],
          max_output_tokens: 16000,
        }),
      });

      if (!respRes.ok) {
        secureLog('vectorize-uploaded-document: vision pass failed', { status: respRes.status });
        return '';
      }

      const data = await respRes.json();
      let extracted = data.output_text || '';
      if (!extracted && Array.isArray(data.output)) {
        for (const item of data.output) {
          if (item.type === 'message' && Array.isArray(item.content)) {
            for (const c of item.content) {
              if (c.type === 'output_text' && c.text) extracted += `${c.text}\n`;
            }
          }
        }
      }
      return normalizeExtractedText(extracted);
    } finally {
      fetch(`https://api.openai.com/v1/files/${fileId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${openaiKey}` },
      }).catch(() => undefined);
    }
  } catch (err) {
    secureLog('vectorize-uploaded-document: vision pass error', { error: (err as Error).message });
    return '';
  }
}

/**
 * Embed a batch of texts. Retries once on failure.
 */
async function embedBatchWithRetry(texts: string[], openaiKey: string): Promise<number[][]> {
  if (texts.length === 0) return [];

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch('https://api.openai.com/v1/embeddings', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${openaiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'text-embedding-3-small',
          input: texts.map((text) => text.slice(0, 8000)),
        }),
      });

      if (!res.ok) {
        const err = await res.text();
        throw new Error(`Embedding failed: ${res.status} ${err.slice(0, 150)}`);
      }

      const data = await res.json();
      return data.data.map((item: any) => item.embedding as number[]);
    } catch (err) {
      if (attempt === 0) {
        secureLog('vectorize-uploaded-document: embedding batch retry', { error: (err as Error).message });
        await new Promise(r => setTimeout(r, 2000));
      } else {
        throw err;
      }
    }
  }
  return []; // unreachable
}

async function embedMany(texts: string[], openaiKey: string): Promise<number[][]> {
  return embedBatchWithRetry(texts, openaiKey);
}

async function ensureUploadedDocumentForProjectFile(context: RequestContext, projectFileId: string): Promise<UploadedDocument | null> {
  const { supabaseUser, supabaseAdmin, userId } = context;

  const { data: file, error: fileError } = await supabaseUser
    .from('project_files')
    .select('id, project_id, file_name, file_path, file_type, file_size, description')
    .eq('id', projectFileId)
    .single();

  if (fileError || !file) return null;

  const typedFile = file as ProjectFile;

  const { data: existing } = await supabaseAdmin
    .from('project_uploaded_documents')
    .select('*')
    .eq('project_id', typedFile.project_id)
    .eq('metadata->>project_file_id', projectFileId)
    .maybeSingle();

  if (existing) return existing as UploadedDocument;

  const { data: created, error: insertError } = await supabaseAdmin
    .from('project_uploaded_documents')
    .insert({
      project_id: typedFile.project_id,
      user_id: userId,
      title: typedFile.file_name,
      file_path: typedFile.file_path,
      file_type: typedFile.file_type || 'application/octet-stream',
      file_size: typedFile.file_size || 0,
      content: typedFile.description || '',
      extraction_status: 'pending',
      metadata: {
        source: 'project_file',
        project_file_id: typedFile.id,
        original_name: typedFile.file_name,
      },
    })
    .select('*')
    .single();

  if (insertError || !created) {
    secureLog('vectorize-uploaded-document: failed to mirror project file', { error: insertError?.message });
    return null;
  }

  return created as UploadedDocument;
}

async function loadAccessibleUploadedDocument(context: RequestContext, documentId: string): Promise<UploadedDocument | null> {
  const { supabaseUser } = context;
  const { data, error } = await supabaseUser
    .from('project_uploaded_documents')
    .select('*')
    .eq('id', documentId)
    .single();

  if (error || !data) return null;
  return data as UploadedDocument;
}

/**
 * Background embedding processor for project documents.
 * Processes chunks in batches of EMBEDDING_BATCH_SIZE, updating progress after each batch.
 */
async function processProjectEmbeddingsInBackground(
  supabaseAdmin: any,
  docId: string,
  projectId: string,
  docTitle: string,
  docFileType: string | null,
  docMetadata: Record<string, unknown> | null,
  extracted: string,
  extractionMethod: string,
  pageCount: number | null,
  chunks: string[],
  openaiKey: string,
): Promise<void> {
  try {
    // Delete old chunks first
    await supabaseAdmin
      .from('project_document_chunks')
      .delete()
      .eq('document_id', docId);

    // Update total_chunks so frontend can show progress
    await supabaseAdmin
      .from('project_uploaded_documents')
      .update({ total_chunks: chunks.length, processed_chunks: 0 })
      .eq('id', docId);

    let processedCount = 0;

    // Process embedding batches
    for (let i = 0; i < chunks.length; i += EMBEDDING_BATCH_SIZE) {
      const batchChunks = chunks.slice(i, i + EMBEDDING_BATCH_SIZE);
      const batchEmbeddings = await embedBatchWithRetry(batchChunks, openaiKey);

      const chunkRows = batchChunks.map((chunk, idx) => ({
        document_id: docId,
        project_id: projectId,
        chunk_index: i + idx,
        content: chunk,
        embedding: batchEmbeddings[idx],
        token_count: Math.ceil(chunk.length / 4),
        metadata: {
          title: docTitle,
          file_type: docFileType,
          extraction_method: extractionMethod,
          source: docMetadata?.source || 'uploaded_document',
        },
      }));

      const { error: insertError } = await supabaseAdmin
        .from('project_document_chunks')
        .insert(chunkRows);

      if (insertError) throw new Error(`Chunk insert failed at batch ${i}: ${insertError.message}`);

      processedCount += batchChunks.length;

      // Update progress in DB
      await supabaseAdmin
        .from('project_uploaded_documents')
        .update({ processed_chunks: processedCount })
        .eq('id', docId);

      secureLog('vectorize-uploaded-document: project batch progress', {
        docId,
        processed: processedCount,
        total: chunks.length,
      });
    }

    // Create whole-document embedding for the document record
    const wholeEmbedding = (await embedBatchWithRetry([extracted.slice(0, 8000)], openaiKey))[0];

    // Mark completed
    await supabaseAdmin
      .from('project_uploaded_documents')
      .update({
        content: extracted,
        embedding: wholeEmbedding,
        extraction_status: 'completed',
        extraction_error: null,
        page_count: pageCount,
        processed_chunks: chunks.length,
        total_chunks: chunks.length,
        updated_at: new Date().toISOString(),
        metadata: {
          ...(docMetadata || {}),
          chunk_count: chunks.length,
          char_count: extracted.length,
          extraction_method: extractionMethod,
          extracted_at: new Date().toISOString(),
        },
      })
      .eq('id', docId);

    secureLog('vectorize-uploaded-document: project doc completed (background)', {
      docId,
      chunks: chunks.length,
      characters: extracted.length,
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Unknown background error';
    secureLog('vectorize-uploaded-document: background processing failed', { docId, error: msg });

    await supabaseAdmin
      .from('project_uploaded_documents')
      .update({
        extraction_status: 'failed',
        extraction_error: msg,
        updated_at: new Date().toISOString(),
      })
      .eq('id', docId);
  }
}

async function vectorizeDocument(context: RequestContext): Promise<Response> {
  const { supabaseAdmin, body } = context;
  const openaiKey = Deno.env.get('OPENAI_API_KEY');

  if (!openaiKey) return createErrorResponse('OPENAI_API_KEY não configurada', 500);

  const projectFileId = body.project_file_id as string | undefined;
  const documentId = body.document_id as string | undefined;

  if (!projectFileId && !documentId) {
    return createErrorResponse('document_id ou project_file_id é obrigatório', 400);
  }

  if (documentId && !isValidUUID(documentId)) return createErrorResponse('document_id inválido', 400);
  if (projectFileId && !isValidUUID(projectFileId)) return createErrorResponse('project_file_id inválido', 400);

  let doc: UploadedDocument | null = null;

  if (projectFileId) {
    doc = await ensureUploadedDocumentForProjectFile(context, projectFileId);
  } else if (documentId) {
    doc = await loadAccessibleUploadedDocument(context, documentId);
  }

  if (!doc) return createErrorResponse('Documento não encontrado ou sem permissão', 404);
  if (doc.project_id === DUMMY_PROJECT_ID) return createErrorResponse('Documento standalone não pode ser vetorizado', 400);

  secureLog('vectorize-uploaded-document: starting', {
    documentId: doc.id,
    projectId: doc.project_id,
    fileName: doc.title,
  });

  await supabaseAdmin
    .from('project_uploaded_documents')
    .update({ extraction_status: 'processing', extraction_error: null, processed_chunks: 0, total_chunks: 0 })
    .eq('id', doc.id);

  try {
    const { data: fileData, error: downloadError } = await supabaseAdmin.storage
      .from(BUCKET_NAME)
      .download(doc.file_path);

    if (downloadError || !fileData) {
      throw new Error(`Storage download failed: ${downloadError?.message || 'file not found'}`);
    }

    const bytes = new Uint8Array(await fileData.arrayBuffer());
    const fileType = (doc.file_type || 'application/octet-stream').toLowerCase();
    const fileName = doc.title || 'document';
    let extracted = '';
    let pageCount: number | null = null;
    let extractionMethod = 'unknown';

    if (isPlainText(fileType, fileName)) {
      extracted = normalizeExtractedText(new TextDecoder().decode(bytes));
      extractionMethod = 'plain_text';
    }

    if (!extracted && isPdf(fileType, fileName)) {
      // Skip CPU-heavy native extraction for large PDFs to avoid CPU Time exceeded
      if (bytes.length <= NATIVE_PDF_MAX_BYTES) {
        const nativeResult = await extractPdfNatively(bytes);
        extracted = nativeResult.text;
        pageCount = nativeResult.pageCount;
        extractionMethod = extracted.length >= 50 ? 'native_pdf' : 'native_pdf_empty';
      } else {
        secureLog('vectorize-uploaded-document: skipping native PDF (too large)', { size: bytes.length });
        extractionMethod = 'skipped_native_large';
      }
    }

    if (!extracted || extracted.length < 50) {
      extracted = await extractTextWithOpenAI(bytes, fileName, fileType, openaiKey);
      extractionMethod = 'openai_ocr';
    }

    if (!extracted || extracted.length < 20) {
      await supabaseAdmin
        .from('project_uploaded_documents')
        .update({
          extraction_status: 'failed',
          extraction_error: 'Could not extract readable text from this document.',
          page_count: pageCount,
          updated_at: new Date().toISOString(),
        })
        .eq('id', doc.id);

      return createSuccessResponse({
        document_id: doc.id,
        linked_document_id: doc.id,
        success: false,
        error: 'No extractable text',
      });
    }

    const chunks = chunkText(extracted, 1200, 150);

    // Update total_chunks immediately so frontend starts showing progress
    await supabaseAdmin
      .from('project_uploaded_documents')
      .update({ total_chunks: chunks.length, processed_chunks: 0 })
      .eq('id', doc.id);

    // Launch background processing via EdgeRuntime.waitUntil
    // deno-lint-ignore no-explicit-any
    const runtime = (globalThis as any).EdgeRuntime;
    if (runtime?.waitUntil) {
      runtime.waitUntil(
        processProjectEmbeddingsInBackground(
          supabaseAdmin, doc.id, doc.project_id, doc.title,
          doc.file_type, doc.metadata, extracted, extractionMethod,
          pageCount, chunks, openaiKey,
        )
      );
    } else {
      // Fallback: process synchronously if EdgeRuntime not available
      await processProjectEmbeddingsInBackground(
        supabaseAdmin, doc.id, doc.project_id, doc.title,
        doc.file_type, doc.metadata, extracted, extractionMethod,
        pageCount, chunks, openaiKey,
      );
    }

    // Return immediately with 202-like response
    return createSuccessResponse({
      document_id: doc.id,
      linked_document_id: doc.id,
      total_chunks: chunks.length,
      characters: extracted.length,
      extraction_status: 'processing',
      message: 'Extraction complete. Embedding in progress in the background.',
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Unknown error';
    secureLog('vectorize-uploaded-document: failed', { documentId: doc.id, error: msg });

    await supabaseAdmin
      .from('project_uploaded_documents')
      .update({
        extraction_status: 'failed',
        extraction_error: msg,
        updated_at: new Date().toISOString(),
      })
      .eq('id', doc.id);

    return createErrorResponse(msg, 500);
  }
}

/**
 * Standalone text extraction (no persistence).
 * Used by Chat Brain to ingest ad-hoc PDF/DOCX/text uploads so the model
 * receives the REAL document content instead of a base64 placeholder.
 *
 * Body:
 *   { file_name: string, file_type: string, file_base64: string, max_chars?: number }
 * Returns:
 *   { text: string, extraction_method: string, char_count: number, truncated: boolean }
 */
async function extractTextStandalone(context: RequestContext): Promise<Response> {
  const { body } = context;
  const openaiKey = Deno.env.get('OPENAI_API_KEY');
  if (!openaiKey) return createErrorResponse('OPENAI_API_KEY não configurada', 500);

  const fileName = (body.file_name as string) || 'document';
  const fileType = (body.file_type as string) || 'application/octet-stream';
  const fileBase64 = body.file_base64 as string | undefined;
  const maxChars = Math.min(Number(body.max_chars) || 80000, 200000);

  if (!fileBase64) return createErrorResponse('file_base64 é obrigatório', 400);

  // Decode base64 -> Uint8Array
  let fileBytes: Uint8Array;
  try {
    const clean = fileBase64.includes(',') ? fileBase64.split(',')[1] : fileBase64;
    const binary = atob(clean);
    fileBytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) fileBytes[i] = binary.charCodeAt(i);
  } catch (err) {
    return createErrorResponse('file_base64 inválido', 400);
  }

  let extractedText = '';
  let extractionMethod = 'unknown';

  try {
    if (isPlainText(fileType, fileName)) {
      extractedText = new TextDecoder().decode(fileBytes);
      extractionMethod = 'plain_text';
    } else if (isPdf(fileType, fileName)) {
      if (fileBytes.length <= NATIVE_PDF_MAX_BYTES) {
        const native = await extractPdfNatively(fileBytes);
        extractedText = native.text;
        extractionMethod = extractedText.length >= 50 ? 'native_pdf' : 'native_pdf_empty';
      } else {
        extractionMethod = 'skipped_native_large';
      }

      if (extractedText.length < 50) {
        extractedText = await extractTextWithOpenAI(fileBytes, fileName, 'application/pdf', openaiKey);
        extractionMethod = 'openai_ocr';
      } else {
        // Native text already captured. Augment with a vision pass to read
        // images, charts, diagrams and screenshots embedded in the PDF.
        const visualText = await extractPdfImagesWithOpenAI(fileBytes, fileName, openaiKey);
        if (visualText && visualText.length > 30) {
          extractedText = `${extractedText}\n\n## Conteúdo visual extraído (imagens, gráficos, diagramas)\n${visualText}`;
          extractionMethod = `${extractionMethod}+vision`;
        }
      }
    } else if (fileBytes) {
      extractedText = await extractTextWithOpenAI(fileBytes, fileName, fileType, openaiKey);
      extractionMethod = 'openai_ocr';
    } else {
      extractedText = '';
      extractionMethod = 'missing_input';
    }

    extractedText = normalizeExtractedText(extractedText);
    const truncated = extractedText.length > maxChars;
    if (truncated) extractedText = extractedText.slice(0, maxChars);

    secureLog('vectorize-uploaded-document: standalone extraction done', {
      fileName,
      method: extractionMethod,
      chars: extractedText.length,
    });

    return createSuccessResponse({
      text: extractedText,
      extraction_method: extractionMethod,
      char_count: extractedText.length,
      truncated,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'extraction_failed';
    secureLog('vectorize-uploaded-document: standalone extraction failed', { error: msg });
    return createErrorResponse(`Falha ao extrair conteúdo: ${msg}`, 500);
  }
}

/**
 * Background embedding processor for user-level documents.
 * Same batched approach as project documents.
 */
async function processUserEmbeddingsInBackground(
  supabaseAdmin: any,
  docId: string,
  userId: string,
  fileName: string,
  fileType: string,
  extractedText: string,
  extractionMethod: string,
  chunks: string[],
  openaiKey: string,
): Promise<void> {
  try {
    let processedCount = 0;

    for (let i = 0; i < chunks.length; i += EMBEDDING_BATCH_SIZE) {
      const batchChunks = chunks.slice(i, i + EMBEDDING_BATCH_SIZE);
      const batchEmbeddings = await embedBatchWithRetry(batchChunks, openaiKey);

      const chunkRows = batchChunks.map((chunk, idx) => ({
        document_id: docId,
        user_id: userId,
        chunk_index: i + idx,
        content: chunk,
        embedding: batchEmbeddings[idx],
        metadata: { title: fileName, file_type: fileType, extraction_method: extractionMethod },
      }));

      const { error: chunkErr } = await supabaseAdmin
        .from('user_document_chunks')
        .insert(chunkRows);

      if (chunkErr) throw new Error(`Chunk insert failed at batch ${i}: ${chunkErr.message}`);

      processedCount += batchChunks.length;

      // Update progress
      await supabaseAdmin
        .from('user_vectorized_documents')
        .update({ processed_chunks: processedCount })
        .eq('id', docId);

      secureLog('vectorize-uploaded-document: user batch progress', {
        docId,
        processed: processedCount,
        total: chunks.length,
      });
    }

    // Mark completed
    await supabaseAdmin
      .from('user_vectorized_documents')
      .update({
        extraction_status: 'completed',
        extraction_error: null,
        chunk_count: chunks.length,
        processed_chunks: chunks.length,
        total_chunks: chunks.length,
        metadata: {
          char_count: extractedText.length,
          extraction_method: extractionMethod,
          extracted_at: new Date().toISOString(),
        },
      })
      .eq('id', docId);

    secureLog('vectorize-uploaded-document: user doc completed (background)', {
      docId,
      chunks: chunks.length,
      chars: extractedText.length,
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Unknown background error';
    secureLog('vectorize-uploaded-document: user background processing failed', { docId, error: msg });

    await supabaseAdmin
      .from('user_vectorized_documents')
      .update({
        extraction_status: 'failed',
        extraction_error: msg,
      })
      .eq('id', docId);
  }
}

/**
 * User-level document vectorization for standalone chat.
 * Accepts base64 file, extracts text synchronously, then processes
 * embeddings in background batches via EdgeRuntime.waitUntil().
 */
async function vectorizeUserDocument(context: RequestContext): Promise<Response> {
  const { supabaseAdmin, body, userId } = context;
  const openaiKey = Deno.env.get('OPENAI_API_KEY');
  if (!openaiKey) return createErrorResponse('OPENAI_API_KEY não configurada', 500);
  if (!userId) return createErrorResponse('Usuário não autenticado', 401);

  const fileName = (body.file_name as string) || 'document';
  const fileType = (body.file_type as string) || 'application/octet-stream';
  const fileBase64 = body.file_base64 as string | undefined;
  const providedText = normalizeExtractedText(body.extracted_text);
  const fileSize = Number(body.file_size) || 0;

  if (!fileBase64 && !providedText) return createErrorResponse('file_base64 ou extracted_text é obrigatório', 400);

  // Decode base64
  let fileBytes: Uint8Array | null = null;
  if (fileBase64) {
    try {
      const clean = fileBase64.includes(',') ? fileBase64.split(',')[1] : fileBase64;
      const binary = atob(clean);
      fileBytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) fileBytes[i] = binary.charCodeAt(i);
    } catch {
      return createErrorResponse('file_base64 inválido', 400);
    }
  }

  // Create the user document record with 'processing' status
  const { data: userDoc, error: insertErr } = await supabaseAdmin
    .from('user_vectorized_documents')
    .insert({
      user_id: userId,
      file_name: fileName,
      file_type: fileType,
      file_size: fileSize,
      extraction_status: 'processing',
      total_chunks: 0,
      processed_chunks: 0,
    })
    .select('id')
    .single();

  if (insertErr || !userDoc) {
    return createErrorResponse(`Falha ao criar registro: ${insertErr?.message}`, 500);
  }

  const docId = userDoc.id;

  try {
    // Phase A: Extract text synchronously (this is fast)
    let extractedText = '';
    let extractionMethod = 'unknown';

    if (providedText) {
      extractedText = providedText;
      extractionMethod = 'client_pdf_text_layer';
    } else if (fileBytes && isPlainText(fileType, fileName)) {
      extractedText = new TextDecoder().decode(fileBytes);
      extractionMethod = 'plain_text';
    } else if (fileBytes && isPdf(fileType, fileName)) {
      if (fileBytes.length <= NATIVE_PDF_MAX_BYTES) {
        const native = await extractPdfNatively(fileBytes);
        extractedText = native.text;
        extractionMethod = extractedText.length >= 50 ? 'native_pdf' : 'native_pdf_empty';
      } else {
        secureLog('vectorize-uploaded-document: user doc skipping native PDF (too large)', { size: fileBytes.length });
        extractionMethod = 'skipped_native_large';
      }
      if (extractedText.length < 50) {
        extractedText = await extractTextWithOpenAI(fileBytes, fileName, 'application/pdf', openaiKey);
        extractionMethod = 'openai_ocr';
      }
    } else if (fileBytes) {
      extractedText = await extractTextWithOpenAI(fileBytes, fileName, fileType, openaiKey);
      extractionMethod = 'openai_ocr';
    } else {
      extractedText = '';
      extractionMethod = 'missing_input';
    }

    extractedText = normalizeExtractedText(extractedText);

    if (!extractedText || extractedText.length < 20) {
      await supabaseAdmin
        .from('user_vectorized_documents')
        .update({ extraction_status: 'failed', extraction_error: 'No extractable text' })
        .eq('id', docId);
      return createSuccessResponse({ document_id: docId, success: false, error: 'No extractable text' });
    }

    const chunks = chunkText(extractedText, 1200, 150);

    // Update total_chunks so frontend can track progress immediately
    await supabaseAdmin
      .from('user_vectorized_documents')
      .update({ total_chunks: chunks.length, processed_chunks: 0 })
      .eq('id', docId);

    // Phase B: Launch background embedding via EdgeRuntime.waitUntil
    // deno-lint-ignore no-explicit-any
    const runtime = (globalThis as any).EdgeRuntime;
    if (runtime?.waitUntil) {
      runtime.waitUntil(
        processUserEmbeddingsInBackground(
          supabaseAdmin, docId, userId, fileName, fileType,
          extractedText, extractionMethod, chunks, openaiKey,
        )
      );
    } else {
      // Fallback: synchronous processing
      await processUserEmbeddingsInBackground(
        supabaseAdmin, docId, userId, fileName, fileType,
        extractedText, extractionMethod, chunks, openaiKey,
      );
    }

    secureLog('vectorize-uploaded-document: user doc extraction done, embedding in background', {
      docId,
      totalChunks: chunks.length,
      chars: extractedText.length,
    });

    // Return immediately — frontend will poll progress
    return createSuccessResponse({
      document_id: docId,
      total_chunks: chunks.length,
      characters: extractedText.length,
      extraction_status: 'processing',
      message: 'Text extracted. Embedding chunks in background.',
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Unknown error';
    await supabaseAdmin
      .from('user_vectorized_documents')
      .update({ extraction_status: 'failed', extraction_error: msg })
      .eq('id', docId);
    return createErrorResponse(msg, 500);
  }
}

const handler = createEntityHandler({
  entityName: 'vectorize-uploaded-document',
  handlers: {
    vectorizar: vectorizeDocument,
    process: vectorizeDocument,
    extrair_texto: extractTextStandalone,
    extract_text: extractTextStandalone,
    vectorizar_usuario: vectorizeUserDocument,
  },
});

Deno.serve(handler);
