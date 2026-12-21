import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeft, Clock, Calendar, Info } from "lucide-react"
import { getArticleBySlug, getRelatedArticles } from "@/data/news"

export default async function NewsDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const article = getArticleBySlug(slug)
  if (!article) notFound()

  const related = getRelatedArticles(slug, 3)

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <Link
        href="/news"
        className="inline-flex items-center gap-2 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to News
      </Link>

      <article className="surface-card p-6 md:p-10 space-y-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-mono font-semibold uppercase tracking-wider px-3 py-0.5 rounded-full bg-primary text-primary-foreground">
            {article.category}
          </span>
          <span className="inline-flex items-center gap-1 text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-secondary text-muted-foreground">
            <Info className="h-3 w-3" /> Sample Demonstration Article
          </span>
        </div>

        <h1 className="text-2xl md:text-4xl font-bold tracking-tight leading-tight text-foreground">
          {article.title}
        </h1>

        <p className="text-base text-muted-foreground leading-relaxed border-l-2 border-border pl-4">
          {article.summary}
        </p>

        <div className="flex flex-wrap items-center justify-between gap-4 py-4 border-y border-border text-xs">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-full bg-secondary border border-border flex items-center justify-center font-bold">
              {article.author.initials}
            </div>
            <div>
              <p className="font-semibold text-foreground">{article.author.name}</p>
              <p className="text-[11px] text-muted-foreground">{article.author.role}</p>
            </div>
          </div>

          <div className="flex items-center gap-4 font-mono text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5" />
              {new Date(article.publishedAt).toLocaleDateString("en-US", {
                month: "long",
                day: "numeric",
                year: "numeric",
              })}
            </span>
            <span className="flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5" />
              {article.readingTimeMinutes} min read
            </span>
          </div>
        </div>

        <div className="space-y-4 text-[15px] leading-relaxed text-foreground/90">
          {article.content.map((paragraph, idx) => (
            <p key={idx}>{paragraph}</p>
          ))}
        </div>

        <div className="pt-4 border-t border-border flex flex-wrap gap-2">
          {article.tags.map((tag) => (
            <span
              key={tag}
              className="text-[11px] font-mono px-2.5 py-1 rounded-full bg-secondary text-muted-foreground"
            >
              #{tag}
            </span>
          ))}
        </div>
      </article>

      {/* Related Articles */}
      {related.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-bold uppercase tracking-[0.1em] text-muted-foreground">
            Related Briefings
          </h2>
          <div className="grid sm:grid-cols-3 gap-4">
            {related.map((item) => (
              <Link
                key={item.slug}
                href={`/news/${item.slug}`}
                className="surface-card surface-card-interactive p-4 space-y-2"
              >
                <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-full bg-secondary text-muted-foreground">
                  {item.category}
                </span>
                <h3 className="text-sm font-bold leading-snug line-clamp-2">{item.title}</h3>
                <p className="text-[11px] font-mono text-muted-foreground">
                  {item.readingTimeMinutes} min read
                </p>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
