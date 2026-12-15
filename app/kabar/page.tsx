import type { Metadata } from "next";
import { getWeddingData } from "@/lib/wedding/settings";
import { resolveGuestName } from "@/lib/wedding/guests";
import { Wedding } from "@/components/wedding/wedding";

const SITE_URL = "https://dinda-rikky.love";
// 5 foto Prawed untuk thumbnail OG — sama seperti halaman utama,
// dipilih acak per tamu (hash nama).
const OG_IMAGES = [
  "/assets/illustrations/gallery-1.webp",
  "/assets/illustrations/gallery-2.webp",
  "/assets/illustrations/gallery-3.webp",
  "/assets/illustrations/gallery-4.webp",
  "/assets/illustrations/gallery-5.webp",
];

function pickOgImage(seed?: string | null): string {
  if (!seed) return OG_IMAGES[Math.floor(Math.random() * OG_IMAGES.length)];
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return OG_IMAGES[h % OG_IMAGES.length];
}

// Link khusus buat teman (/kabar?to=Nama): HANYA metadata preview-nya
// yang beda — kabar bahagia + mohon doa restu, bukan mengundang hadir.
// Isi undangannya persis sama seperti halaman utama.
export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ to?: string }>;
}): Promise<Metadata> {
  const { to } = await searchParams;
  const guest = resolveGuestName(to);
  const title = guest ? `Halo, ${guest}! Ada Kabar Bahagia` : "Kabar Bahagia Dinda & Rikky";
  const description =
    "Dinda & Rikky bermaksud melangsungkan akad nikah pada Minggu, 20 Desember 2026, secara intimate bersama keluarga terdekat. Mohon doa restunya ya!";
  const url = to ? `${SITE_URL}/kabar?to=${encodeURIComponent(to)}` : `${SITE_URL}/kabar`;
  const ogImage = pickOgImage(to);
  return {
    metadataBase: new URL(SITE_URL),
    title,
    description,
    openGraph: {
      title,
      description,
      url,
      siteName: "Kabar Bahagia Dinda & Rikky",
      images: [{ url: ogImage, width: 1080, height: 1935, alt: "Dinda & Rikky" }],
      locale: "id_ID",
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [ogImage],
    },
  };
}

// Halaman /kabar: undangan yang sama persis, metadata preview khusus teman.
export default async function KabarPage({
  searchParams,
}: {
  searchParams: Promise<{ to?: string }>;
}) {
  const { to } = await searchParams;
  const data = await getWeddingData();
  return <Wedding data={data} guestName={to} />;
}
