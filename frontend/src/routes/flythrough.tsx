import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Box, Mountain, Play } from "lucide-react";
import { AppShell, StatLabel } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { DepthTerrain } from "@/components/depth-terrain";

const API = import.meta.env.VITE_API_URL || "https://depthhwizard.onrender.com";

export const Route = createFileRoute("/flythrough")({
  head: () => ({ meta: [{ title: "3D Flythrough — DepthWizard" }] }),
  component: FlythroughPage,
});

function FlythroughPage() {
  const [exaggeration, setExaggeration] = useState(1.0);
  const [wireframe, setWireframe] = useState(false);
  const [rotate, setRotate] = useState(false);
  const [imageData, setImageData] = useState<string | null>(null);
  const [depthUrl, setDepthUrl] = useState<string | null>(null);
  const [status, setStatus] = useState("Loading depth map...");
  const [videoUrl, setVideoUrl] = useState<string | null>(null);

  useEffect(() => {
    setImageData(sessionStorage.getItem("depthwizard-image-preview"));
    const resultId = sessionStorage.getItem("depthwizard-result-id");
    const token = localStorage.getItem("depthwizard_token");
    if (!resultId) {
      setStatus("No analysis found. Upload an image first.");
      return;
    }
    if (!token) {
      setStatus("Your session expired. Log in again, then upload your image again.");
      return;
    }

    const headers = { Authorization: `Bearer ${token}` };
    const urls: string[] = [];

    fetch(`${API}/results/${resultId}/depth-map`, { headers })
      .then((r) => {
        if (r.status === 401) throw new Error("Your session expired. Log in again, then upload your image again.");
        if (!r.ok) throw new Error(`The depth map is not available (error ${r.status}). Upload a fresh image.`);
        return r.blob();
      })
      .then((blob) => {
        const url = URL.createObjectURL(blob);
        urls.push(url);
        setDepthUrl(url);
        setStatus("Built from the AI depth map. Drag to rotate, scroll to zoom. Relative depth, not metres.");
      })
      .catch((e) => setStatus(e instanceof Error ? e.message : "Could not load the depth map."));

    fetch(`${API}/results/${resultId}/flythrough`, { headers })
      .then((r) => (r.ok ? r.blob() : Promise.reject()))
      .then((blob) => {
        const url = URL.createObjectURL(blob);
        urls.push(url);
        setVideoUrl(url);
      })
      .catch(() => setVideoUrl(null));

    return () => {
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  return (
    <AppShell title="3D flythrough" subtitle="Explore the 3D surface and watch the generated flythrough video.">
      <div className="grid gap-5 xl:grid-cols-2">
        <section className="min-w-0 space-y-3">
          <h2 className="flex items-center gap-2 font-display text-base font-bold">
            <Box size={18} className="text-primary" /> 3D model
          </h2>

          <div className="relative h-[520px] overflow-hidden rounded-lg border border-border bg-ink">
            {imageData && depthUrl ? (
              <DepthTerrain
                depthUrl={depthUrl}
                imageData={imageData}
                exaggeration={exaggeration}
                wireframe={wireframe}
                autoRotate={rotate}
              />
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-white">
                <Mountain size={42} />
                <p className="max-w-sm text-sm">{status}</p>
                <div className="flex gap-2">
                  <Button asChild size="sm">
                    <Link to="/login">Log in</Link>
                  </Button>
                  <Button asChild size="sm" variant="outline">
                    <Link to="/upload">Upload image</Link>
                  </Button>
                </div>
              </div>
            )}
          </div>

          <div className="space-y-4 border border-border bg-card p-4">
            <div>
              <div className="flex items-center justify-between">
                <StatLabel>Height scale</StatLabel>
                <span className="font-display text-sm font-bold text-primary">{exaggeration.toFixed(1)}×</span>
              </div>
              <input
                type="range"
                min="0.2"
                max="3"
                step="0.1"
                value={exaggeration}
                onChange={(e) => setExaggeration(Number(e.target.value))}
                className="mt-2 w-full accent-primary"
                aria-label="Height scale"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant={!wireframe ? "default" : "outline"} size="sm" onClick={() => setWireframe(false)}>Surface</Button>
              <Button variant={wireframe ? "default" : "outline"} size="sm" onClick={() => setWireframe(true)}>Wireframe</Button>
              <Button variant={rotate ? "default" : "outline"} size="sm" onClick={() => setRotate(!rotate)}>
                <Play size={15} /> {rotate ? "Pause rotation" : "Auto rotate"}
              </Button>
            </div>
            <p className="text-sm text-muted-foreground">{status}</p>
          </div>
        </section>

        <section className="min-w-0 space-y-3">
          <h2 className="flex items-center gap-2 font-display text-base font-bold">
            <Play size={18} className="text-primary" /> Flythrough video
          </h2>
          <div className="rounded-xl border border-border bg-card p-4">
            {videoUrl ? (
              <video src={videoUrl} controls playsInline className="w-full rounded-lg bg-black" />
            ) : (
              <p className="text-sm text-muted-foreground">
                Flythrough video is not available yet. Upload and process an image first.
              </p>
            )}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
