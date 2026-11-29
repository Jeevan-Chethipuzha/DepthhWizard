import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";

const API = import.meta.env.VITE_API_URL || "https://depthhwizard.onrender.com";

export const Route = createFileRoute("/depth")({
  head: () => ({ meta: [{ title: "Depth Estimation — DepthWizard" }] }),
  component: DepthPage,
});

function DepthPage() {
  const [image, setImage] = useState<string | null>(null);
  const [resultId, setResultId] = useState<string | null>(null);
  const [depthUrl, setDepthUrl] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setImage(sessionStorage.getItem("depthwizard-image-preview"));
    setResultId(sessionStorage.getItem("depthwizard-result-id"));
  }, []);

  useEffect(() => {
    if (!resultId) return;
    const token = localStorage.getItem("depthwizard_token");
    if (!token) {
      setError("Please log in again to load the depth map.");
      return;
    }
    let objectUrl: string | null = null;
    fetch(`${API}/results/${resultId}/depth-map`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (r) => {
        if (!r.ok) throw new Error("The depth map is not available.");
        return r.blob();
      })
      .then((blob) => {
        objectUrl = URL.createObjectURL(blob);
        setDepthUrl(objectUrl);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load the depth map."));
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [resultId]);

  return (
    <AppShell title="Depth estimation" subtitle="Your image next to its AI-generated relative depth map.">
      {!resultId ? (
        <div className="mx-auto max-w-xl rounded-xl border border-border bg-card p-8 text-center">
          <p className="font-semibold">No analysis found</p>
          <p className="mt-2 text-sm text-muted-foreground">Upload an image first to generate its depth map.</p>
          <Button className="mt-4" asChild>
            <Link to="/upload">Upload image</Link>
          </Button>
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          <section className="rounded-xl border border-border bg-card p-4">
            <h3 className="mb-3 text-lg font-semibold">Original image</h3>
            {image && <img src={image} alt="Uploaded" className="max-h-96 w-full rounded-lg object-contain" />}
          </section>
          <section className="rounded-xl border border-border bg-card p-4">
            <h3 className="mb-3 text-lg font-semibold">Depth map</h3>
            {depthUrl ? (
              <>
                <img src={depthUrl} alt="Depth map" className="max-h-96 w-full rounded-lg bg-black object-contain" />
                <p className="mt-2 text-xs text-muted-foreground">White = closer, black = farther. Relative depth, not metres.</p>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">{error || "Loading depth map..."}</p>
            )}
          </section>
        </div>
      )}
    </AppShell>
  );
}
