export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NEXT_PHASE !== "phase-production-build") {
    const { startInsightsWorker } = await import("./lib/insights");
    startInsightsWorker();
    const { startGoogleWorker } = await import("./lib/google-sync");
    startGoogleWorker();
  }
}
