"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { deleteWithUndo } from "@/lib/deleteWithUndo";
import { fetchDetails, metaOf } from "@/lib/api";
import { overallOf, tmdbImage } from "@/lib/score";
import { useStore } from "@/lib/store";
import { isRated, SHIKIMORI_URL, TYPE_LABEL, type CriterionKey, type Ratings, type Title, type TitleDetails } from "@/lib/types";
import { BACK } from "./motion";
import { RadarChart } from "./RadarChart";
import { RatingEditor } from "./RatingEditor";
import { SeasonRatings } from "./SeasonRatings";
import { TitleSearch } from "./TitleSearch";
import { Button, Modal, Poster, ScoreBadge, Spinner } from "./ui";

export function TitlePage({ id }: { id: string }) {
  const { titles, loading } = useStore();
  const title = titles.find((t) => t.id === id);

  if (!title) {
    return loading ? (
      <div className="grid flex-1 place-items-center">
        <Spinner className="size-8 text-accent" />
      </div>
    ) : (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 py-20">
        <p className="text-muted">This title isn’t in your library.</p>
        <Link href="/" transitionTypes={BACK} className="text-accent hover:underline">
          Back to library
        </Link>
      </div>
    );
  }

  // key resets fetched details when switching titles or re-matching
  return <TitleView key={`${title.id}:${title.tmdb_id}`} title={title} />;
}

function TitleView({ title: t }: { title: Title }) {
  const { updateTitle, removeTitle, hideTitle, setSeasonsOverall } = useStore();
  const router = useRouter();
  const [details, setDetails] = useState<TitleDetails | null>(null);
  const [detailsError, setDetailsError] = useState<string | null>(null);
  const [note, setNote] = useState(t.note ?? "");
  // Last note sent to the database, and the latest draft for the unload/unmount handlers.
  const savedNote = useRef(t.note ?? "");
  const draftNote = useRef(note);
  const pendingNote = useRef(0);
  const [rematching, setRematching] = useState(false);
  const onSeasonsAverage = useCallback((avg: number | null) => setSeasonsOverall(t.id, avg), [setSeasonsOverall, t.id]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!t.tmdb_id) return;
    const ctrl = new AbortController();
    fetchDetails(t.media_type, t.tmdb_id, ctrl.signal)
      .then(setDetails)
      .catch((e) => !ctrl.signal.aborted && setDetailsError(e.message));
    return () => ctrl.abort();
  }, [t.media_type, t.tmdb_id]);

  const fail = (e: unknown) => {
    console.error(e);
    alert((e as Error).message);
  };

  const saveNote = useCallback(
    (value: string) => {
      const next = value.trim();
      if (next === savedNote.current) return;
      const previous = savedNote.current;
      savedNote.current = next;
      pendingNote.current++;
      updateTitle(t.id, { note: next || null })
        .catch((e) => {
          savedNote.current = previous;
          console.error(e);
          alert((e as Error).message);
        })
        .finally(() => pendingNote.current--);
    },
    [t.id, updateTitle],
  );

  // Saves while typing, so a reload without leaving the field doesn't lose the note.
  useEffect(() => {
    const timer = setTimeout(() => saveNote(note), 800);
    return () => clearTimeout(timer);
  }, [note, saveNote]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (draftNote.current.trim() !== savedNote.current || pendingNote.current > 0) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
      saveNote(draftNote.current);
    };
  }, [saveNote]);

  async function refreshMeta(type = t.media_type, tmdbId = t.tmdb_id) {
    if (!tmdbId) return;
    setBusy(true);
    try {
      await updateTitle(t.id, metaOf(await fetchDetails(type, tmdbId)));
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  function remove() {
    // Gone at once; the real delete waits a few seconds so Undo can bring it back.
    const restore = hideTitle(t.id);
    router.push("/");
    deleteWithUndo({
      message: `Deleted “${t.name}”`,
      undoLabel: "Undo",
      restore: () => {
        restore();
        router.push(`/title/${t.id}`);
      },
      commit: () => removeTitle(t.id),
    });
  }

  const anime = t.media_type === "anime";
  // Placeholders hold the space of details that arrive a moment later, so the page doesn't jump.
  const loadingDetails = !!t.tmdb_id && !details && !detailsError;
  const backdrop = tmdbImage(t.backdrop_path, "original");
  const meta = [
    t.year,
    TYPE_LABEL[t.media_type],
    t.runtime ? `${t.runtime} min${t.media_type !== "movie" ? " / ep" : ""}` : null,
    details?.seasons ? `${details.seasons} season${details.seasons > 1 ? "s" : ""}` : null,
    t.media_type === "anime" && details?.episodes ? `${details.episodes} ep` : null,
  ].filter(Boolean);

  return (
    <div className="min-w-0 flex-1">
      {/* Backdrop hero */}
      <div className="relative overflow-hidden">
        {backdrop && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={backdrop} alt="" className="absolute inset-0 size-full object-cover object-top opacity-35" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-background via-background/70 to-background/20" />
        <div className="relative mx-auto flex max-w-6xl flex-col gap-6 px-4 pb-8 pt-8 sm:flex-row sm:items-end sm:pt-24">
          <Poster
            path={t.poster_path}
            alt={t.name}
            size="w500"
            className="aspect-[2/3] w-36 shrink-0 rounded-2xl border border-border shadow-2xl shadow-black/60 sm:w-44 lg:w-56"
          />
          {/* Scores sit under the info until there's room for a third column. */}
          <div className="flex min-w-0 flex-1 flex-col gap-6 lg:flex-row lg:items-end">
            <div className="min-w-0 flex-1">
              <h1 className="break-words font-display text-5xl leading-none tracking-wide sm:text-6xl lg:text-7xl">{t.name}</h1>
              {details?.tagline ? (
                <p className="mt-2 italic text-muted">“{details.tagline}”</p>
              ) : (
                loadingDetails && <div className="mt-2 h-6 w-2/3 max-w-sm animate-pulse rounded bg-surface-2/70" />
              )}
              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
                {meta.map((m, i) => (
                  <span key={i}>{m}</span>
                ))}
              </div>
              {t.genres.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {t.genres.map((g) => (
                    <span key={g} className="rounded-full border border-border bg-surface/70 px-2.5 py-0.5 text-xs">
                      {g}
                    </span>
                  ))}
                </div>
              )}
              {details && details.creators.length > 0 && (
                <p className="mt-3 text-sm text-muted">
                  {{ movie: "Directed by", tv: "Created by", anime: "Studio" }[t.media_type]}{" "}
                  <span className="text-foreground">{details.creators.join(", ")}</span>
                </p>
              )}
              {loadingDetails && <div className="mt-3 h-5 w-1/2 max-w-xs animate-pulse rounded bg-surface-2/70" />}
            </div>
            <div className="flex shrink-0 items-start gap-5">
              <CrowdScore label="IMDb" value={t.imdb_rating} />
              <CrowdScore label={anime ? "Shikimori" : "TMDB"} value={t.tmdb_rating} />
              <div className="flex flex-col items-center">
                <div className="flex h-16 items-center">
                  {t.overall != null ? (
                    <ScoreBadge value={t.overall} size="lg" />
                  ) : (
                    <span className="rounded-2xl border border-border bg-surface/70 px-3 py-2 text-sm text-muted">Watchlist</span>
                  )}
                </div>
                <div className="mt-1 text-xs uppercase tracking-wider text-muted">{t.overall != null && t.seasons_overall != null ? "You · seasons" : "You"}</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* minmax(0,…) keeps the wide cast strip from stretching the column and the page. */}
      <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-6 px-4 pb-12 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-6">
          {t.overview && (
            <Section title="Overview">
              <p className="leading-relaxed text-foreground/90">{t.overview}</p>
            </Section>
          )}

          {details?.trailer_key && (
            <Section title="Trailer">
              <div className="aspect-video overflow-hidden rounded-xl border border-border">
                <iframe
                  src={`https://www.youtube-nocookie.com/embed/${details.trailer_key}`}
                  title={`${t.name} trailer`}
                  allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                  className="size-full"
                />
              </div>
            </Section>
          )}

          {details && details.cast.length > 0 && (
            <Section title="Cast">
              <div className="scrollbar-none -mx-1 flex snap-x gap-3 overflow-x-auto overscroll-x-contain px-1 pb-1">
                {details.cast.map((c) => (
                  <div key={c.name + c.character} className="w-24 shrink-0 snap-start">
                    <Poster path={c.profile_path} alt={c.name} size="w185" className="aspect-[2/3] w-full rounded-lg text-[10px]" />
                    <div className="mt-1.5 truncate text-xs font-medium">{c.name}</div>
                    {c.character && <div className="truncate text-[11px] text-muted">{c.character}</div>}
                  </div>
                ))}
              </div>
            </Section>
          )}

          {!t.tmdb_id && (
            <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted">
              Not linked to {anime ? "Shikimori" : "TMDB"}, so there’s no poster or description.{" "}
              <button className="text-accent hover:underline" onClick={() => setRematching(true)}>
                Find it on {anime ? "Shikimori" : "TMDB"}
              </button>
            </p>
          )}
          {loadingDetails && (
            <Section title="Trailer">
              <div className="aspect-video animate-pulse rounded-xl border border-border bg-surface" />
            </Section>
          )}
          {detailsError && <p className="text-sm text-rose-300">Couldn’t load details: {detailsError}</p>}
        </div>

        {/* On phones the ratings come right after the header instead of below the trailer and cast. */}
        <aside className="min-w-0 space-y-6 max-lg:order-first">
          <Section title="Your ratings">
            <div className="rounded-2xl border border-border bg-surface p-4">
              {isRated(t) ? (
                <>
                  <div className="flex justify-center">
                    <RadarChart ratings={t} />
                  </div>
                  <RatingEditor
                    value={t}
                    onChange={(k: CriterionKey, n) => updateTitle(t.id, { [k]: n } as Partial<Title>).catch(fail)}
                  />
                  {t.seasons_overall != null && (
                    <p className="mt-2 text-xs text-muted">The overall is the average of your season scores. Clear those to go back to these criteria.</p>
                  )}
                </>
              ) : (
                <FirstRating onSave={(r) => updateTitle(t.id, r).catch(fail)} />
              )}
              <textarea
                value={note}
                onChange={(e) => {
                  draftNote.current = e.target.value;
                  setNote(e.target.value);
                }}
                onBlur={() => saveNote(note)}
                placeholder="Your notes…"
                rows={3}
                className="mt-4 w-full resize-none rounded-xl border border-border bg-surface-2 px-3 py-2 text-sm outline-none placeholder:text-muted focus:border-accent"
              />
            </div>
          </Section>

          {t.media_type === "tv" && details?.seasons && details.seasons > 1 && (
            <Section title="Seasons">
              <SeasonRatings titleId={t.id} count={details.seasons} onAverage={onSeasonsAverage} />
            </Section>
          )}

          {/* A fixed 2-column grid: wrapping a flex row left Delete hanging on a line of its own. */}
          <div className="grid grid-cols-2 gap-2">
            {t.tmdb_id && (
              <Button onClick={() => refreshMeta()} disabled={busy}>
                {busy ? <Spinner /> : "↻"} Refresh info
              </Button>
            )}
            <Button onClick={() => setRematching(true)} className={t.tmdb_id ? "" : "col-span-2"}>
              Change match
            </Button>
            {t.tmdb_id && (
              <a
                href={anime ? `${SHIKIMORI_URL}/animes/${t.tmdb_id}` : `https://www.themoviedb.org/${t.media_type}/${t.tmdb_id}`}
                target="_blank"
                rel="noreferrer"
                className={`${LINK} ${t.imdb_id ? "" : "col-span-2"}`}
              >
                {anime ? "Shikimori" : "TMDB"} ↗
              </a>
            )}
            {t.imdb_id && (
              <a href={`https://www.imdb.com/title/${t.imdb_id}/`} target="_blank" rel="noreferrer" className={LINK}>
                IMDb ↗
              </a>
            )}
            <Button variant="danger" onClick={remove} className="col-span-2">
              Delete
            </Button>
          </div>
        </aside>
      </div>

      <Modal open={rematching} onClose={() => setRematching(false)} title="Find a match">
        <TitleSearch
          initialQuery={t.name}
          initialSource={anime ? "anime" : "tmdb"}
          onPick={(r) => {
            setRematching(false);
            refreshMeta(r.media_type, r.tmdb_id);
          }}
        />
      </Modal>
    </div>
  );
}

const LINK =
  "inline-flex min-w-0 items-center justify-center rounded-lg border border-border px-3.5 py-2 text-sm text-muted hover:text-foreground";

const DEFAULT_RATINGS: Ratings = { plot: 3, ending: 3, acting: 3, atmosphere: 3, vibe: 3 };

/** Watchlist titles get all five ratings in one save; the database rejects a partial set. */
function FirstRating({ onSave }: { onSave(r: Ratings): void }) {
  const [draft, setDraft] = useState<Ratings>(DEFAULT_RATINGS);
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">On your watchlist. Seen it? Rate it:</p>
      <RatingEditor value={draft} onChange={(k, n) => setDraft((d) => ({ ...d, [k]: n }))} />
      <div className="flex items-center justify-between gap-3">
        <ScoreBadge value={overallOf(draft)} />
        <Button variant="primary" onClick={() => onSave(draft)}>
          Save rating
        </Button>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-3 font-display text-2xl tracking-wide text-muted">{title}</h2>
      {children}
    </section>
  );
}

function CrowdScore({ label, value }: { label: string; value: number | null }) {
  if (value == null) return null;
  return (
    <div className="flex flex-col items-center">
      {/* Same height as the lg ScoreBadge so values and labels line up across columns. */}
      <div className="flex h-16 items-center font-display text-4xl leading-none tabular-nums">{value.toFixed(1)}</div>
      <div className="mt-1 text-xs uppercase tracking-wider text-muted">{label} /10</div>
    </div>
  );
}
