import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "HoldMySign",
    short_name: "HoldMySign",
    start_url: "/cartelero",
    display: "standalone",
    background_color: "#d9b48a",
    theme_color: "#d9b48a",
    icons: [{ src: "/favicon.ico", sizes: "any", type: "image/x-icon" }],
  };
}
