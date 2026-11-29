import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Box, Mountain, Play } from "lucide-react";
import { AppShell, StatLabel } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { TerrainViewer } from "@/components/terrain-viewer";

const API = import.meta.env.VITE_API_URL || "https://depthhwizard.onrender.com";

export const Route = createFileRoute("/flythrough")({
  head: () => ({ meta: [{ title: "3D Flythrough — DepthWizard" }] }),
  component: FlythroughPage,
});

async function depthToHeights(blob: Blob, width = 128): Promise<number[][]> {
  const bitmap = await createImageBitmap(blob);
  const height = Math.max(2, Math.round((width * bitmap.height) / bitmap.width));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return [];
  ctx.drawImage(bitmap, 0, 0, width, height);
  const { data } = ctx.getImageData(0, 0, width, height);
  const rows: number[][] = [];
  for (let y = 0; y < height; y++) {
    const row: number[] = [];
    for (let x = 0; x < width; x++) row.push(data[(y * width + x) * 4] / 255);
    rows.push(row);
  }
  return rows;
}

function FlythroughPage() {
  const [exaggeration, setExaggeration] = useState(1.5);
  const [wireframe, setWireframe] = useState(false);
  const [rotate, setRotate] = useState(false);
  const [heights, setHeights] = useState<number[][]>([]);
  const [imageData, setImageData] = useState<string | null>(null);
  const [status, setStatus] = useState("Loading depth map...");
  const [videoUrl, setVideoUrl] = useState<string | null>(null);

  useEffect(() => {
    setImageData(sessionStorage.getItem("depthwizard-image-preview"));
    const resultId = sessionStorage.getItem("depthwizard-result-id");
    const token = localStorage.getItem("depthwizard_token");
    if (!resultId || !token) {
      setStatus("No analysis found. Upload an image first.");
      return;
    }
    fetch(`${API}/results/${resultId}/depth-map`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
      .then((blob) => depthToHeights(blob))
      .then((h) => {
        setHeights(h);
        setStatus("Using the AI depth map (relative depth, not metres).");
      })
      .catch((e) =>
        setStatus(
          `Depth map not available (error ${e instanceof Error ? e.message : "unknown"}). Showing brightness fallback.`
        )
      );
  }, []);

  useEffect(() => {
    const resultId = sessionStorage.getItem("depthwizard-result-id");
    const token = localStorage.getItem("depthwizard_token");
    if (!resultId || !token) return;
    let objectUrl: string | null = null;
    fetch(`${API}/results/${resultId}/flythrough`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => (r.ok ? r.blob() : Promise.reject()))
      .then((blob) => {
        objectUrl = URL.createObjectURL(blob);
        setVideoUrl(objectUrl);
      })
      .catch(() => setVideoUrl(null));
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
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
            {imageData ? (
              <TerrainViewer
                exaggeration={exaggeration}
                wireframe={wireframe}
                autoRotate={rotate}
                heights={heights}
                imageData={imageData}
              />
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-white">
                <Mountain size={42} />
                <p className="font-semibold">No uploaded image found</p>
                <Button asChild>
                  <Link to="/upload">Upload image</Link>
                </Button>
              </div>
            )}
          </div>

          <div className="space-y-4 border border-border bg-card p-4">
            <div>
              <div className="flex items-center justify-between">
                <StatLabel>Vertical exaggeration</StatLabel>
                <span className="font-display text-sm font-bold text-primary">{exaggeration.toFixed(1)}×</span>
              </div>
              <input
                type="range"
                min="0.2"
                max="6"
                step="0.1"
                value={exaggeration}
                onChange={(e) => setExaggeration(Number(e.target.value))}
                className="mt-2 w-full accent-primary"
                aria-label="Vertical exaggeration"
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
              <p className="text-sm text-muted-foreground">Flythrough video is not available yet. Upload and process an image first.</p>
            )}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
