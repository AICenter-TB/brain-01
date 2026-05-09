import { Brain, Layers, Bot, Palette } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BlocksManagement } from "@/components/ai-center/BlocksManagement";
import { AgentsManagement } from "@/components/ai-center/AgentsManagement";
import { BrandKitsManagement } from "@/components/ai-center/BrandKitsManagement";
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
            Manage execution blocks and AI tasks (agents). By default you only see admin templates — use the filters to inspect items created inside projects.
          </p>
        </div>

        <Tabs defaultValue="tasks" className="w-full">
          <TabsList className="grid w-full max-w-xl grid-cols-3">
            <TabsTrigger value="tasks" className="flex items-center gap-2">
              <Bot className="w-4 h-4" /> Tasks
            </TabsTrigger>
            <TabsTrigger value="blocks" className="flex items-center gap-2">
              <Layers className="w-4 h-4" /> Blocks
            </TabsTrigger>
            <TabsTrigger value="brand-kits" className="flex items-center gap-2">
              <Palette className="w-4 h-4" /> Brand Kits
            </TabsTrigger>
          </TabsList>

          <TabsContent value="tasks" className="mt-6"><AgentsManagement /></TabsContent>
          <TabsContent value="blocks" className="mt-6"><BlocksManagement /></TabsContent>
          <TabsContent value="brand-kits" className="mt-6"><BrandKitsManagement /></TabsContent>
        </Tabs>
      </div>
    </AdminLayout>
  );
}
