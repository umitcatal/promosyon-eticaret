import { formatPrice } from "@/lib/format";

export function PriceLabel({
  min,
  max,
  baseMin,
  baseMax,
}: {
  min: number | null;
  max: number | null;
  baseMin?: number | null;
  baseMax?: number | null;
}) {
  const minLabel = formatPrice(min);
  const maxLabel = formatPrice(max);
  const priceLabel =
    minLabel && maxLabel && minLabel !== maxLabel
      ? `${minLabel} – ${maxLabel}`
      : minLabel;

  const baseMinLabel = formatPrice(baseMin);
  const baseMaxLabel = formatPrice(baseMax);
  const baseLabel =
    baseMinLabel && baseMaxLabel && baseMinLabel !== baseMaxLabel
      ? `${baseMinLabel} – ${baseMaxLabel}`
      : baseMinLabel;
  const hasDiscount =
    baseMin !== null &&
    baseMin !== undefined &&
    min !== null &&
    baseMin > min;
  const percent = hasDiscount
    ? Math.round((1 - min! / baseMin!) * 100)
    : null;

  if (priceLabel) {
    return (
      <div>
        {hasDiscount && baseLabel ? (
          <p className="font-display text-xs font-medium tabular-nums text-ink-muted line-through decoration-ink-muted/70">
            {baseLabel}
          </p>
        ) : null}
        <p className="flex items-baseline gap-1.5 font-display text-[15px] font-semibold tabular-nums text-ink">
          <span>{priceLabel}</span>
          {hasDiscount && percent !== null ? (
            <span className="rounded-sm bg-brand-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-tight text-brand-700">
              %{percent}
            </span>
          ) : null}
        </p>
      </div>
    );
  }

  return (
    <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brass-700 underline decoration-brass-300 decoration-1 underline-offset-4">
      Teklif İste
    </p>
  );
}
