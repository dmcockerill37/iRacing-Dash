/**
 * Automatic iRacing login script.
 * Reads credentials from .env.local, logs in headlessly, saves the Bearer token.
 * Called automatically by the app when the token is missing or expired.
 * Can also be run manually: npm run login
 */

import { chromium } from "playwright";
import { writeFileSync, readFileSync, existsSync } from "fs";
import { join } from "path";

const ROOT = process.cwd();
const AUTH_STATE_PATH = join(ROOT, "auth-state.json");

// --- Load credentials from .env.local ---
function loadEnv() {
  const envPath = join(ROOT, ".env.local");
  if (!existsSync(envPath)) throw new Error(".env.local not found");
  const lines = readFileSync(envPath, "utf-8").split("\n");
  const env = {};
  for (const line of lines) {
    const m = line.match(/^([^=]+)=(.*)$/);
    if (m) env[m[1].trim()] = m[2].trim();
  }
  return env;
}

async function main() {
  const env = loadEnv();
  const email = env.IRACING_EMAIL;
  const password = env.IRACING_PASSWORD;
  if (!email || !password) throw new Error("IRACING_EMAIL and IRACING_PASSWORD must be set in .env.local");

  const headless = process.env.HEADLESS !== "false";
  console.log(`🔐 Logging into iRacing as ${email} (headless: ${headless})...`);

  const browser = await chromium.launch({ headless });
  const context = await browser.newContext({
    userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  });
  const page = await context.newPage();

  let capturedToken = null;
  let capturedExpiresIn = 600;

  // Capture Bearer tokens from outgoing API requests
  context.on("request", (req) => {
    const auth = req.headers()["authorization"];
    if (auth?.startsWith("Bearer ") && !capturedToken) {
      const token = auth.slice(7);
      if (token.length > 50) {
        capturedToken = token;
        console.log("🔑 Bearer token captured!");
      }
    }
  });

  // Also capture from OAuth token responses
  context.on("response", async (res) => {
    if (res.url().includes("token") && res.status() === 200) {
      try {
        const body = await res.json().catch(() => null);
        if (body?.access_token?.length > 50) {
          capturedToken = body.access_token;
          capturedExpiresIn = body.expires_in ?? 600;
          console.log("🔑 OAuth token captured from token endpoint!");
        }
      } catch { /* ignore */ }
    }
  });

  // Navigate to the new members site — JS will redirect to OAuth login
  await page.goto("https://members-ng.iracing.com/web/", {
    waitUntil: "domcontentloaded",
    timeout: 30000,
  });

  // Wait for redirect to oauth.iracing.com login form
  try {
    await page.waitForURL(/oauth\.iracing\.com/, { timeout: 15000 });
    console.log("📋 OAuth login form detected");
  } catch {
    console.log("⚠️  No OAuth redirect detected, current URL:", page.url());
    // May already be logged in or on a different page
  }

  // If we're on the OAuth login page, fill in credentials
  if (page.url().includes("oauth.iracing.com")) {
    try {
      await page.waitForSelector('input[name="username"], input[type="email"], #username', { timeout: 10000 });

      // Fill email
      const emailField = page.locator('input[name="username"], input[type="email"], #username').first();
      await emailField.fill(email);

      // Fill password (plain text — the page's JS will hash it before sending)
      const passwordField = page.locator('input[name="password"], input[type="password"], #password').first();
      await passwordField.fill(password);

      // Submit
      const submitBtn = page.locator('button[type="submit"], input[type="submit"], button:has-text("Log In"), button:has-text("Sign In")').first();
      await submitBtn.click();

      console.log("📤 Credentials submitted, waiting for login...");

      // Wait to be redirected back to members-ng
      await page.waitForURL(/members-ng\.iracing\.com|members\.iracing\.com/, {
        timeout: 20000,
      });
      console.log("✅ Login successful! Now at:", page.url());
    } catch (err) {
      console.error("❌ Failed to fill login form:", err.message);
      await browser.close();
      process.exit(1);
    }
  }

  // Now we're logged in — trigger data API requests to capture the Bearer token
  if (!capturedToken) {
    console.log("   Navigating to trigger data API requests...");

    // Navigate to pages that trigger API calls
    for (const path of ["/web/", "/driver-stats", "/stats"]) {
      await page.goto(`https://members-ng.iracing.com${path}`, {
        waitUntil: "networkidle",
        timeout: 15000,
      }).catch(() => {});
      await page.waitForTimeout(3000);
      if (capturedToken) break;
    }
  }

  // Last resort: check localStorage
  if (!capturedToken) {
    const storage = await page.evaluate(() => {
      const items = {};
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        const v = localStorage.getItem(k);
        if (v && v.length > 50) items[k] = v.substring(0, 400);
      }
      return items;
    }).catch(() => ({}));

    for (const [key, val] of Object.entries(storage)) {
      try {
        const parsed = JSON.parse(val);
        if (parsed?.access_token?.length > 50) {
          capturedToken = parsed.access_token;
          capturedExpiresIn = parsed.expires_in ?? 600;
          console.log(`🔑 Token found in localStorage[${key}]`);
          break;
        }
      } catch { /* not JSON */ }
      if (key.toLowerCase().includes("token") && typeof val === "string" && val.length > 50 && !val.includes(" ")) {
        capturedToken = val;
        console.log(`🔑 Token found in localStorage[${key}]`);
        break;
      }
    }
  }

  await browser.close();

  if (!capturedToken) {
    console.error("❌ Could not capture Bearer token after login.");
    console.error("   Try: HEADLESS=false npm run login  (to see what's happening in the browser)");
    process.exit(1);
  }

  const expiresAt = Date.now() + capturedExpiresIn * 1000;
  writeFileSync(AUTH_STATE_PATH, JSON.stringify({
    accessToken: capturedToken,
    expiresAt,
    savedAt: new Date().toISOString(),
  }, null, 2));

  console.log(`✅ Saved to auth-state.json (expires ${new Date(expiresAt).toLocaleTimeString()})`);
}

main().catch((err) => {
  console.error("Login error:", err.message);
  process.exit(1);
});
