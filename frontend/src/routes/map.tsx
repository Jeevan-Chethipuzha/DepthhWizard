import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { MapPin, Satellite } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { MapView } from "@/components/map-view";

type Location = { lat: number; lng: number };

export const Route = createFileRoute("/map")({
  head: () => ({
    meta: [{ title: "Map — DepthWizard" }],
  }),
  component: MapPage,
});

function MapPage() {
  const [imageData, setImageData] = useState<string | null>(null);
  const [location, setLocation] = useState<Location | null>(null);

  useEffect(() => {
    setImageData(sessionStorage.getItem("depthwizard-image-preview"));
    const saved = sessionStorage.getItem("depthwizard-location");
    if (saved) {
      try {
        setLocation(JSON.parse(saved));
      } catch {
        // Ignore invalid saved location.
      }
    }
  }, []);

  function updateLocation(next: Location) {
    setLocation(next);
    sessionStorage.setItem("depthwizard-location", JSON.stringify(next));
  }

  return (
    <AppShell
      title="Map"
      subtitle="Search a place or click the map to select a location."
    >
      <div className="mx-auto max-w-5xl space-y-4">
        <div className="flex items-center gap-2">
          <Satellite size={18} className="text-primary" />
          <h2 className="font-display text-base font-bold">Worldwide map explorer</h2>
        </div>

        <MapView imageData={imageData} onLocationChange={updateLocation} />

        <div className="border border-border bg-card p-4">
          <p className="flex items-center gap-1 text-xs font-semibold text-muted-foreground">
            <MapPin size={13} /> SELECTED LOCATION
          </p>
          {location ? (
            <p className="mt-2 font-mono text-sm">
              Latitude: {location.lat.toFixed(6)} · Longitude: {location.lng.toFixed(6)}
            </p>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">
              Search for a place or click on the map to select coordinates.
            </p>
          )}
        </div>
      </div>
    </AppShell>
  );
}