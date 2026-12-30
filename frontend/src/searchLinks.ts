import type { JobSearch } from "./api";
import { countryName } from "./countries";

// Countries with their own section on Bayt.
const BAYT: Record<string, string> = {
  AE: "uae", BH: "bahrain", DZ: "algeria", EG: "egypt", IQ: "iraq", JO: "jordan", KW: "kuwait",
  LB: "lebanon", LY: "libya", MA: "morocco", OM: "oman", QA: "qatar", SA: "saudi-arabia", TN: "tunisia",
};

/** Job sites without an open API. These links run the same search on the site itself. */
export function searchLinks({ q, country, internshipsOnly }: JobSearch) {
  const role =
    [q, internshipsOnly && !/\bintern/i.test(q) && "internship"].filter(Boolean).join(" ") || "jobs";
  const place = country && countryName(country);
  const slug = role.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
  // Akhtaboot needs every word to match, so leave out the common ones.
  const topic = q
    .replace(/\b(intern(ship)?s?|students?|engineer(ing)?|developer|for|in|a)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

  // Signed in, LinkedIn reads the country from the keywords; signed out, from location.
  const linkedin = new URLSearchParams(
    place ? { keywords: `${role} in ${place}`, location: place } : { keywords: role },
  );
  const akhtaboot = new URLSearchParams({ "search[query]": topic || role });
  const google = new URLSearchParams({ q: place ? `${role} ${place}` : role, udm: "8" });
  return [
    {
      name: place ? "LinkedIn" : "LinkedIn (near you)",
      url: `https://www.linkedin.com/jobs/search/?${linkedin}`,
    },
    {
      name: "Bayt",
      url: `https://www.bayt.com/en/${BAYT[country] ?? "international"}/jobs/${encodeURIComponent(slug)}-jobs/`,
    },
    { name: "Akhtaboot", url: `https://www.akhtaboot.com/en/the-middle-east/jobs?${akhtaboot}` },
    { name: "Google Jobs", url: `https://www.google.com/search?${google}` },
  ];
}
