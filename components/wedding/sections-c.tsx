"use client";

import Image from "next/image";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { createPortal } from "react-dom";
import dayjs from "dayjs";
import { AnimatePresence, motion } from "motion/react";
import { Camera, Check, CheckCircle2, ChevronDown, ChevronRight, ChevronUp, Copy, Images, MessageCircle, Minus, Plus, Send, Smile, X } from "lucide-react";
import { ASSETS, COPY, ID, paletteVars } from "@/lib/wedding/data";
import { allStickers, stickerSrc } from "@/lib/wedding/stickers";
import { formatDate } from "@/lib/wedding/format";
import { sanitizeRichText } from "@/lib/wedding/sanitize";
import { useRsvpForm, type RsvpForm } from "./use-rsvp-form";
import { useRouter } from "next/navigation";
import { Lightbox } from "./lightbox";
import { PhotoboothWall } from "./photobooth";
import {
  Art,
  BODY,
  Drop,
  GINGHAM,
  GRASS,
  HAND,
  KICKER,
  LABEL,
  Polaroid,
  PtButton,
  Reveal,
  SCRIPT,
  ScallopCard,
  SectionTitle,
  Stagger,
  scallopMask,
} from "./primitives";

/* ---------- Kisah Kami ---------- */

export function StorySection({
  story,
}: {
  story?: { title: string; description: string; date?: string; photoUrl?: string | null }[];
}) {
  const items = (story ?? []).filter((s) => s.title?.trim() || s.description?.trim());
  if (items.length === 0) return null;
  return (
    <section id="pt-story" className="@container relative px-5 pt-10 pb-10">
      <Reveal>
        <SectionTitle>{COPY.storyTitle}</SectionTitle>
      </Reveal>
      <ScallopCard className="mt-10">
        <ol className="space-y-7">
          {items.map((s, i) => (
            <li key={`${s.title}-${i}`}>
              {i > 0 && <span aria-hidden className="mx-auto mb-6 block h-px w-24 bg-(--pt-sage)" />}
              {s.photoUrl && (
                <div className={`mx-auto mb-3 w-[46cqw] ${i % 2 ? "rotate-2" : "-rotate-2"}`}>
                  <Polaroid src={s.photoUrl} alt={s.title} />
                </div>
              )}
              {s.date && <p className={KICKER}>{s.date}</p>}
              <h3 className={`mt-1 text-[28px] text-(--theme-primary) wrap-break-word ${SCRIPT}`}>{s.title}</h3>
              <div
                className={`mt-1 wrap-break-word [&_a]:underline [&_li]:ml-5 [&_ol]:list-decimal [&_ul]:list-disc [&>*+*]:mt-2 ${BODY}`}
                dangerouslySetInnerHTML={{ __html: sanitizeRichText(s.description) }}
              />
            </li>
          ))}
        </ol>
      </ScallopCard>
    </section>
  );
}

/* ---------- Dress code ---------- */

export function DressCodeSection({
  note,
  wear,
}: {
  note?: string;
  wear: { name: string; color: string }[];
}) {
  const illustration = ASSETS.dresscode;
  if (!note?.trim() && wear.length === 0 && !illustration) return null;
  return (
    <section
      id="pt-dresscode"
      className="@container relative overflow-hidden bg-(--pt-leaf) px-6 pt-12 pb-14 text-center"
    >
      <Reveal>
        <SectionTitle>{COPY.dresscodeTitle}</SectionTitle>
        {illustration && (
          <div className="mx-auto mt-6 w-full max-w-[560px]">
            <Image
              src={illustration.src}
              alt="Ilustrasi busana dress code: kebaya dan beskap bernuansa Cream, Milo, Coksu, dan Putih"
              width={illustration.width}
              height={illustration.height}
              sizes="560px"
              className="h-auto w-full"
            />
          </div>
        )}
        {note?.trim() && (
          <p className={`mx-auto mt-6 max-w-md whitespace-pre-line ${BODY}`}>{note}</p>
        )}
        {wear.length > 0 && (
          <ul className="mt-8 flex flex-wrap justify-center gap-5">
            {wear.map((w) => (
              <li key={`${w.name}-${w.color}`} className="flex w-16 flex-col items-center gap-2">
                <span
                  role="img"
                  aria-label={w.name}
                  title={w.name}
                  className="block size-12 rounded-full ring-2 ring-black/20"
                  style={{ backgroundColor: w.color }}
                />
                <span className="font-cormorant text-[13px] leading-none text-(--theme-text)">
                  {w.name}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Reveal>
    </section>
  );
}

/* ---------- Galeri ---------- */

/**
 * Galeri parallax carousel (ala React Bits Parallax Carousel, dibuat sendiri —
 * komponen aslinya PRO berbayar, jadi tidak diinstal): deretan foto polaroid
 * yang miring kiri-kanan selang-seling kayak digantung di tali, dengan
 * lakban kecil di atas tiap foto. Saat bidang bergeser dari tengah, gambar
 * di dalamnya ikut bergeser berlawanan (parallax) dan memudar ke hitam-putih.
 * Drag / geser buat pindah foto, ketuk foto tengah buat lightbox.
 */
const GAL_SPRING = 60;
const GAL_DAMP = 2 * Math.sqrt(GAL_SPRING);

export function GallerySection({ photos }: { photos: string[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const [current, setCurrent] = useState(0);
  const n = photos.length;
  const wrapRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLUListElement>(null);
  const planeRefs = useRef<(HTMLLIElement | null)[]>([]);
  const imgRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const dimsRef = useRef({ w: 0, plane: 0, step: 0 });
  const posRef = useRef(0);
  const targetRef = useRef(0);
  const velRef = useRef(0);
  const lastRef = useRef(0);
  const rafRef = useRef(0);
  const dragActive = useRef(false);
  const drag = useRef<{
    id: number;
    x: number;
    pos: number;
    moved: boolean;
    samples: { t: number; pos: number }[];
  } | null>(null);
  const tapPhoto = useRef<string | null>(null);
  const currentRef = useRef(0);

  /** Ukur lebar wadah (cqw = % lebar section): bidang 64cqw, jeda 9cqw. */
  const measure = useCallback(() => {
    const el = wrapRef.current;
    if (!el) return;
    const w = el.getBoundingClientRect().width;
    if (w > 0) dimsRef.current = { w, plane: w * 0.64, step: w * 0.73 };
  }, []);

  /** Tulis posisi track + parallax tiap bidang langsung ke DOM (per frame). */
  const render = useCallback(() => {
    const { w, plane, step } = dimsRef.current;
    const track = trackRef.current;
    if (!track || !w) return;
    const pos = posRef.current;
    const tx = (w - plane) / 2 - pos * step;
    track.style.transform = `translateX(${tx}px)`;
    for (let i = 0; i < n; i++) {
      const li = planeRefs.current[i];
      const img = imgRefs.current[i];
      const centerX = i * step + plane / 2 + tx;
      const dist = centerX - w / 2;
      const ad = Math.abs(dist) / step;
      const k = Math.max(0, Math.min(1, (ad - 0.25) / 0.75));
      if (li) {
        const s = 1 - k * 0.08;
        li.style.transform = `rotate(${(i % 2 === 0 ? -1 : 1) * 3}deg) scale(${s})`;
      }
      if (img) {
        const shift = Math.max(-18, Math.min(18, -dist * 0.06));
        img.style.transform = `translateX(${shift}px) scale(1.18)`;
        img.style.filter = `grayscale(${k})`;
      }
    }
    const idx = Math.max(0, Math.min(n - 1, Math.round(pos)));
    if (idx !== currentRef.current) {
      currentRef.current = idx;
      setCurrent(idx);
    }
  }, [n]);

  /** Loop rAF: pegas menuju target (lembut, kayak lerp parallax). */
  const frame = useCallback(
    (now: number) => {
      rafRef.current = 0;
      const dt = lastRef.current ? Math.min((now - lastRef.current) / 1000, 0.05) : 1 / 60;
      lastRef.current = now;
      let busy = false;
      if (!drag.current) {
        const step = 1 / 240;
        let t = dt;
        while (t > 0) {
          const h = Math.min(step, t);
          const a = GAL_SPRING * (targetRef.current - posRef.current) - GAL_DAMP * velRef.current;
          velRef.current += a * h;
          posRef.current += velRef.current * h;
          t -= h;
        }
        if (Math.abs(targetRef.current - posRef.current) < 0.002 && Math.abs(velRef.current) < 0.02) {
          posRef.current = targetRef.current;
          velRef.current = 0;
        } else {
          busy = true;
        }
      } else {
        busy = true;
      }
      render();
      if (busy && !document.hidden) rafRef.current = requestAnimationFrame(frame);
      else lastRef.current = 0;
    },
    [render],
  );

  const wake = useCallback(() => {
    if (!rafRef.current) rafRef.current = requestAnimationFrame(frame);
  }, [frame]);

  const goTo = useCallback(
    (i: number) => {
      targetRef.current = Math.max(0, Math.min(n - 1, i));
      wake();
    },
    [n, wake],
  );

  /** Geser jari/kursor: posisi mengikuti langsung, dengan batas lunak di ujung. */
  const handleDragMove = useCallback(
    (clientX: number) => {
      const d = drag.current;
      if (!d) return;
      const { step } = dimsRef.current;
      if (!step) return;
      const dx = clientX - d.x;
      if (Math.abs(dx) > 8) d.moved = true;
      let p = d.pos - dx / step;
      p = Math.max(-0.5, Math.min(n - 1 + 0.5, p));
      posRef.current = p;
      targetRef.current = p;
      const now = performance.now();
      d.samples.push({ t: now, pos: p });
      while (d.samples.length > 2 && now - d.samples[0].t > 110) d.samples.shift();
    },
    [n],
  );

  /** Lepas: ketukan (buka lightbox / pindah ke foto itu) atau snap + momentum. */
  const handleDragEnd = useCallback(() => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    dragActive.current = false;
    if (!d.moved) {
      if (tapPhoto.current !== null) {
        const i = Number(tapPhoto.current);
        tapPhoto.current = null;
        if (i === currentRef.current) setOpen(i);
        else goTo(i);
      }
      return;
    }
    let vel = 0;
    const s = d.samples;
    if (s.length >= 2) {
      const a = s[0];
      const b = s[s.length - 1];
      const span = (b.t - a.t) / 1000;
      if (span > 0) vel = (b.pos - a.pos) / span;
    }
    velRef.current = 0;
    targetRef.current = Math.max(0, Math.min(n - 1, Math.round(posRef.current + vel * 0.3)));
    wake();
  }, [goTo, n, wake]);

  useEffect(() => {
    measure();
    const ro = new ResizeObserver(() => {
      measure();
      render();
      wake();
    });
    if (wrapRef.current) ro.observe(wrapRef.current);
    return () => ro.disconnect();
  }, [measure, render, wake]);

  useLayoutEffect(() => {
    measure();
    render();
    wake();
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    };
  }, [measure, render, wake]);

  if (photos.length === 0) return null;
  const step = (d: number) => setOpen((a) => (a === null ? a : (a + d + photos.length) % photos.length));

  return (
    <section id="pt-gallery" style={GINGHAM} className="@container relative py-10">
      <Reveal className="px-6">
        <SectionTitle>{COPY.galleryTitle}</SectionTitle>
      </Reveal>
      {/* Parallax carousel: foto polaroid miring selang-seling (kayak digantung
          di tali), geser buat ganti foto, ketuk foto tengah buat perbesar. */}
      <div
        ref={wrapRef}
        className="relative mt-6 overflow-hidden py-12 select-none"
        style={{ touchAction: "pan-y" }}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          measure();
          drag.current = {
            id: e.pointerId,
            x: e.clientX,
            pos: posRef.current,
            moved: false,
            samples: [{ t: performance.now(), pos: posRef.current }],
          };
          tapPhoto.current = (e.target as HTMLElement).closest("button")?.dataset.photo ?? null;
          targetRef.current = posRef.current;
          velRef.current = 0;
          dragActive.current = true;
          wake();
          try {
            // Pola yang sama dengan GiftStack (terbukti jalan): tangkap pointer
            // ke container supaya pointermove/up tetap sampai walau jari/kursor
            // keluar dari kartu. Tanpa capture, klik ketelen (lihat lightbox).
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          } catch {
            // Fallback kalau capture tidak didukung: dengarkan di window.
            const move = (ev: PointerEvent) => {
              if (!drag.current) return;
              handleDragMove(ev.clientX);
            };
            const up = () => {
              window.removeEventListener("pointermove", move);
              window.removeEventListener("pointerup", up);
              window.removeEventListener("pointercancel", up);
              if (dragActive.current) handleDragEnd();
            };
            window.addEventListener("pointermove", move);
            window.addEventListener("pointerup", up);
            window.addEventListener("pointercancel", up);
          }
        }}
        onPointerMove={(e) => {
          if (drag.current) handleDragMove(e.clientX);
        }}
        onPointerUp={() => {
          if (dragActive.current) handleDragEnd();
        }}
        onPointerCancel={() => {
          if (dragActive.current) handleDragEnd();
        }}
      >
        <ul ref={trackRef} className="flex gap-[9cqw] will-change-transform">
          {photos.map((src, i) => (
            <li
              key={src}
              ref={(el) => {
                planeRefs.current[i] = el;
              }}
              className="relative w-[64cqw] shrink-0 will-change-transform"
              style={{ zIndex: i === current ? 10 : 1 }}
            >
              <button
                type="button"
                data-photo={i}
                onClick={() => {
                  // Fallback kalau pointer capture gagal: klik biasa.
                  // Kalau capture jalan, klik jatuh ke container dan tidak sampai sini.
                  if (drag.current?.moved) return;
                  if (i === current) setOpen(i);
                  else goTo(i);
                }}
                aria-label={ID.gallery.view(i + 1)}
                onDragStart={(e) => e.preventDefault()}
                className="relative block w-full cursor-zoom-in bg-white p-2 pb-8 shadow-[0_8px_16px_-6px_rgb(63_74_44/0.4)]"
              >
                {/* lakban kecil di atas polaroid, kayak foto digantung di tali */}
                <span
                  aria-hidden
                  className="absolute -top-2 left-1/2 z-10 h-4 w-10 -translate-x-1/2 -rotate-2 rounded-[2px] bg-[#E9DFC8]/90 shadow-sm"
                />
                <span className="relative block aspect-3/4 overflow-hidden">
                  <span
                    ref={(el) => {
                      imgRefs.current[i] = el;
                    }}
                    className="absolute inset-0 will-change-transform"
                  >
                    <Image
                      src={src}
                      alt={ID.gallery.photo(i + 1)}
                      fill
                      sizes="280px"
                      draggable={false}
                      className="object-cover"
                    />
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      {photos.length > 1 && (
        <div aria-hidden className="mt-2 flex justify-center gap-1.5">
          {photos.map((_, i) => (
            <span
              key={i}
              className={`h-2 rounded-full transition-all ${i === current ? "w-5 bg-(--theme-primary)" : "w-2 bg-white"}`}
            />
          ))}
        </div>
      )}
      <p className="mx-auto mt-3 w-fit bg-white/85 px-3 py-1 font-cormorant text-[13px] text-(--theme-muted) italic">
        {COPY.galleryHint}
      </p>
      {open !== null && (
        <Lightbox
          src={photos[open]}
          alt={ID.gallery.photo(open + 1)}
          onClose={() => setOpen(null)}
          onPrev={photos.length > 1 ? () => step(-1) : undefined}
          onNext={photos.length > 1 ? () => step(1) : undefined}
        />
      )}
    </section>
  );
}

/* ---------- Photobooth ---------- */

/**
 * Photobooth versi kita (bukan mirror inveet): studio kamera di rute
 * `/photobooth` — pilih tata letak, ambil foto (kamera / galeri), atur
 * bingkai, simpan / bagikan. Foto diproses di perangkat tamu.
 * Di halaman depan, section ini tampil sebagai PROMO yang ngajakin tamu
 * coba fiturnya: satu strip Classic hasil jadi sebagai hero (miring ala
 * polaroid, lakban di atas), pilihan tata letak sebagai pil, CTA besar.
 * Ketuk hero / pil / CTA untuk membuka photobooth.
 */
export function PhotoboothSection({
  caption,
}: {
  caption: { names: string; date: string; tag: string | null };
}) {
  const router = useRouter();
  const [wallOpen, setWallOpen] = useState(false);
  const { poses } = ASSETS;

  /** Foto contoh strip Classic (4 pose) buat hero — 9 pose beda-beda di
      ketiga strip, tanpa ada yang dobel. */
  const heroPhotos = [poses[0], poses[1], poses[3], poses[7]];

  return (
    <section id="pt-photobooth" className="@container relative bg-(--pt-leaf) px-6 pt-4 pb-4 text-center">
      <Reveal>
        <SectionTitle>{COPY.photoboothTitle}</SectionTitle>
        <p className={`mx-auto mt-3 max-w-76 ${BODY}`}>{COPY.photoboothNote}</p>
      </Reveal>

      {/* Tiga strip berdampingan ala kipas (referensi Roar): Duo kiri,
          Classic tengah jadi hero, Trio kanan. Skala kecil supaya satu
          section muat satu layar HP. */}
      <Reveal className="mt-3 flex items-start justify-center gap-2">
        {/* Kiri: Duo (2 pose), miring ke kiri, turun dikit */}
        <button
          type="button"
          onClick={() => router.push("/photobooth")}
          aria-label="Photobooth Duo"
          className="relative mt-7 w-[62px] -rotate-6 cursor-pointer bg-white px-1.5 pt-1.5 pb-2 shadow-[0_16px_24px_-12px_rgb(63_74_44/0.5)] transition-transform active:scale-[0.98]"
        >
          <div className="space-y-1">
            {[poses[6], poses[9]].map((p) => (
              <div key={p.src} className="relative aspect-[3/4] overflow-hidden">
                <Image src={p.src} alt="" fill sizes="62px" className="object-cover" />
              </div>
            ))}
          </div>
        </button>

        {/* Tengah: Classic (4 pose), hero, lakban + footer */}
        <button
          type="button"
          onClick={() => router.push("/photobooth")}
          aria-label="Coba photobooth"
          className="relative w-[80px] -rotate-2 cursor-pointer bg-white px-2 pt-2 shadow-[0_24px_36px_-14px_rgb(63_74_44/0.55)] transition-transform active:scale-[0.98]"
        >
          <span className="absolute -top-3 left-1/2 z-10 h-6 w-20 -translate-x-1/2 -rotate-2 bg-[#F3EADB]/85 shadow-sm" />
          <div className="space-y-1.5">
            {heroPhotos.map((p) => (
              <div key={p.src} className="relative aspect-[3/4] overflow-hidden">
                <Image src={p.src} alt="" fill sizes="80px" className="object-cover" />
              </div>
            ))}
          </div>
          <div className="py-1 font-sans text-(--theme-text)">
            <p className="text-[8px] font-semibold tracking-[0.3em] uppercase">{caption.names}</p>
            <p className="mt-0.5 text-[7px] tracking-[0.3em]">{caption.date}</p>
          </div>
        </button>

        {/* Kanan: Trio (3 pose), miring ke kanan, turun dikit */}
        <button
          type="button"
          onClick={() => router.push("/photobooth")}
          aria-label="Photobooth Trio"
          className="relative mt-7 w-[62px] rotate-6 cursor-pointer bg-white px-1.5 pt-1.5 pb-2 shadow-[0_16px_24px_-12px_rgb(63_74_44/0.5)] transition-transform active:scale-[0.98]"
        >
          <div className="space-y-1">
            {[poses[2], poses[4], poses[5]].map((p) => (
              <div key={p.src} className="relative aspect-[3/4] overflow-hidden">
                <Image src={p.src} alt="" fill sizes="62px" className="object-cover" />
              </div>
            ))}
          </div>
        </button>
      </Reveal>

      <Reveal className="mt-3 flex flex-col items-center gap-3">
        <PtButton onClick={() => router.push("/photobooth")}>
          <Camera size={14} />
          {COPY.photoboothCta}
        </PtButton>
        <PtButton outline onClick={() => setWallOpen(true)}>
          <Images size={14} />
          {COPY.photoboothGallery}
        </PtButton>
      </Reveal>

      <p className="mt-3 font-montserrat text-[11px] text-(--theme-muted)">{COPY.photoboothPrivacy}</p>

      {wallOpen && <PhotoboothWall onClose={() => setWallOpen(false)} />}
    </section>
  );
}

/* ---------- RSVP & Ucapan ---------- */

interface WishRow {
  id?: string;
  name: string;
  message: string;
  sticker?: string | null;
  attendance?: string | null;
  pax?: number | null;
  createdAt: string;
  replies?: { id: string; name: string; message: string }[];
}

/** SEMENTARA (tes): batas satu ucapan per browser dimatikan — Roar masih mau
    coba-coba kirim ucapan berkali-kali. WAJIB dinyalakan lagi (false) sebelum
    undangan disebar, supaya tamu tidak bisa spam ucapan. */
const ALLOW_MULTIPLE_WISHES = true;

/** Input & label composer di dalam sheet WA: font sistem (San Francisco di
    iPhone), bukan font wedding — biar terasa seperti ngetik di WA biasa. */
const SHEET_INPUT =
  "w-full rounded-xl border border-(--pt-sage) bg-white px-3.5 py-2.5 font-system text-[16px] text-(--theme-text) placeholder:text-(--theme-muted) outline-none focus:border-(--theme-primary)";

const SHEET_LABEL =
  "mb-1 block font-system text-[11px] font-bold uppercase tracking-[0.08em] text-(--theme-muted)";

/** Warna nama pengirim di bubble chat, ala warna-warni grup WA. */
const NAME_COLORS = ["#00A884", "#0093DD", "#7B61FF", "#E65100", "#C2185B", "#008069"];
function nameColor(name: string): string {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 997;
  return NAME_COLORS[h % NAME_COLORS.length];
}

export function RsvpSection({
  form,
  slug,
  showRsvp,
  showWishes,
}: {
  form: RsvpForm;
  slug: string;
  showRsvp: boolean;
  showWishes: boolean;
}) {
  const t = ID.rsvp;
  const [done, setDone] = useState(false);
  const [wishes, setWishes] = useState<WishRow[]>([]);
  const [refresh, setRefresh] = useState(0);
  // Satu browser hanya bisa mengirim satu ucapan: tandanya disimpan di
  // localStorage, jadi tamu yang sudah kirim tidak bisa kirim lagi dari
  // browser yang sama (tetap bisa dari browser/HP lain — ini pembatas
  // ringan, bukan pengaman anti-spam).
  const sentKey = `dinda-rikky-wish-sent:${slug}`;
  const [alreadySent, setAlreadySent] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  // Composer template di dalam sheet: form RSVP pindah ke sini, gaya ngetik
  // pesan WA (bukan form terpisah di halaman).
  const [composing, setComposing] = useState(false);
  const [composerError, setComposerError] = useState<string | null>(null);
  // Bottom sheet ucapan gaya chat WA (opsi 3): daftar ucapan tidak lagi
  // jadi kotak scroll di dalam halaman (itu yang selalu nyangkut), melainkan
  // lembaran dari bawah dengan bubble chat + lazy load ala "mengetik...".
  const [mounted, setMounted] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [visibleCount, setVisibleCount] = useState(8);
  const [typing, setTyping] = useState(false);
  const [justSent, setJustSent] = useState<{ name: string; message: string } | null>(null);
  const chatRef = useRef<HTMLDivElement>(null);
  const typingTimer = useRef<number | null>(null);
  // Transisi reveal chat hanya dimainkan sekali per halaman (Roar,
  // 2026-11-22): buka kedua dan seterusnya tampilkan semua langsung,
  // tanpa animasi satu-per-satu lagi, selama halaman tidak di-reload.
  const hasPlayedRevealRef = useRef(false);
  // Ikuti pesan baru atau tidak: true selama replay berjalan; kalau tamu
  // sengaja scroll ke atas untuk membaca pesan lama, auto-follow berhenti.
  const followRef = useRef(true);
  // Penanda scroll yang dipicu kode (bukan jari tamu) supaya onScroll
  // tidak salah mengira scroll halus kita sebagai scroll manual.
  const autoScrollingRef = useRef(false);
  const autoScrollTimer = useRef<number | null>(null);
  useEffect(() => {
    setMounted(true);
  }, []);
  // Urutan chat: paling lama di atas, paling baru di bawah (seperti WA).
  const orderedWishes = useMemo(() => [...wishes].reverse(), [wishes]);
  // Ucapan terbaru (API mengembalikan terbaru dulu) — untuk preview di
  // tombol notif.
  const latestWish = wishes[0] ?? null;
  // Saat sheet terbuka, halaman belakang dikunci (sekali saat buka/tutup
  // saja — bukan tiap sentuhan, jadi tidak ada flash/geter).
  useEffect(() => {
    if (!sheetOpen) return;
    const y = window.scrollY;
    document.body.style.position = "fixed";
    document.body.style.top = `-${y}px`;
    document.body.style.left = "0";
    document.body.style.right = "0";
    return () => {
      document.body.style.position = "";
      document.body.style.top = "";
      document.body.style.left = "";
      document.body.style.right = "";
      window.scrollTo({ top: y, behavior: "instant" });
    };
  }, [sheetOpen]);
  // Saat sheet dibuka: kalau tamu baru saja kirim ucapan, tampilkan semua
  // dan lompat ke bawah (biar dia langsung lihat ucapannya); kalau
  // transisi reveal sudah pernah dimainkan, tampilkan semua langsung
  // tanpa animasi; kalau belum, mulai dari nol — pesan-pesan muncul
  // satu per satu seperti lagi ngechat.
  useEffect(() => {
    if (!sheetOpen) return;
    followRef.current = true;
    if (justSent) {
      hasPlayedRevealRef.current = true;
      setVisibleCount(wishes.length);
      setTyping(false);
      requestAnimationFrame(() =>
        chatRef.current?.scrollTo({ top: chatRef.current.scrollHeight, behavior: "instant" })
      );
    } else if (hasPlayedRevealRef.current) {
      setVisibleCount(wishes.length);
      setTyping(false);
      // Langsung ke chat terbaru (bawah) — seperti buka ulang chat WA.
      followRef.current = true;
      requestAnimationFrame(() =>
        chatRef.current?.scrollTo({ top: chatRef.current.scrollHeight, behavior: "instant" })
      );
    } else {
      hasPlayedRevealRef.current = true;
      setVisibleCount(0);
      setTyping(false);
      requestAnimationFrame(() => chatRef.current?.scrollTo({ top: 0, behavior: "instant" }));
    }
  }, [sheetOpen, justSent, wishes.length]);
  // Reveal satu-per-satu ala chat grup: tiap pesan didahului indikator
  // "mengetik..." sebentar, lalu pesannya muncul. Berjalan otomatis
  // sampai semua tampil. Indikatornya dibiarkan menyala selama reveal
  // (bukan on/off tiap pesan) supaya tidak berkedip.
  useEffect(() => {
    if (!sheetOpen) return;
    if (visibleCount >= wishes.length) {
      setTyping(false);
      return;
    }
    setTyping(true);
    // Jeda ketikan dibuat seperti orang beneran ngetik: 1–1,8 detik per
    // pesan (acak), bukan 550ms yang terasa kecepetan.
    typingTimer.current = window.setTimeout(() => {
      setVisibleCount((n) => Math.min(n + 1, wishes.length));
    }, 1000 + Math.random() * 800);
    return () => {
      if (typingTimer.current) window.clearTimeout(typingTimer.current);
    };
  }, [sheetOpen, visibleCount, wishes.length]);
  // Batalkan reveal yang tertunda saat sheet ditutup.
  useEffect(() => {
    if (sheetOpen) return;
    if (typingTimer.current) window.clearTimeout(typingTimer.current);
    if (autoScrollTimer.current) window.clearTimeout(autoScrollTimer.current);
    autoScrollingRef.current = false;
    setTyping(false);
  }, [sheetOpen]);
  // Ikuti pesan baru seperti lagi ngechat: tiap pesan muncul, daftar
  // bergeser ke atas dan pesan lama ketutup header — kecuali tamu sengaja
  // scroll ke atas untuk membaca, maka auto-follow berhenti sampai dia
  // kembali ke bawah.
  useEffect(() => {
    if (!sheetOpen) return;
    const el = chatRef.current;
    if (!el || !followRef.current) return;
    autoScrollingRef.current = true;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    if (autoScrollTimer.current) window.clearTimeout(autoScrollTimer.current);
    autoScrollTimer.current = window.setTimeout(() => {
      autoScrollingRef.current = false;
    }, 700);
  }, [visibleCount, sheetOpen]);
  useEffect(() => {
    if (ALLOW_MULTIPLE_WISHES) {
      setAlreadySent(false);
      return;
    }
    try {
      setAlreadySent(localStorage.getItem(sentKey) === "1");
    } catch {
      /* abaikan kalau localStorage tidak tersedia */
    }
  }, [sentKey]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!slug || !form.name.trim() || (!ALLOW_MULTIPLE_WISHES && alreadySent)) return;
    // Kehadiran dipilih lewat chip (bukan select required), jadi divalidasi manual.
    if (showRsvp && !form.attendance) {
      setComposerError("Pilih kehadiran dulu ya.");
      return;
    }
    setComposerError(null);
    const hasWish = showWishes && !!form.message.trim();
    const ok = showRsvp
      ? await form.submit(showWishes ? undefined : { customMessage: "" })
      : await form.submit({ skipRsvp: true });
    if (ok) {
      // Selama mode tes: jangan kunci browser — tamu (dan Roar) boleh kirim lagi.
      if (!ALLOW_MULTIPLE_WISHES) {
        setDone(true);
        try {
          localStorage.setItem(sentKey, "1");
        } catch {
          /* abaikan */
        }
        setAlreadySent(true);
      }
      setComposing(false);
      setPickerOpen(false);
      if (hasWish) {
        setJustSent({ name: form.name.trim(), message: form.message.trim() });
        setRefresh((n) => n + 1);
      }
    }
  }

  useEffect(() => {
    if (!slug || !showWishes) return;
    let alive = true;
    fetch(`/api/wishes/public?slug=${encodeURIComponent(slug)}`)
      .then((r) => (r.ok ? r.json() : []))
      .then((rows) => alive && setWishes(Array.isArray(rows) ? rows : []))
      .catch(() => alive && setWishes([]));
    return () => {
      alive = false;
    };
  }, [slug, refresh, showWishes]);

  const sheetChoice = (active: boolean) =>
    `rounded-xl border px-3 py-2 font-system text-[15px] font-semibold transition-colors cursor-pointer ${
      active
        ? "border-(--theme-primary) bg-(--theme-primary) text-white"
        : "border-(--pt-sage) bg-white text-(--theme-text)"
    }`;

  return (
    <section id="pt-rsvp" className="@container relative overflow-hidden bg-[#FDF8EE] px-5 pt-12 pb-12">
      <Reveal className="text-center">
        {/* Layout melingkar ala referensi: gelembung di tengah, 7 hiasan
            mengorbit di sekelilingnya. Tanpa garis lingkaran, tanpa 2 link. */}
        <div className="relative mx-auto h-[520px] w-full max-w-[400px]">
          {/* Gelembung hijau di tengah — ukuran disamakan dengan referensi:
              bubble besar dan dominan, ornamen sekelilingnya juga besar
              (rasio bubble : potret ~3.5:1 seperti contoh). */}
          <div className="absolute top-1/2 left-1/2 w-[280px] -translate-x-1/2 -translate-y-1/2 -rotate-2 rounded-[28px] bg-[#7A8B4F] px-6 py-8 shadow-[0_14px_28px_-12px_rgb(63_74_44/0.55)]">
            <p className="font-marcellus text-[40px] leading-none tracking-[0.08em] text-white">
              {showRsvp ? "RSVP" : t.wishesTitle}
            </p>
            <p className="mx-auto mt-3 font-cormorant text-[16px] leading-relaxed text-white/95 italic">
              {showRsvp ? COPY.rsvp : COPY.wishes} ✨
            </p>
            {/* Ekor gelembung */}
            <span aria-hidden className="absolute -bottom-[7px] left-10 block size-4 rotate-45 bg-[#7A8B4F]" />
          </div>
          {/* Kalender 20 — kiri atas */}
          <span className="float-soft absolute top-[3%] left-[5%]" style={{ animationDuration: "3.8s" }}>
            <Image
              src={ASSETS.rsvp.calendar.src}
              alt="Kalender tanggal 20"
              width={ASSETS.rsvp.calendar.width}
              height={ASSETS.rsvp.calendar.height}
              sizes="80px"
              className="h-20 w-auto -rotate-6 drop-shadow-[0_4px_8px_rgb(63_74_44/0.25)]"
            />
          </span>
          {/* Kue — kanan atas */}
          <span className="float-soft absolute top-[2%] right-[6%]" style={{ animationDuration: "4.3s", animationDelay: "0.7s" }}>
            <Image
              src={ASSETS.rsvp.cake.src}
              alt="Kue pengantin"
              width={ASSETS.rsvp.cake.width}
              height={ASSETS.rsvp.cake.height}
              sizes="64px"
              className="h-16 w-auto rotate-6 drop-shadow-[0_4px_8px_rgb(63_74_44/0.25)]"
            />
          </span>
          {/* Potret pria sweater — kanan atas (pinggir) */}
          <span
            className="float-soft absolute top-[26%] right-0 block size-16 shrink-0 overflow-hidden rounded-full shadow-[0_4px_10px_-4px_rgb(63_74_44/0.4)] ring-2 ring-white"
            style={{ animationDuration: "3.4s", animationDelay: "0.3s" }}
          >
            <Image
              src={ASSETS.rsvp.guests[2].src}
              alt=""
              width={ASSETS.rsvp.guests[2].width}
              height={ASSETS.rsvp.guests[2].height}
              sizes="64px"
              className="h-full w-full object-cover"
            />
          </span>
          {/* Potret wanita — kanan */}
          <span
            className="float-soft absolute top-[54%] right-0 block size-16 shrink-0 overflow-hidden rounded-full shadow-[0_4px_10px_-4px_rgb(63_74_44/0.4)] ring-2 ring-white"
            style={{ animationDuration: "4.1s", animationDelay: "1.1s" }}
          >
            <Image
              src={ASSETS.rsvp.guests[3].src}
              alt=""
              width={ASSETS.rsvp.guests[3].width}
              height={ASSETS.rsvp.guests[3].height}
              sizes="64px"
              className="h-full w-full object-cover"
            />
          </span>
          {/* Party popper — kanan bawah */}
          <span className="float-soft absolute right-[7%] bottom-[5%]" style={{ animationDuration: "3.6s", animationDelay: "0.5s" }}>
            <Image
              src={ASSETS.rsvp.popper.src}
              alt="Party popper"
              width={ASSETS.rsvp.popper.width}
              height={ASSETS.rsvp.popper.height}
              sizes="80px"
              className="h-20 w-auto rotate-12 drop-shadow-[0_4px_8px_rgb(63_74_44/0.25)]"
            />
          </span>
          {/* Potret couple — kiri bawah */}
          <span
            className="float-soft absolute bottom-[6%] left-[6%] block size-16 shrink-0 overflow-hidden rounded-full shadow-[0_4px_10px_-4px_rgb(63_74_44/0.4)] ring-2 ring-white"
            style={{ animationDuration: "4.4s", animationDelay: "0.9s" }}
          >
            <Image
              src={ASSETS.rsvp.guests[1].src}
              alt=""
              width={ASSETS.rsvp.guests[1].width}
              height={ASSETS.rsvp.guests[1].height}
              sizes="64px"
              className="h-full w-full object-cover"
            />
          </span>
          {/* Potret pria keriting — kiri */}
          <span
            className="float-soft absolute top-1/2 left-0 block size-16 shrink-0 overflow-hidden rounded-full shadow-[0_4px_10px_-4px_rgb(63_74_44/0.4)] ring-2 ring-white"
            style={{ animationDuration: "3.9s", animationDelay: "0.2s" }}
          >
            <Image
              src={ASSETS.rsvp.guests[0].src}
              alt=""
              width={ASSETS.rsvp.guests[0].width}
              height={ASSETS.rsvp.guests[0].height}
              sizes="64px"
              className="h-full w-full object-cover"
            />
          </span>
        </div>
      </Reveal>

      {(done || alreadySent) && (
        <ScallopCard className="mt-12">
          <div className="py-2 text-center">
            <CheckCircle2 size={34} fill="currentColor" stroke="white" className="mx-auto text-(--theme-primary)" />
            <p className={`mt-2 text-[32px] text-(--theme-primary) ${SCRIPT}`}>{t.thanks}</p>
            <p className={BODY}>
              {showRsvp && form.attendance === "hadir"
                ? t.received(form.pax, form.eventChoices ? form.events : null)
                : t.wishReceived}
            </p>
            {alreadySent && <p className={`${BODY} mt-1`}>{t.alreadySent}</p>}
            {!alreadySent && (
              <button
                type="button"
                onClick={() => {
                  setDone(false);
                  setSheetOpen(true);
                  setComposing(true);
                }}
                className="mt-3 font-cormorant text-[16px] font-semibold underline underline-offset-4 cursor-pointer"
              >
                {t.again}
              </button>
            )}
          </div>
        </ScallopCard>
      )}

      {/* Satu-satunya jalan masuk ke form sekarang: tombol ini membuka sheet,
          composer template ada di dalamnya. */}
      {(showWishes || showRsvp) && (
        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          className="mt-8 flex w-full items-center gap-3 rounded-[20px] bg-white px-5 py-4 text-left shadow-[0_8px_18px_-10px_rgb(63_74_44/0.45)] ring-1 ring-(--pt-sage)/60 transition-transform active:scale-[0.98]"
        >
          <span className="relative flex size-11 shrink-0 items-center justify-center rounded-full bg-(--theme-primary) text-white">
            <MessageCircle size={22} />
            {showWishes && wishes.length > 0 && (
              <span className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-60" />
                <span className="relative inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 font-cormorant text-[11px] leading-none font-bold text-white ring-2 ring-white">
                  {wishes.length}
                </span>
              </span>
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-cormorant text-[19px] leading-tight font-bold text-(--theme-text)">
              {showWishes ? "Ucapan & Doa" : "Konfirmasi Kehadiran"}
            </span>
            <span className="block truncate font-cormorant text-[15px] leading-snug text-(--theme-muted)">
              {showWishes
                ? latestWish
                  ? `${latestWish.name}: ${latestWish.message}`
                  : "Belum ada ucapan — jadilah yang pertama mengirim doa!"
                : "Isi kehadiranmu lewat chat di sini"}
            </span>
          </span>
          <ChevronRight size={22} className="shrink-0 text-(--theme-muted)" />
        </button>
      )}
      {mounted &&
        createPortal(
          <AnimatePresence>
            {sheetOpen && (
              <motion.div
                key="backdrop"
                className="fixed inset-0 z-[70] bg-black/50"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setSheetOpen(false)}
              />
            )}
            {sheetOpen && (
              <motion.div
                key="sheet"
                role="dialog"
                aria-modal="true"
                aria-label="Ucapan dan doa tamu"
                className="fixed inset-x-0 bottom-0 z-[71] mx-auto flex h-[100dvh] w-full max-w-[480px] flex-col overflow-hidden bg-[#EFEAE3] shadow-2xl"
                style={paletteVars() as CSSProperties}
                initial={{ y: "100%" }}
                animate={{ y: 0 }}
                exit={{ y: "100%" }}
                transition={{ type: "spring", stiffness: 320, damping: 32 }}
              >
                <div className="flex items-center gap-3 bg-(--theme-primary) px-4 pt-3 pb-3 text-white">
                  <button
                    type="button"
                    aria-label="Tutup"
                    onClick={() => setSheetOpen(false)}
                    className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white/15"
                  >
                    <X size={20} />
                  </button>
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/20">
                    <MessageCircle size={20} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-system text-[17px] leading-tight font-bold">
                      Ucapan &amp; Doa
                    </span>
                    <span className="block font-system text-[12px] leading-tight text-white/85">
                      {wishes.length} ucapan dari tamu
                    </span>
                  </span>
                  {visibleCount < wishes.length && (
                    <button
                      type="button"
                      onClick={() => {
                        if (typingTimer.current) window.clearTimeout(typingTimer.current);
                        setVisibleCount(wishes.length);
                        setTyping(false);
                        followRef.current = true;
                      }}
                      className="shrink-0 rounded-full bg-white/15 px-3 py-1.5 font-system text-[12px] font-bold text-white"
                    >
                      Lewati
                    </button>
                  )}
                </div>
                <div
                  ref={chatRef}
                  onScroll={(e) => {
                    // Scroll dari kode (smooth scrollTo) diabaikan; scroll
                    // dari jari tamu yang menjauh dari bawah mematikan
                    // auto-follow, kembali ke bawah menyalakannya lagi.
                    if (autoScrollingRef.current) return;
                    const el = e.currentTarget;
                    followRef.current =
                      el.scrollTop + el.clientHeight >= el.scrollHeight - 120;
                  }}
                  className="chat-scroll wa-doodle-bg flex-1 overflow-y-auto overscroll-contain px-3 pt-4 pb-4"
                >
                  {orderedWishes.slice(0, visibleCount).map((w, i) => {
                    const mine = !!justSent && w.name === justSent.name && w.message === justSent.message;
                    const day = formatDate(w.createdAt, "D MMMM YYYY");
                    const prevDay =
                      i > 0 ? formatDate(orderedWishes[i - 1].createdAt, "D MMMM YYYY") : null;
                    return (
                      <div key={w.id || i}>
                        {day !== prevDay && (
                          <div className="my-3 flex justify-center">
                            <span className="rounded-full bg-white/80 px-3 py-1 font-system text-[11px] font-semibold tracking-wide text-(--theme-muted) shadow-sm">
                              {day}
                            </span>
                          </div>
                        )}
                        <motion.div
                          initial={{ opacity: 0, y: 14, scale: 0.98 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          transition={{ duration: 0.3, ease: "easeOut" }}
                          className={`mb-2 flex ${mine ? "justify-end" : "justify-start"}`}
                        >
                          <div
                            className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 shadow-[0_2px_6px_rgb(63_74_44/0.18)] ${
                              mine ? "rounded-br-[4px] bg-[#D9FDD3]" : "rounded-tl-[4px] bg-white"
                            }`}
                          >
                            {!mine && (
                              <p
                                className="font-system text-[14px] leading-tight font-bold"
                                style={{ color: nameColor(w.name) }}
                              >
                                {w.name}
                              </p>
                            )}
                            <p className="font-system text-[15px] leading-snug whitespace-pre-line wrap-break-word text-(--theme-text)">
                              {w.message}
                            </p>
                            {w.sticker && stickerSrc(w.sticker) && (
                              <span className="mt-2 flex justify-center">
                                <Image
                                  src={stickerSrc(w.sticker)!}
                                  alt=""
                                  width={96}
                                  height={96}
                                  className="h-20 w-auto"
                                />
                              </span>
                            )}
                            <div className="mt-1 flex items-end justify-between gap-2">
                              {w.attendance ? (
                                <span
                                  className={`flex items-center gap-1 font-system text-[11px] leading-none font-semibold ${
                                    w.attendance === "hadir" ? "text-[#2E7D32]" : "text-(--theme-muted)"
                                  }`}
                                >
                                  {w.attendance === "hadir" ? <Check size={11} /> : <X size={11} />}
                                  {w.attendance === "hadir" ? "Hadir" : "Tidak hadir"}
                                  {w.attendance === "hadir" && typeof w.pax === "number" && w.pax > 1
                                    ? ` · ${w.pax} tamu`
                                    : ""}
                                </span>
                              ) : (
                                <span />
                              )}
                              <span
                                className={`shrink-0 font-system text-[11px] leading-none ${
                                  mine ? "text-[#4A7A3A]" : "text-(--theme-muted)"
                                }`}
                              >
                                {dayjs(w.createdAt).format("HH:mm")}
                              </span>
                            </div>
                            {w.replies?.map((r) => (
                              <p
                                key={r.id}
                                className="mt-2 rounded-xl bg-black/[0.04] px-3 py-2 font-system text-[13px] leading-snug wrap-break-word"
                              >
                                <span className="font-bold">{r.name}</span> {r.message}
                              </p>
                            ))}
                          </div>
                        </motion.div>
                      </div>
                    );
                  })}
                  {typing && (
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="mb-2 flex justify-start"
                    >
                      <div className="flex items-center gap-1.5 rounded-2xl rounded-tl-[4px] bg-white px-4 py-3.5 shadow-[0_2px_6px_rgb(63_74_44/0.18)]">
                        {[0, 1, 2].map((d) => (
                          <span
                            key={d}
                            className="size-2 animate-bounce rounded-full bg-(--theme-muted)"
                            style={{ animationDelay: `${d * 150}ms` }}
                          />
                        ))}
                      </div>
                    </motion.div>
                  )}
                </div>
                {done || alreadySent ? (
                  <div className="flex items-center justify-center gap-2 border-t border-(--pt-sage) bg-white px-4 py-3.5 shadow-[0_-8px_20px_-8px_rgb(63_74_44/0.25)]">
                    <CheckCircle2 size={18} className="shrink-0 text-(--theme-primary)" />
                    <p className="font-system text-[14px] font-semibold text-(--theme-muted)">
                      {t.wishReceived}
                    </p>
                  </div>
                ) : composing ? (
                  <form
                    onSubmit={onSubmit}
                    className="max-h-[46dvh] shrink-0 overflow-y-auto border-t border-(--pt-sage) bg-white px-4 pb-3 shadow-[0_-8px_20px_-8px_rgb(63_74_44/0.25)]"
                  >
                    <div className="sticky top-0 z-10 -mx-4 flex items-center justify-between border-b border-(--pt-sage)/50 bg-white px-4 pt-3 pb-2.5">
                      <p className="font-system text-[15px] font-bold text-(--theme-text)">Tulis ucapan</p>
                      <button
                        type="button"
                        aria-label="Tutup"
                        onClick={() => {
                          setComposing(false);
                          setPickerOpen(false);
                        }}
                        className="grid size-8 cursor-pointer place-items-center rounded-full bg-black/[0.04] text-(--theme-muted)"
                      >
                        <X size={16} />
                      </button>
                    </div>
                    <div className="space-y-3.5">
                      <div>
                        <label htmlFor="sheet-nama" className={SHEET_LABEL}>
                          {t.nameLabel}
                        </label>
                        <input
                          id="sheet-nama"
                          aria-label={t.nameLabel}
                          required
                          autoFocus
                          value={form.name}
                          onChange={(e) => form.setName(e.target.value)}
                          placeholder={t.name}
                          className={SHEET_INPUT}
                        />
                      </div>
                      {showRsvp && (
                        <div>
                          <span className={SHEET_LABEL}>{t.attendance}</span>
                          <div className="mt-1 grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                form.setAttendance("hadir");
                                setComposerError(null);
                              }}
                              className={sheetChoice(form.attendance === "hadir")}
                            >
                              Hadir
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                form.setAttendance("tidak");
                                setComposerError(null);
                              }}
                              className={sheetChoice(form.attendance === "tidak")}
                            >
                              Belum Dapat Hadir
                            </button>
                          </div>
                        </div>
                      )}
                      {showRsvp && form.attendance === "hadir" && (
                        <>
                          {form.eventChoices && (
                            <div>
                              <span className={SHEET_LABEL}>{t.events}</span>
                              <div className="mt-1 flex flex-wrap gap-2">
                                {form.eventChoices.map((ev) => (
                                  <button
                                    key={ev}
                                    type="button"
                                    onClick={() => form.toggleEvent(ev)}
                                    className={sheetChoice(form.events.includes(ev))}
                                  >
                                    {ev}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                          <div>
                            <span className={SHEET_LABEL}>{t.paxLabel}</span>
                            <div className="mt-1 flex items-center justify-between rounded-xl border border-(--pt-sage) bg-white px-2 py-1.5">
                              <button
                                type="button"
                                aria-label="Kurangi jumlah tamu"
                                disabled={form.pax <= 1}
                                onClick={() => form.setPax(Math.max(1, form.pax - 1))}
                                className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-full border border-(--pt-sage) bg-white text-(--theme-text) transition-opacity disabled:cursor-default disabled:opacity-30"
                              >
                                <Minus size={16} />
                              </button>
                              <span className="font-system text-[16px] font-bold text-(--theme-text)">
                                {form.pax}{" "}
                                <span className="text-[13px] font-semibold text-(--theme-muted)">orang</span>
                              </span>
                              <button
                                type="button"
                                aria-label="Tambah jumlah tamu"
                                disabled={form.pax >= form.maxPax}
                                onClick={() => form.setPax(Math.min(form.maxPax, form.pax + 1))}
                                className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-full border border-(--pt-sage) bg-white text-(--theme-text) transition-opacity disabled:cursor-default disabled:opacity-30"
                              >
                                <Plus size={16} />
                              </button>
                            </div>
                          </div>
                        </>
                      )}
                      {showWishes && (
                        <div>
                          <label htmlFor="sheet-pesan" className={SHEET_LABEL}>
                            {t.messageLabel}
                          </label>
                          <textarea
                            id="sheet-pesan"
                            aria-label={t.messageLabel}
                            rows={3}
                            value={form.message}
                            onChange={(e) => form.setMessage(e.target.value)}
                            placeholder={showRsvp ? COPY.wishes : t.message}
                            required={!showRsvp}
                            className={`${SHEET_INPUT} resize-none`}
                          />
                        </div>
                      )}
                      {form.sticker && stickerSrc(form.sticker) && (
                        <div className="flex items-center gap-2 rounded-xl bg-(--theme-surface) px-3 py-2">
                          <Image
                            src={stickerSrc(form.sticker)!}
                            alt=""
                            width={40}
                            height={40}
                            className="size-10 object-contain"
                          />
                          <span className="flex-1 font-system text-[13px] text-(--theme-muted)">
                            Stiker terpilih
                          </span>
                          <button
                            type="button"
                            onClick={() => form.setSticker("")}
                            aria-label="Hapus stiker pilihan"
                            className="grid size-8 cursor-pointer place-items-center rounded-full bg-white text-(--theme-text)"
                          >
                            <X size={15} />
                          </button>
                        </div>
                      )}
                      {(composerError || form.error) && (
                        <p className="font-system text-[13px] font-semibold text-(--theme-primary)">
                          {composerError || form.error}
                        </p>
                      )}
                      {pickerOpen && (
                        <div className="rounded-2xl bg-white p-3 shadow-[0_16px_32px_-12px_rgb(63_74_44/0.45)] ring-1 ring-(--pt-sage)/60">
                          <p className="font-system text-[14px] font-bold text-(--theme-text)">
                            Pilih stiker untuk ucapanmu
                          </p>
                          <div className="mt-2 grid max-h-44 grid-cols-4 gap-2 overflow-y-auto pr-1">
                            {allStickers().map((s) => (
                              <button
                                key={s.key}
                                type="button"
                                onClick={() => form.setSticker(s.key)}
                                aria-label={s.label}
                                title={s.label}
                                className={`grid aspect-square cursor-pointer place-items-center rounded-xl bg-(--theme-surface) p-1.5 ${
                                  form.sticker === s.key
                                    ? "ring-2 ring-(--theme-primary)"
                                    : "ring-1 ring-(--pt-sage)/50"
                                }`}
                              >
                                <Image
                                  src={s.src}
                                  alt={s.label}
                                  width={52}
                                  height={52}
                                  className="h-full w-full object-contain"
                                />
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setPickerOpen((o) => !o)}
                          aria-expanded={pickerOpen}
                          aria-label="Pilih stiker"
                          className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-full bg-black/[0.04] text-(--theme-primary)"
                        >
                          <Smile size={20} />
                        </button>
                        <span className="flex-1 font-system text-[12px] leading-snug text-(--theme-muted)">
                          Pesanmu terkirim sebagai ucapan di grup ini.
                        </span>
                        <button
                          type="submit"
                          disabled={form.submitting}
                          aria-label="Kirim ucapan"
                          className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full bg-(--theme-primary) text-white shadow-[0_6px_14px_-6px_rgb(63_74_44/0.6)] transition-transform active:scale-[0.97] disabled:opacity-60"
                        >
                          <Send size={20} />
                        </button>
                      </div>
                    </div>
                  </form>
                ) : (
                  <div className="flex items-center gap-2 border-t border-(--pt-sage) bg-white px-3 py-2.5 shadow-[0_-8px_20px_-8px_rgb(63_74_44/0.25)]">
                    <button
                      type="button"
                      aria-label="Pilih stiker"
                      onClick={() => {
                        setComposing(true);
                        setPickerOpen(true);
                      }}
                      className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-full bg-black/[0.04] text-(--theme-primary)"
                    >
                      <Smile size={20} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setComposing(true)}
                      className="min-w-0 flex-1 cursor-pointer rounded-full bg-[#F0F0F0] px-4 py-2.5 text-left font-system text-[15px] text-(--theme-muted)"
                    >
                      Tulis ucapan...
                    </button>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </section>
  );
}

/* ---------- Tanda Kasih ---------- */

/** Chip emas ala kartu bank. */
function ChipIcon({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 48 36" className={className}>
      <defs>
        <linearGradient id="giftChipGold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#EFD688" />
          <stop offset="55%" stopColor="#C9A227" />
          <stop offset="100%" stopColor="#F2DA8A" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="46" height="34" rx="7" fill="url(#giftChipGold)" stroke="#A8842A" />
      <path d="M1 12H47M1 24H47M16 1V35M32 1V35" stroke="#A8842A" strokeWidth="1" fill="none" />
      <rect x="16" y="12" width="16" height="12" rx="2.5" fill="none" stroke="#A8842A" />
    </svg>
  );
}

/** Gelombang contactless ))) */
function ContactlessIcon({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 28" className={className} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
      <path d="M4 8Q9 14 4 20" />
      <path d="M9 4Q16 14 9 24" />
      <path d="M14 1Q21 14 14 27" />
    </svg>
  );
}

/** Pita kado pink bergaris emas. */
function BowIcon({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 44 32" className={className}>
      <path d="M20 18l-5 11 6-2 1 3 1-3 6 2-5-11z" fill="#F6C6D8" stroke="#C9A227" strokeWidth="1" strokeLinejoin="round" />
      <path d="M22 15C15 5 6 3 6 11c0 8 8 10 16 4Z" fill="#F6C6D8" stroke="#C9A227" strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M22 15c7-10 16-12 16-4 0 8-8 10-16 4Z" fill="#F6C6D8" stroke="#C9A227" strokeWidth="1.2" strokeLinejoin="round" />
      <rect x="19" y="12" width="6" height="6" rx="2" fill="#F6C6D8" stroke="#C9A227" strokeWidth="1.2" />
    </svg>
  );
}

function GiftCard({
  label,
  name,
  value,
  copy,
  small = false,
  qr,
  className = "",
}: {
  label: string;
  name?: string;
  value: string;
  copy: string;
  small?: boolean;
  qr?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  const [zoom, setZoom] = useState(false);
  const copyBtn = (
    <button
      type="button"
      onClick={() =>
        navigator.clipboard.writeText(copy).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        })
      }
      className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-(--theme-surface) px-4 py-2 font-cormorant text-[16px] leading-none font-bold text-(--theme-text) ring-1 ring-(--theme-accent)"
    >
      {copied ? <CheckCircle2 size={15} fill="currentColor" stroke="white" /> : <Copy size={15} />}
      {copied ? ID.gift.copied : ID.gift.copy}
    </button>
  );

  if (qr) {
    // Kartu QRIS: kode QR di kiri + nama merchant di kanan, ketuk untuk perbesar.
    return (
      <div
        className={`relative overflow-hidden rounded-[20px] bg-[#FBF7EC] text-left shadow-[0_10px_22px_-12px_rgb(63_74_44/0.55)] ring-1 ring-(--pt-sage)/40 ${className}`}
      >
        <div aria-hidden className="h-7" style={GINGHAM} />
        <div className="flex h-[calc(100%-28px)] flex-col justify-between px-5 pt-2.5 pb-4">
          <div className="flex items-center justify-between gap-3">
            <p className="font-cormorant text-[15px] font-semibold uppercase tracking-[0.16em] text-(--theme-primary)">
              Scan untuk berbagi kasih
            </p>
            <p className="font-cormorant text-[26px] leading-none font-semibold text-(--theme-text)">{label}</p>
          </div>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setZoom(true)}
              aria-label={ID.gift.zoomQris}
              className="block shrink-0 cursor-zoom-in bg-white p-1 ring-1 ring-(--pt-sage)/60"
            >
              <Image src={qr} alt="QRIS" width={140} height={140} className="size-[140px]" />
            </button>
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-[0.18em] text-(--theme-text)">Atas Nama</p>
              {name && <p className="mt-0.5 font-cormorant text-[19px] leading-snug">{name}</p>}
              <p className="mt-2 font-cormorant text-[15px] font-semibold text-(--theme-muted)">Ketuk untuk perbesar</p>
            </div>
          </div>
        </div>
        {zoom && <Lightbox src={qr} alt="QRIS" onClose={() => setZoom(false)} />}
      </div>
    );
  }

  if (small) {
    // Kartu kirim kado: pita + nama penerima + alamat, semburat pink di sudut.
    return (
      <div
        className={`relative overflow-hidden rounded-[20px] text-left shadow-[0_10px_22px_-12px_rgb(63_74_44/0.55)] ring-1 ring-(--pt-sage)/40 ${className}`}
        style={{
          background:
            "radial-gradient(130% 110% at 100% 100%, rgb(246 198 216 / 0.55), transparent 55%), #FBF7EC",
        }}
      >
        <div aria-hidden className="h-7" style={GINGHAM} />
        <div className="flex h-[calc(100%-28px)] flex-col justify-between px-5 pt-3.5 pb-5">
          <div className="flex items-start justify-between gap-3">
            <p className="pt-1 font-cormorant text-[15px] font-semibold uppercase tracking-[0.16em] text-(--theme-primary)">
              {label}
            </p>
            <BowIcon className="h-7 w-10 shrink-0 -rotate-3" />
          </div>
          <div>
            {name && <p className="font-cormorant text-[26px] leading-tight font-semibold">{name}</p>}
            <p className="mt-1 font-cormorant text-[19px] leading-snug whitespace-pre-line wrap-break-word">
              {value}
            </p>
          </div>
          <div className="flex items-end justify-between gap-3">
            <p className="pb-1 text-[10px] uppercase tracking-[0.18em] text-(--theme-text)">Alamat Pengiriman</p>
            {copyBtn}
          </div>
        </div>
      </div>
    );
  }

  // Kartu rekening ala kartu bank: chip emas + nomor + pemegang kartu.
  return (
    <div className={`relative overflow-hidden rounded-[20px] bg-[#FBF7EC] text-left shadow-[0_10px_22px_-12px_rgb(63_74_44/0.55)] ring-1 ring-(--pt-sage)/40 ${className}`}>
      <div aria-hidden className="h-7" style={GINGHAM} />
      <div className="flex h-[calc(100%-28px)] flex-col justify-between px-5 pt-3.5 pb-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ChipIcon className="h-9 w-12 shrink-0" />
            <ContactlessIcon className="h-6 w-5 shrink-0 text-(--theme-text)" />
          </div>
          <p className="font-cormorant text-[26px] leading-none font-semibold text-(--theme-text)">{label}</p>
        </div>
        <p className="font-cormorant text-[28px] leading-none font-semibold tracking-[0.03em] text-(--theme-text) tabular-nums wrap-break-word">
          {value}
        </p>
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-[0.18em] text-(--theme-text)">Card Holder</p>
            {name && <p className="mt-0.5 truncate font-cormorant text-[20px] leading-tight">{name}</p>}
          </div>
          {copyBtn}
        </div>
      </div>
    </div>
  );
}

/** Tumpukan kartu ala cards-stack-slider (UI Initiative): kartu depan penuh,
    tetangga mengintip di atas/bawah, geser ke atas/bawah untuk ganti kartu. */
function GiftStack({
  cards,
}: {
  cards: { label: string; name?: string; value: string; copy: string; small?: boolean; qr?: string }[];
}) {
  const n = cards.length;
  const [index, setIndex] = useState(0);
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startY = useRef(0);
  const PEEK = 80;
  const CARD_H = 250;

  const go = (d: number) => setIndex((i) => (i + d + n) % n);
  const rel = (i: number) => {
    let r = (i - index) % n;
    if (r > n / 2) r -= n;
    if (r < -n / 2) r += n;
    return r;
  };

  return (
    <div className="mt-6">
      <div
        role="region"
        aria-label="Kartu rekening — geser ke atas atau bawah"
        className="relative mx-auto w-full max-w-[420px] touch-none select-none"
        style={{ height: CARD_H + PEEK * 2 }}
        onPointerDown={(e) => {
          if (e.button !== 0 || (e.target as HTMLElement).closest("button")) return;
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          startY.current = e.clientY;
          setDragging(true);
        }}
        onPointerMove={(e) => {
          if (!dragging) return;
          setDragY(e.clientY - startY.current);
        }}
        onPointerUp={() => {
          if (!dragging) return;
          setDragging(false);
          if (dragY < -60) go(1);
          else if (dragY > 60) go(-1);
          setDragY(0);
        }}
        onPointerCancel={() => {
          setDragging(false);
          setDragY(0);
        }}
      >
        {cards.map((c, i) => {
          const r = rel(i);
          const hidden = Math.abs(r) > 1;
          return (
            <div
              key={`${c.label}-${i}`}
              className="absolute inset-x-0"
              style={{
                height: CARD_H,
                top: PEEK + r * PEEK + (dragging ? dragY * (r === 0 ? 1 : 0.35) : 0),
                zIndex: r === 0 ? 30 : r === -1 ? 20 : 10,
                opacity: hidden ? 0 : 1,
                transform: `scale(${r === 0 ? 1 : 0.985})`,
                transition: dragging
                  ? "none"
                  : "top 380ms cubic-bezier(0.16, 1, 0.3, 1), opacity 380ms, transform 380ms cubic-bezier(0.16, 1, 0.3, 1)",
                pointerEvents: r === 0 ? "auto" : "none",
              }}
            >
              <GiftCard {...c} className="h-full" />
            </div>
          );
        })}
      </div>
      <div className="mt-3 flex items-center justify-center gap-3">
        <button
          type="button"
          aria-label="Kartu sebelumnya"
          onClick={() => go(-1)}
          className="grid size-8 cursor-pointer place-items-center rounded-full bg-white text-(--theme-muted) ring-1 ring-(--pt-sage)/60"
        >
          <ChevronUp size={16} />
        </button>
        <p className="font-cormorant text-[15px] font-semibold text-(--theme-muted)">
          {index + 1} dari {n} · geser ke atas / bawah
        </p>
        <button
          type="button"
          aria-label="Kartu berikutnya"
          onClick={() => go(1)}
          className="grid size-8 cursor-pointer place-items-center rounded-full bg-white text-(--theme-muted) ring-1 ring-(--pt-sage)/60"
        >
          <ChevronDown size={16} />
        </button>
      </div>
    </div>
  );
}

export function GiftSection({
  gifts,
  qrisPhoto,
  giftAddress,
  giftReceiver,
}: {
  gifts?: { bank: string; accountNumber: string; accountName?: string }[];
  qrisPhoto?: string;
  giftAddress?: string;
  giftReceiver?: string;
}) {
  const accounts = (gifts ?? []).filter((g) => g.accountNumber?.trim());
  const address = giftAddress?.trim();
  // Urutan kartu (Roar 2026-11-26): 1 QRIS, 2 BCA Rikky, 3 Kirim Kado, 4 BCA Dinda.
  const rikky = accounts.find((g) => g.accountName?.includes("Rikky"));
  const dinda = accounts.find((g) => g.accountName?.includes("Dinda"));
  const others = accounts.filter((g) => g !== rikky && g !== dinda);
  const toCard = (g: { bank: string; accountNumber: string; accountName?: string }) => ({
    label: g.bank,
    name: g.accountName,
    value: g.accountNumber,
    copy: g.accountNumber,
    small: false,
  });
  const cards = [
    ...(qrisPhoto
      ? [
          {
            label: "QRIS",
            name: "BARADE DESIGN - ART",
            value: "",
            copy: "",
            small: false,
            qr: qrisPhoto,
          },
        ]
      : []),
    ...(rikky ? [toCard(rikky)] : []),
    ...(address
      ? [
          {
            label: ID.gift.sendTo,
            name: giftReceiver?.trim() || ID.gift.address,
            value: address,
            copy:
              "Penerima:\nDinda Intan Pratiwi\nNo Hp : Tanya Pengantin\n\nRT.010/002\nDusun Krajan Wetan\nKel/Des Mojosari, Kec. Sumbersuko, Lumajang, Jawa Timur 67316",
            small: true,
          },
        ]
      : []),
    ...(dinda ? [toCard(dinda)] : []),
    ...others.map(toCard),
  ];
  if (accounts.length === 0 && !address && !qrisPhoto) return null;

  return (
    <section id="pt-gift" className="@container relative bg-(--pt-leaf) px-6 pt-10 pb-12 text-center">
      <Reveal>
        <SectionTitle>{COPY.giftTitle}</SectionTitle>
        <p className={`mx-auto mt-3 max-w-80 ${BODY}`}>{COPY.gift}</p>
      </Reveal>
      {cards.length === 1 ? (
        <Reveal className="mt-6">
          <GiftCard {...cards[0]} />
        </Reveal>
      ) : (
        <GiftStack cards={cards} />
      )}
    </section>
  );
}

/* ---------- Penutup ---------- */

/** Garis tepi piring bergelombang untuk badge "Thank You!" */
const BADGE_PATH = (() => {
  const pts: string[] = [];
  for (let i = 0; i < 360; i++) {
    const a = (i / 360) * Math.PI * 2;
    const r = 49 - 3 * (1 - Math.abs(Math.sin(12 * a)));
    pts.push(`${(50 + r * Math.cos(a)).toFixed(2)} ${(50 + r * Math.sin(a)).toFixed(2)}`);
  }
  return `M${pts.join("L")}Z`;
})();

function Sparkle({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 10 10" className={`fill-current ${className}`}>
      <path d="M5 0C5.4 3.2 6.8 4.6 10 5 6.8 5.4 5.4 6.8 5 10 4.6 6.8 3.2 5.4 0 5 3.2 4.6 4.6 3.2 5 0z" />
    </svg>
  );
}

export function ClosingSection({
  first,
  second,
  isMuslimGreeting,
  hashtag,
}: {
  first: string;
  second: string;
  isMuslimGreeting?: boolean;
  hashtag?: string;
}) {
  const tag = hashtag?.trim().replace(/^#/, "");
  const { poses, teacup } = ASSETS;

  return (
    <section
      id="pt-closing"
      style={GRASS}
      className="@container relative flex min-h-dvh flex-col overflow-hidden px-5 pt-12 lg:[[data-phone-frame]_&]:min-h-[844px]"
    >
      <div className="flex flex-1 flex-col justify-center">
      <Drop className="relative z-10 mx-auto w-[68cqw]" tilt={-3}>
        <div className="relative aspect-square">
          <svg
            aria-hidden
            viewBox="0 0 100 100"
            className="absolute inset-0 size-full drop-shadow-[0_12px_16px_rgb(0_0_0/0.3)]"
          >
            <path d={BADGE_PATH} style={{ fill: "var(--pt-pale)" }} stroke="var(--pt-sage)" strokeWidth="0.8" />
            <circle cx="50" cy="50" r="40.5" style={{ fill: "var(--theme-surface)" }} />
            <circle
              cx="50" cy="50" r="40.5" fill="none" stroke="var(--theme-accent)" strokeWidth="2.4"
              strokeDasharray="0.1 3.6" strokeLinecap="round"
            />
            <circle cx="50" cy="50" r="37" fill="none" stroke="var(--theme-accent)" strokeOpacity="0.5" strokeWidth="0.4" />
          </svg>
          <div className="absolute inset-[21%] flex flex-col items-center justify-center text-center">
            <p className={`text-[13cqw] leading-[0.9] font-bold text-(--theme-text) ${HAND}`}>
              <span className="relative">
                <Sparkle className="absolute top-[30%] -left-[22%] size-[2.6cqw] text-(--theme-accent)" />
                {COPY.thanksA}
              </span>
              <br />
              <span className="relative">
                {COPY.thanksB}
                <Sparkle className="absolute top-[34%] -right-[32%] size-[3.4cqw] text-(--theme-accent)" />
                <Sparkle className="absolute top-[40%] -left-[34%] size-[2cqw] text-(--theme-accent)" />
              </span>
            </p>
            <p className={`mt-[6%] text-[2.2cqw] leading-relaxed text-(--theme-text)/80 ${LABEL} tracking-[0.12em]`}>
              {COPY.thanksNote}
            </p>
          </div>
        </div>
        <Art art="flowers" className="top-[6%] -left-[14%] w-[30%]" delay={0.5} />
        <Art art="flowers" className="top-[6%] -right-[14%] w-[30%]" delay={0.5} flip />
        <Art art="rosebud" className="-bottom-[5%] left-[35%] w-[30%]" delay={0.8} />
      </Drop>

      <div className="relative mt-[6cqw] flex items-start">
        <Drop className="relative z-10 mt-[8cqw] w-[38cqw] shrink-0" tilt={-6} delay={0.4}>
          <Polaroid src={poses[poses.length - 1].src} alt={`${first} & ${second}`} />
        </Drop>
        <Drop className="relative -ml-[4cqw] min-w-0 flex-1" tilt={2} delay={0.6}>
          <div className="bg-white px-[6cqw] pt-[6cqw] pb-[5cqw] text-center shadow-[0_10px_18px_-8px_rgb(0_0_0/0.45)]">
            <p className="font-cormorant text-[14px] leading-snug text-(--theme-text)">{COPY.closing}</p>
            {isMuslimGreeting !== false && (
              <p className="mt-2 font-cormorant text-[14px] leading-snug font-semibold text-(--theme-text) italic">
                {ID.closing.wassalam}
              </p>
            )}
            <p className={`mt-3 text-[min(7.5cqw,26px)] text-(--theme-muted) wrap-break-word ${SCRIPT}`}>
              {first} &amp; {second}
            </p>
            {tag && (
              <p className="mt-1 font-marcellus text-[10px] tracking-[0.12em] text-(--theme-accent) wrap-break-word">
                #{tag}
              </p>
            )}
          </div>
        </Drop>
      </div>
      </div>

      <Drop className="absolute bottom-[20cqw] -left-[6cqw] w-[30cqw]" tilt={-8} delay={0.9}>
        <Image
          src={teacup.src}
          alt=""
          width={teacup.width}
          height={teacup.height}
          sizes="140px"
          className="h-auto w-full drop-shadow-[0_10px_12px_rgb(0_0_0/0.3)]"
        />
      </Drop>
      <Art art="orchid" className="-right-[1cqw] bottom-[20cqw] z-20 w-[11cqw]" delay={1} />
      <footer className="relative z-10 -mx-5 mt-10 overflow-hidden rounded-t-[28px] bg-(--theme-surface) shadow-[0_-8px_18px_-10px_rgb(63_74_44/0.25)]">
        <div aria-hidden className="h-3" style={GINGHAM} />
        <p className="px-5 pt-4 pb-6 text-center font-cormorant text-[13px] leading-snug text-(--theme-text)">
          Dibuat dengan ♥ untuk momen yang tak terlupakan.
        </p>
      </footer>
    </section>
  );
}
