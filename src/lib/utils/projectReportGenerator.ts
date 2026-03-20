import jsPDF from 'jspdf';
import type { ProjectDetails, ProjectDeliverable, ProjectTask } from '@/hooks/useProjectDetails';

interface ReportMetrics {
  totalTasks: number;
  completedTasks: number;
  inProgressTasks: number;
  notStartedTasks: number;
  delayedTasks: number;
  blockedTasks: number;
  totalDeliverables: number;
  completedDeliverables: number;
  teamMembers: number;
  overallProgress: number;
  startDate: string | null;
  endDate: string | null;
  projectDurationDays: number | null;
}

function computeMetrics(project: ProjectDetails): ReportMetrics {
  const deliverables = project.deliverables || [];
  const freeTasks = project.freeTasks || [];
  const allTasks = [...deliverables.flatMap(d => d.project_tasks || []), ...freeTasks];

  const completedTasks = allTasks.filter(t => t.status === 'completed').length;
  const inProgressTasks = allTasks.filter(t => t.status === 'in_progress').length;
  const notStartedTasks = allTasks.filter(t => t.status === 'not_started').length;
  const delayedTasks = allTasks.filter(t => t.status === 'delayed').length;
  const blockedTasks = allTasks.filter(t => t.status === 'blocked').length;

  const completedDeliverables = deliverables.filter(d => d.status === 'completed').length;

  const allDates = [
    ...allTasks.map(t => t.start_date).filter(Boolean),
    ...allTasks.map(t => t.end_date).filter(Boolean),
    ...project.stages.map(s => s.inicio).filter(Boolean),
    ...project.stages.map(s => s.fim_previsto).filter(Boolean),
  ].map(d => new Date(d!));

  const startDate = allDates.length > 0 ? new Date(Math.min(...allDates.map(d => d.getTime()))) : null;
  const endDate = allDates.length > 0 ? new Date(Math.max(...allDates.map(d => d.getTime()))) : null;

  let projectDurationDays: number | null = null;
  if (startDate && endDate) {
    projectDurationDays = Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));
  }

  const overallProgress = allTasks.length > 0 ? Math.round((completedTasks / allTasks.length) * 100) : 0;

  return {
    totalTasks: allTasks.length,
    completedTasks,
    inProgressTasks,
    notStartedTasks,
    delayedTasks,
    blockedTasks,
    totalDeliverables: deliverables.length,
    completedDeliverables,
    teamMembers: project.team_members.length,
    overallProgress,
    startDate: startDate ? startDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : null,
    endDate: endDate ? endDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : null,
    projectDurationDays,
  };
}

function formatDate(d: Date) {
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function generateProjectReport(project: ProjectDetails) {
  const metrics = computeMetrics(project);
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const margin = 20;
  const contentWidth = pageWidth - margin * 2;
  let y = 20;

  // ─── Header ───
  pdf.setFillColor(99, 102, 241); // primary
  pdf.rect(0, 0, pageWidth, 40, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFontSize(20);
  pdf.setFont('helvetica', 'bold');
  pdf.text('Project Metrics Report', margin, 18);
  pdf.setFontSize(11);
  pdf.setFont('helvetica', 'normal');
  pdf.text(project.nome, margin, 27);
  pdf.setFontSize(9);
  pdf.text(`Generated on ${formatDate(new Date())}`, margin, 34);

  y = 50;

  // ─── Project Info ───
  pdf.setTextColor(60, 60, 60);
  pdf.setFontSize(14);
  pdf.setFont('helvetica', 'bold');
  pdf.text('Project Overview', margin, y);
  y += 8;

  pdf.setFontSize(10);
  pdf.setFont('helvetica', 'normal');
  const infoLines = [
    ['Project Name', project.nome],
    ['Client', project.cliente || 'Not defined'],
    ['Status', project.status.charAt(0).toUpperCase() + project.status.slice(1)],
    ['Type', project.tipo_projeto || 'Not defined'],
  ];
  for (const [label, value] of infoLines) {
    pdf.setFont('helvetica', 'bold');
    pdf.text(`${label}:`, margin, y);
    pdf.setFont('helvetica', 'normal');
    pdf.text(value, margin + 35, y);
    y += 6;
  }

  y += 6;

  // ─── Execution Period ───
  pdf.setFontSize(14);
  pdf.setFont('helvetica', 'bold');
  pdf.text('Execution Period', margin, y);
  y += 8;

  pdf.setFontSize(10);
  pdf.setFont('helvetica', 'normal');
  const periodLines = [
    ['Start Date', metrics.startDate || 'Not defined'],
    ['End Date', metrics.endDate || 'Not defined'],
    ['Duration', metrics.projectDurationDays ? `${metrics.projectDurationDays} days` : 'Not defined'],
    ['Overall Progress', `${metrics.overallProgress}%`],
  ];
  for (const [label, value] of periodLines) {
    pdf.setFont('helvetica', 'bold');
    pdf.text(`${label}:`, margin, y);
    pdf.setFont('helvetica', 'normal');
    pdf.text(value, margin + 35, y);
    y += 6;
  }

  // Progress bar
  y += 2;
  pdf.setDrawColor(220, 220, 220);
  pdf.setFillColor(220, 220, 220);
  pdf.roundedRect(margin, y, contentWidth, 4, 2, 2, 'F');
  if (metrics.overallProgress > 0) {
    pdf.setFillColor(99, 102, 241);
    pdf.roundedRect(margin, y, contentWidth * (metrics.overallProgress / 100), 4, 2, 2, 'F');
  }
  y += 12;

  // ─── Tasks Summary ───
  pdf.setFontSize(14);
  pdf.setFont('helvetica', 'bold');
  pdf.text('Tasks Summary', margin, y);
  y += 8;

  const taskData = [
    ['Total Tasks', String(metrics.totalTasks)],
    ['Completed', String(metrics.completedTasks)],
    ['In Progress', String(metrics.inProgressTasks)],
    ['Not Started', String(metrics.notStartedTasks)],
    ['Delayed', String(metrics.delayedTasks)],
    ['Blocked', String(metrics.blockedTasks)],
  ];

  // Simple table
  pdf.setFontSize(10);
  const colW = contentWidth / 2;
  for (const [label, value] of taskData) {
    pdf.setFillColor(248, 248, 252);
    pdf.rect(margin, y - 4, colW, 7, 'F');
    pdf.setFont('helvetica', 'normal');
    pdf.setTextColor(80, 80, 80);
    pdf.text(label, margin + 2, y);
    pdf.setFont('helvetica', 'bold');
    pdf.setTextColor(40, 40, 40);
    pdf.text(value, margin + colW + 2, y);
    y += 8;
  }

  y += 6;

  // ─── Deliverables ───
  pdf.setTextColor(60, 60, 60);
  pdf.setFontSize(14);
  pdf.setFont('helvetica', 'bold');
  pdf.text('Deliverables', margin, y);
  y += 8;

  pdf.setFontSize(10);
  pdf.setFont('helvetica', 'normal');
  pdf.text(`Total: ${metrics.totalDeliverables}  |  Completed: ${metrics.completedDeliverables}`, margin, y);
  y += 8;

  const deliverables = project.deliverables || [];
  for (const d of deliverables) {
    if (y > 260) {
      pdf.addPage();
      y = 20;
    }
    const taskCount = d.project_tasks?.length || 0;
    const completedCount = d.project_tasks?.filter(t => t.status === 'completed').length || 0;
    const pct = d.completion_percentage ?? (taskCount > 0 ? Math.round((completedCount / taskCount) * 100) : 0);
    
    pdf.setFillColor(245, 245, 250);
    pdf.rect(margin, y - 4, contentWidth, 7, 'F');
    pdf.setFont('helvetica', 'bold');
    pdf.setTextColor(40, 40, 40);
    pdf.text(d.name, margin + 2, y);
    pdf.setFont('helvetica', 'normal');
    pdf.setTextColor(100, 100, 100);
    pdf.text(`${taskCount} tasks  •  ${pct}%`, margin + contentWidth - 40, y);
    y += 8;
  }

  y += 6;

  // ─── Team Members ───
  if (y > 240) {
    pdf.addPage();
    y = 20;
  }
  pdf.setTextColor(60, 60, 60);
  pdf.setFontSize(14);
  pdf.setFont('helvetica', 'bold');
  pdf.text('Team Members', margin, y);
  y += 8;

  pdf.setFontSize(10);
  pdf.setFont('helvetica', 'normal');
  pdf.text(`Total: ${metrics.teamMembers} members`, margin, y);
  y += 8;

  for (const member of project.team_members) {
    if (y > 270) {
      pdf.addPage();
      y = 20;
    }
    pdf.setFont('helvetica', 'bold');
    pdf.text(member.nome, margin + 2, y);
    pdf.setFont('helvetica', 'normal');
    pdf.setTextColor(120, 120, 120);
    pdf.text(`${member.cargo || 'No role'}  •  ${member.papel || ''}`, margin + 50, y);
    pdf.setTextColor(60, 60, 60);
    y += 6;
  }

  // ─── Footer on last page ───
  const totalPages = pdf.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    pdf.setPage(i);
    pdf.setFontSize(8);
    pdf.setTextColor(180, 180, 180);
    pdf.text(`Page ${i} of ${totalPages}`, pageWidth - margin - 20, pdf.internal.pageSize.getHeight() - 10);
  }

  // Save
  const fileName = `${project.nome.replace(/[^a-zA-Z0-9]/g, '_')}_Report_${new Date().toISOString().slice(0, 10)}.pdf`;
  pdf.save(fileName);
}
