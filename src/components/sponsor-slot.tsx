import sponsor from "@/data/sponsor.json";

export function SponsorSlot() {
  const external = /^https?:\/\//.test(sponsor.href);
  return (
    <a
      href={sponsor.href}
      {...(external && { target: "_blank", rel: "sponsored noopener noreferrer" })}
      className="flex items-center gap-3 rounded-xl bg-brand-soft p-4 active:opacity-80"
    >
      <span className="shrink-0 rounded border border-brand px-1.5 py-0.5 text-xs font-semibold text-brand">광고</span>
      <span className="min-w-0">
        <strong className="block text-sm">{sponsor.title}</strong>
        <span className="mt-0.5 block text-xs text-muted">{sponsor.description}</span>
      </span>
    </a>
  );
}
