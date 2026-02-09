import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Bot } from "lucide-react";

const COPILOT_WEBCHAT_URL =
  "https://copilotstudio.microsoft.com/environments/Default-30b58c23-bd3c-497f-a30d-936294222a50/bots/copilots_header_159e6/webchat?__version__=2";

export default function CopilotTest() {
  return (
    <div className="p-6 space-y-4 h-[calc(100vh-3.5rem)]">
      <div>
        <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
          <Bot className="w-6 h-6" />
          Copilot Studio – Test
        </h1>
        <p className="text-sm text-muted-foreground">
          Connected to the Copilot Studio agent for testing purposes.
        </p>
      </div>

      <Card className="flex-1 h-[calc(100%-5rem)]">
        <CardContent className="p-0 h-full">
          <iframe
            src={COPILOT_WEBCHAT_URL}
            title="Copilot Studio Webchat"
            className="w-full h-full rounded-lg border-0"
            allow="microphone"
          />
        </CardContent>
      </Card>
    </div>
  );
}
