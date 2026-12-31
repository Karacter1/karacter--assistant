export type KaracterSource = {
  title: string;
  url: string;
  domain: string;
};

export type KaracterSearchMetadata = {
  searchUsed: boolean;
  queries: string[];
  sources: KaracterSource[];
};

export type KaracterReply = KaracterSearchMetadata & {
  answer: string;
  error: string | null;
};

export function isSafeWebUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      (url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password
    );
  } catch {
    return false;
  }
}
