/** Small typed wrapper around fetch for the Riposte API. */
export interface Source {
  name: string;
  url: string;
  license: string;
  license_url: string;
  attribution: string;
}

export async function getCredits(fetchImpl: typeof fetch = fetch): Promise<Source[]> {
  const res = await fetchImpl('/api/credits');
  if (!res.ok) throw new Error(`Credits request failed: ${res.status}`);
  const body = (await res.json()) as { sources: Source[] };
  return body.sources;
}
