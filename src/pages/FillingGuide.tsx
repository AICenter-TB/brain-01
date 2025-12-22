import { Button } from "@/components/ui/button";
import { ArrowLeft, FileText, CheckCircle2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { PageBreadcrumb } from "@/components/PageBreadcrumb";

export default function FillingGuide() {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-4xl mx-auto p-8">
        <PageBreadcrumb items={[{ label: "Filling Guide" }]} />
        
        {/* Header */}
        <div className="flex items-center gap-4 mb-8">
          <FileText className="w-8 h-8 text-primary" />
          <div>
            <h1 className="text-3xl font-bold text-foreground">Filling Guide</h1>
            <p className="text-muted-foreground">Complete guide to filling out your project information</p>
          </div>
        </div>

        {/* Content */}
        <div className="space-y-8">
          {/* Introduction */}
          <div className="bg-card border rounded-lg p-6">
            <div className="flex items-start gap-4">
              <FileText className="w-8 h-8 text-primary flex-shrink-0" />
              <div>
                <h2 className="text-xl font-semibold mb-2">Introduction</h2>
                <p className="text-muted-foreground leading-relaxed">
                  This guide will help you properly fill out all the information needed to create your project.
                  Follow each step carefully to ensure our AI agents can provide the best recommendations and assistance.
                </p>
              </div>
            </div>
          </div>

          {/* Step 1: Basic Information */}
          <div className="bg-card border rounded-lg p-6">
            <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-primary" />
              Step 1: Basic Information
            </h3>
            <div className="space-y-4 ml-7">
              <div>
                <h4 className="font-medium mb-2">Project Name</h4>
                <p className="text-muted-foreground text-sm">
                  Choose a clear and descriptive name that identifies your project. Include the client name if applicable.
                  <br />
                  <span className="text-xs italic">Example: Digital Diagnosis Company ABC</span>
                </p>
              </div>
              <div>
                <h4 className="font-medium mb-2">Project Type</h4>
                <p className="text-muted-foreground text-sm">
                  Select the category that best describes your project. This helps assign the right AI agents.
                </p>
              </div>
              <div>
                <h4 className="font-medium mb-2">Client</h4>
                <p className="text-muted-foreground text-sm">
                  Select an existing client or create a new one. This helps organize projects by client.
                </p>
              </div>
              <div>
                <h4 className="font-medium mb-2">Sector/Industry</h4>
                <p className="text-muted-foreground text-sm">
                  Choose the industry sector of the client. This provides context for AI recommendations.
                </p>
              </div>
              <div>
                <h4 className="font-medium mb-2">Project Description</h4>
                <p className="text-muted-foreground text-sm">
                  Provide a detailed description including objectives, target audience, challenges, and expected outcomes.
                  The more detailed, the better the AI assistance.
                </p>
              </div>
            </div>
          </div>

          {/* Step 2: Scope & Objectives */}
          <div className="bg-card border rounded-lg p-6">
            <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-primary" />
              Step 2: Scope & Objectives
            </h3>
            <div className="space-y-4 ml-7">
              <div>
                <h4 className="font-medium mb-2">Focus Areas</h4>
                <p className="text-muted-foreground text-sm">
                  Select all relevant areas that will be covered in the project (e.g., Social Media, Content, SEO).
                </p>
              </div>
              <div>
                <h4 className="font-medium mb-2">Priorities</h4>
                <p className="text-muted-foreground text-sm">
                  Define what is most important for project success (e.g., ROI, Brand Awareness, Lead Generation).
                </p>
              </div>
              <div>
                <h4 className="font-medium mb-2">Specific Objectives</h4>
                <p className="text-muted-foreground text-sm">
                  List measurable objectives you want to achieve. Be specific and quantifiable when possible.
                </p>
              </div>
              <div>
                <h4 className="font-medium mb-2">Timeline</h4>
                <p className="text-muted-foreground text-sm">
                  Define the project start and expected completion dates. This helps in planning stages.
                </p>
              </div>
            </div>
          </div>

          {/* Step 3: Team */}
          <div className="bg-card border rounded-lg p-6">
            <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-primary" />
              Step 3: Team Configuration
            </h3>
            <div className="space-y-4 ml-7">
              <div>
                <h4 className="font-medium mb-2">Team Members</h4>
                <p className="text-muted-foreground text-sm">
                  Add all team members who will work on the project. At least one member must have the "Owner" role.
                </p>
              </div>
              <div>
                <h4 className="font-medium mb-2">Roles & Permissions</h4>
                <p className="text-muted-foreground text-sm">
                  Assign appropriate roles (Owner, Manager, Member, Viewer) and specific permissions for each team member.
                </p>
              </div>
            </div>
          </div>

          {/* Step 4: Schedule */}
          <div className="bg-card border rounded-lg p-6">
            <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-primary" />
              Step 4: Project Schedule
            </h3>
            <div className="space-y-4 ml-7">
              <div>
                <h4 className="font-medium mb-2">Project Stages</h4>
                <p className="text-muted-foreground text-sm">
                  Break down the project into stages. For each stage, define name, dates, responsible person, and AI agents.
                </p>
              </div>
              <div>
                <h4 className="font-medium mb-2">AI Agents Assignment</h4>
                <p className="text-muted-foreground text-sm">
                  Select which AI agents will assist in each stage based on the required activities.
                </p>
              </div>
            </div>
          </div>

          {/* Step 5: Preferences */}
          <div className="bg-card border rounded-lg p-6">
            <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-primary" />
              Step 5: Preferences & AI Configuration
            </h3>
            <div className="space-y-4 ml-7">
              <div>
                <h4 className="font-medium mb-2">Communication Style</h4>
                <p className="text-muted-foreground text-sm">
                  Define the tone and style of communication you prefer for AI-generated content and recommendations.
                </p>
              </div>
            </div>
          </div>

          {/* Tips */}
          <div className="bg-primary/5 border border-primary/20 rounded-lg p-6">
            <h3 className="text-lg font-semibold mb-4 text-primary">Helpful Tips</h3>
            <ul className="space-y-2 text-sm text-foreground">
              <li className="flex gap-2">
                <span>•</span>
                <span>Be as specific as possible in descriptions and objectives</span>
              </li>
              <li className="flex gap-2">
                <span>•</span>
                <span>Review all information before finalizing the project</span>
              </li>
              <li className="flex gap-2">
                <span>•</span>
                <span>You can edit project information at any time</span>
              </li>
              <li className="flex gap-2">
                <span>•</span>
                <span>The more detailed your input, the better the AI assistance</span>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
