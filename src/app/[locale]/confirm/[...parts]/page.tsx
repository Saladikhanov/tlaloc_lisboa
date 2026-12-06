import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import ConfirmReservation from "@/components/confirm-reservation";
import PublicNav from "@/components/public-nav";
import { loadConfirmation } from "@/lib/reservation-confirm-flow";

// Always rendered per request: it reads a private token and the live booking status.
export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ locale: string; parts: string[] }>;
};

// Generic head only: no booking data, not indexed, no referrer (the token is in the URL).
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "ConfirmPage" });
  return {
    title: { absolute: t("metaTitle") },
    robots: { index: false, follow: false },
    referrer: "no-referrer",
  };
}

export default async function ConfirmReservationPage({ params }: Props) {
  const { locale, parts } = await params;
  // Links are /confirm/<token>. Links sent before the two booking flows were merged carry a
  // "v1" or "v2" segment first; that segment is ignored.
  const hasLegacyPrefix = parts.length === 2 && (parts[0] === "v1" || parts[0] === "v2");
  if (parts.length !== 1 && !hasLegacyPrefix) {
    notFound();
  }
  const token = parts[parts.length - 1];

  setRequestLocale(locale);
  // Opening the page only reads. The booking changes when staff press the button.
  const result = await loadConfirmation(token);

  return (
    <>
      <PublicNav />
      <main id="main-content" className="site-shell confirm-shell">
        <ConfirmReservation
          token={token}
          initialState={result.state}
          initialSummary={result.summary}
        />
      </main>
    </>
  );
}
