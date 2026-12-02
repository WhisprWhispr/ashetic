// Verifikasi Firebase Auth ID Token menggunakan Google Identity Toolkit REST API
const DEFAULT_FIREBASE_WEB_API_KEY = "AIzaSyC01LisaEqLel1EN1Z39ECTvayuDUObO70";
const tokenCache = new Map();

export async function verifyFirebaseIdToken(idToken, apiKey = process.env.FIREBASE_WEB_API_KEY || DEFAULT_FIREBASE_WEB_API_KEY) {
  const token = String(idToken || "").trim();
  if (!token || token.length < 40) return null;

  const cached = tokenCache.get(token);
  if (cached && cached.expiresAt > Date.now()) {
    return cached;
  }

  try {
    const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${apiKey}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken: token })
    });
    if (!res.ok) return null;
    const data = await res.json();
    const user = Array.isArray(data?.users) ? data.users[0] : null;
    if (!user || !user.localId) return null;

    const entry = {
      uid: user.localId,
      email: user.email || "",
      expiresAt: Date.now() + 60 * 1000
    };
    tokenCache.set(token, entry);
    return entry;
  } catch {
    return null;
  }
}
