import FeatureUnavailable from "@/components/admin/FeatureUnavailable";

export const metadata = { title: "Feature unavailable" };

export default async function FeatureUnavailablePage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string }>;
}) {
  const { from } = await searchParams;
  const fromLabel = from ? decodeURIComponent(from) : null;
  return (
    <FeatureUnavailable
      description={
        fromLabel
          ? `The page you tried to open (${fromLabel}) is not included in your current subscription or has been disabled for this business. Existing data is preserved. Contact your platform administrator if you need access.`
          : undefined
      }
    />
  );
}
