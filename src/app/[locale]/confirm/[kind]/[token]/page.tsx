import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import ConfirmReservation from "@/components/confirm-reservation";
import PublicNav from "@/components/public-nav";
import { isConfirmKind, loadConfirmation } from "@/lib/reservation-confirm-flow";

// Always rendered per request: it reads a private token and the live booking status.
export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ locale: string; kind: string; token: string }>;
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
  const { locale, kind, token } = await params;
  if (!isConfirmKind(kind)) {
    notFound();
  }

  setRequestLocale(locale);
  // Opening the page only reads. The booking changes when staff press the button.
  const result = await loadConfirmation(kind, token);

  return (
    <>
      <PublicNav />
      <main id="main-content" className="site-shell confirm-shell">
        <ConfirmReservation
          kind={kind}
          token={token}
          initialState={result.state}
          initialSummary={result.summary}
        />
      </main>
    </>
  );
}
