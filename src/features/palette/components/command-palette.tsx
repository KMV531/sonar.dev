"use client";

import { ArrowRightIcon, BookmarkIcon, CheckIcon, PlusIcon, SearchIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";

import { RADARS } from "@/features/brief/view";
import { addTopicAction } from "@/features/topics/actions";
import { cn } from "@/lib/utils";

import { EMPTY_SEARCH, highlight, MAX_QUERY, NAVIGATION, type SearchResponse, searchWords } from "../view";

// La palette ⌘K (étape 5.3), comme l'écran « Recherche » de la maquette : la barre dans
// l'en-tête, ⌘K ou Ctrl+K partout, puis retrouver une histoire ou une note, suivre un sujet,
// aller au brief, au carnet ou aux réglages. Au clavier : ↑ ↓, Entrée, Échap.

type Item =
  | { kind: "follow"; name: string }
  | { kind: "followed"; name: string }
  | { kind: "story" | "note" | "nav"; href: string };

const noChange = () => () => {};
const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

function Highlighted({ text, words }: { text: string; words: string[] }) {
  return (
    <>
      {highlight(text, words).map((part, index) =>
        part.hit ? (
          <mark key={index} className="rounded-[3px] bg-primary/26 text-white">
            {part.text}
          </mark>
        ) : (
          <span key={index}>{part.text}</span>
        ),
      )}
    </>
  );
}

export function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResponse>(EMPTY_SEARCH);
  const [active, setActive] = useState(0);
  const [followed, setFollowed] = useState<{ name: string; tone: "ok" | "info" | "error"; message: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const mac = useSyncExternalStore(noChange, isMac, () => true);
  const inputRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listId = useId();

  const close = useCallback(() => {
    setOpen(false);
    triggerRef.current?.focus();
  }, []);

  // ⌘K ou Ctrl+K, de n'importe où dans l'appli.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((current) => !current);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  // Ouverte : la page derrière ne défile plus, le champ prend le focus.
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    inputRef.current?.focus();
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  // La recherche, 150 ms après la dernière touche ; une réponse en retard est ignorée.
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(query)}`, { signal: controller.signal })
        .then((response) => (response.ok ? (response.json() as Promise<SearchResponse>) : EMPTY_SEARCH))
        .then((data) => {
          setResults(data);
          setActive(0);
        })
        .catch(() => {});
    }, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, query]);

  const typed = query.trim();
  const words = useMemo(() => searchWords(typed), [typed]);
  const current = results.query === typed.slice(0, MAX_QUERY) ? results : { ...EMPTY_SEARCH, examples: results.examples };
  const items: Item[] = [
    ...(typed && current.follow ? [{ kind: current.follow.kind === "new" ? ("follow" as const) : ("followed" as const), name: current.follow.name }] : []),
    ...current.stories.map((story) => ({ kind: "story" as const, href: `/histoires/${story.id}` })),
    ...current.notes.map((note) => ({ kind: "note" as const, href: `/histoires/${note.id}` })),
    ...(typed ? [] : NAVIGATION.map((nav) => ({ kind: "nav" as const, href: nav.href }))),
  ];
  const selected = Math.min(active, Math.max(0, items.length - 1));

  const follow = (name: string) =>
    startTransition(async () => {
      const form = new FormData();
      form.set("name", name);
      const result = await addTopicAction(form).catch(() => ({ tone: "error" as const, message: "Ça n\u2019a pas marché : réessaie." }));
      setFollowed({ name, ...result });
    });

  const activate = (item: Item | undefined) => {
    if (!item) return;
    if (item.kind === "follow") {
      // Déjà ajouté depuis la palette : Entrée ne le redemande pas.
      if (pending || (followed?.name === item.name && followed.tone !== "error")) return;
      return follow(item.name);
    }
    const href = item.kind === "followed" ? "/reglages" : item.href;
    close();
    router.push(href);
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault();
      close();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((selected + step + items.length) % Math.max(1, items.length));
    } else if (event.key === "Enter" && !event.nativeEvent.isComposing) {
      event.preventDefault();
      activate(items[selected]);
    }
  };

  const optionId = (index: number) => `${listId}-${index}`;
  const row = (index: number) =>
    cn(
      "flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.25 text-left text-[15px] text-foreground",
      index === selected ? "bg-white/8 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.1)]" : "hover:bg-white/6",
    );
  const icon = "inline-flex size-7.5 flex-none items-center justify-center rounded-[9px] bg-white/6";
  const group = "px-3 pt-3.5 pb-1.5 text-xs font-semibold tracking-[0.04em] text-muted-foreground uppercase";
  // La position de chaque groupe dans la liste parcourue au clavier.
  const storiesAt = typed && current.follow ? 1 : 0;
  const notesAt = storiesAt + current.stories.length;
  const navAt = notesAt + current.notes.length;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className="glass flex min-h-11 max-w-130 min-w-0 flex-[1_1_220px] items-center gap-2.5 rounded-xl border px-3.5 text-left text-sm text-muted-foreground hover:text-white"
      >
        <SearchIcon className="size-4.5 flex-none" aria-hidden="true" />
        <span className="min-w-0 flex-auto truncate">Retrouver une histoire, suivre un sujet…</span>
        <kbd className="hidden flex-none rounded-md border border-white/14 px-1.75 py-1 font-mono text-xs sm:inline">{mac ? "⌘K" : "Ctrl K"}</kbd>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 overflow-y-auto px-5 pt-[8vh] pb-10">
          <div className="absolute inset-0 bg-[rgba(3,10,12,0.58)]" aria-hidden="true" onClick={close} />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Palette ⌘K"
            onKeyDown={onKeyDown}
            className="relative mx-auto max-w-180 overflow-hidden rounded-[20px] border bg-[linear-gradient(180deg,rgba(14,40,44,0.96),rgba(7,24,27,0.97))] shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_40px_90px_rgba(0,0,0,0.55)] backdrop-blur-[22px]"
          >
            <div className="flex items-center gap-3 border-b border-white/8 px-5 py-4">
              <SearchIcon className="size-5.5 flex-none text-primary" aria-hidden="true" />
              <input
                ref={inputRef}
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setFollowed(null);
                }}
                maxLength={MAX_QUERY}
                role="combobox"
                aria-expanded="true"
                aria-controls={listId}
                aria-activedescendant={items.length > 0 ? optionId(selected) : undefined}
                aria-label="Retrouver une histoire ou suivre un sujet"
                placeholder="Retrouver une histoire, suivre un sujet…"
                autoComplete="off"
                className="min-w-0 flex-auto bg-transparent text-xl font-medium text-white outline-none placeholder:text-muted-foreground"
              />
              <button type="button" onClick={close} className="rounded-lg border border-white/14 bg-white/5 px-2.25 py-1.5 font-mono text-xs text-foreground hover:bg-white/10">
                Échap
              </button>
            </div>

            {!typed && current.examples.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 border-b border-white/6 px-5 py-3">
                <span className="mr-1 text-[13px] text-muted-foreground">Essaie :</span>
                {current.examples.map((example) => (
                  <button
                    key={example}
                    type="button"
                    onClick={() => {
                      setQuery(example);
                      inputRef.current?.focus();
                    }}
                    className="inline-flex min-h-7.5 items-center rounded-full border border-white/13 px-2.5 text-[13px] text-subtle hover:bg-white/6 hover:text-white"
                  >
                    {example}
                  </button>
                ))}
              </div>
            )}

            <div id={listId} role="listbox" aria-label="Résultats" className="max-h-[60vh] overflow-y-auto px-2.5 pt-1 pb-3">
              {typed && current.follow && (
                <>
                  <div className={group}>Suivre</div>
                  {(() => {
                    const at = 0;
                    const done = followed && followed.name === current.follow.name && followed.tone !== "error";
                    return current.follow.kind === "new" ? (
                      <div
                        id={optionId(at)}
                        role="option"
                        aria-selected={at === selected}
                        onMouseEnter={() => setActive(at)}
                        onClick={() => activate(items[at])}
                        className={cn(row(at), done && "bg-primary/10 shadow-[inset_0_0_0_1px_color-mix(in_oklch,var(--primary)_35%,transparent)]")}
                      >
                        <span className={cn(icon, "bg-primary/16")}>
                          {done ? <CheckIcon className="size-4 text-primary" aria-hidden="true" /> : <PlusIcon className="size-4 text-primary" aria-hidden="true" />}
                        </span>
                        <span className="min-w-0 flex-auto">
                          <span className="block font-medium">
                            {done ? `${current.follow.name} est dans tes sujets` : `Suivre «\u00a0${current.follow.name}\u00a0»`}
                          </span>
                          <span className="text-[13px] text-muted-foreground">
                            {pending
                              ? "Préparation du sujet…"
                              : followed && followed.name === current.follow.name
                                ? followed.message
                                : "L\u2019ajoute à tes sujets : sa semaine arrive au prochain passage de la collecte."}
                          </span>
                        </span>
                        <span className="flex-none rounded-md border border-white/14 px-1.75 py-0.75 font-mono text-xs text-subtle">{done ? "Ajouté" : "Entrée"}</span>
                      </div>
                    ) : (
                      <div id={optionId(at)} role="option" aria-selected={at === selected} onMouseEnter={() => setActive(at)} onClick={() => activate(items[at])} className={row(at)}>
                        <span className={icon}>
                          <CheckIcon className="size-4 text-primary" aria-hidden="true" />
                        </span>
                        <span className="min-w-0 flex-auto">
                          <span className="block font-medium">{current.follow.name} est déjà dans tes sujets</span>
                          <span className="text-[13px] text-muted-foreground">Gérer tes sujets dans les réglages</span>
                        </span>
                      </div>
                    );
                  })()}
                </>
              )}

              {current.stories.length > 0 && <div className={group}>Histoires</div>}
              {current.stories.map((story, i) => {
                const at = storiesAt + i;
                const radar = RADARS.find((r) => r.id === story.radar);
                return (
                  <div key={story.id} id={optionId(at)} role="option" aria-selected={at === selected} onMouseEnter={() => setActive(at)} onClick={() => activate(items[at])} className={row(at)}>
                    <span className={icon}>
                      <span className={cn("size-2 rounded-full", radar?.dot)} aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-auto">
                      <span className="block">
                        <Highlighted text={story.title} words={words} />
                      </span>
                      <span className="text-[13px] text-muted-foreground">{story.meta}</span>
                    </span>
                  </div>
                );
              })}

              {current.notes.length > 0 && <div className={group}>Dans ton carnet</div>}
              {current.notes.map((note, i) => {
                const at = notesAt + i;
                return (
                  <div key={note.id} id={optionId(at)} role="option" aria-selected={at === selected} onMouseEnter={() => setActive(at)} onClick={() => activate(items[at])} className={row(at)}>
                    <span className={icon}>
                      <BookmarkIcon className="size-3.75 text-subtle" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-auto">
                      <span className="block">
                        <Highlighted text={note.title} words={words} />
                      </span>
                      {note.text && (
                        <span className="block truncate text-[13px] text-muted-foreground">
                          <Highlighted text={note.text} words={words} />
                        </span>
                      )}
                    </span>
                    <span className="flex-none font-mono text-xs text-muted-foreground">{note.date}</span>
                  </div>
                );
              })}

              {typed && words.length > 0 && current.query === typed && current.stories.length === 0 && current.notes.length === 0 && (
                <p className="mx-3 mt-2 mb-1 text-[13px] text-muted-foreground">Rien dans tes histoires ni dans ton carnet pour «&nbsp;{typed}&nbsp;».</p>
              )}

              {!typed && (
                <>
                  <div className={group}>Aller à</div>
                  {NAVIGATION.map((nav, i) => {
                    const at = navAt + i;
                    return (
                      <div key={nav.href} id={optionId(at)} role="option" aria-selected={at === selected} onMouseEnter={() => setActive(at)} onClick={() => activate(items[at])} className={row(at)}>
                        <span className={icon}>
                          <ArrowRightIcon className="size-3.75 text-subtle" aria-hidden="true" />
                        </span>
                        <span className="flex-auto">{nav.label}</span>
                      </div>
                    );
                  })}
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-white/8 bg-black/18 px-5 py-3 text-[13px] text-muted-foreground">
              <span className="flex flex-wrap items-center gap-3">
                <span>
                  <kbd className="rounded-md border border-white/14 px-1.5 py-0.5 font-mono text-xs">↑</kbd>{" "}
                  <kbd className="rounded-md border border-white/14 px-1.5 py-0.5 font-mono text-xs">↓</kbd> choisir
                </span>
                <span>
                  <kbd className="rounded-md border border-white/14 px-1.5 py-0.5 font-mono text-xs">Entrée</kbd> ouvrir
                </span>
                <span>
                  <kbd className="rounded-md border border-white/14 px-1.5 py-0.5 font-mono text-xs">Échap</kbd> fermer
                </span>
              </span>
              <span>Recherche dans ta base, sans IA : zéro token.</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
