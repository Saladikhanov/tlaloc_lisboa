import { NextIntlClientProvider, hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import DocumentShell from "@/components/document-shell";
import SiteFooter from "@/components/site-footer";
import Snowfall from "@/components/snowfall";
import { lisbonToday, visibleClosures } from "@/lib/closure-rules";
import { listClosuresForPages } from "@/lib/closure-store";
import { routing } from "@/i18n/routing";
import { getPublicWhatsappNumber } from "@/lib/tutorial-settings-store";

export const revalidate = 60;
export const dynamicParams = false;

type Props = {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
};

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export default async function LocaleLayout({ children, params }: Props) {
  const { locale } = await params;

  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);
  const today = lisbonToday();
  const [messagesModule, tNav, whatsappNumber, closures] = await Promise.all([
    import(`../../../messages/${locale}.json`),
    getTranslations({ locale, namespace: "Nav" }),
    getPublicWhatsappNumber(),
    listClosuresForPages(today),
  ]);
  // Snow on every public page while a Christmas closure is announced or running.
  const isChristmas = visibleClosures(closures, today).some((closure) => closure.reason === "christmas");
  const messages = messagesModule.default;

  return (
    <DocumentShell lang={locale}>
      <NextIntlClientProvider locale={locale} messages={messages}>
        <a className="skip-link" href="#main-content">
          {tNav("skip")}
        </a>
        {children}
        {isChristmas ? <Snowfall /> : null}
        <SiteFooter whatsappNumber={whatsappNumber} />
      </NextIntlClientProvider>
    </DocumentShell>
  );
}
