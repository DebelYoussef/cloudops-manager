import { Suspense } from "react";
import ServerDetail from "./server-detail";

export default function ServerPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <p role="status" className="text-sm text-muted-foreground">
          Loading server details...
        </p>
      }
    >
      <ServerDetail params={params} />
    </Suspense>
  );
}
