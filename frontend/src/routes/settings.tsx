import { createFileRoute } from "@tanstack/react-router";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { useStore } from "@/lib/store";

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
  return (
    <div className="mx-auto max-w-2xl px-8 py-12">
      <h1 className="text-3xl">Settings</h1>
      <div className="mt-8 flex items-center justify-between rounded-lg bg-card p-5">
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
      <div className="mt-4 flex items-center justify-between gap-4 rounded-lg bg-card p-5">
        <div>
          <p className="font-medium">Demo data</p>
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
