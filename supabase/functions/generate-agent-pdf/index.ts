import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    console.log('Generate agent PDF function called');
    
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    const { response_id, content, agent_name, project_id } = await req.json();
    
    console.log('Processing PDF generation for response:', response_id);

    // Generate PDF using PDFKit compatible with Deno
    const PDFDocument = (await import('https://esm.sh/pdfkit@0.13.0')).default;
    
    // Create new PDF document
    const doc = new PDFDocument();
    
    // Buffer to collect PDF data
    const chunks: Uint8Array[] = [];
    
    // Collect data
    doc.on('data', (chunk: Uint8Array) => {
      chunks.push(chunk);
    });
    
    // Wait for PDF generation to complete
    const pdfPromise = new Promise<Uint8Array>((resolve) => {
      doc.on('end', () => {
        const buffer = new Uint8Array(chunks.reduce((acc, chunk) => acc + chunk.length, 0));
        let offset = 0;
        for (const chunk of chunks) {
          buffer.set(chunk, offset);
          offset += chunk.length;
        }
        resolve(buffer);
      });
    });

    // Add content to PDF
    doc.fontSize(20).text(`${agent_name} Analysis Report`, { align: 'center' });
    doc.moveDown();
    doc.fontSize(12).text(`Generated on: ${new Date().toLocaleDateString()}`);
    doc.moveDown(2);
    doc.fontSize(11).text(content, { align: 'left' });
    
    // Finalize the PDF
    doc.end();
    
    // Wait for PDF to be generated
    const pdfBuffer = await pdfPromise;
    
    // Generate filename
    const timestamp = new Date().toISOString().split('T')[0];
    const filename = `${agent_name.toLowerCase().replace(/\s+/g, '-')}-analysis-${timestamp}.pdf`;
    
    console.log('PDF generated, uploading to storage:', filename);
    
    // Upload to storage
    const { data: uploadData, error: uploadError } = await supabase.storage
      .from('agent-documents')
      .upload(filename, pdfBuffer, {
        contentType: 'application/pdf',
        upsert: true
      });

    if (uploadError) {
      console.error('Upload error:', uploadError);
      throw uploadError;
    }
    
    console.log('PDF uploaded successfully:', filename);
    
    // Get public URL
    const { data: { publicUrl } } = supabase.storage
      .from('agent-documents')
      .getPublicUrl(filename);
    
    console.log('Public URL generated:', publicUrl);
    
    // Save document record
    const { data: docData, error: docError } = await supabase
      .from('agent_documents')
      .insert({
        project_id,
        agent_response_id: response_id,
        document_type: 'pdf',
        document_name: filename,
        file_path: filename,
        file_url: publicUrl,
        metadata: {
          agent_name,
          generated_at: new Date().toISOString(),
          content_preview: content.substring(0, 500)
        }
      })
      .select()
      .single();
      
    if (docError) {
      console.error('Database error:', docError);
      throw docError;
    }
    
    console.log('Document record saved:', docData.id);

    return new Response(
      JSON.stringify({ 
        success: true, 
        document_id: docData.id,
        file_url: publicUrl,
        filename 
      }),
      { 
        headers: { 
          ...corsHeaders, 
          'Content-Type': 'application/json' 
        } 
      }
    );

  } catch (error: any) {
    console.error('Error generating PDF:', error);
    return new Response(
      JSON.stringify({ 
        success: false, 
        error: error.message 
      }),
      { 
        status: 500,
        headers: { 
          ...corsHeaders, 
          'Content-Type': 'application/json' 
        } 
      }
    );
  }
});