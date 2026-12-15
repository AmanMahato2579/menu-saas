import Link from "next/link";
import { Button } from "@/components/ui/button";
import { QrCode, Utensils, BarChart3, Smartphone, ArrowRight } from "lucide-react";
import { BrandMark } from "@/components/admin/BrandMark";
import { BRAND } from "@/lib/brand-config";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur-sm">
        <div className="mx-auto max-w-[1200px] px-6 py-4 flex items-center justify-between gap-4">
          <Link href="/" aria-label={`${BRAND.name} home`} className="rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <BrandMark wordmarkClassName="text-foreground" />
          </Link>
          <Link href="/login">
            <Button variant="outline" className="h-11">
              Log in
            </Button>
          </Link>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 brand-gradient opacity-[0.07]" aria-hidden="true" />
        <div className="mx-auto max-w-[1200px] px-6 py-20 md:py-28 relative">
          <div className="max-w-3xl">
            <p className="inline-flex items-center gap-2 rounded-full bg-muted px-4 py-2 text-sm font-medium text-primary-text mb-6 border border-border">
              <span className="w-1.5 h-1.5 rounded-full bg-[#7C3AED]" aria-hidden="true" />
              Built for service businesses in Nepal
            </p>
            <h1 className="font-heading text-[36px] leading-[1.15] md:text-[56px] font-semibold tracking-tight text-foreground mb-6">
              Digitalization,{" "}
              <span className="text-primary-text">made simple.</span>
            </h1>
            <p className="text-base md:text-lg text-muted-foreground max-w-2xl mb-10 leading-relaxed">
              {BRAND.name} helps your business go digital with a website and simple tools for
              order tracking, booking, and QR menu ordering. Clear for your customers, easy for your team.
            </p>
            <div className="flex flex-col sm:flex-row gap-4">
              <Link href="/login">
                <Button size="lg" className="w-full sm:w-auto">
                  Get started
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Button>
              </Link>
              <a href="#features">
                <Button size="lg" variant="outline" className="w-full sm:w-auto">
                  See how it works
                </Button>
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="mx-auto max-w-[1200px] px-6 py-16 md:py-24">
        <div className="max-w-2xl mb-12">
          <p className="text-sm font-medium text-primary-text mb-3">What you get</p>
          <h2 className="font-heading text-[28px] md:text-[40px] font-semibold text-foreground mb-4">
            Simple tools that save you time
          </h2>
          <p className="text-muted-foreground text-base leading-relaxed">
            Everything your team needs to take orders, track bookings, and keep customers updated — without the phone calls.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {[
            { icon: QrCode, title: "QR ordering", desc: "Each table gets its own QR code. Customers scan, browse, and order from their phone." },
            { icon: Utensils, title: "Menu control", desc: "Add categories, items, photos, and offers. Update your menu in one place." },
            { icon: Smartphone, title: "No app needed", desc: "Customers order from any phone browser. Nothing to download." },
            { icon: BarChart3, title: "Live tracking", desc: "See new orders and bookings as they come in. Keep your team in sync." },
          ].map(({ icon: Icon, title, desc }) => (
            <div key={title} className="rounded-[16px] border border-border bg-card p-6">
              <div className="w-11 h-11 rounded-full bg-muted flex items-center justify-center mb-4 text-primary-text">
                <Icon className="w-5 h-5" aria-hidden="true" />
              </div>
              <h3 className="font-heading font-semibold text-lg mb-2 text-foreground">{title}</h3>
              <p className="text-muted-foreground text-sm leading-relaxed">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* CTA band (one accent per page / final CTA) */}
      <section className="mx-auto max-w-[1200px] px-6 pb-16 md:pb-24">
        <div className="brand-gradient rounded-[16px] px-8 py-12 md:py-16 text-white flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
          <div>
            <h2 className="font-heading text-[28px] md:text-[40px] font-semibold mb-3">Ready to go digital?</h2>
            <p className="text-white/85 text-base max-w-xl leading-relaxed">
              Set up your menu and start taking orders with a simple QR code.
            </p>
          </div>
          <Link href="/login" className="shrink-0">
            <Button size="lg" variant="secondary" className="bg-white text-[#12123A] hover:bg-[#F5F3FF]">
              Open your dashboard
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Button>
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border py-8">
        <div className="mx-auto max-w-[1200px] px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-muted-foreground">
          <div className="flex items-center gap-2">
            <BrandMark showWordmark={false} iconClassName="h-7 w-7" />
            <span>© {new Date().getFullYear()} {BRAND.name}</span>
          </div>
          <p>{BRAND.tagline}</p>
        </div>
      </footer>
    </div>
  );
}
