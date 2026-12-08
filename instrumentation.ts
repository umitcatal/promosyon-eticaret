export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const { validateSiteConfiguration } = await import("./lib/sites");
  const problems = validateSiteConfiguration();
  if (problems.length > 0) {
    console.error(
      `[site-config] Eksik yapılandırma:\n- ${problems.join("\n- ")}`
    );
  }
}
