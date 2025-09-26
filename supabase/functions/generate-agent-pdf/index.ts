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

    // Generate PDF using jsPDF
    const jsPDFModule = await import('https://esm.sh/jspdf@2.5.1');
    const jsPDF = jsPDFModule.jsPDF;
    
    // Create new PDF document
    const pdf = new jsPDF();
    
    // Set up the document
    pdf.setFontSize(20);
    pdf.text(`${agent_name} Analysis Report`, 20, 30);
    
    pdf.setFontSize(12);
    pdf.text(`Generated on: ${new Date().toLocaleDateString()}`, 20, 50);
    
    // Split content into lines that fit the page width
    const pageWidth = pdf.internal.pageSize.width;
    const marginLeft = 20;
    const marginRight = 20;
    const maxWidth = pageWidth - marginLeft - marginRight;
    
    const lines = pdf.splitTextToSize(content, maxWidth);
    
    let y = 70;
    const lineHeight = 7;
    const pageHeight = pdf.internal.pageSize.height;
    const marginBottom = 20;
    
    for (const line of lines) {
      if (y + lineHeight > pageHeight - marginBottom) {
        pdf.addPage();
        y = 30;
      }
      
      pdf.text(line, marginLeft, y);
      y += lineHeight;
    }
    
    // Generate PDF as base64
    const pdfData = pdf.output('arraybuffer');
    
    // Generate filename
    const timestamp = new Date().toISOString().split('T')[0];
    const filename = `${agent_name.toLowerCase().replace(/\s+/g, '-')}-analysis-${timestamp}.pdf`;
    
    // Upload to storage
    const { data: uploadData, error: uploadError } = await supabase.storage
      .from('agent-documents')
      .upload(filename, pdfData, {
        contentType: 'application/pdf',
        upsert: true
      });

    if (uploadError) {
      throw uploadError;
    }
    
    console.log('PDF uploaded successfully:', filename);
    
    // Get public URL
    const { data: { publicUrl } } = supabase.storage
      .from('agent-documents')
      .getPublicUrl(filename);
    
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