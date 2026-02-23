import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useNewProjectSetupStore } from "@/lib/stores/newProjectSetupStore";
import { Users, Calendar } from "lucide-react";
import ProjectPreviewSidebar from "./ProjectPreviewSidebar";

const Step2TeamSchedule = () => {
  const store = useNewProjectSetupStore();

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-6">
      {/* Left column */}
      <div className="space-y-6">
        {/* Team Configuration */}
        <Card>
          <CardHeader className="pb-4">
            <CardTitle className="text-lg flex items-center gap-2">
              <Users className="w-5 h-5 text-primary" />
              Team Configuration
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground italic">
              Team configuration will be implemented in the next iteration. For now, proceed to the final step.
            </p>
          </CardContent>
        </Card>

        {/* Schedule */}
        <Card>
          <CardHeader className="pb-4">
            <CardTitle className="text-lg flex items-center gap-2">
              <Calendar className="w-5 h-5 text-primary" />
              Schedule Deliverables & Tasks
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground italic">
              Schedule configuration will be implemented in the next iteration.
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Right column - Preview Sidebar */}
      <div className="hidden lg:block">
        <ProjectPreviewSidebar />
      </div>
    </div>
  );
};

export default Step2TeamSchedule;
