export interface FflSummary {
  ffl_key: string;
  license_type: string;
  license_name: string;
  business_name: string | null;
  street: string;
  city: string;
  state: string;
  zip: string;
  phone: string | null;
  /** "zip" means the distance is approximate. */
  location_precision: "address" | "zip";
  distance_mi: number;
}

const LICENSE_TYPE_LABELS: Record<string, string> = {
  "01": "Dealer",
  "07": "Manufacturer",
};

export function FflCard({ ffl }: { ffl: FflSummary }) {
  const isApproximate = ffl.location_precision === "zip";
  return (
    <div className="bg-card border border-ink/10 p-5">
      <p className="font-mono text-xs uppercase tracking-wider text-ink/50">
        {LICENSE_TYPE_LABELS[ffl.license_type] ?? `Type ${ffl.license_type}`}
        <span
          className="text-brand"
          title={isApproximate ? "Approximate, based on ZIP code" : undefined}
        >
          {" "}
          · {isApproximate && "~"}
          {ffl.distance_mi.toFixed(1)} mi
        </span>
      </p>
      <h3 className="mt-2 font-bold text-lg leading-tight break-words">
        {ffl.business_name ?? ffl.license_name}
      </h3>
      {ffl.business_name && ffl.business_name !== ffl.license_name && (
        <p className="mt-1 text-xs text-muted-foreground break-words">{ffl.license_name}</p>
      )}
      <p className="mt-3 text-sm break-words">
        {ffl.street}
        <br />
        {ffl.city}, {ffl.state} {ffl.zip.slice(0, 5)}
      </p>
      {ffl.phone && (
        <a
          href={`tel:+1${ffl.phone}`}
          className="mt-3 inline-block font-mono text-sm hover:text-brand transition-colors"
        >
          {ffl.phone.replace(/^(\d{3})(\d{3})(\d{4})$/, "($1) $2-$3")}
        </a>
      )}
    </div>
  );
}
