import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Ad Engine",
    short_name: "Ad Engine",
    description:
      "Describe your business and get a grounded draft campaign: ranked publishers, persona-tuned ad copy, and a fully explained campaign configuration.",
    start_url: "/",
    display: "standalone",
    background_color: "#08090b",
    theme_color: "#08090b",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
