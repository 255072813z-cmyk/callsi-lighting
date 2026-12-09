import Link from "next/link";

export default function NotFound() {
  return (
    <div className="container-x py-32 text-center">
      <div className="eyebrow">404</div>
      <h1 className="h-section mt-3">This page isn’t here.</h1>
      <p className="mt-3 text-muted">The link may be old, or the product may have moved.</p>
      <div className="mt-8 flex justify-center gap-3">
        <Link href="/products/" className="btn-primary">Browse products</Link>
        <Link href="/" className="btn-ghost">Home</Link>
      </div>
    </div>
  );
}
