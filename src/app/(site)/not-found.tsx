import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="container-x py-24 text-center">
      <title>Page not found | TTBooking.in</title>
      <p className="eyebrow">404</p>
      <h1 className="mt-2 text-4xl font-bold">Page not found</h1>
      <p className="mt-3 text-muted">The page you are looking for doesn&apos;t exist or has moved.</p>
      <div className="mt-8 flex justify-center gap-3"><Button asChild><Link href="/">Go home</Link></Button><Button asChild variant="outline"><Link href="/fleet">View fleet</Link></Button></div>
    </div>
  );
}
