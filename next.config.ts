import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactCompiler: true,
  // Stray lockfiles above this directory make Turbopack infer the wrong root,
  // which in turn breaks output file tracing for the data/ and prompts/ reads.
  turbopack: { root: import.meta.dirname },
  // Data and prompt files are read with `fs` at request time. Turbopack's output
  // tracing cannot infer these paths statically, so they are declared explicitly
  // or they would be missing from a deployed bundle.
  outputFileTracingIncludes: {
    "/api/**": ["./data/**/*.json", "./prompts/**/*.md"],
  },
};

export default nextConfig;
