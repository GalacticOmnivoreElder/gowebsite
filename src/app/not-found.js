import Link from "next/link";

export default function NotFound() {
  return (
    <section aria-labelledby="missing-page-title" className="container flex min-h-[65vh] items-center px-6 py-16">
      <div className="mx-auto w-full max-w-2xl border-l-2 border-primary pl-6 sm:pl-10">
        <p className="font-mono text-sm text-muted-foreground">404 / Galactic Omnivore</p>
        <h1 id="missing-page-title" className="mt-4 text-4xl font-bold tracking-tight sm:text-6xl">
          Page not found
        </h1>
        <p className="mt-4 max-w-prose text-base text-muted-foreground">
          This link may be out of date. Head back to the homepage or explore projects from the community.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Link href="/" className="inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-5 font-medium text-primary-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-4">
            Go to homepage
          </Link>
          <Link href="/projects" className="inline-flex min-h-11 items-center justify-center rounded-md border border-input px-5 font-medium hover:underline focus-visible:outline-2 focus-visible:outline-offset-4">
            Browse projects
          </Link>
        </div>
      </div>
    </section>
  );
}
