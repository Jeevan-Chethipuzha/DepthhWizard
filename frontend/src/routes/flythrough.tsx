import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Box, Mountain, Play } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { TerrainViewer } from "@/components/terrain-viewer";

const API = import.meta.env.VITE_API_URL || "https://depthhwizard.onrender.com";

export const Route = createFileRoute("/flythrough")({
  head: () => ({ meta: [{ title: "3D Flythrough — DepthWizard" }] }),
  component: FlythroughPage,
});

function FlythroughPage() {
  const [wireframe, setWireframe] = useState(false);
  const [rotate, setRotate] = useState(false);
  const [heights, setHeights] = useState<number[][]>([]);
  const [imageData, setImageData] = useState<string | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);

  useEffect(() => {
    setImageData(sessionStorage.getItem("depthwizard-image-preview"));
    const imageId = Number(sessionStorage.getItem("depthwizard-image-id") || "1");
    const resultId = Number(sessionStorage.getItem("depthwizard-result-id") || "1");
    fetch(`${API}/terrain/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image_id: imageId, result_id: resultId }),
    })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data) => setHeights(data.heights || []))
      .catch(() => setHeights([]));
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
                exaggeration={1.5}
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
          <div className="flex flex-wrap gap-2">
            <Button variant={!wireframe ? "default" : "outline"} size="sm" onClick={() => setWireframe(false)}>Surface</Button>
            <Button variant={wireframe ? "default" : "outline"} size="sm" onClick={() => setWireframe(true)}>Wireframe</Button>
            <Button variant={rotate ? "default" : "outline"} size="sm" onClick={() => setRotate(!rotate)}>
              <Play size={15} /> {rotate ? "Pause rotation" : "Auto rotate"}
            </Button>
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
