import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ImpactMetrics } from "@/components/impact/ImpactMetrics";

export function StatsPreview() {
  return (
    <section id="go-in-numbers" aria-labelledby="go-numbers-heading" className="bg-black px-4 py-16 text-white sm:px-6 md:py-24">
      <div className="mx-auto max-w-7xl">
        <h2 id="go-numbers-heading" className="mb-8 text-3xl font-bold sm:text-4xl">GO in numbers</h2>
        <ImpactMetrics />
        <div className="mt-8">
          <Button asChild size="lg"><Link href="/impact">Read our story &amp; public pitch</Link></Button>
        </div>
      </div>
    </section>
  );
}
