import { FEATURED_CREATORS } from "@/data/creators";
import { ServerTtlCache } from "@/lib/serverTtlCache";
import { parseTimeInputToSeconds } from "@/lib/youtubeLongSplitter";
import { YOUTUBE_ID_REGEX } from "@/lib/courseDedupe";

export interface ExtractedPlaylistEntry {
  videoId: string;
  title: string;
  authorName: string;
  authorUrl: string;
  thumbnailUrl: string;
  durationSeconds: number;
  durationMinutes: number;
  audioLanguageCode?: string;
  description?: string;
  tags?: string[];
  youtubeCategoryId?: string;
  topicCategories?: string[];
}

export interface ExtractedPlaylist {
  listId: string;
  playlistTitle: string;
  channelName?: string;
  channelUrl?: string;
  entries: ExtractedPlaylistEntry[];
  durationSource: "youtube-api" | "playlist-json" | "player-json" | "estimated";
  totalDurationSeconds: number;
  totalMinutes: number;
  isTruncated?: boolean;
}

export interface VideoDetailsMultiTier {
  lengthSeconds: number;
  title?: string;
  authorName?: string;
  authorUrl?: string;
  description: string;
  watchHtml: string;
  tags?: string[];
  youtubeCategoryId?: string;
  youtubeCategoryLabel?: string;
  topicCategories?: string[];
  audioLanguageCode?: string;
  captionLanguageCode?: string;
  isLiveContent?: boolean;
  durationSource: "youtube-api" | "player-json" | "watch-html" | "estimated";
}

export interface OembedMeta {
  title: string;
  authorName: string;
  authorUrl: string;
  thumbnailUrl: string;
}

const playlistCache = new ServerTtlCache<ExtractedPlaylist>(80, 15 * 60 * 1000);
const videoDetailsCache = new ServerTtlCache<VideoDetailsMultiTier>(250, 20 * 60 * 1000);
const oembedCache = new ServerTtlCache<OembedMeta>(300, 30 * 60 * 1000);
const avatarCache = new ServerTtlCache<string>(200, 60 * 60 * 1000);

function decodeEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
}

function parseIso8601Duration(iso?: string): number {
  if (!iso) return 0;
  const match = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!match) return 0;
  const hrs = Number.parseInt(match[1] ?? "0", 10);
  const mins = Number.parseInt(match[2] ?? "0", 10);
  const secs = Number.parseInt(match[3] ?? "0", 10);
  return hrs * 3600 + mins * 60 + secs;
}

function extractTextField(node: unknown): string {
  if (!node || typeof node !== "object") return "";
  const rec = node as Record<string, unknown>;
  if (typeof rec.simpleText === "string") return rec.simpleText;
  if (Array.isArray(rec.runs)) {
    return rec.runs
      .map((r) =>
        r && typeof r === "object"
          ? String((r as Record<string, unknown>).text ?? "")
          : ""
      )
      .join("");
  }
  return "";
}

function extractChannelUrlFromNode(node: unknown): string | undefined {
  if (!node || typeof node !== "object") return undefined;
  const rec = node as Record<string, unknown>;
  if (Array.isArray(rec.runs)) {
    for (const r of rec.runs) {
      if (!r || typeof r !== "object") continue;
      const nav = (r as Record<string, unknown>).navigationEndpoint as
        | Record<string, unknown>
        | undefined;
      const browse = nav?.browseEndpoint as Record<string, unknown> | undefined;
      const canonical = browse?.canonicalBaseUrl;
      if (typeof canonical === "string" && canonical.startsWith("/")) {
        return `https://www.youtube.com${canonical}`;
      }
      const browseId = browse?.browseId;
      if (typeof browseId === "string" && browseId.startsWith("UC")) {
        return `https://www.youtube.com/channel/${browseId}`;
      }
      const cmdMeta = nav?.commandMetadata as Record<string, unknown> | undefined;
      const webMeta = cmdMeta?.webCommandMetadata as Record<string, unknown> | undefined;
      if (typeof webMeta?.url === "string" && webMeta.url.startsWith("/")) {
        return `https://www.youtube.com${webMeta.url}`;
      }
    }
  }
  return undefined;
}

/**
 * Shared parser accepting BOTH YouTube's legacy `playlistVideoRenderer` AND modern 2025/2026
 * `lockupViewModel` structures from either `playlist?list=...` HTML or `/youtubei/v1/browse` JSON.
 */
export function parsePlaylistJsonObject(
  data: Record<string, unknown>,
  listId: string,
  fallbackTitle?: string
): ExtractedPlaylist | null {
  try {
    const meta = data.metadata as Record<string, unknown> | undefined;
    const plMeta = meta?.playlistMetadataRenderer as Record<string, unknown> | undefined;
    const header = data.header as Record<string, unknown> | undefined;
    const plHeader = header?.playlistHeaderRenderer as Record<string, unknown> | undefined;
    const pageHeader = header?.pageHeaderRenderer as Record<string, unknown> | undefined;

    let playlistTitle =
      (typeof plMeta?.title === "string" && plMeta.title.trim()) ||
      extractTextField(plHeader?.title) ||
      extractTextField(pageHeader?.pageTitle) ||
      (typeof pageHeader?.pageTitle === "string" ? pageHeader.pageTitle.trim() : "") ||
      fallbackTitle ||
      `YouTube Playlist (${listId})`;

    playlistTitle = playlistTitle.trim() || `YouTube Playlist (${listId})`;

    const channelName = extractTextField(plHeader?.ownerText).trim() || undefined;
    const channelUrl = extractChannelUrlFromNode(plHeader?.ownerText);

    const seen = new Set<string>();
    const entries: ExtractedPlaylistEntry[] = [];
    const stack: unknown[] = [data];
    let visited = 0;

    while (stack.length > 0 && visited < 100000 && entries.length < 100) {
      const curr = stack.pop();
      visited += 1;
      if (!curr || typeof curr !== "object") continue;

      if (Array.isArray(curr)) {
        for (let i = curr.length - 1; i >= 0; i -= 1) {
          stack.push(curr[i]);
        }
        continue;
      }

      const rec = curr as Record<string, unknown>;

      // Legacy playlistVideoRenderer
      if (rec.playlistVideoRenderer && typeof rec.playlistVideoRenderer === "object") {
        const vr = rec.playlistVideoRenderer as Record<string, unknown>;
        const vid = typeof vr.videoId === "string" ? vr.videoId.trim() : "";
        if (vid && YOUTUBE_ID_REGEX.test(vid) && !seen.has(vid)) {
          seen.add(vid);
          const title = extractTextField(vr.title).trim();
          if (title && !/^\[?(deleted|private)\s+video\]?$/i.test(title)) {
            const lenText = extractTextField(vr.lengthText).trim();
            const parsedSec =
              typeof vr.lengthSeconds === "string" || typeof vr.lengthSeconds === "number"
                ? Math.max(0, Number.parseInt(String(vr.lengthSeconds), 10) || 0)
                : parseTimeInputToSeconds(lenText) ?? 0;

            const authorName =
              extractTextField(vr.shortBylineText).trim() ||
              channelName ||
              "YouTube Educator";
            const authorUrl =
              extractChannelUrlFromNode(vr.shortBylineText) ||
              channelUrl ||
              `https://www.youtube.com/playlist?list=${listId}`;

            const thumbsObj = vr.thumbnail as { thumbnails?: { url?: string; width?: number }[] } | undefined;
            const bestThumb = Array.isArray(thumbsObj?.thumbnails)
              ? [...thumbsObj.thumbnails].sort((a, b) => (b.width ?? 0) - (a.width ?? 0))[0]?.url
              : undefined;

            entries.push({
              videoId: vid,
              title,
              authorName,
              authorUrl,
              thumbnailUrl: bestThumb?.startsWith("https://")
                ? bestThumb
                : `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
              durationSeconds: parsedSec,
              durationMinutes: parsedSec > 0 ? Math.max(1, Math.round(parsedSec / 60)) : 0,
            });
          }
        }
        continue;
      }

      // Modern 2025/2026 YouTube lockupViewModel
      if (rec.lockupViewModel && typeof rec.lockupViewModel === "object") {
        const lvm = rec.lockupViewModel as Record<string, unknown>;
        const contentImg = lvm.contentImage as Record<string, unknown> | undefined;
        const thumbVm = contentImg?.thumbnailViewModel as Record<string, unknown> | undefined;
        const imgObj = thumbVm?.image as { sources?: { url?: string; width?: number }[] } | undefined;
        const sources = Array.isArray(imgObj?.sources) ? imgObj!.sources : [];
        const bestThumb = [...sources].sort((a, b) => (b.width ?? 0) - (a.width ?? 0))[0]?.url;

        // Extract videoId from contentId, overlay animationActivationTargetId, or thumbnail URL
        let vid = typeof lvm.contentId === "string" ? lvm.contentId.trim() : "";
        let lenText = "";
        const overlays = Array.isArray(thumbVm?.overlays)
          ? (thumbVm!.overlays as Record<string, unknown>[])
          : [];
        for (const ov of overlays) {
          const btm = ov.thumbnailBottomOverlayViewModel as Record<string, unknown> | undefined;
          const badges = Array.isArray(btm?.badges)
            ? (btm!.badges as Record<string, unknown>[])
            : [];
          for (const b of badges) {
            const tb = b.thumbnailBadgeViewModel as Record<string, unknown> | undefined;
            if (!lenText && typeof tb?.text === "string") {
              lenText = tb.text.trim();
            }
            if (!vid && typeof tb?.animationActivationTargetId === "string") {
              vid = tb.animationActivationTargetId.trim();
            }
          }
        }
        if (!vid && bestThumb) {
          const m = bestThumb.match(/\/vi\/([a-zA-Z0-9_-]{11})\//);
          if (m?.[1]) vid = m[1];
        }

        if (vid && YOUTUBE_ID_REGEX.test(vid) && !seen.has(vid)) {
          const md = lvm.metadata as Record<string, unknown> | undefined;
          const lmd = md?.lockupMetadataViewModel as Record<string, unknown> | undefined;
          const titleObj = lmd?.title as { content?: string } | undefined;
          const title = typeof titleObj?.content === "string" ? titleObj.content.trim() : "";

          if (title && !/^\[?(deleted|private)\s+video\]?$/i.test(title)) {
            seen.add(vid);
            const parsedSec = parseTimeInputToSeconds(lenText) ?? 0;

            const decAv = (lmd?.image as Record<string, unknown> | undefined)
              ?.decoratedAvatarViewModel as Record<string, unknown> | undefined;
            const rawA11y = typeof decAv?.a11yLabel === "string" ? decAv.a11yLabel : "";
            const authorFromA11y = rawA11y.replace(/^Go to channel\s+/i, "").trim();
            const tapCmd = (
              (decAv?.rendererContext as Record<string, unknown> | undefined)?.commandContext as
                | Record<string, unknown>
                | undefined
            )?.onTap as Record<string, unknown> | undefined;
            const innerCmd = tapCmd?.innertubeCommand as Record<string, unknown> | undefined;
            const browseEp = innerCmd?.browseEndpoint as Record<string, unknown> | undefined;
            const canonicalBase =
              typeof browseEp?.canonicalBaseUrl === "string" ? browseEp.canonicalBaseUrl : "";

            entries.push({
              videoId: vid,
              title,
              authorName: authorFromA11y || channelName || "YouTube Educator",
              authorUrl: canonicalBase.startsWith("/")
                ? `https://www.youtube.com${canonicalBase}`
                : channelUrl || `https://www.youtube.com/playlist?list=${listId}`,
              thumbnailUrl: bestThumb?.startsWith("https://")
                ? bestThumb
                : `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
              durationSeconds: parsedSec,
              durationMinutes: parsedSec > 0 ? Math.max(1, Math.round(parsedSec / 60)) : 0,
            });
          }
        }
        continue;
      }

      const values = Object.values(rec);
      for (let i = values.length - 1; i >= 0; i -= 1) {
        if (values[i] && typeof values[i] === "object") {
          stack.push(values[i]);
        }
      }
    }

    if (entries.length === 0) return null;

    const knownDurs = entries.filter((e) => e.durationSeconds > 0);
    const hasRealDurations = knownDurs.length >= Math.max(1, Math.floor(entries.length * 0.5));
    const avgKnownSec =
      knownDurs.length > 0
        ? Math.round(knownDurs.reduce((s, e) => s + e.durationSeconds, 0) / knownDurs.length)
        : 1500;

    let totalSec = 0;
    for (const e of entries) {
      if (e.durationSeconds > 0) {
        totalSec += e.durationSeconds;
      } else {
        e.durationSeconds = hasRealDurations ? avgKnownSec : 0;
        e.durationMinutes = Math.max(1, Math.round(avgKnownSec / 60));
        totalSec += avgKnownSec;
      }
    }

    return {
      listId,
      playlistTitle,
      channelName: channelName || entries[0]?.authorName,
      channelUrl: channelUrl || entries[0]?.authorUrl,
      entries,
      durationSource: hasRealDurations ? "playlist-json" : "estimated",
      totalDurationSeconds: totalSec,
      totalMinutes: Math.max(1, Math.round(totalSec / 60)),
      isTruncated: entries.length >= 100,
    };
  } catch {
    return null;
  }
}

/**
 * Pure parser for YouTube playlist `ytInitialData` JSON (supports both legacy & 2026 lockupViewModel).
 */
export function parsePlaylistHtmlInitialData(
  html: string,
  listId: string
): ExtractedPlaylist | null {
  try {
    const match =
      html.match(/var ytInitialData = (\{[\s\S]+?\});\s*<\/script>/) ??
      html.match(/window\["ytInitialData"\] = (\{[\s\S]+?\});/);
    if (!match) return null;
    const ogTitle = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i);
    const fallbackTitle = ogTitle?.[1] ? decodeEntities(ogTitle[1].trim()) : undefined;
    const data = JSON.parse(match[1]) as Record<string, unknown>;
    return parsePlaylistJsonObject(data, listId, fallbackTitle);
  } catch {
    return null;
  }
}

async function fetchPlaylistViaInnertubeBrowse(listId: string): Promise<ExtractedPlaylist | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const res = await fetch("https://www.youtube.com/youtubei/v1/browse?prettyPrint=false", {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      },
      body: JSON.stringify({
        browseId: `VL${listId}`,
        context: {
          client: {
            clientName: "WEB",
            clientVersion: "2.20250501.00.00",
            hl: "en",
            gl: "US",
          },
        },
      }),
      cache: "no-store",
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as Record<string, unknown>;
    return parsePlaylistJsonObject(data, listId);
  } catch {
    return null;
  }
}

async function fetchYoutubeApiVideosBatch(
  videoIds: string[]
): Promise<Map<string, Partial<VideoDetailsMultiTier> & { thumbnailUrl?: string; title?: string }>> {
  const apiKey = process.env.YOUTUBE_API_KEY?.trim();
  const map = new Map<string, Partial<VideoDetailsMultiTier> & { thumbnailUrl?: string; title?: string }>();
  if (!apiKey || videoIds.length === 0) return map;

  for (let i = 0; i < videoIds.length; i += 50) {
    const chunk = videoIds.slice(i, i + 50);
    try {
      const endpoint = `https://www.googleapis.com/youtube/v3/videos?part=contentDetails,snippet,topicDetails&id=${encodeURIComponent(
        chunk.join(",")
      )}&key=${encodeURIComponent(apiKey)}`;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(endpoint, { signal: controller.signal, cache: "no-store" });
      clearTimeout(timer);
      if (!res.ok) continue;

      const data = (await res.json()) as {
        items?: {
          id?: string;
          contentDetails?: { duration?: string };
          snippet?: {
            title?: string;
            channelTitle?: string;
            channelId?: string;
            description?: string;
            tags?: string[];
            categoryId?: string;
            defaultAudioLanguage?: string;
            defaultLanguage?: string;
            liveBroadcastContent?: string;
            thumbnails?: {
              maxres?: { url?: string };
              high?: { url?: string };
              medium?: { url?: string };
            };
          };
          topicDetails?: { topicCategories?: string[] };
        }[];
      };

      for (const item of data.items ?? []) {
        if (!item.id) continue;
        const len = parseIso8601Duration(item.contentDetails?.duration);
        const sn = item.snippet;
        map.set(item.id, {
          lengthSeconds: len,
          title: sn?.title,
          authorName: sn?.channelTitle,
          authorUrl: sn?.channelId ? `https://www.youtube.com/channel/${sn.channelId}` : undefined,
          description: sn?.description ?? "",
          tags: Array.isArray(sn?.tags) ? sn.tags.slice(0, 25) : undefined,
          youtubeCategoryId: sn?.categoryId,
          topicCategories: Array.isArray(item.topicDetails?.topicCategories)
            ? item.topicDetails.topicCategories
            : undefined,
          audioLanguageCode: sn?.defaultAudioLanguage || sn?.defaultLanguage || undefined,
          isLiveContent: sn?.liveBroadcastContent === "live",
          durationSource: "youtube-api",
          thumbnailUrl:
            sn?.thumbnails?.maxres?.url ||
            sn?.thumbnails?.high?.url ||
            sn?.thumbnails?.medium?.url,
        });
      }
    } catch {
      // Continue cleanly to fallback tiers
    }
  }
  return map;
}

async function fetchPlaylistViaYoutubeApi(listId: string): Promise<ExtractedPlaylist | null> {
  const apiKey = process.env.YOUTUBE_API_KEY?.trim();
  if (!apiKey) return null;

  try {
    // 1. Playlist header metadata
    const plMetaRes = await fetch(
      `https://www.googleapis.com/youtube/v3/playlists?part=snippet&id=${encodeURIComponent(
        listId
      )}&key=${encodeURIComponent(apiKey)}`,
      { cache: "no-store" }
    );
    if (!plMetaRes.ok) return null;
    const plMetaData = (await plMetaRes.json()) as {
      items?: { snippet?: { title?: string; channelTitle?: string; channelId?: string } }[];
    };
    const plInfo = plMetaData.items?.[0]?.snippet;
    if (!plInfo?.title) return null;

    // 2. Paginate up to 100 items (2 pages of 50)
    const rawItems: { videoId: string; title: string; authorName: string; authorUrl: string; thumb: string }[] = [];
    let pageToken = "";
    for (let page = 0; page < 2; page += 1) {
      const qs = new URLSearchParams({
        part: "snippet",
        playlistId: listId,
        maxResults: "50",
        key: apiKey,
        ...(pageToken ? { pageToken } : {}),
      });
      const res = await fetch(
        `https://www.googleapis.com/youtube/v3/playlistItems?${qs.toString()}`,
        { cache: "no-store" }
      );
      if (!res.ok) break;
      const data = (await res.json()) as {
        nextPageToken?: string;
        items?: {
          snippet?: {
            title?: string;
            resourceId?: { videoId?: string };
            videoOwnerChannelTitle?: string;
            videoOwnerChannelId?: string;
            thumbnails?: { high?: { url?: string }; medium?: { url?: string } };
          };
        }[];
      };
      for (const item of data.items ?? []) {
        const sn = item.snippet;
        const vid = sn?.resourceId?.videoId ?? "";
        const title = sn?.title?.trim() ?? "";
        if (!vid || !YOUTUBE_ID_REGEX.test(vid) || !title || /^\[(deleted|private)\s+video\]$/i.test(title)) {
          continue;
        }
        rawItems.push({
          videoId: vid,
          title,
          authorName: sn?.videoOwnerChannelTitle || plInfo.channelTitle || "YouTube Educator",
          authorUrl: sn?.videoOwnerChannelId
            ? `https://www.youtube.com/channel/${sn.videoOwnerChannelId}`
            : plInfo.channelId
            ? `https://www.youtube.com/channel/${plInfo.channelId}`
            : `https://www.youtube.com/playlist?list=${listId}`,
          thumb:
            sn?.thumbnails?.high?.url ||
            sn?.thumbnails?.medium?.url ||
            `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
        });
      }
      if (!data.nextPageToken) break;
      pageToken = data.nextPageToken;
    }

    if (rawItems.length === 0) return null;

    // 3. Batch fetch exact duration, audioLanguage, category, tags, topicCategories in 1-2 calls!
    const detailsMap = await fetchYoutubeApiVideosBatch(rawItems.map((i) => i.videoId));
    let totalSec = 0;
    const entries: ExtractedPlaylistEntry[] = rawItems.map((item) => {
      const det = detailsMap.get(item.videoId);
      const sec = det?.lengthSeconds ?? 0;
      totalSec += sec;
      return {
        videoId: item.videoId,
        title: item.title,
        authorName: det?.authorName || item.authorName,
        authorUrl: det?.authorUrl || item.authorUrl,
        thumbnailUrl: det?.thumbnailUrl || item.thumb,
        durationSeconds: sec,
        durationMinutes: sec > 0 ? Math.max(1, Math.round(sec / 60)) : 20,
        audioLanguageCode: det?.audioLanguageCode,
        description: det?.description,
        tags: det?.tags,
        youtubeCategoryId: det?.youtubeCategoryId,
        topicCategories: det?.topicCategories,
      };
    });

    return {
      listId,
      playlistTitle: plInfo.title.trim(),
      channelName: plInfo.channelTitle,
      channelUrl: plInfo.channelId ? `https://www.youtube.com/channel/${plInfo.channelId}` : undefined,
      entries,
      durationSource: "youtube-api",
      totalDurationSeconds: totalSec,
      totalMinutes: Math.max(1, Math.round(totalSec / 60)),
      isTruncated: entries.length >= 100,
    };
  } catch {
    return null;
  }
}

async function fetchPlaylistViaRssFallback(listId: string): Promise<ExtractedPlaylist | null> {
  const rssUrl = `https://www.youtube.com/feeds/videos.xml?playlist_id=${encodeURIComponent(listId)}`;
  try {
    const res = await fetch(rssUrl, {
      headers: { "User-Agent": "Veyskill-PlaylistBuilder/3.0" },
      next: { revalidate: 1800 },
    });
    if (!res.ok) return null;
    const xml = await res.text();
    const feedHeader = xml.split("<entry>")[0] ?? xml;
    const titleMatch = feedHeader.match(/<title>([\s\S]*?)<\/title>/);
    const playlistTitle = titleMatch
      ? decodeEntities(titleMatch[1].trim())
      : `YouTube Playlist (${listId})`;

    const entryBlocks = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)];
    const entries: ExtractedPlaylistEntry[] = [];
    for (const block of entryBlocks) {
      const inner = block[1];
      const vMatch = inner.match(/<yt:videoId>([^<]+)<\/yt:videoId>/);
      const tMatch = inner.match(/<title>([\s\S]*?)<\/title>/);
      const aNameMatch = inner.match(/<author>\s*<name>([\s\S]*?)<\/name>/);
      const aUriMatch = inner.match(/<author>[\s\S]*?<uri>([\s\S]*?)<\/uri>/);
      const thumbMatch = inner.match(/<media:thumbnail[^>]*url="([^"]+)"/);
      const vid = vMatch?.[1]?.trim();
      if (vid && YOUTUBE_ID_REGEX.test(vid)) {
        entries.push({
          videoId: vid,
          title: tMatch ? decodeEntities(tMatch[1].trim()) : `Episode (${vid})`,
          authorName: aNameMatch ? decodeEntities(aNameMatch[1].trim()) : "YouTube Educator",
          authorUrl: aUriMatch
            ? decodeEntities(aUriMatch[1].trim())
            : `https://www.youtube.com/playlist?list=${listId}`,
          thumbnailUrl: thumbMatch?.[1] ?? `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
          durationSeconds: 0,
          durationMinutes: 0,
        });
      }
    }

    if (entries.length === 0) return null;

    // Probe real durations via fast Innertube JSON in bounded waves of 5 (first 15 entries)
    let resolvedCount = 0;
    for (let i = 0; i < entries.length; i += 5) {
      const wave = entries.slice(i, i + 5);
      await Promise.all(
        wave.map(async (entry) => {
          const det = await fetchInnertubePlayerDetails(entry.videoId);
          if (det && det.lengthSeconds > 0) {
            entry.durationSeconds = det.lengthSeconds;
            entry.durationMinutes = Math.max(1, Math.round(det.lengthSeconds / 60));
            entry.audioLanguageCode = det.audioLanguageCode || det.captionLanguageCode;
            entry.description = det.description;
            entry.tags = det.tags;
            resolvedCount += 1;
          }
        })
      );
    }

    const avgSec =
      resolvedCount > 0
        ? Math.round(
            entries.reduce((s, e) => s + (e.durationSeconds || 0), 0) / resolvedCount
          )
        : 1500;
    let totalSec = 0;
    for (const e of entries) {
      if (e.durationSeconds <= 0) {
        e.durationSeconds = avgSec;
        e.durationMinutes = Math.max(1, Math.round(avgSec / 60));
      }
      totalSec += e.durationSeconds;
    }

    return {
      listId,
      playlistTitle,
      channelName: entries[0]?.authorName,
      channelUrl: entries[0]?.authorUrl,
      entries,
      durationSource: resolvedCount >= Math.ceil(entries.length * 0.5) ? "player-json" : "estimated",
      totalDurationSeconds: totalSec,
      totalMinutes: Math.max(1, Math.round(totalSec / 60)),
      isTruncated: entries.length >= 15,
    };
  } catch {
    return null;
  }
}

/**
 * Tiered full playlist extraction (up to 100 episodes with real exact hours!).
 * Tier 1: YouTube Data API v3 (when YOUTUBE_API_KEY configured)
 * Tier 2: Innertube `/youtubei/v1/browse` (`VL<listId>`) JSON — parses 2026 `lockupViewModel` & legacy renderers
 * Tier 3: YouTube playlist HTML `ytInitialData`
 * Tier 4: RSS feed + bounded Innertube player probes
 */
export async function extractPlaylistFull(listId: string): Promise<ExtractedPlaylist | null> {
  const cached = playlistCache.get(listId);
  if (cached) return cached;

  const apiResult = await fetchPlaylistViaYoutubeApi(listId);
  if (apiResult && apiResult.entries.length > 0) {
    playlistCache.set(listId, apiResult);
    return apiResult;
  }

  const browseResult = await fetchPlaylistViaInnertubeBrowse(listId);
  if (browseResult && browseResult.entries.length > 0) {
    playlistCache.set(listId, browseResult);
    return browseResult;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6500);
    const res = await fetch(
      `https://www.youtube.com/playlist?list=${encodeURIComponent(listId)}`,
      {
        signal: controller.signal,
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
          "Accept-Language": "en-US,en;q=0.9",
          Cookie: "SOCS=CAI",
        },
        cache: "no-store",
      }
    );
    clearTimeout(timer);
    if (res.ok) {
      const html = await res.text();
      const parsed = parsePlaylistHtmlInitialData(html, listId);
      if (parsed && parsed.entries.length > 0) {
        playlistCache.set(listId, parsed);
        return parsed;
      }
    }
  } catch {
    // Fall through to RSS + Innertube
  }

  const rssResult = await fetchPlaylistViaRssFallback(listId);
  if (rssResult) {
    playlistCache.set(listId, rssResult);
  }
  return rssResult;
}

/**
 * Dual-client Innertube JSON `/youtubei/v1/player` lookup (`WEB/2.20250501` + `ANDROID/20.10.38`).
 * Returns exact duration, category ("Education"/"Music"), description, keywords, and caption language tracks.
 */
async function fetchInnertubePlayerDetails(
  videoId: string
): Promise<VideoDetailsMultiTier | null> {
  const callClient = async (
    ua: string,
    client: Record<string, unknown>
  ): Promise<VideoDetailsMultiTier | null> => {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4500);
      const res = await fetch("https://www.youtube.com/youtubei/v1/player?prettyPrint=false", {
        method: "POST",
        signal: controller.signal,
        headers: { "Content-Type": "application/json", "User-Agent": ua },
        body: JSON.stringify({ videoId, context: { client } }),
        cache: "no-store",
      });
      clearTimeout(timer);
      if (!res.ok) return null;

      const json = (await res.json()) as {
        videoDetails?: {
          title?: string;
          author?: string;
          channelId?: string;
          lengthSeconds?: string;
          shortDescription?: string;
          keywords?: string[];
          isLiveContent?: boolean;
        };
        microformat?: {
          playerMicroformatRenderer?: {
            category?: string;
            lengthSeconds?: string;
          };
        };
        streamingData?: {
          formats?: { approxDurationMs?: string }[];
          adaptiveFormats?: { approxDurationMs?: string }[];
        };
        captions?: {
          playerCaptionsTracklistRenderer?: {
            captionTracks?: { languageCode?: string; kind?: string }[];
          };
        };
      };

      const vd = json.videoDetails;
      const mfLen = Number.parseInt(
        json.microformat?.playerMicroformatRenderer?.lengthSeconds ?? "0",
        10
      );
      const approxMs = Number.parseInt(
        json.streamingData?.formats?.[0]?.approxDurationMs ??
          json.streamingData?.adaptiveFormats?.[0]?.approxDurationMs ??
          "0",
        10
      );
      const len =
        Number.parseInt(vd?.lengthSeconds ?? "0", 10) ||
        (Number.isFinite(mfLen) && mfLen > 0 ? mfLen : 0) ||
        (Number.isFinite(approxMs) && approxMs > 0 ? Math.round(approxMs / 1000) : 0);
      if (len <= 0 && !vd?.shortDescription) return null;

      const tracks = json.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? [];
      const manualTrack = tracks.find((t) => t.kind !== "asr" && t.languageCode);
      const captionLang = manualTrack?.languageCode || tracks[0]?.languageCode;

      return {
        lengthSeconds: len,
        title: vd?.title,
        authorName: vd?.author,
        authorUrl: vd?.channelId ? `https://www.youtube.com/channel/${vd.channelId}` : undefined,
        description: vd?.shortDescription ?? "",
        watchHtml: "",
        tags: Array.isArray(vd?.keywords) ? vd.keywords.slice(0, 25) : undefined,
        youtubeCategoryLabel: json.microformat?.playerMicroformatRenderer?.category,
        captionLanguageCode: captionLang,
        audioLanguageCode: manualTrack?.languageCode,
        isLiveContent: Boolean(vd?.isLiveContent),
        durationSource: len > 0 ? "player-json" : "estimated",
      };
    } catch {
      return null;
    }
  };

  const [web, android] = await Promise.all([
    callClient(
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      { clientName: "WEB", clientVersion: "2.20250501.00.00", hl: "en", gl: "US" }
    ),
    callClient("com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip", {
      clientName: "ANDROID",
      clientVersion: "20.10.38",
      androidSdkVersion: 34,
      hl: "en",
      gl: "US",
    }),
  ]);

  if (!web && !android) return null;
  const primary = web ?? android!;
  return {
    lengthSeconds: primary.lengthSeconds || android?.lengthSeconds || 0,
    title: primary.title || android?.title,
    authorName: primary.authorName || android?.authorName,
    authorUrl: primary.authorUrl || android?.authorUrl,
    description:
      (primary.description.length >= (android?.description.length ?? 0)
        ? primary.description
        : android?.description) ?? "",
    watchHtml: "",
    tags: primary.tags ?? android?.tags,
    youtubeCategoryLabel: primary.youtubeCategoryLabel || android?.youtubeCategoryLabel,
    audioLanguageCode: android?.audioLanguageCode || primary.audioLanguageCode,
    captionLanguageCode: android?.captionLanguageCode || primary.captionLanguageCode,
    isLiveContent: Boolean(primary.isLiveContent || android?.isLiveContent),
    durationSource:
      (primary.lengthSeconds || android?.lengthSeconds || 0) > 0 ? "player-json" : "estimated",
  };
}

export async function fetchVideoDetailsMultiTier(
  videoId: string
): Promise<VideoDetailsMultiTier | null> {
  const cached = videoDetailsCache.get(videoId);
  if (cached) return cached;

  // Tier 1: Official YouTube Data API v3
  const apiBatch = await fetchYoutubeApiVideosBatch([videoId]);
  const apiHit = apiBatch.get(videoId);
  if (apiHit && (apiHit.lengthSeconds ?? 0) > 0) {
    const out: VideoDetailsMultiTier = {
      lengthSeconds: apiHit.lengthSeconds ?? 0,
      title: apiHit.title,
      authorName: apiHit.authorName,
      authorUrl: apiHit.authorUrl,
      description: apiHit.description ?? "",
      watchHtml: "",
      tags: apiHit.tags,
      youtubeCategoryId: apiHit.youtubeCategoryId,
      topicCategories: apiHit.topicCategories,
      audioLanguageCode: apiHit.audioLanguageCode,
      isLiveContent: apiHit.isLiveContent,
      durationSource: "youtube-api",
    };
    videoDetailsCache.set(videoId, out);
    return out;
  }

  // Tier 2 & 3 in parallel: Innertube Player JSON + Watch HTML (gets native ytInitialData chapters!)
  const [innertube, watchHtmlRes] = await Promise.all([
    fetchInnertubePlayerDetails(videoId),
    (async (): Promise<VideoDetailsMultiTier | null> => {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5500);
        const res = await fetch(`https://www.youtube.com/watch?v=${videoId}`, {
          signal: controller.signal,
          headers: {
            "User-Agent":
              "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36",
            "Accept-Language": "en-US,en;q=0.9",
            Cookie: "SOCS=CAI",
          },
          cache: "no-store",
        });
        clearTimeout(timer);
        if (!res.ok) return null;
        const html = await res.text();
        const fallbackHtmlDuration = (): number => {
          const metaIso = html.match(/itemprop=["']duration["'][^>]*content=["'](PT[^"']+)["']/i);
          if (metaIso?.[1]) {
            const s = parseIso8601Duration(metaIso[1]);
            if (s > 0) return s;
          }
          const lenMatch = html.match(/"lengthSeconds"\s*:\s*"(\d+)"/);
          if (lenMatch?.[1]) {
            const s = Number.parseInt(lenMatch[1], 10);
            if (Number.isFinite(s) && s > 0) return s;
          }
          const approxMatch = html.match(/"approxDurationMs"\s*:\s*"(\d+)"/);
          if (approxMatch?.[1]) {
            const ms = Number.parseInt(approxMatch[1], 10);
            if (Number.isFinite(ms) && ms > 0) return Math.round(ms / 1000);
          }
          return 0;
        };
        const match =
          html.match(/var ytInitialPlayerResponse = (\{.+?\});/) ??
          html.match(/window\["ytInitialPlayerResponse"\] = (\{.+?\});/);
        if (!match) {
          const fbLen = fallbackHtmlDuration();
          return {
            lengthSeconds: fbLen,
            description: "",
            watchHtml: html,
            durationSource: fbLen > 0 ? "watch-html" : "estimated",
          };
        }
        const player = JSON.parse(match[1]) as {
          videoDetails?: {
            title?: string;
            author?: string;
            channelId?: string;
            lengthSeconds?: string;
            shortDescription?: string;
            keywords?: string[];
            isLiveContent?: boolean;
          };
          microformat?: {
            playerMicroformatRenderer?: {
              category?: string;
              lengthSeconds?: string;
            };
          };
          captions?: {
            playerCaptionsTracklistRenderer?: {
              captionTracks?: { languageCode?: string; kind?: string }[];
            };
          };
        };
        const len =
          Number.parseInt(player.videoDetails?.lengthSeconds ?? "0", 10) ||
          Number.parseInt(player.microformat?.playerMicroformatRenderer?.lengthSeconds ?? "0", 10) ||
          fallbackHtmlDuration();
        const tracks = player.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? [];
        const manualTrack = tracks.find((t) => t.kind !== "asr" && t.languageCode);
        return {
          lengthSeconds: len,
          title: player.videoDetails?.title,
          authorName: player.videoDetails?.author,
          authorUrl: player.videoDetails?.channelId
            ? `https://www.youtube.com/channel/${player.videoDetails.channelId}`
            : undefined,
          description: player.videoDetails?.shortDescription ?? "",
          watchHtml: html,
          tags: Array.isArray(player.videoDetails?.keywords)
            ? player.videoDetails.keywords.slice(0, 25)
            : undefined,
          youtubeCategoryLabel: player.microformat?.playerMicroformatRenderer?.category,
          captionLanguageCode: manualTrack?.languageCode || tracks[0]?.languageCode,
          audioLanguageCode: manualTrack?.languageCode,
          isLiveContent: Boolean(player.videoDetails?.isLiveContent),
          durationSource: len > 0 ? "watch-html" : "estimated",
        };
      } catch {
        return null;
      }
    })(),
  ]);

  if (!innertube && !watchHtmlRes) return null;

  const merged: VideoDetailsMultiTier = {
    lengthSeconds:
      (watchHtmlRes?.lengthSeconds ?? 0) > 0
        ? watchHtmlRes!.lengthSeconds
        : innertube?.lengthSeconds ?? 0,
    title: watchHtmlRes?.title || innertube?.title,
    authorName: watchHtmlRes?.authorName || innertube?.authorName,
    authorUrl: watchHtmlRes?.authorUrl || innertube?.authorUrl,
    description:
      (watchHtmlRes?.description?.length ?? 0) >= (innertube?.description?.length ?? 0)
        ? watchHtmlRes?.description ?? ""
        : innertube?.description ?? "",
    watchHtml: watchHtmlRes?.watchHtml ?? "",
    tags:
      (watchHtmlRes?.tags?.length ?? 0) >= (innertube?.tags?.length ?? 0)
        ? watchHtmlRes?.tags
        : innertube?.tags,
    youtubeCategoryId: innertube?.youtubeCategoryId,
    youtubeCategoryLabel: watchHtmlRes?.youtubeCategoryLabel || innertube?.youtubeCategoryLabel,
    audioLanguageCode: innertube?.audioLanguageCode || watchHtmlRes?.audioLanguageCode,
    captionLanguageCode: innertube?.captionLanguageCode || watchHtmlRes?.captionLanguageCode,
    isLiveContent: Boolean(watchHtmlRes?.isLiveContent || innertube?.isLiveContent),
    durationSource:
      (watchHtmlRes?.lengthSeconds ?? 0) > 0
        ? "watch-html"
        : (innertube?.lengthSeconds ?? 0) > 0
        ? "player-json"
        : "estimated",
  };

  if (merged.lengthSeconds > 0 || merged.description.length > 0) {
    videoDetailsCache.set(videoId, merged);
  }
  return merged;
}

export async function fetchOembedCached(videoId: string): Promise<OembedMeta | null> {
  const cached = oembedCache.get(videoId);
  if (cached) return cached;
  try {
    const canonicalUrl = `https://www.youtube.com/watch?v=${videoId}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const res = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(canonicalUrl)}&format=json`,
      { signal: controller.signal, headers: { "User-Agent": "Veyskill-CourseBuilder/3.0" } }
    );
    clearTimeout(timer);
    if (!res.ok) return null;
    const raw = (await res.json()) as {
      title?: string;
      author_name?: string;
      author_url?: string;
      thumbnail_url?: string;
    };
    const meta: OembedMeta = {
      title: raw.title?.trim() || `YouTube Lecture (${videoId})`,
      authorName: raw.author_name?.trim() || "YouTube Educator",
      authorUrl: raw.author_url?.trim() || canonicalUrl,
      thumbnailUrl: raw.thumbnail_url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    };
    oembedCache.set(videoId, meta);
    return meta;
  } catch {
    return null;
  }
}

const ALLOWED_CHANNEL_AVATAR_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "yt3.googleusercontent.com",
  "i.ytimg.com",
]);

function parseAllowlistedChannelAvatarUrl(rawUrl?: string): URL | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return null;
    if (parsed.username || parsed.password) return null;
    if (!ALLOWED_CHANNEL_AVATAR_HOSTS.has(parsed.hostname.toLowerCase())) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function fetchChannelAvatarCached(
  channelUrl?: string,
  authorName?: string
): Promise<string | undefined> {
  const normalizedUrl = channelUrl?.trim().replace(/^http:\/\//i, "https://");
  const cacheKey = (normalizedUrl || authorName || "").toLowerCase();
  if (!cacheKey) return undefined;

  const hit = avatarCache.get(cacheKey);
  if (hit) return hit;

  const safeUrl = parseAllowlistedChannelAvatarUrl(normalizedUrl);
  if (safeUrl) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      const res = await fetch(safeUrl.toString(), {
        signal: controller.signal,
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36",
          "Accept-Language": "en-US,en;q=0.9",
          Cookie: "SOCS=CAI",
        },
        cache: "no-store",
      });
      clearTimeout(timer);
      if (res.ok) {
        const html = await res.text();
        const ogMatch =
          html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) ??
          html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i) ??
          html.match(/<link[^>]+rel=["']image_src["'][^>]+href=["']([^"']+)["']/i);
        if (ogMatch?.[1]?.startsWith("https://")) {
          const decoded = decodeEntities(ogMatch[1]);
          avatarCache.set(cacheKey, decoded);
          return decoded;
        }
        const ytAvatarMatch = html.match(/https:\/\/yt3\.googleusercontent\.com\/[A-Za-z0-9_\/=-]+/);
        if (ytAvatarMatch?.[0]) {
          avatarCache.set(cacheKey, ytAvatarMatch[0]);
          return ytAvatarMatch[0];
        }
      }
    } catch {
      // Fallback below
    }
  }

  const haystack = `${normalizedUrl ?? ""} ${authorName ?? ""}`.toLowerCase();
  const matched = FEATURED_CREATORS.find(
    (c) =>
      (normalizedUrl && normalizedUrl.toLowerCase() === c.channelUrl.toLowerCase()) ||
      haystack.includes(c.name.split(" ")[0].toLowerCase())
  );
  if (matched?.avatarUrl) {
    avatarCache.set(cacheKey, matched.avatarUrl);
    return matched.avatarUrl;
  }
  return undefined;
}
