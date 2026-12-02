import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { useStore } from "@/lib/store";
import { getBackendHealth } from "@/lib/api";

export const Route = createFileRoute("/settings")({
  head: () => ({
    meta: [
      { title: "Settings · Book Warm" },
      { name: "description", content: "Book Warm settings." },
      { property: "og:title", content: "Settings · Book Warm" },
      { property: "og:description", content: "Book Warm settings." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SettingsPage,
});

function SettingsPage() {
  const { theme, setTheme, resetDemo, clearLibrary } = useStore();
  const [health, setHealth] = useState<{ status: string; database_configured: boolean } | null>(
    null,
  );
  const [checkingHealth, setCheckingHealth] = useState(false);
  const [healthError, setHealthError] = useState("");
  const checkHealth = useCallback(async () => {
    setCheckingHealth(true);
    setHealthError("");
    try {
      setHealth(await getBackendHealth());
    } catch (error) {
      setHealth(null);
      setHealthError(error instanceof Error ? error.message : "Could not reach the backend.");
    } finally {
      setCheckingHealth(false);
    }
  }, []);
  useEffect(() => {
    void checkHealth();
  }, [checkHealth]);

  return (
    <div className="mx-auto max-w-2xl px-8 py-12">
      <h1 className="text-3xl">Settings</h1>
      <div className="mt-8 flex items-center justify-between gap-4 border-y border-border py-5">
        <div>
          <p className="font-medium">Dark theme</p>
          <p className="text-sm text-muted-foreground">Soft charcoal for evening reading.</p>
        </div>
        <Switch
          aria-label="Dark theme"
          checked={theme === "dark"}
          onCheckedChange={(v) => setTheme(v ? "dark" : "light")}
        />
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-lg bg-card p-5">
        <div>
          <p className="font-medium">Backend status</p>
          {checkingHealth ? (
            <p role="status" className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Checking connection…
            </p>
          ) : health ? (
            <p className="mt-1 text-sm text-muted-foreground">
              API connected · Database{" "}
              {health.database_configured ? "configured" : "not configured"}
            </p>
          ) : (
            <p role="status" className="mt-1 text-sm text-destructive">
              {healthError || "Backend unavailable"}
            </p>
          )}
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void checkHealth()}
          disabled={checkingHealth}
        >
          <RefreshCw className="mr-2 h-4 w-4" />
          Refresh status
        </Button>
      </div>
      <div className="mt-4 flex items-center justify-between gap-4 rounded-lg bg-card p-5">
        <div>
          <p className="font-medium">Local data</p>
          <p className="text-sm text-muted-foreground">
            Restore the sample books or empty the shelf.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={clearLibrary}>
            Empty library
          </Button>
          <Button variant="outline" onClick={resetDemo}>
            Restore samples
          </Button>
        </div>
      </div>
    </div>
  );
}
