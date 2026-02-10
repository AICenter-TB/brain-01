import { Brain } from "lucide-react";
import { MethodologiesView } from "@/components/ai-center/MethodologiesView";
import AdminLayout from "@/components/admin/AdminLayout";

export default function AdminAICenter() {
  return (
    <AdminLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-foreground mb-2 flex items-center gap-3">
            <Brain className="w-8 h-8" />
            AI Center
          </h1>
          <p className="text-muted-foreground">
            Manage methodologies, stages and AI agents in a unified hierarchy
          </p>
        </div>

        <MethodologiesView />
      </div>
    </AdminLayout>
  );
}
