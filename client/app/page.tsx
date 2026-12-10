import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Check, Gift, ScanLine, Sparkles } from "lucide-react";
import { BrandLockup } from "@/components/brand";
import { LandingParticles } from "@/components/landing-particles";
import { buttonVariants } from "@/components/ui/button";
import { FaqAccordion } from "@/components/faq-accordion";
import { landingFaq } from "@/lib/landing-faq";
import { LandingAccountMenu } from "@/components/landing-account-menu";
import { getMe } from "@/app/b/actions";
import { getSessionToken, verifySession } from "@/lib/auth/session";
import { isChristmasSeason } from "@/lib/helpers/seasonal";
import { cn } from "@/lib/helpers/utils";
import { ChristmasLights, HangingLights } from "@/components/christmas/christmas-lights";
import { ChristmasTree } from "@/components/christmas/christmas-tree";
import { GiftBox } from "@/components/christmas/gift-box";
import { SantaHat } from "@/components/christmas/santa-hat";
import styles from "./landing.module.css";

export const metadata: Metadata = {
  title: "Bonus Bissen · Dale a tus clientes una razón para volver",
  description:
    "Creá tu programa de puntos y recompensas con Bonus Bissen. Tu marca, tus premios y una nueva razón para que tus clientes vuelvan. Conocé la demo.",
};

const steps = [
  {
    icon: Sparkles,
    title: "Tu negocio, tu programa",
    description: "Personalizá tu espacio y elegí cómo se suman los puntos. Vos ponés las reglas.",
  },
  {
    icon: ScanLine,
    title: "Cada visita suma",
    description: "Tus clientes se suman y acumulan puntos. Todo en un lugar, sin tarjetas de papel.",
  },
  {
    icon: Gift,
    title: "Un motivo para volver",
    description: "Ofrecé recompensas que les den ganas de regresar. Ellos eligen por cuál canjear.",
  },
];

// Only routes that exist in this app; no legal or social pages are published yet.
const footerColumns: { title: string; links: { label: string; href: string; external?: boolean }[] }[] = [
  {
    title: "Producto",
    links: [
      { label: "Qué es", href: "#que-es" },
      { label: "Cómo funciona", href: "#como-funciona" },
      { label: "Descubrir negocios", href: "/descubrir" },
      { label: "Probar la demo gratis", href: "https://demo.bonusbissen.store", external: true },
    ],
  },
  {
    title: "Clientes",
    links: [
      { label: "Ingresar", href: "/sign-in" },
      { label: "Crear cuenta", href: "/sign-up" },
    ],
  },
  {
    title: "Negocios",
    links: [
      { label: "Registrar mi negocio", href: "/onboarding" },
      { label: "Ingresar al panel", href: "/d/sign-in" },
    ],
  },
];

const contacts = [
  {
    label: "WhatsApp",
    value: "+54 9 3462 38-6099",
    href: "https://api.whatsapp.com/send?phone=5493462386099&text=Hola,%20me%20gustaría%20saber%20más%20sobre%20BonusBissen.",
    icon: "/whatsapp.svg",
  },
  { label: "Instagram", value: "@glauxlabsstudio", href: "https://www.instagram.com/glauxlabsstudio", icon: "/instagram.svg" },
  { label: "Email", value: "info@glauxlabs.studio", href: "mailto:info@glauxlabs.studio", icon: "/gmail.svg" },
];

const contactHighlights = [
  "Respondemos dentro de las 48 horas hábiles.",
  "Te pasamos una propuesta concreta, a tu medida.",
  "Te acompañamos durante todo el proyecto.",
];

const footerLink =
  "inline-flex items-center gap-1 rounded text-sm text-foreground/70 transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

const primaryCta = buttonVariants({
  className: "h-12 gap-2 rounded-2xl px-6 text-base font-semibold",
});

export default async function HomePage() {
  // Same check as app/descubrir/layout.tsx: only a verified customer session shows the account menu.
  const session = await verifySession(await getSessionToken());
  const me = session ? await getMe() : null;
  const user = me?.ok ? me.data : null;
  // Seasonal decorations (Dec 8 – Jan 6, Argentine date). Landing only, for now.
  const christmas = isChristmasSeason();

  return (
    // The landing is designed on the dark "abismo" palette, whatever theme the visitor picked.
    <div data-theme="abismo" className={cn(styles.landing, "relative")}>
      {christmas ? <TopLights /> : null}
      <a
        href="#contenido"
        className="sr-only z-50 rounded-lg bg-foreground p-3 text-background focus:not-sr-only focus:absolute focus:left-4 focus:top-4"
      >
        Saltar al contenido
      </a>

      <header className={cn("mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-6 sm:px-10", christmas && "pt-10")}>
        <Link
          href="/"
          aria-label="Bonus Bissen, inicio"
          className="rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
        >
          <BrandLockup size="sm" markAccessory={christmas ? <SantaHat /> : undefined} />
        </Link>
        <nav aria-label="Navegación principal" className="flex items-center gap-5 sm:gap-8">
          <a href="#que-es" className="hidden text-sm text-foreground/70 transition-colors hover:text-foreground sm:inline">
            Qué es
          </a>
          <a href="#como-funciona" className="hidden text-sm text-foreground/70 transition-colors hover:text-foreground sm:inline">
            Cómo funciona
          </a>
          <a href="#preguntas-frecuentes" className="hidden text-sm text-foreground/70 transition-colors hover:text-foreground sm:inline">
            Preguntas frecuentes
          </a>
          {user ? (
            <LandingAccountMenu user={user} />
          ) : (
            <Link href="/sign-in" className={buttonVariants({ variant: "outline", className: "h-10 rounded-full px-4" })}>
              Ingresar
            </Link>
          )}
        </nav>
      </header>

      <main id="contenido">
        <section
          aria-labelledby="hero-title"
          className="relative isolate z-10 flex min-h-[min(760px,85dvh)] items-center overflow-hidden"
        >
          {/* No built-in glow: it stops at the hero's edge. The primary band's blend rises into the hero instead. */}
          <LandingParticles glow={false} />
          <div className="relative z-10 mx-auto w-full max-w-4xl px-6 py-24 text-center sm:px-10 sm:py-32">
            <p className="mb-7 text-xs font-semibold uppercase tracking-[0.22em] text-primary">Grandes vínculos. Pequeñas recompensas.</p>
            <h1 id="hero-title" className="text-5xl leading-[1.04] font-semibold tracking-[-0.055em] text-balance sm:text-7xl lg:text-8xl">
              Que vuelvan por vos.
              <br />
              <span className="text-primary">Y por algo más.</span>
            </h1>
            <p className="mx-auto mt-7 max-w-lg text-lg leading-relaxed text-pretty text-foreground/70 sm:text-xl">
              Convertí cada visita en puntos y cada recompensa en una razón para volver. Un programa de fidelización con tu marca.
            </p>
            <div className="mt-10 flex flex-col items-stretch justify-center gap-3 min-[400px]:flex-row min-[400px]:items-center">
              <Link href="/onboarding" className={primaryCta}>
                Empezá con tu negocio <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
              <a
                href="https://demo.bonusbissen.store"
                className={buttonVariants({ variant: "outline", className: "h-12 rounded-2xl px-6 text-base" })}
              >
                Explorá la demo
              </a>
            </div>
            <p className="mt-5 text-sm text-foreground/55">Tu marca. Tus puntos. Tus recompensas.</p>
          </div>
        </section>

        <section aria-labelledby="about-title" className={`${styles.primaryBand} text-background`}>
          {/* The anchor sits on the content, not the section, so "Qué es" lands on the text instead of the fade. */}
          <div id="que-es" className="mx-auto grid scroll-mt-12 max-w-6xl gap-10 px-6 pb-20 sm:px-10 sm:pb-28 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-16">
            <div className="max-w-xl">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-background/70">Qué es Bonus Bissen</p>
              <h2 id="about-title" className="mt-4 text-3xl font-semibold tracking-[-0.04em] text-balance sm:text-5xl">
                Un programa de fidelización con tu marca.
              </h2>
            </div>
            <div className="space-y-5 text-lg leading-relaxed text-background/85">
              <p>
                Bonus Bissen es un sistema de puntos y recompensas para comercios locales: bares, cafeterías, panaderías, librerías y cualquier negocio que
                quiera reconocer a quienes vuelven. Tus clientes se afilian desde el celular, suman puntos en cada compra y los canjean por los premios que
                vos elegís.
              </p>
              <p>
                Nuestro objetivo es que fidelizar deje de ser cosa de grandes cadenas: sin tarjetas de papel ni sistemas complicados, con un panel simple
                para tu equipo y una experiencia cuidada para tus clientes. Cada visita cuenta, y cada recompensa es una razón más para volver.
              </p>
            </div>
          </div>
        </section>

        <section id="como-funciona" aria-labelledby="steps-title" className={`${styles.lower} scroll-mt-8 border-b border-white/10`}>
          <div className="mx-auto max-w-6xl px-6 py-20 sm:px-10 sm:py-28">
            <div className="max-w-xl">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-foreground/50">Simple, de principio a fin</p>
              <h2 id="steps-title" className="mt-4 text-3xl font-semibold tracking-[-0.04em] text-balance sm:text-5xl">
                Cuidá a quienes te eligen.
              </h2>
              <p className="mt-5 text-lg leading-relaxed text-foreground/65">
                Vos te ocupás de darles una buena experiencia. Bonus Bissen te ayuda a reconocer cada visita.
              </p>
            </div>
            <ol className="mt-12 grid gap-4 md:grid-cols-3">
              {steps.map(({ icon: Icon, title, description }, index) => (
                <li key={title} className="relative rounded-[28px] border border-white/10 bg-white/2.5 p-7 sm:p-8">
                  {christmas ? <StepCardLights index={index} /> : null}
                  <div className="mb-9 flex items-center justify-between">
                    <span className="grid size-11 place-items-center rounded-2xl border border-primary/20 bg-primary/10 text-primary">
                      <Icon aria-hidden="true" className="size-5" />
                    </span>
                    <span className="text-xs tracking-widest text-foreground/40">0{index + 1}</span>
                  </div>
                  <h3 className="text-xl font-semibold tracking-tight">{title}</h3>
                  <p className="mt-3 text-base leading-relaxed text-foreground/65">{description}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="preguntas-frecuentes" aria-labelledby="faq-title" className={`${styles.lower} scroll-mt-8 border-b border-white/10`}>
          <div className="mx-auto max-w-3xl px-6 py-20 sm:px-10 sm:py-28">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-foreground/50">Preguntas frecuentes</p>
            <h2 id="faq-title" className="mt-4 mb-10 text-3xl font-semibold tracking-[-0.04em] text-balance sm:text-5xl">
              Lo que suelen preguntarnos.
            </h2>
            <div className="relative">
              {christmas ? (
                <>
                  <ChristmasLights bulbs={7} edge="left" className="absolute inset-y-4 -left-9 hidden lg:block" />
                  <ChristmasLights bulbs={7} edge="right" offset={1} className="absolute inset-y-4 -right-9 hidden lg:block" />
                </>
              ) : null}
              <FaqAccordion items={landingFaq} />
            </div>
          </div>
        </section>

        <section aria-labelledby="contact-title" className={cn(styles.closing, christmas && "relative overflow-hidden")}>
          {christmas ? <ContactTopLights /> : null}
          <div className="relative mx-auto max-w-6xl px-6 py-20 sm:py-28">
            <div className="grid gap-10 lg:grid-cols-2 lg:items-center lg:gap-16">
              <div>
                <p className="flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.2em] text-brand-ink">
                  <span aria-hidden="true" className="h-px w-10 bg-brand" />
                  Contacto
                </p>

                <h2 id="contact-title" className="mt-5 text-4xl font-semibold tracking-[-0.045em] text-balance sm:text-5xl">
                  ¿Tenés alguna consulta?
                </h2>

                <p className="mt-5 max-w-md text-lg leading-relaxed text-foreground/65">Escribinos por el canal que prefieras y te respondemos.</p>

                <ul className="mt-8 flex flex-col gap-3">
                  {contactHighlights.map((text) => (
                    <li key={text} className="flex items-start gap-3 text-foreground/65">
                      <span
                        aria-hidden="true"
                        className="grid size-8 shrink-0 place-items-center rounded-sm border border-brand/30 bg-brand/15 text-brand-ink"
                      >
                        <Check className="size-4" />
                      </span>
                      <span className="pt-1">{text}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* In season the cards make room on top for the tree and presents that stand on them. */}
              <div className={cn("relative flex flex-col gap-3", christmas && "pt-32 sm:pt-42 lg:pt-52")}>
                {christmas ? <ContactCardsDecorations /> : null}
                {contacts.map((c) => (
                  <Link
                    key={c.href}
                    href={c.href}
                    className="group relative flex items-center gap-4 rounded-sm border border-border bg-card p-4 transition-colors hover:border-brand/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                  >
                    <span className="grid size-14 shrink-0 place-items-center rounded-sm bg-brand/15">
                      <img src={c.icon} alt="" aria-hidden="true" className="size-6" />
                    </span>

                    <span className="flex min-w-0 flex-col gap-1">
                      <span className="font-semibold text-foreground">{c.label}</span>
                      <span className="wrap-break-word text-foreground/65">{c.value}</span>
                    </span>

                    <ArrowUpRight
                      aria-hidden="true"
                      className="ml-auto size-5 shrink-0 text-foreground/50 transition-colors group-hover:text-brand-ink"
                    />
                  </Link>
                ))}
                {christmas ? <ContactCardsStrands /> : null}
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/10">
        <div className="mx-auto flex max-w-6xl flex-col gap-12 px-6 py-14 sm:px-10 lg:flex-row lg:justify-between lg:gap-16 lg:py-16">
          <div className="space-y-5">
            <BrandLockup size="sm" />
            <p className="text-sm text-foreground/50">© {new Date().getFullYear()} Bonus Bissen. Todos los derechos reservados.</p>
            <a
              href="https://glauxlabs.studio/"
              className="group flex w-fit items-center gap-2.5 rounded-lg text-sm text-foreground/50 transition-colors hover:text-foreground/80 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
            >
              {/* The owl's navy strokes disappear on the dark landing, so it sits on a light tile. */}
              <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-foreground">
                <img src="/glaux-logo.svg" alt="" aria-hidden="true" className="size-6" />
              </span>
              <span>
                Software desarrollado por{" "}
                <span className="font-medium text-foreground/80 underline-offset-4 group-hover:text-foreground group-hover:underline">Glaux Labs</span>
              </span>
            </a>
          </div>

          <nav aria-label="Pie de página" className="grid grid-cols-2 gap-x-8 gap-y-10 sm:grid-cols-3 sm:gap-x-16">
            {footerColumns.map(({ title, links }) => (
              <div key={title}>
                <h2 className="text-sm font-semibold text-foreground">{title}</h2>
                <ul className="mt-4 space-y-3">
                  {links.map(({ label, href, external }) => (
                    <li key={label}>
                      {external ? (
                        <a href={href} className={footerLink}>
                          {label} <ArrowUpRight aria-hidden="true" className="size-3.5" />
                        </a>
                      ) : href.startsWith("#") ? (
                        <a href={href} className={footerLink}>
                          {label}
                        </a>
                      ) : (
                        <Link href={href} className={footerLink}>
                          {label}
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>
      </footer>
    </div>
  );
}

/* ---------- Seasonal (Christmas) decorations ---------- */

/** Lights across a full-width edge: fewer bulbs on phones so the scallops don't bunch up. */
function Garland({ mobileBulbs, desktopBulbs, className }: { mobileBulbs: number; desktopBulbs: number; className: string }) {
  return (
    <>
      <ChristmasLights bulbs={mobileBulbs} className={cn("absolute sm:hidden", className)} />
      <ChristmasLights bulbs={desktopBulbs} className={cn("absolute hidden sm:block", className)} />
    </>
  );
}

/** The page's top edge: a full-width string, with strands dangling and swaying from it near both sides. */
function TopLights() {
  return (
    <>
      <Garland mobileBulbs={9} desktopBulbs={26} className="inset-x-0 top-0 z-20" />
      <HangingLights bulbs={3} sway swayDuration={3.8} offset={1} className="absolute top-0 left-[1.5%] z-20 hidden sm:block" />
      <HangingLights bulbs={4} sway swayDuration={4.6} swayDelay={2} offset={2} className="absolute top-0 right-[1.5%] z-20 hidden sm:block" />
      {/* Strands cross the logo and navigation on phones (outer ones) and below xl (inner ones). */}
      <HangingLights bulbs={6} sway swayDuration={5.2} swayDelay={1} swayAngle={3} className="absolute top-0 left-[5%] z-20 hidden xl:block" />
      <HangingLights bulbs={5} sway swayDuration={4.1} swayDelay={3} swayAngle={4} offset={1} className="absolute top-0 right-[5%] z-20 hidden xl:block" />
    </>
  );
}

/**
 * A different string on each "Cómo funciona" card: down the left side, along the top with strands hanging
 * below, down the right side. The strands only show side by side (md+): stacked, they'd cover the next card.
 * The side strings sit inside the page's 24px gutter on phones so they never overflow it.
 */
function StepCardLights({ index }: { index: number }) {
  if (index === 0) return <ChristmasLights bulbs={5} edge="left" className="absolute inset-y-8 -left-1" />;
  if (index === 2) return <ChristmasLights bulbs={5} edge="right" offset={2} className="absolute inset-y-8 -right-1" />;
  return (
    <>
      <ChristmasLights bulbs={6} offset={1} className="absolute inset-x-8 -top-1.5" />
      <HangingLights bulbs={3} sway swayDuration={3.6} className="absolute top-full left-1/4 hidden -translate-x-1/2 md:block" />
      <HangingLights bulbs={2} sway swayDuration={4.3} swayDelay={1.2} offset={1} className="absolute top-full left-1/2 hidden -translate-x-1/2 md:block" />
      <HangingLights bulbs={3} sway swayDuration={3.9} swayDelay={2.4} offset={2} className="absolute top-full left-3/4 hidden -translate-x-1/2 md:block" />
    </>
  );
}

/**
 * The contact section's top edge: a string across the container's width with a swaying strand at each end.
 * The strands stay short so they end above the "Contacto" eyebrow.
 */
function ContactTopLights() {
  return (
    <>
      <Garland mobileBulbs={7} desktopBulbs={18} className="inset-x-6 top-0 sm:inset-x-[10%]" />
      <HangingLights bulbs={3} sway swayDuration={4.4} className="absolute top-0 left-[10%] hidden -translate-x-1/2 sm:block" />
      <HangingLights bulbs={3} sway swayDuration={3.7} swayDelay={1.5} offset={2} className="absolute top-0 right-[10%] hidden translate-x-1/2 sm:block" />
    </>
  );
}

/**
 * The tree and presents stand on the top edge of the first contact card, at its right end, in the room the
 * cards column makes for them (its top padding matches the tree's height: it is 1.29 times as tall as wide).
 * On large screens a string also runs down the outer side of the cards.
 */
function ContactCardsDecorations() {
  return (
    <>
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 flex h-32 items-end justify-end pr-4 sm:h-42 sm:pr-6 lg:h-52">
        <GiftBox box="#d4822b" ribbon="#f0e5d9" className="w-8 sm:w-11 lg:w-13" />
        <GiftBox box="#f0e5d9" ribbon="#d4822b" className="-ml-1 w-6 sm:w-8" />
        <ChristmasTree className="-ml-2 w-24 sm:w-32 lg:w-40" />
        <GiftBox box="#2a2522" ribbon="#d4822b" className="-ml-3 w-9 sm:-ml-4 sm:w-12 lg:w-14" />
      </div>
      <ChristmasLights bulbs={6} edge="right" offset={1} className="absolute -right-6 bottom-2 top-54 hidden lg:block" />
    </>
  );
}

/** Strands hanging from the bottom of the last contact card into the section's bottom padding. */
function ContactCardsStrands() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-full">
      <HangingLights bulbs={2} sway swayDuration={3.9} className="absolute top-0 left-[22%] -translate-x-1/2" />
      <HangingLights bulbs={3} sway swayDuration={4.6} swayDelay={1.4} offset={1} className="absolute top-0 left-1/2 hidden -translate-x-1/2 sm:block" />
      <HangingLights bulbs={2} sway swayDuration={3.5} swayDelay={2.6} offset={2} className="absolute top-0 left-[78%] -translate-x-1/2" />
    </div>
  );
}
