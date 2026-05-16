/**
 * Discovery script: logs into iRacing and captures what auth mechanism is used
 * for data API calls. Run with: node scripts/discover-auth.mjs
 */
import { chromium } from "playwright";
import { createHash } from "crypto";

const EMAIL = process.env.IRACING_EMAIL ?? "ravensfanvb@gmail.com";
const PASSWORD = process.env.IRACING_PASSWORD ?? "Dmc6208359!";

function hashPassword(plaintext, email) {
  const md5 = createHash("md5").update(plaintext).digest("hex");
  return Buffer.from(md5 + email.toLowerCase()).toString("base64");
}

async function main() {
  console.log("Launching browser...");
  const browser = await chromium.launch({ headless: false, slowMo: 500 });
  const context = await browser.newContext();
  const page = await context.newPage();

  // Capture all requests to see auth headers
  const authHeaders = [];
  const dataRequests = [];

  page.on("request", (req) => {
    const url = req.url();
    const headers = req.headers();
    if (url.includes("members-ng.iracing.com") || url.includes("iracing.com/data")) {
      if (headers["authorization"]) {
        authHeaders.push({ url, auth: headers["authorization"] });
        console.log("🔑 Auth header found:", url, headers["authorization"].substring(0, 50) + "...");
      }
      if (url.includes("/data/")) {
        dataRequests.push({ url, headers: Object.keys(headers) });
        console.log("📡 Data request:", url);
      }
    }
  });

  // Try to log in using the password hash method (old API still tried via the SPA)
  console.log("Navigating to iRacing members site...");
  await page.goto("https://members-ng.iracing.com", { waitUntil: "networkidle", timeout: 30000 });

  // Wait a bit to capture the page state
  await page.waitForTimeout(3000);

  const currentUrl = page.url();
  console.log("Current URL:", currentUrl);

  // Check cookies
  const cookies = await context.cookies();
  console.log("\n--- Cookies ---");
  for (const cookie of cookies) {
    console.log(`${cookie.name} (${cookie.domain}): ${cookie.value.substring(0, 50)}...`);
  }

  // Check localStorage
  const localStorageItems = await page.evaluate(() => {
    const items = {};
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      items[key] = localStorage.getItem(key);
    }
    return items;
  });
  console.log("\n--- LocalStorage ---");
  for (const [key, value] of Object.entries(localStorageItems)) {
    console.log(`${key}: ${String(value).substring(0, 80)}`);
  }

  // Look for auth token in the page
  const authToken = await page.evaluate(() => {
    // Look for common auth storage patterns
    return {
      localStorage_authtoken: localStorage.getItem("authtoken_members_ng"),
      localStorage_token: localStorage.getItem("token"),
      localStorage_access: localStorage.getItem("access_token"),
    };
  });
  console.log("\n--- Auth Token Search ---", authToken);

  console.log("\n--- Requests with Auth ---");
  console.log(JSON.stringify(authHeaders, null, 2));

  console.log("\n--- Data Requests ---");
  console.log(JSON.stringify(dataRequests, null, 2));

  // Keep browser open for 30s for manual inspection
  console.log("\nBrowser staying open for 30 seconds for manual inspection...");
  await page.waitForTimeout(30000);

  await browser.close();
}

main().catch(console.error);
